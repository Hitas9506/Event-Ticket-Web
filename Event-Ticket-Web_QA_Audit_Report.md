# QA Audit Report --- Event-Ticket-Web

**Repository:**
[Hitas9506/Event-Ticket-Web](https://github.com/Hitas9506/Event-Ticket-Web)\
**Branch được rà soát:** `main`\
**Phạm vi:** Static code review backend FastAPI, frontend
React/TypeScript, luồng booking/payment, cấu hình Docker và test hiện
có.\
**Trạng thái:** Báo cáo rà soát mã nguồn; chưa phải kết quả chạy thử
runtime.

------------------------------------------------------------------------

## 1. Tổng quan

Dự án sử dụng kiến trúc Modular Monolith:

-   **Frontend:** React 19, TypeScript, Vite, Tailwind CSS.
-   **Backend:** FastAPI, SQLAlchemy 2, Pydantic.
-   **Database:** MySQL 8 trong Docker; SQLite được sử dụng trong môi
    trường test/local.
-   **Deployment:** Docker Compose, Nginx.
-   **Modules:** Auth, Events, Venues, Coupons, Bookings, Payments.

### Nhận định tổng thể

Nền tảng nghiệp vụ booking đã có nhiều xử lý đáng ghi nhận: giữ vé, hoàn
vé khi đơn hết hạn, idempotency, giới hạn đơn chờ thanh toán, webhook
đến muộn và ghi nhận payment anomaly.

Tuy nhiên, trước khi triển khai production cần xử lý các vấn đề về xác
thực webhook, cấu hình VietQR, timezone, concurrency/locking trên MySQL,
Demo fallback và quy trình admin duyệt booking.

> **Giới hạn rà soát:** Báo cáo được lập từ việc đọc source code trên
> nhánh `main`. Chưa chạy `pytest`, `npm run build`, Docker build, kiểm
> thử thủ công trên trình duyệt hoặc stress test trên MySQL. Các phát
> hiện cần được xác nhận bằng test runtime trước khi đóng issue.

------------------------------------------------------------------------

## 2. Quy ước mức độ nghiêm trọng

  -----------------------------------------------------------------------
  Mức độ                              Ý nghĩa
  ----------------------------------- -----------------------------------
  **P0 --- Critical**                 Có thể ảnh hưởng trực tiếp đến
                                      tiền, bảo mật hoặc tính toàn vẹn dữ
                                      liệu; cần xử lý trước khi triển
                                      khai thanh toán thật.

  **P1 --- High**                     Có thể làm hỏng luồng nghiệp vụ
                                      chính, gây sai trạng thái hoặc lỗi
                                      vận hành; nên xử lý trước khi
                                      nghiệm thu.

  **P2 --- Medium**                   Lỗi validation, hiệu năng, UX hoặc
                                      độ tin cậy; cần xử lý trước khi mở
                                      rộng/production.

  **Needs verification**              Rủi ro cần xác nhận bằng test
                                      runtime hoặc thống nhất quy tắc
                                      nghiệp vụ.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 3. Danh sách lỗi và rủi ro

## 3.1. P0 --- Critical

### QA-01 --- Webhook chưa xác thực chữ ký giao dịch thực tế

-   **File:** `apps/api/app/modules/payments/router.py`
-   **Vị trí tham khảo:** hàm `payment_webhook()`, khoảng dòng 107--125.
-   **Hiện trạng:** Webhook xác thực bằng cách so sánh `payload.secret`
    trong JSON body với `WEBHOOK_SECRET`.
-   **Vấn đề:** Chưa có xác thực chữ ký trên raw request body,
    timestamp, transaction ID từ nhà cung cấp, số tiền thực nhận hoặc cơ
    chế chống replay.
-   **Rủi ro:** Nếu secret bị lộ, bên thứ ba có thể giả mạo thông báo
    SUCCESS cho payment.
-   **Hướng sửa:**
    1.  Tách endpoint webhook nhà cung cấp khỏi endpoint giả lập/admin.
    2.  Xác thực chữ ký HMAC/signature trên payload gốc theo chuẩn nhà
        cung cấp.
    3.  Kiểm tra timestamp và chống replay.
    4.  Đối chiếu transaction ID, số tiền, nội dung chuyển khoản và tài
        khoản nhận.
    5.  Lưu transaction ID và đặt unique constraint để chống xử lý giao
        dịch lặp.
    6.  Không tin trạng thái SUCCESS chỉ dựa trên dữ liệu client gửi.
-   **Test cần có:** signature sai; payload bị sửa; timestamp quá hạn;
    transaction ID trùng; sai số tiền; sai tài khoản nhận; webhook lặp.

### QA-02 --- Cấu hình VietQR có thể không được truyền vào API container

-   **File:** `docker-compose.yml`, `.env.example`,
    `apps/api/app/core/config.py`.
-   **Hiện trạng:** `.env.example` có `VIETQR_BANK_BIN`,
    `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`, nhưng service `api`
    trong Docker Compose chưa truyền đầy đủ các biến này vào container.
-   **Vấn đề:** API container có thể dùng giá trị mặc định trong
    `config.py` thay vì tài khoản đã cấu hình ở file `.env` của host.
-   **Rủi ro:** QR có thể được tạo với thông tin tài khoản mẫu/sai.
-   **Hướng sửa:**
    1.  Truyền đầy đủ các biến `VIETQR_*` vào `environment` của service
        API.
    2.  Không cho phép bật thanh toán production khi vẫn dùng giá trị
        mẫu.
    3.  Kiểm tra cấu hình hiệu lực khi startup và log trạng thái cấu
        hình an toàn (không log secret).
-   **Test cần có:** chạy Docker với tài khoản test riêng và xác nhận QR
    sử dụng đúng bank BIN, account number, account name.

------------------------------------------------------------------------

## 3.2. P1 --- High

### QA-03 --- Chưa có giao diện admin duyệt booking sau thanh toán

-   **Files:** `apps/api/app/modules/payments/router.py`,
    `apps/api/app/modules/bookings/service.py`, `apps/web/src/App.tsx`,
    `apps/web/src/lib/api.ts`.
-   **Hiện trạng:** Khi payment SUCCESS, backend vẫn giữ booking ở
    PENDING. Admin phải gọi `POST /api/bookings/{id}/approve` để chuyển
    booking sang CONFIRMED.
-   **Vấn đề:** Frontend chưa có API function, danh sách booking chờ
    duyệt hoặc nút approve/reject tương ứng.
-   **Kết quả:** Người dùng có thể thanh toán thành công nhưng booking
    không được xác nhận thông qua giao diện quản trị.
-   **Hướng sửa:**
    1.  Bổ sung API client cho approve/reject.
    2.  Tạo trang quản trị booking.
    3.  Có bộ lọc trạng thái PENDING/CONFIRMED/CANCELLED/EXPIRED.
    4.  Hiển thị thông tin booking và payment liên quan.
    5.  Chỉ cho phép admin duyệt khi payment đã SUCCESS.
-   **Test cần có:** USER không thể duyệt; ADMIN duyệt booking đã thanh
    toán; không duyệt booking chưa thanh toán; xử lý request lặp.

### QA-04 --- Sai lệch timezone khi tạo và chỉnh sửa sự kiện

-   **Files:** `apps/web/src/components/AdminEventModal.tsx`,
    `apps/api/app/modules/events/schemas.py`,
    `apps/api/app/modules/bookings/service.py`.
-   **Hiện trạng:** Frontend dùng `datetime-local` rồi gửi chuỗi
    datetime không có timezone. Backend tự gán UTC cho datetime không có
    timezone.
-   **Ví dụ:** Admin ở Việt Nam tạo sự kiện lúc 20:00 giờ địa phương;
    backend có thể hiểu là 20:00 UTC, tương đương 03:00 sáng hôm sau tại
    Việt Nam.
-   **Rủi ro:** Thời gian hiển thị, thời gian bắt đầu thực tế và điều
    kiện cho phép đặt vé có thể lệch nhau.
-   **Hướng sửa:**
    1.  Thống nhất lưu thời điểm UTC trong database.
    2.  Frontend chuyển giờ local sang ISO UTC có offset khi gửi.
    3.  Khi hiển thị/chỉnh sửa, chuyển UTC về timezone local.
    4.  Không tự gán UTC cho datetime local không có timezone.
    5.  Kiểm tra `endAt > startAt`.
-   **Test cần có:** tạo/sửa event ở `Asia/Ho_Chi_Minh`; kiểm tra thời
    điểm sát giờ bắt đầu; kiểm tra dữ liệu sau khi reload.

### QA-05 --- Nguy cơ deadlock giữa webhook và expiry job trên MySQL

-   **Files:** `apps/api/app/modules/payments/router.py`,
    `apps/api/app/modules/bookings/service.py`.
-   **Hiện trạng:**
    -   Webhook khóa Payment trước rồi Booking.
    -   Expiry job khóa Booking trước rồi Payment.
-   **Rủi ro:** Hai transaction xử lý cùng booking có thể giữ khóa chéo
    và gây deadlock.
-   **Hướng sửa:**
    1.  Chuẩn hóa thứ tự khóa trên toàn hệ thống, ví dụ
        `Booking → Payment → TicketHold/Event`.
    2.  Rà soát tất cả luồng
        create/cancel/approve/reject/expire/webhook.
    3.  Thêm retry có giới hạn khi gặp MySQL deadlock hoặc lock timeout.
    4.  Đảm bảo rollback transaction đúng cách.
-   **Test cần có:** chạy webhook và expiry job đồng thời trên MySQL
    thật; kiểm tra deadlock, dữ liệu cuối cùng và số vé còn lại.

### QA-06 --- Fallback Demo sau lỗi mạng có thể tạo dữ liệu lệch với backend

-   **File:** `apps/web/src/lib/api.ts`.
-   **Các function cần rà soát:** `createBookingApi()`,
    `cancelBookingApi()`, `simulatePaymentWebhookApi()`,
    `saveEventApi()`, `deleteEventApi()`.
-   **Hiện trạng:** Một số thao tác live bắt `TypeError` rồi fallback
    sang dữ liệu Demo/localStorage.
-   **Kịch bản lỗi:** Backend đã commit booking nhưng response bị mất do
    kết nối gián đoạn. Frontend tưởng request thất bại, chuyển sang Demo
    và tạo booking local khác.
-   **Rủi ro:** Frontend và backend có thể có hai trạng thái khác nhau
    cho cùng thao tác.
-   **Hướng sửa:**
    1.  Chỉ bật Demo khi người dùng/chế độ môi trường chọn rõ ràng.
    2.  Không tự chuyển thao tác ghi dữ liệu live sang Demo sau lỗi
        mạng.
    3.  Với thao tác có kết quả không xác định, giữ idempotency key và
        truy vấn lại backend trước khi retry.
    4.  Phân biệt lỗi mạng với HTTP 401/403/404/409/500.
-   **Test cần có:** mô phỏng backend commit nhưng client mất response;
    retry cùng idempotency key; xác nhận chỉ có một booking.

### QA-07 --- Giới hạn booking PENDING có thể bị vượt khi đặt nhiều event đồng thời

-   **File:** `apps/api/app/modules/bookings/service.py`.
-   **Hiện trạng:** Việc khóa Event không đồng bộ giữa các request của
    cùng một user khi hai request đặt hai event khác nhau.
-   **Rủi ro:** Hai request có thể cùng đọc số booking PENDING trước khi
    transaction còn lại commit, sau đó cùng tạo booking và vượt giới
    hạn.
-   **Hướng sửa:** Khóa dòng User trước khi đếm số booking PENDING;
    thống nhất thứ tự khóa trên các luồng.
-   **Test cần có:** cùng một user gửi đồng thời nhiều request ở các
    event khác nhau; xác nhận số booking PENDING không vượt giới hạn.

### QA-08 --- Cùng idempotency key nhưng khác event có thể gây lỗi 500 khi chạy đồng thời

-   **Files:** `apps/api/app/modules/bookings/service.py`,
    `apps/api/app/modules/events/service.py`.
-   **Hiện trạng:** Hai request cùng user, cùng idempotency key nhưng
    khác event có thể cùng vượt qua bước kiểm tra booking tồn tại và
    tranh chấp `TicketHold.booking_ref`.
-   **Vấn đề bổ sung:** `hold_tickets()` gọi `db.flush()` trước khối
    `try/except IntegrityError` ở `create_booking()`.
-   **Hướng sửa:**
    1.  Khóa theo user trước khi kiểm tra idempotency.
    2.  Bắt lỗi unique constraint đúng phạm vi transaction, rollback rồi
        truy vấn booking đã tồn tại.
    3.  Nếu key đã tồn tại, kiểm tra payload có cùng event, quantity và
        coupon hay không.
    4.  Không âm thầm trả booking cũ nếu payload mới khác nội dung.
-   **Test cần có:** cùng key và cùng payload; cùng key nhưng khác
    event; cùng key nhưng khác quantity; gửi song song.

### QA-09 --- Idempotency key có thể làm reference vượt giới hạn cột database

-   **Files:** `apps/api/app/modules/bookings/schemas.py`,
    `apps/api/app/modules/bookings/service.py`,
    `apps/api/app/modules/events/models.py`.
-   **Hiện trạng:** Key cho phép tối đa 128 ký tự; `hold_ref_for()` thêm
    prefix; cột `TicketHold.booking_ref` chỉ có `String(128)`.
-   **Rủi ro:** Reference vượt giới hạn cột và gây lỗi ghi MySQL.
-   **Hướng sửa:** Dùng SHA-256 của user ID và idempotency key làm
    reference cố định, hoặc giới hạn độ dài key phù hợp.
-   **Test cần có:** key độ dài tối đa, key chứa ký tự đặc biệt và key
    lặp.

### QA-10 --- Số tiền backend và số tiền VietQR có thể không khớp

-   **Files:** `apps/api/app/modules/events/schemas.py`,
    `apps/api/app/modules/bookings/service.py`,
    `apps/api/app/modules/payments/vietqr.py`.
-   **Hiện trạng:** Tổng tiền có thể có phần thập phân, trong khi VietQR
    chuyển amount thành số nguyên bằng `round`.
-   **Ví dụ:** 100001 VND giảm 15% có thể tạo tổng 85000.85 nhưng QR yêu
    cầu 85001.
-   **Rủi ro:** Số tiền thanh toán và số tiền ghi nhận có thể lệch nhau.
-   **Hướng sửa:**
    1.  Chốt quy tắc làm tròn tiền VND ở backend.
    2.  Làm tròn trước khi tạo Booking/Payment.
    3.  Dùng cùng giá trị đã chuẩn hóa trong API response và QR.
    4.  Không để frontend tự tính quy tắc làm tròn riêng.
-   **Test cần có:** nhiều mức giá và phần trăm coupon tạo ra số lẻ; so
    sánh amount trong Booking, Payment, API và QR.

### QA-11 --- API tạo booking chỉ dọn đơn hết hạn của event hiện tại

-   **File:** `apps/api/app/modules/bookings/service.py`.
-   **Hiện trạng:** `create_booking()` chỉ gọi expiry cho event hiện
    tại, trong khi giới hạn PENDING được tính trên tất cả event.
-   **Rủi ro:** Booking hết hạn ở event khác chưa được background job xử
    lý vẫn có thể bị tính vào giới hạn.
-   **Hướng sửa:** Dọn booking hết hạn của user trước khi tính giới hạn
    hoặc chỉ đếm booking chưa hết hạn.
-   **Test cần có:** user có booking hết hạn ở event A và đặt event B
    trước khi expiry job chạy.

### QA-12 --- Endpoint QR chưa giới hạn trạng thái payment

-   **Files:** `apps/api/app/modules/payments/router.py`,
    `apps/web/src/components/PaymentModal.tsx`.
-   **Hiện trạng:** Endpoint QR kiểm tra payment tồn tại/quyền sở hữu
    nhưng chưa đảm bảo payment còn PENDING và booking còn hiệu lực.
-   **Rủi ro:** QR vẫn được tạo/hiển thị cho payment SUCCESS, FAILED
    hoặc booking đã hết hạn/hủy.
-   **Hướng sửa:** Chỉ trả QR khi payment PENDING và booking hợp lệ;
    frontend xóa QR khi payment đổi trạng thái.
-   **Test cần có:** gọi endpoint QR với từng trạng thái payment và
    booking.

### QA-13 --- Đăng ký và tạo coupon có thể trả 500 khi trùng đồng thời

-   **Files:** `apps/api/app/modules/auth/router.py`,
    `apps/api/app/modules/coupons/router.py`.
-   **Hiện trạng:** Kiểm tra trùng bằng SELECT trước INSERT nhưng chưa
    xử lý đầy đủ `IntegrityError`.
-   **Rủi ro:** Hai request đồng thời cùng email/coupon code có thể cùng
    vượt qua SELECT; một request thất bại ở unique constraint và trả
    500.
-   **Hướng sửa:** Giữ unique constraint ở database, bắt
    `IntegrityError`, rollback và trả 409.
-   **Test cần có:** gửi đồng thời hai request đăng ký cùng email và hai
    request tạo cùng coupon code.

### QA-14 --- Payment anomaly chưa có quy trình quản trị hoàn chỉnh

-   **File:** `apps/api/app/modules/payments/router.py`.
-   **Hiện trạng:** Có ghi `PaymentAnomaly` khi phát hiện thanh toán đến
    muộn/bất thường nhưng thiếu quy trình xử lý đầy đủ.
-   **Thiếu sót:**
    -   Chưa có API đánh dấu anomaly đã xử lý.
    -   Chưa có ghi chú/người xử lý.
    -   Chưa có giao diện quản trị anomaly.
    -   Webhook SUCCESS lặp lại trên payment FAILED có thể tạo nhiều
        anomaly.
    -   Chưa có quy trình đối soát/hoàn tiền.
-   **Hướng sửa:** Bổ sung transaction ID chống lặp, trạng thái xử lý
    anomaly, audit trail và quy trình đối soát/hoàn tiền.

### QA-15 --- N+1 query và thiếu pagination

-   **Files:** `apps/api/app/modules/bookings/service.py`,
    `apps/api/app/modules/bookings/router.py`,
    `apps/api/app/modules/payments/router.py`.
-   **Hiện trạng:** `_attach_payment()` truy vấn payment riêng cho từng
    booking; thống kê payment tải nhiều dữ liệu về memory.
-   **Rủi ro:** Hiệu năng giảm khi số lượng booking/payment tăng.
-   **Hướng sửa:**
    1.  Dùng JOIN/eager loading hoặc truy vấn payment theo tập booking
        ID.
    2.  Tính thống kê bằng `COUNT`, `SUM`, `GROUP BY` trong database.
    3.  Thêm pagination và giới hạn page size.
-   **Test cần có:** benchmark API với dữ liệu lớn; kiểm tra số query và
    thời gian phản hồi.

------------------------------------------------------------------------

## 3.3. P2 --- Medium

### QA-16 --- Validation đầu vào chưa đầy đủ

-   **Files:** `apps/api/app/modules/auth/schemas.py`,
    `events/schemas.py`, `coupons/schemas.py`, `venues/schemas.py`.
-   **Các vấn đề:**
    -   Email chưa kiểm tra định dạng bằng `EmailStr`.
    -   Một số trường chỉ kiểm tra độ dài trước khi `strip()`, nên chuỗi
        toàn khoảng trắng có thể lọt qua.
    -   `imageUrl` và `category` chưa giới hạn độ dài khớp với model
        (`String(500)`, `String(80)`).
    -   `ticketPrice` chưa giới hạn rõ theo khả năng lưu trữ
        `Numeric(12,2)`.
    -   `totalTickets = 0` vẫn được chấp nhận.
-   **Hướng sửa:** Chuẩn hóa dữ liệu trước validation; dùng `EmailStr`;
    giới hạn độ dài/giá trị khớp database; quy định rõ số vé tối thiểu.

### QA-17 --- Badge số vé có thể đếm cả booking EXPIRED

-   **File:** `apps/web/src/App.tsx`.
-   **Hiện trạng:** Điều kiện đếm loại bỏ CANCELLED nhưng không loại bỏ
    EXPIRED.
-   **Rủi ro:** Badge có thể hiển thị số vé đang hoạt động cao hơn thực
    tế.
-   **Hướng sửa:** Chỉ đếm các trạng thái cần tính, ví dụ PENDING và
    CONFIRMED theo định nghĩa sản phẩm.
-   **Test cần có:** danh sách booking gồm PENDING, CONFIRMED,
    CANCELLED, EXPIRED.

### QA-18 --- Trạng thái "đã chuyển khoản" chỉ được lưu ở localStorage

-   **File:** `apps/web/src/components/PaymentModal.tsx`.
-   **Hiện trạng:** Nút "Tôi đã chuyển khoản" chỉ lưu cờ localStorage.
-   **Rủi ro:** Backend/admin không nhận được thông tin; dữ liệu mất khi
    đổi thiết bị/trình duyệt. Cờ này cũng không chứng minh giao dịch đã
    thành công.
-   **Hướng sửa:** Nếu cần tính năng này, lưu thông báo trên backend và
    hiển thị cho admin; không dùng nó làm bằng chứng xác nhận payment.

### QA-19 --- Session không được xác thực lại khi tải trang

-   **Files:** `apps/web/src/lib/api.ts`, `apps/web/src/App.tsx`.
-   **Hiện trạng:** Frontend đọc session từ localStorage nhưng chưa xác
    thực lại token bằng `/api/auth/me` khi khởi động.
-   **Rủi ro:** UI có thể hiển thị trạng thái đăng nhập cũ trong khi
    token đã hết hạn.
-   **Hướng sửa:** Xác thực session khi app khởi động; xử lý 401 tập
    trung; xóa session hết hạn và yêu cầu đăng nhập lại.

### QA-20 --- BookingModal cho phép chọn 1 vé khi sự kiện hết vé

-   **File:** `apps/web/src/components/BookingModal.tsx`.
-   **Hiện trạng:** `Math.max(1, event.availableTickets)` khiến `maxQty`
    luôn ít nhất bằng 1.
-   **Rủi ro:** Khi availableTickets bằng 0, giao diện vẫn cho phép chọn
    1 vé và gửi request.
-   **Hướng sửa:** Dùng số vé còn lại thực tế; disable submit khi
    `availableTickets < 1`; hiển thị thông báo hết vé.
-   **Test cần có:** event còn 1 vé, 0 vé và số vé âm do dữ liệu lỗi.

### QA-21 --- Demo mode có hành vi khác backend

-   **File:** `apps/web/src/lib/api.ts`.
-   **Các điểm khác biệt đã thấy:**
    -   Free booking: backend xác nhận ngay với payment FREE/SUCCESS;
        Demo có thể tạo PENDING/VIETQR.
    -   Webhook SUCCESS: backend giữ booking PENDING để admin duyệt;
        Demo có thể chuyển CONFIRMED ngay.
    -   Demo không mô phỏng đầy đủ idempotency, pending limit và expiry.
    -   Demo cập nhật số vé sự kiện chưa đồng nhất với cách backend
        giữ/hoàn vé.
-   **Hướng sửa:** Đồng bộ nghiệp vụ Demo với backend hoặc tuyên bố rõ
    Demo chỉ mô phỏng UI, không dùng để nghiệm thu nghiệp vụ.
-   **Test cần có:** cùng một bộ test scenario chạy trên Demo và
    backend, so sánh kết quả.

### QA-22 --- Demo login có thể tạo vai trò ADMIN dựa trên email

-   **File:** `apps/web/src/lib/api.ts`.
-   **Hiện trạng:** Trong Demo mode, email đặc biệt có thể được dùng để
    tạo session ADMIN mà không xác thực như backend.
-   **Rủi ro:** Không trực tiếp vượt qua authorization backend nếu
    backend vẫn xác thực JWT/role, nhưng dễ gây hiểu nhầm về bảo mật và
    trạng thái quản trị trong Demo.
-   **Hướng sửa:** Tách luồng Demo login; không suy ra role chỉ từ email
    trong luồng đăng nhập thật.

### QA-23 --- QR vẫn có thể hiển thị sau khi payment đổi trạng thái

-   **File:** `apps/web/src/components/PaymentModal.tsx`.
-   **Hiện trạng:** QR phụ thuộc payment ID, chưa được gắn chặt với
    trạng thái PENDING.
-   **Hướng sửa:** Khi payment SUCCESS/FAILED hoặc booking hết hạn/hủy,
    xóa QR URL và không tiếp tục hiển thị mã thanh toán.

------------------------------------------------------------------------

## 3.4. Deployment và vận hành

  ------------------------------------------------------------------------------------------------------------
  ID             Mức độ         Vấn đề             File/khu vực            Hướng xử lý
  -------------- -------------- ------------------ ----------------------- -----------------------------------
  OPS-01         P1             API kết nối MySQL  `docker-compose.yml`    Tạo DB user riêng, chỉ cấp quyền
                                bằng tài khoản                             cần thiết.
                                root                                       

  OPS-02         P2             Password DB được   `docker-compose.yml`    URL-encode password hoặc dùng
                                ghép trực tiếp vào                         `sqlalchemy.engine.URL.create()`.
                                DATABASE_URL                               

  OPS-03         P2             `SEED_DEMO_DATA`   `docker-compose.yml`,   Production mặc định false; chỉ seed
                                mặc định true      `config.py`             dữ liệu mẫu ở dev/demo.

  OPS-04         P2             Booking timeout và `docker-compose.yml`    Truyền `BOOKING_EXPIRE_MINUTES`,
                                pending limit chưa                         `MAX_PENDING_BOOKINGS_PER_USER`.
                                được truyền đầy đủ                         
                                vào API container                          

  OPS-05         P1             `create_all()`     `main.py` startup       Thêm Alembic và quản lý migration
                                không thay thế                             có version.
                                migration                                  

  OPS-06         P2             `/health` chưa     `main.py`               Tách liveness/readiness; readiness
                                kiểm tra database                          kiểm tra DB bằng `SELECT 1`.

  OPS-07         P2             API port 8000 được `docker-compose.yml`    Chỉ expose qua Nginx nếu không cần
                                public trực tiếp                           public API port.

  OPS-08         P2             Chưa thấy cấu hình `apps/web/nginx.conf`   Cấu hình HTTPS ở reverse proxy; bổ
                                HTTPS/security                             sung CSP và security headers phù
                                headers đầy đủ                             hợp.
                                trong Nginx                                

  OPS-09         P2             Chưa có rate limit Auth/middleware         Thêm rate limit, theo dõi
                                login/register                             brute-force.

  OPS-10         P2             Config chưa        `config.py`             Validate booking timeout, pending
                                validate các giá                           limit, JWT expiry và các cấu hình
                                trị timeout/limit                          số.
                                dương                                      
  ------------------------------------------------------------------------------------------------------------

------------------------------------------------------------------------

# 4. Các rủi ro nghiệp vụ cần xác nhận

Các mục dưới đây phụ thuộc vào quy tắc kinh doanh, không nên mặc định
xem là bug nếu sản phẩm có chủ đích khác.

### RISK-01 --- Hai event trùng lịch tại cùng venue

Hiện hệ thống kiểm tra tổng vé từng event không vượt sức chứa venue,
nhưng chưa kiểm tra hai event có thời gian giao nhau tại cùng địa điểm.

**Cần xác nhận:** Có cho phép nhiều event diễn ra đồng thời tại cùng
venue không? Nếu không, cần kiểm tra overlap thời gian khi tạo/cập nhật
event.

### RISK-02 --- Thiếu màn hình quản trị một số module

Backend có API venues, coupons, payments và anomalies, nhưng frontend
chủ yếu có quản trị sự kiện.

**Cần xác nhận:** Các màn hình quản trị venue/coupon/payment/anomaly có
nằm trong phạm vi phiên bản hiện tại không?

### RISK-03 --- Chưa có quy trình check-in vé tại cổng

`MyTicketsDrawer` hiển thị booking/payment, nhưng chưa thấy quy trình
ticket riêng, QR check-in, trạng thái đã sử dụng và API check-in.

**Cần xác nhận:** Sản phẩm có yêu cầu nhân viên quét QR vé tại cổng
không? QR thanh toán VietQR không thay thế QR vé vào cổng.

------------------------------------------------------------------------

# 5. Thiếu sót trong kiểm thử tự động

Test hiện có trong `apps/api/tests/test_api.py` đã bao phủ một số luồng
booking/payment, nhưng chưa đủ để đảm bảo an toàn khi triển khai
production.

## 5.1. Các test cần bổ sung

  -------------------------------------------------------------------------
  ID                      Test case                 Mục tiêu
  ----------------------- ------------------------- -----------------------
  TEST-01                 Concurrent booking khác   Cùng user đặt nhiều
                          event                     event đồng thời; không
                                                    vượt pending limit.

  TEST-02                 Concurrent idempotency    Cùng key nhưng event
                          khác event                khác nhau; không trả
                                                    500 hoặc giữ vé sai.

  TEST-03                 Concurrent mua vé cuối    Nhiều user mua khi chỉ
                                                    còn 1--2 vé; không
                                                    oversell.

  TEST-04                 Deadlock webhook/expiry   Hai luồng xử lý cùng
                                                    booking đồng thời trên
                                                    MySQL.

  TEST-05                 Idempotency key cực đại   Key 128 ký tự không gây
                                                    lỗi DB.

  TEST-06                 Timezone                  Tạo/sửa event và
                                                    booking sát giờ bắt đầu
                                                    theo giờ Việt Nam.

  TEST-07                 Payment QR                Không tạo QR cho
                                                    payment không còn
                                                    PENDING; amount QR phải
                                                    khớp payment.

  TEST-08                 Webhook security          Signature sai, replay,
                                                    transaction trùng,
                                                    amount sai, account
                                                    sai.

  TEST-09                 Auth/validation           Email sai, tên rỗng sau
                                                    trim, đăng ký trùng
                                                    đồng thời, token hết
                                                    hạn.

  TEST-10                 Demo parity               Free booking, expiry,
                                                    cancel, webhook và
                                                    idempotency nhất quán.

  TEST-11                 Ownership/authorization   User không truy cập
                                                    booking/payment của
                                                    user khác.

  TEST-12                 Booking approval          Chỉ admin duyệt; chỉ
                                                    duyệt payment SUCCESS.
  -------------------------------------------------------------------------

## 5.2. Hạn chế của test hiện tại

-   Test database dùng SQLite tạm thời; chưa kiểm tra đầy đủ
    locking/deadlock thực tế trên MySQL.
-   SQLite có write lock riêng trong code, nên kết quả concurrency có
    thể khác MySQL.
-   Cần kiểm tra việc reset dữ liệu giữa từng test để tránh phụ thuộc
    thứ tự.
-   Frontend chưa thấy test framework/script tương ứng trong
    `package.json`.
-   Chưa thấy CI workflow tự động chạy test/build khi push hoặc mở PR.
-   Chưa có E2E test cho luồng đăng ký → đăng nhập → đặt vé → thanh toán
    → admin duyệt vé.

------------------------------------------------------------------------

# 6. Danh sách ưu tiên fix

## Đợt 1 --- Chặn lỗi thanh toán và booking

-   [ ] QA-01: Thiết kế lại xác thực webhook.
-   [ ] QA-02: Truyền đúng cấu hình VietQR vào Docker; chặn tài khoản
    mẫu ở production.
-   [ ] QA-03: Bổ sung giao diện/API admin duyệt booking.
-   [ ] QA-04: Sửa timezone cho tạo/sửa sự kiện.
-   [ ] QA-05: Chuẩn hóa thứ tự khóa và xử lý deadlock.
-   [ ] QA-06: Sửa fallback Demo khi thao tác live bị lỗi.
-   [ ] QA-07: Bảo vệ pending limit khi nhiều event được đặt đồng thời.
-   [ ] QA-08: Sửa race condition idempotency.
-   [ ] QA-09: Sửa giới hạn độ dài reference.
-   [ ] QA-10: Chuẩn hóa tiền VND và số tiền VietQR.
-   [ ] QA-11: Xử lý booking hết hạn trước khi tính pending limit.
-   [ ] QA-12: Chỉ cấp QR cho payment hợp lệ.

## Đợt 2 --- Đồng bộ frontend/backend

-   [ ] QA-16: Hoàn thiện validation đầu vào.
-   [ ] QA-17: Sửa badge đếm booking EXPIRED.
-   [ ] QA-18: Đồng bộ trạng thái "đã chuyển khoản" với backend nếu giữ
    tính năng.
-   [ ] QA-19: Xác thực session khi khởi động app.
-   [ ] QA-20: Sửa BookingModal khi hết vé.
-   [ ] QA-21: Đồng bộ hoặc phân định rõ Demo và backend.
-   [ ] QA-22: Tách Demo login khỏi login thật.
-   [ ] QA-23: Ẩn/xóa QR khi payment không còn PENDING.

## Đợt 3 --- Database và vận hành

-   [ ] QA-13: Xử lý unique constraint khi đăng ký/tạo coupon đồng thời.
-   [ ] QA-14: Hoàn thiện quản lý payment anomaly.
-   [ ] QA-15: Tối ưu N+1 và pagination.
-   [ ] OPS-01: Tạo database user riêng.
-   [ ] OPS-02: Xử lý an toàn DATABASE_URL.
-   [ ] OPS-03: Tắt seed demo mặc định trong production.
-   [ ] OPS-04: Truyền đầy đủ cấu hình runtime.
-   [ ] OPS-05: Thêm Alembic migration.
-   [ ] OPS-06: Thêm readiness check.
-   [ ] OPS-07: Hạn chế expose API port.
-   [ ] OPS-08: Hoàn thiện HTTPS/security headers.
-   [ ] OPS-09: Thêm rate limiting.
-   [ ] OPS-10: Validate config.

## Đợt 4 --- QA automation

-   [ ] TEST-01 đến TEST-12: Bổ sung test backend.
-   [ ] Thiết lập test trên MySQL.
-   [ ] Reset DB test độc lập cho từng test case.
-   [ ] Thêm frontend unit/integration test.
-   [ ] Thêm E2E test cho luồng mua vé.
-   [ ] Thiết lập CI chạy lint, test và build tự động.

------------------------------------------------------------------------

# 7. Kết luận QA

Các nhóm rủi ro lớn nhất của dự án hiện tại:

1.  **Payment security:** webhook chưa đủ an toàn để nhận thanh toán
    thật.
2.  **Payment configuration:** Docker có thể dùng sai cấu hình VietQR.
3.  **Booking lifecycle:** thiếu giao diện admin duyệt booking sau khi
    payment SUCCESS.
4.  **Time correctness:** timezone có thể làm lệch thời điểm event.
5.  **Concurrency:** thứ tự khóa và race condition cần được kiểm chứng
    trên MySQL.
6.  **Frontend consistency:** fallback Demo có thể làm trạng thái
    client/server lệch nhau.
7.  **Production readiness:** migration, readiness, DB user, rate limit
    và CI còn cần hoàn thiện.

**Khuyến nghị:** Chưa triển khai thanh toán production cho đến khi hoàn
thành các mục P0 và các luồng P1 liên quan trực tiếp đến
booking/payment. Sau mỗi nhóm sửa, cần chạy lại test liên quan và
regression test các luồng đã hoạt động.

------------------------------------------------------------------------

## 8. Quy trình làm việc QA cho các lần sửa tiếp theo

Khi có commit hoặc phiên bản mới, rà soát theo quy trình:

1.  Xác định commit/branch được cập nhật.
2.  Đối chiếu từng QA ID với code mới.
3.  Phân loại trạng thái:
    -   `FIXED`: đã sửa đúng và có bằng chứng.
    -   `PARTIALLY FIXED`: đã sửa một phần.
    -   `NOT FIXED`: lỗi vẫn tồn tại.
    -   `REGRESSION`: phát sinh lỗi mới do thay đổi.
    -   `NEEDS TEST`: code có vẻ đã sửa nhưng chưa đủ bằng chứng
        runtime.
4.  Chạy hoặc yêu cầu chạy test tương ứng.
5.  Kiểm tra regression ở các module liên quan.
6.  Cập nhật checklist và chỉ đóng issue khi có bằng chứng.

**Nguyên tắc:** Không đánh dấu lỗi là FIXED chỉ vì code đã thay đổi; cần
kiểm tra điều kiện biên và test chứng minh hành vi đúng.
