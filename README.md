# HỒNG HẢI MEDIA 

Nền tảng thương mại điện tử và dịch vụ kỹ thuật số chuyên nghiệp với kiến trúc **Next.js + NestJS + PostgreSQL + Prisma + Redis + Docker + Nginx**.

## Các thành phần bảo mật & tài chính cốt lõi
- Xác thực phiên (`HttpOnly`, `Secure`, `SameSite`) kết hợp hash mật khẩu **Argon2id**, giới hạn đăng nhập sai và ghi nhận `LoginLog`.
- Phân quyền **RBAC** kiểm tra quyền trực tiếp ở tầng Guard/API.
- Ví nội bộ & sổ cái bất biến (`WalletAccount` + `WalletLedger` + `Transaction`) sử dụng **Serializable Transaction**, **Optimistic Locking** và **Idempotency Key**.
- Webhook thanh toán xác thực chữ ký **HMAC-SHA256** bằng `timingSafeEqual` và chống xử lý trùng sự kiện.
- Kiểm tra tệp tải lên theo dung lượng, MIME type và chữ ký nhị phân (Magic Bytes).

## Các bước chạy thử nghiệm
1. Sao chép tệp cấu hình môi trường:
   ```bash
   cp .env.example .env
