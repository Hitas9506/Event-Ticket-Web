# EventBooking

Nền tảng đặt vé sự kiện trực tuyến theo kiến trúc **Modular Monolith** (`apps/api` + `apps/web`), tối ưu cho 1 developer vận hành và triển khai thực tế.

## Cấu trúc thư mục

```text
Event-Ticket-Web/
├── apps/
│   ├── api/                 # FastAPI Modular Monolith (auth, venues, events, coupons, bookings, payments)
│   └── web/                 # React 19 + Vite + TypeScript + Tailwind v4 + Nginx
├── docker-compose.yml       # Stack production: MySQL 8 + API + Web
└── .env.example             # Biến môi trường mẫu
```

## Chạy local (không cần Docker)

**Backend (`apps/api` — dùng SQLite mặc định):**
```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend (`apps/web`):**
```powershell
cd apps/web
npm install
npm run dev
```

## Triển khai Docker (Production)

```powershell
cp .env.example .env
docker compose up -d --build
```
- Web: `http://localhost`
- API Docs: `http://localhost:8000/docs`
