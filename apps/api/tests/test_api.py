from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import hmac
import json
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


def _signed_webhook(
    client: TestClient,
    payment_id: int,
    status_val: str,
    amount: float,
    tx_id: str,
    account_no: str | None = None,
    ts_offset: int = 0,
    bad_sig: bool = False,
):
    settings = get_settings()
    ts = str(int(datetime.now(timezone.utc).timestamp()) + ts_offset)
    body_dict = {
        "status": status_val,
        "transactionId": tx_id,
        "amount": amount,
        "accountNo": account_no or settings.vietqr_account_no,
    }
    raw = json.dumps(body_dict).encode("utf-8")
    sig = hmac.new(
        settings.webhook_secret.encode("utf-8"),
        f"{ts}.".encode("utf-8") + raw,
        hashlib.sha256,
    ).hexdigest()
    if bad_sig:
        sig = "0" * 64
    return client.post(
        f"/api/payments/{payment_id}/webhook",
        content=raw,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Timestamp": ts,
            "X-Webhook-Signature": f"sha256={sig}",
        },
    )


def test_settings_reject_missing_or_weak_secrets_and_prod_vietqr(monkeypatch):
    monkeypatch.delenv("JWT_SECRET", raising=False)
    monkeypatch.delenv("WEBHOOK_SECRET", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret="valid_jwt_key_with_enough_length_1234567890",
            webhook_secret="valid_webhook_key_123456",
            admin_password="Str0ngAdminPass!99",
            vietqr_account_no="0123456789",
            vietqr_account_name="EVENTBOOKING",
        )


def test_health_and_readiness_endpoints():
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/health/ready").status_code == 200
        assert len(client.get("/api/events").json()) >= 1
        assert len(client.get("/api/venues").json()) >= 1


def test_webhook_hmac_security_replay_txid_and_amount():
    with TestClient(app) as client:
        u = _register_or_login(client, "whsec@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 3)

        bk = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "wh-sec-1"},
        ).json()
        pay_id = bk["payment"]["id"]
        amt = bk["payment"]["amount"]

        # Bad signature -> 401
        assert _signed_webhook(client, pay_id, "SUCCESS", amt, "TX-BAD-SIG", bad_sig=True).status_code == 401
        # Expired timestamp -> 401
        assert _signed_webhook(client, pay_id, "SUCCESS", amt, "TX-OLD-TS", ts_offset=-9999).status_code == 401
        # Wrong account -> 400
        assert _signed_webhook(client, pay_id, "SUCCESS", amt, "TX-BAD-ACC", account_no="999999").status_code == 400
        # Wrong amount -> 400
        assert _signed_webhook(client, pay_id, "SUCCESS", amt + 1000, "TX-BAD-AMT").status_code == 400
        # Valid webhook -> 200
        ok = _signed_webhook(client, pay_id, "SUCCESS", amt, "TX-VALID-001")
        assert ok.status_code == 200
        assert ok.json()["status"] == "SUCCESS"
        assert ok.json()["provider_tx_id"] == "TX-VALID-001"

        # Duplicate tx_id on another payment -> 409
        bk2 = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "wh-sec-2"},
        ).json()
        dup = _signed_webhook(client, bk2["payment"]["id"], "SUCCESS", bk2["payment"]["amount"], "TX-VALID-001")
        assert dup.status_code == 409


def test_idempotency_key_scoped_per_user_128_char_and_different_payload_409():
    with TestClient(app) as client:
        u1 = _register_or_login(client, "idem1@example.com", name="User 1")
        u2 = _register_or_login(client, "idem2@example.com", name="User 2")
        h1 = {"Authorization": f"Bearer {u1['accessToken']}"}
        h2 = {"Authorization": f"Bearer {u2['accessToken']}"}
        adm = _admin_headers(client)

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 4)
        max_key = "k" * 128

        b1 = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": max_key},
        )
        b2 = client.post(
            "/api/bookings",
            headers=h2,
            json={"userId": u2["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": max_key},
        )
        assert b1.status_code == 201
        assert b2.status_code == 201
        assert b1.json()["id"] != b2.json()["id"]

        # Same key, different quantity -> 409
        conflict = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 2, "couponId": None, "idempotencyKey": max_key},
        )
        assert conflict.status_code == 409

        # Cancel & delete b1, then reuse max_key
        assert client.put(f"/api/bookings/{b1.json()['id']}", headers=h1, json={"status": "CANCELLED"}).status_code == 200
        assert client.delete(f"/api/bookings/{b1.json()['id']}", headers=adm).status_code == 204
        b1_reused = client.post(
            "/api/bookings",
            headers=h1,
            json={"userId": u1["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": max_key},
        )
        assert b1_reused.status_code == 201


def test_admin_simulate_approve_reject_and_anomaly_resolution():
    with TestClient(app) as client:
        u = _register_or_login(client, "sim@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        adm = _admin_headers(client)

        ev = next(e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 4)

        # User cannot call simulate
        bk = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "sim-1"},
        ).json()
        pay_id = bk["payment"]["id"]
        assert client.post(f"/api/payments/{pay_id}/simulate", headers=h, json={"status": "SUCCESS"}).status_code == 403

        # Report transfer
        rep = client.post(f"/api/payments/{pay_id}/report-transfer", headers=h)
        assert rep.status_code == 200
        assert rep.json()["user_reported_transfer_at"] is not None

        # Admin simulate SUCCESS -> booking still PENDING until approve
        sim = client.post(f"/api/payments/{pay_id}/simulate", headers=adm, json={"status": "SUCCESS"})
        assert sim.status_code == 200
        assert client.get(f"/api/bookings/{bk['id']}", headers=h).json()["status"] == "PENDING"
        assert client.post(f"/api/bookings/{bk['id']}/approve", headers=adm).json()["status"] == "CONFIRMED"

        # Reject booking then late webhook -> anomaly + resolve
        bk2 = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": None, "idempotencyKey": "sim-2"},
        ).json()
        pay2_id = bk2["payment"]["id"]
        assert client.post(f"/api/bookings/{bk2['id']}/reject", headers=adm).status_code == 200
        _signed_webhook(client, pay2_id, "SUCCESS", bk2["payment"]["amount"], "TX-LATE-001")

        anomalies = client.get("/api/payments/anomalies", headers=adm).json()
        target = next(a for a in anomalies if a["payment_id"] == pay2_id)
        resolved = client.post(
            f"/api/payments/anomalies/{target['id']}/resolve",
            headers=adm,
            json={"note": "Đã hoàn tiền cho khách"},
        )
        assert resolved.status_code == 200
        assert resolved.json()["resolved"] is True
        assert resolved.json()["resolution_note"] == "Đã hoàn tiền cho khách"


