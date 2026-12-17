import { BadRequestException } from '@nestjs/common';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Kiểm tra dung lượng, MIME type và Magic Bytes (chữ ký nhị phân file)
 * để ngăn chặn kẻ tấn công đổi đuôi file .php / .exe / .svg script thành .png/.jpg
 */
export function validateSafeImageUpload(file: Express.Multer.File) {
  if (!file) {
    throw new BadRequestException('Vui lòng chọn tệp hình ảnh.');
  }

  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    throw new BadRequestException('Dung lượng ảnh phải lớn hơn 0 và không vượt quá 5MB.');
  }

  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    throw new BadRequestException('Chỉ chấp nhận định dạng ảnh JPEG, PNG hoặc WEBP.');
  }

  const buf = file.buffer;
  if (!buf || buf.length < 12) {
    throw new BadRequestException('Tệp hình ảnh bị lỗi hoặc không hợp lệ.');
  }

  // JPEG: FF D8 FF
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  // WEBP: "RIFF" .... "WEBP"
  const isWebp =
    buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';

  if (!isJpeg && !isPng && !isWebp) {
    throw new BadRequestException('Nội dung nhị phân của tệp không khớp với định dạng ảnh hợp lệ.');
  }

  return true;
}
