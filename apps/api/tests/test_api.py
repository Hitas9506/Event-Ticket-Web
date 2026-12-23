from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.core.database import SessionLocal
from app.main import app
from app.modules.bookings.models import Booking
from app.modules.bookings.service import expire_stale_bookings
from app.modules.payments.vietqr import build_vietqr_payload, crc16_ccitt_false


def _register_or_login(client: TestClient, email: str, password: str = "Password123", name: str = "User"):
    reg = client.post(
        "/api/auth/register",
        json={"fullName": name, "email": email, "phone": "0901234567", "password": password},
    )
    if reg.status_code == 201:
        return reg.json()
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return login.json()


def _admin_headers(client: TestClient) -> dict[str, str]:
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['accessToken']}"}


def test_settings_reject_missing_or_weak_secrets(monkeypatch):
    monkeypatch.delenv("JWT_SECRET", raising=False)
    monkeypatch.delenv("WEBHOOK_SECRET", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            jwt_secret="change-me-jwt-secret-min-32-chars",
            webhook_secret="valid_webhook_key_123456",
            admin_password="Str0ngAdminPass!99",
        )

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            jwt_secret="valid_jwt_key_with_enough_length_1234567890",
            webhook_secret="valid_webhook_key_123456",
            admin_password="Admin@123",
        )


def test_health_and_seed_endpoints():
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        assert res.json() == {"status": "ok"}

        events = client.get("/api/events")
        assert events.status_code == 200
        assert len(events.json()) >= 1

        venues = client.get("/api/venues")
        assert venues.status_code == 200
        assert len(venues.json()) >= 1


def test_idempotency_key_scoped_per_user_and_delete_reuse():
    with TestClient(app) as client:
        u1 = _register_or_login(client, "idem1@example.com", name="User 1")
        u2 = _register_or_login(client, "idem2@example.com", name="User 2")
        h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
        h2 = {"Authorization": f"Bearer {u2['accessToken']}"}
        adm = _admin_headers(client)

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 4)
        shared_key = "shared-idem-key-001"

        b1 = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": shared_key},
        )
        b2 = client.post(
            "/api/bookings",
            headers=h2,
            json={"userId": u2["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": shared_key},
        )
        assert b1.status_code == 201
        assert b2.status_code == 201
        assert b1.json()["id"] != b2.json()["id"]
        assert b1.json()["userId"] == u1["user"]["id"]
        assert b2.json()["userId"] == u2["user"]["id"]

        # Cancel & delete b1, then reuse shared_key for u1 -> no 500
        assert client.put(f"/api/bookings/{b1.json()['id']}", headers=h1, json={"status": "CANCELLED"}).status_code == 200
        assert client.delete(f"/api/bookings/{b1.json()['id']}", headers=adm).status_code == 204

        b1_reused = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": shared_key},
        )
        assert b1_reused.status_code == 201
        assert b1_reused.json()["id"] != b1.json()["id"]


def test_webhook_success_requires_admin_approve_and_failed_releases_tickets():
    with TestClient(app) as client:
        u = _register_or_login(client, "flow@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        adm = _admin_headers(client)

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 5)
        before = ev["availableTickets"]

        # 1. Booking + FAILED webhook -> releases tickets & cancels booking
        b_fail = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 2, "couponId": None, "idempotencyKey": "flow-fail-1"},
        ).json()
        pay_fail_id = b_fail["payment"]["id"]

        wh_fail = client.post(
            f"/api/payments/{pay_fail_id}/webhook",
            json={"status": "FAILED", "secret": get_settings().webhook_secret},
        )
        assert wh_fail.status_code == 200
        assert wh_fail.json()["status"] == "FAILED"

        b_fail_after = client.get(f"/api/bookings/{b_fail['id']}", headers=h).json()
        assert b_fail_after["status"] == "CANCELLED"
        ev_after_fail = client.get(f"/api/events/{ev['id']}").json()
        assert ev_after_fail["availableTickets"] == before

        # 2. Booking + SUCCESS webhook -> stays PENDING until admin approves
        b_ok = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 2, "couponId": None, "idempotencyKey": "flow-ok-1"},
        ).json()
        pay_ok_id = b_ok["payment"]["id"]

        wh_ok = client.post(
            f"/api/payments/{pay_ok_id}/webhook",
            json={"status": "SUCCESS", "secret": get_settings().webhook_secret},
        )
        assert wh_ok.status_code == 200
        assert wh_ok.json()["status"] == "SUCCESS"

        b_mid = client.get(f"/api/bookings/{b_ok['id']}", headers=h).json()
        assert b_mid["status"] == "PENDING"

        approved = client.post(f"/api/bookings/{b_ok['id']}/approve", headers=adm)
        assert approved.status_code == 200
        assert approved.json()["status"] == "CONFIRMED"