def test_qr_rejected_when_not_pending_and_vietqr_rounding_parity():
    with TestClient(app) as client:
        u = _register_or_login(client, "qrstate@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        adm = _admin_headers(client)

        ev = client.post(
            "/api/events",
            headers=adm,
            json={
                "title": "Odd Price Event",
                "ticketPrice": 100001,
                "startAt": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
                "totalTickets": 10,
            },
        ).json()
        cp = client.post(
            "/api/coupons",
            headers=adm,
            json={"code": "ODD15", "discountPercent": 15, "active": True},
        ).json()

        bk = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev["id"], "quantity": 1, "couponId": cp["id"], "idempotencyKey": "odd-1"},
        ).json()
        # 100001 * 0.85 = 85000.85 -> rounded to 85001
        assert bk["totalAmount"] == 85001
        pay_id = bk["payment"]["id"]

        assert client.get(f"/api/payments/{pay_id}/qr", headers=h).status_code == 200
        assert client.post(f"/api/payments/{pay_id}/simulate", headers=adm, json={"status": "SUCCESS"}).status_code == 200
        assert client.get(f"/api/payments/{pay_id}/qr", headers=h).status_code == 409

    payload = build_vietqr_payload("970436", "0123456789", Decimal("85001"), "EVENTBOOKING PAY1")
    expected_crc = crc16_ccitt_false(payload[:-4].encode("ascii"))
    assert payload.endswith(f"6304{expected_crc}")


def test_timezone_naive_rejected_and_vn_offset_accepted():
    with TestClient(app) as client:
        adm = _admin_headers(client)
        # Naive datetime -> 422
        naive = client.post(
            "/api/events",
            headers=adm,
            json={"title": "Naive", "ticketPrice": 100000, "startAt": "2027-01-15T20:00:00", "totalTickets": 10},
        )
        assert naive.status_code == 422

        # +07:00 offset -> 201
        vn = client.post(
            "/api/events",
            headers=adm,
            json={"title": "VN Time", "ticketPrice": 100000, "startAt": "2027-01-15T20:00:00+07:00", "totalTickets": 10},
        )
        assert vn.status_code == 201


def test_concurrent_pending_limit_and_expired_unblocks_other_event():
    with TestClient(app) as client:
        u = _register_or_login(client, "conclimit@example.com")
        h = {"Authorization": f"Bearer {u['accessToken']}"}
        events = [e for e in client.get("/api/events").json() if e["status"] == "OPEN" and e["availableTickets"] >= 5]
        ev_a, ev_b = events[0], events[1]

        def _book(idx: int):
            ev_id = ev_a["id"] if idx % 2 == 0 else ev_b["id"]
            return client.post(
                "/api/bookings",
                headers=h,
                json={"userId": u["user"]["id"], "eventId": ev_id, "quantity": 1, "couponId": None, "idempotencyKey": f"cl-{idx}"},
            )

        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(_book, range(5)))

        created = [r for r in results if r.status_code == 201]
        blocked = [r for r in results if r.status_code == 429]
        assert len(created) == 3
        assert len(blocked) == 2

        # Expire one booking on ev_a -> user can book on ev_b
        with SessionLocal() as db:
            b = db.get(Booking, created[0].json()["id"])
            b.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()

        res_b = client.post(
            "/api/bookings",
            headers=h,
            json={"userId": u["user"]["id"], "eventId": ev_b["id"], "quantity": 1, "couponId": None, "idempotencyKey": "cl-after-exp"},
        )
        assert res_b.status_code == 201


def test_input_validation_and_auth_rate_limit():
    with TestClient(app) as client:
        # Invalid email & whitespace fullName
        assert (
            client.post(
                "/api/auth/register",
                json={"fullName": "   ", "email": "not-an-email", "password": "Password123"},
            ).status_code
            == 422
        )

        # Rate limit on login
        statuses = [
            client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"}).status_code
            for _ in range(25)
        ]
        assert 429 in statuses
