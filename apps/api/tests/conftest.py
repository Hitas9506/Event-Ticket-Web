import os
import tempfile
from pathlib import Path

_tmp_dir = tempfile.mkdtemp(prefix="eventbooking_test_")
_db_path = Path(_tmp_dir) / "test.db"

os.environ["DATABASE_URL"] = f"sqlite:///{_db_path.as_posix()}"
os.environ["JWT_SECRET"] = "test_jwt_token_signing_key_9f8e7d6c5b4a3210"
os.environ["WEBHOOK_SECRET"] = "test_webhook_hmac_key_1234567890"
os.environ["ADMIN_EMAIL"] = "admin@eventticketing.local"
os.environ["ADMIN_PASSWORD"] = "Str0ngAdminPass!99"
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["MAX_PENDING_BOOKINGS_PER_USER"] = "3"
os.environ["BOOKING_EXPIRE_MINUTES"] = "15"