def test_reject_booking_marks_payment_failed_and_logs_late_webhook_anomaly():
    with TestClient(app) as client:
        u = _register_or_login(client, "reject@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        adm = _admin_headers(client)

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 2)
        rev_before = client.get("/api/payments/stats", headers=adm).json()["revenue"]

        bk = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "reject-1"},
        ).json()
        pay_id = bk["payment"]["id"]

        rej = client.post(f"/api/bookings/{bk['id']}/reject", headers=adm)
        assert rej.status_code == 200
        assert rej.json()["status"] == "CANCELLED"
        assert rej.json()["payment"]["status"] == "FAILED"

        # Late SUCCESS webhook must NOT flip payment to SUCCESS or add revenue, and must log anomaly
        late = client.post(
            f"/api/payments/{pay_id}/webhook",
            json={"status": "SUCCESS", "secret": get_settings().webhook_secret},
        )
        assert late.status_code == 200
        assert late.json()["status"] == "FAILED"

        rev_after = client.get("/api/payments/stats", headers=adm).json()["revenue"]
        assert rev_after == rev_before

        anomalies = client.get("/api/payments/anomalies", headers=adm).json()
        assert any(a["payment_id"] == pay_id and a["reason"] == "LATE_PAYMENT_ON_CANCELLED_BOOKING" for a in anomalies)


def test_booking_expiry_and_pending_limit():
    with TestClient(app) as client:
        u = _register_or_login(client, "expiry@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 5)
        before = ev["availableTickets"]

        created_ids = []
        for i in range(3):
            res = client.post(
                "/api/bookings",
                headers=h,
                json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": f"limit-{i}"},
            )
            assert res.status_code == 201
            created_ids.append(res.json()["id"])

        # 4th pending booking blocked
        fourth = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "limit-3"},
        )
        assert fourth.status_code == 429

        # Force expire first booking in DB
        with SessionLocal() as db:
            b = db.get(Booking, created_ids[0])
            b.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()
            assert expire_stale_bookings(db) >= 1

        b0 = client.get(f"/api/bookings/{created_ids[0]}", headers=h).json()
        assert b0["status"] == "EXPIRED"
        assert b0["payment"]["status"] == "FAILED"
        assert client.get(f"/api/events/{ev['id']}").json()["availableTickets"] == before - 2


def test_coupons_auth_validation_and_100_percent_free_booking():
    with TestClient(app) as client:
        u = _register_or_login(client, "coupon@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        adm = _admin_headers(client)

        assert client.get("/api/coupons").status_code == 401
        assert client.get("/api/coupons", headers=h).status_code == 403
        assert client.get("/api/coupons", headers=adm).status_code == 200

        free_cp = client.post(
            "/api/coupons",
            headers=adm,
            json={"code": "FREE100", "discountPercent": 100, "active": True},
        )
        assert free_cp.status_code == 201
        free_id = free_cp.json()["id"]

        val = client.get("/api/coupons/validate?code=free100", headers=h)
        assert val.status_code == 200
        assert val.json()["code"] == "FREE100"

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 2)

        # Invalid couponId -> 400
        bad = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": 999999, "idempotencyKey": "bad-cp"},
        )
        assert bad.status_code == 400

        # 100% coupon -> immediately CONFIRMED + FREE/SUCCESS 0 VND
        free_bk = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": free_id, "idempotencyKey": "free-cp"},
        )
        assert free_bk.status_code == 201
        assert free_bk.json()["status"] == "CONFIRMED"
        assert free_bk.json()["totalAmount"] == 0
        assert free_bk.json()["payment"]["status"] == "SUCCESS"
        assert free_bk.json()["payment"]["payment_method"] == "FREE"


