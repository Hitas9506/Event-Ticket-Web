from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.modules.auth.models import User
from app.modules.coupons.models import Coupon
from app.modules.events.models import Event
from app.modules.venues.models import Venue


def seed_if_empty(db: Session) -> None:
    settings = get_settings()

    admin_email = settings.admin_email.strip().lower()
    admin = db.scalar(select(User).where(User.email == admin_email))
    if not admin:
        db.add(
            User(
                full_name="Quản trị viên",
                email=admin_email,
                password_hash=hash_password(settings.admin_password),
                role="ADMIN",
            )
        )
        db.commit()

    if not settings.seed_demo_data:
        return

    if db.scalar(select(func.count(Venue.id))) == 0:
        venues = [
            Venue(
                name="Nhà hát Lớn Hà Nội",
                city="Hà Nội",
                address="Số 1 Tràng Tiền, Hoàn Kiếm",
                capacity=600,
                image_url="https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80",
            ),
            Venue(
                name="Sân vận động Mỹ Đình",
                city="Hà Nội",
                address="Đường Lê Đức Thọ, Nam Từ Liêm",
                capacity=40000,
                image_url="https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80",
            ),
            Venue(
                name="Nhà hát Hòa Bình",
                city="TP. Hồ Chí Minh",
                address="240 Đường 3/2, Quận 10",
                capacity=2400,
                image_url="https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1000&q=80",
            ),
            Venue(
                name="Trung tâm Hội nghị Quốc gia",
                city="Hà Nội",
                address="Đại lộ Thăng Long, Nam Từ Liêm",
                capacity=3500,
                image_url="https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=80",
            ),
        ]
        db.add_all(venues)
        db.commit()

    if db.scalar(select(func.count(Event.id))) == 0:
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        venue_ids = [v.id for v in db.scalars(select(Venue).order_by(Venue.id)).all()]
        v1 = venue_ids[0] if len(venue_ids) > 0 else None
        v2 = venue_ids[1] if len(venue_ids) > 1 else v1
        v3 = venue_ids[2] if len(venue_ids) > 2 else v1
        v4 = venue_ids[3] if len(venue_ids) > 3 else v1

        events = [
            Event(
                title="Đêm Nhạc Giao Hưởng Ánh Sáng — Symphony of Hanoi",
                location="Khán phòng chính",
                ticket_price=Decimal("850000"),
                description="Hòa nhạc thính phòng kết hợp trình diễn ánh sáng đương đại cùng dàn nhạc giao hưởng 60 nghệ sĩ.",
                venue_id=v1,
                start_at=now + timedelta(days=5),
                end_at=now + timedelta(days=5, hours=2, minutes=30),
                total_tickets=450,
                available_tickets=42,
                status="OPEN",
                category="Giao hưởng",
                image_url="https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
            ),
            Event(
                title="Sóng Âm Indie Festival 2026",
                location="Khu vực Fanzone & Khán đài A",
                ticket_price=Decimal("590000"),
                description="Đại nhạc hội quy tụ 12 ban nhạc Indie hàng đầu Việt Nam với hệ thống âm thanh sân khấu ngoài trời.",
                venue_id=v2,
                start_at=now + timedelta(days=12),
                end_at=now + timedelta(days=12, hours=5, minutes=30),
                total_tickets=2500,
                available_tickets=640,
                status="OPEN",
                category="Live Concert",
                image_url="https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80",
            ),
            Event(
                title="Đêm Hài Độc Thoại: Chuyện Chưa Kể",
                location="Sân khấu B",
                ticket_price=Decimal("350000"),
                description="90 phút cười sảng khoái với góc nhìn dí dỏm về nhịp sống công sở và giới trẻ thành thị.",
                venue_id=v3,
                start_at=now + timedelta(days=18),
                end_at=now + timedelta(days=18, hours=1, minutes=45),
                total_tickets=300,
                available_tickets=18,
                status="OPEN",
                category="Hài độc thoại",
                image_url="https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80",
            ),
            Event(
                title="Vietnam Tech & AI Summit 2027",
                location="Hội trường Grand Ballroom",
                ticket_price=Decimal("1200000"),
                description="Hội nghị công nghệ quy mô lớn với 25 diễn giả từ các tập đoàn AI, Cloud và Fintech.",
                venue_id=v4,
                start_at=now + timedelta(days=25),
                end_at=now + timedelta(days=25, hours=9),
                total_tickets=1200,
                available_tickets=310,
                status="OPEN",
                category="Hội nghị",
                image_url="https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
            ),
            Event(
                title="Acoustic Mùa Đông: Những Bản Tình Ca",
                location="Phòng trà Tầng 2",
                ticket_price=Decimal("480000"),
                description="Không gian âm nhạc ấm cúng, gần gũi với guitar mộc, piano và giọng hát live không chỉnh sửa.",
                venue_id=v3,
                start_at=now + timedelta(days=32),
                end_at=now + timedelta(days=32, hours=2),
                total_tickets=180,
                available_tickets=0,
                status="OPEN",
                category="Acoustic",
                image_url="https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
            ),
            Event(
                title="Electronic Night — Neon Horizon",
                location="Sân khấu ngoài trời",
                ticket_price=Decimal("750000"),
                description="Đêm nhạc điện tử với hiệu ứng laser 3D và set nhạc kéo dài 4 tiếng liên tục.",
                venue_id=v2,
                start_at=now + timedelta(days=40),
                end_at=now + timedelta(days=40, hours=4, minutes=30),
                total_tickets=1500,
                available_tickets=490,
                status="OPEN",
                category="EDM",
                image_url="https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80",
            ),
        ]
        db.add_all(events)
        db.commit()

    if db.scalar(select(func.count(Coupon.id))) == 0:
        db.add_all(
            [
                Coupon(code="EARLYBIRD", discount_percent=15, active=True),
                Coupon(code="VIP2026", discount_percent=20, active=True),
                Coupon(code="SVPTIT", discount_percent=10, active=True),
            ]
        )
        db.commit()