def test_qr_requires_auth_and_builds_valid_vietqr():
    payload = build_vietqr_payload("970436", "0123456789", Decimal("850000"), "EVENTBOOKING PAY1")
    assert payload.startswith("000201010212")
    assert "A000000727" in payload
    assert "QRIBFTTA" in payload
    assert "5303704" in payload
    assert "5406850000" in payload
    assert "5802VN" in payload
    expected_crc = crc16_ccitt_false(payload[:-4].encode("ascii"))
    assert payload.endswith(f"6304{expected_crc}")

    with TestClient(app) as client:
        u1 = _register_or_login(client, "qr1@example.com")
        u2 = _register_or_login(client, "qr2@example.com")
        h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
        h2 = {"Authorization": f"Bearer {u2['accessToken']}"}
        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 1)

        bk = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "qr-1"},
        ).json()
        pay_id = bk["payment"]["id"]

        assert client.get(f"/api/payments/{pay_id}/qr").status_code == 401
        assert client.get(f"/api/payments/{pay_id}/qr", headers=h2).status_code == 403
        ok_qr = client.get(f"/api/payments/{pay_id}/qr", headers=h1)
        assert ok_qr.status_code == 200
        assert "image/svg+xml" in ok_qr.headers["content-type"]


def test_events_venues_integrity_dates_and_ticket_updates():
    with TestClient(app) as client:
        adm = _admin_headers(client)
        u = _register_or_login(client, "evuser@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}

        # Invalid date string -> 422
        bad_date = client.post(
            "/api/events",
            headers=adm,
            json={"title": "Bad Date", "ticketPrice": 100000, "startAt": "not-a-date", "totalTickets": 10},
        )
        assert bad_date.status_code == 422

        # Invalid venueId -> 404
        bad_venue = client.post(
            "/api/events",
            headers=adm,
            json={"title": "Bad Venue", "ticketPrice": 100000, "venueId": 999999, "totalTickets": 10},
        )
        assert bad_venue.status_code == 404

        # Create venue with capacity 50
        v = client.post(
            "/api/venues",
            headers=adm,
            json={"name": "Small Hall", "capacity": 50},
        ).json()

        # Exceed capacity -> 400
        over_cap = client.post(
            "/api/events",
            headers=adm,
            json={"title": "Over Cap", "ticketPrice": 100000, "venueId": v["id"], "totalTickets": 51},
        )
        assert over_cap.status_code == 400

        # Past event cannot be booked
        now = datetime.now(timezone.utc)
        past_ev = client.post(
            "/api/events",
            headers=adm,
            json={
                "title": "Past Event",
                "ticketPrice": 100000,
                "venueId": v["id"],
                "startAt": (now - timedelta(days=2)).isoformat(),
                "endAt": (now - timedelta(days=1)).isoformat(),
                "totalTickets": 20,
            },
        ).json()
        assert (
            client.post(
                "/api/bookings",
                headers=h,
                json={"userId": u["user"]["id"], "eventId": past_ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "past-1"},
            ).status_code
            == 409
        )

        # Future event: test ticket update math & delete restrictions
        fut_ev = client.post(
            "/api/events",
            headers=adm,
            json={
                "title": "Future Event",
                "ticketPrice": 100000,
                "venueId": v["id"],
                "startAt": (now + timedelta(days=5)).isoformat(),
                "endAt": (now + timedelta(days=6)).isoformat(),
                "totalTickets": 10,
            },
        ).json()
        assert (
            client.post(
                "/api/bookings",
                headers=h,
                json={"userId": u["user"]["id"], "eventId": fut_ev["id"], "quantity": 4, "couponId": None, "idempotencyKey": "fut-1"},
            ).status_code
            == 201
        )

        # Cannot reduce totalTickets below 4 used
        assert (
            client.put(
                f"/api/events/{fut_ev['id']}",
                headers=adm,
                json={"title": "Future Event", "ticketPrice": 100000, "venueId": v["id"], "totalTickets": 3},
            ).status_code
            == 409
        )
        # Increase totalTickets from 10 -> 15 => availableTickets becomes 11
        up = client.put(
            f"/api/events/{fut_ev['id']}",
            headers=adm,
            json={"title": "Future Event", "ticketPrice": 100000, "venueId": v["id"], "totalTickets": 15},
        )
        assert up.status_code == 200
        assert up.json()["availableTickets"] == 11

        # Cannot delete venue with events or event with bookings
        assert client.delete(f"/api/venues/{v['id']}", headers=adm).status_code == 409
        assert client.delete(f"/api/events/{fut_ev['id']}", headers=adm).status_code == 409


def test_concurrent_same_idempotency_key_no_500():
    with TestClient(app) as client:
        u = _register_or_login(client, "conc@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 2)

        def _book():
            return client.post(
                "/api/bookings",
                headers=h,
                json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "conc-key-1"},
            )

        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: _book(), range(4)))

        assert all(r.status_code == 201 for r in results)
        ids = {r.json()["id"] for r in results}
        assert len(ids) == 1
