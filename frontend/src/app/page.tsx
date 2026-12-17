import React from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import {
  ArrowRight,
  ShieldCheck,
  Zap,
  Award,
  Headphones,
  CheckCircle2,
} from 'lucide-react';

interface BannerItem {
  id: string;
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
  position: string;
}

interface ProductItem {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  price: number;
  salePrice?: number | null;
  stockQuantity: number;
  processingTime?: string | null;
  images: { url: string; altText?: string | null }[];
}

async function getHomeData() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
  try {
    const res = await fetch(`${apiUrl}/cms/home`, {
      next: { revalidate: 30 }, // Cập nhật dữ liệu từ Admin CMS mỗi 30 giây
    });
    if (!res.ok) throw new Error('Failed to load home data');
    return await res.json();
  } catch {
    return {
      settings: { siteName: 'HỒNG HẢI MEDIA', systemAnnouncement: null },
      heroBanners: [] as BannerItem[],
      promoBanners: [] as BannerItem[],
      featuredProducts: [] as ProductItem[],
      newProducts: [] as ProductItem[],
      bestSellerProducts: [] as ProductItem[],
    };
  }
}

function formatCurrency(val: number) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

export default async function HomePage() {
  const data = await getHomeData();
  const heroBanner: BannerItem | undefined = data.heroBanners?.[0];
  const promoBanner: BannerItem | undefined = data.promoBanners?.[0];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar siteName={data.settings?.siteName || 'HỒNG HẢI MEDIA'} />

      {/* Thông báo hệ thống từ Admin */}
      {data.settings?.systemAnnouncement && (
        <div className="bg-gradient-to-r from-blue-700 via-cyan-600 to-purple-700 text-white text-xs sm:text-sm py-2 px-4 text-center font-medium">
          {data.settings.systemAnnouncement}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
        {/* Banner quảng cáo lớn (Ảnh do Admin quản lý trong DB) */}
        <section className="relative rounded-3xl overflow-hidden glass-panel min-h-[320px] sm:min-h-[420px] flex items-center">
          {heroBanner?.imageUrl && (
            <img
              src={heroBanner.imageUrl}
              alt={heroBanner.title}
              className="absolute inset-0 w-full h-full object-cover opacity-45"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/75 to-transparent" />

          <div className="relative z-10 p-6 sm:p-12 max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
              <Zap className="h-3.5 w-3.5" /> Nền tảng dịch vụ & sản phẩm số chuẩn doanh nghiệp
            </span>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-white">
              {heroBanner?.title || 'HỒNG HẢI MEDIA — Giải Pháp Số Toàn Diện & Bảo Mật'}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {heroBanner?.subtitle ||
                'Cung cấp tài khoản bản quyền, dịch vụ media, thiết kế chuyên nghiệp và hệ thống ví số dư minh bạch, xử lý tự động.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={heroBanner?.linkUrl || '/products'}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white brand-gradient shadow-lg shadow-cyan-500/25 hover:opacity-95 transition"
              >
                <span>Khám phá ngay</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/wallet"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold border border-slate-600 hover:border-cyan-400 text-white transition"
              >
                <span>Nạp tiền ví ngay</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Cam kết dịch vụ */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: ShieldCheck, title: 'Bảo mật đa lớp', desc: 'Ví Ledger & xác thực 2FA' },
            { icon: Zap, title: 'Xử lý nhanh chóng', desc: 'Cập nhật trạng thái minh bạch' },
            { icon: Award, title: 'Chính sách bảo hành', desc: 'Hỗ trợ đổi/hoàn rõ ràng' },
            { icon: Headphones, title: 'Hỗ trợ Ticket 24/7', desc: 'Đội ngũ phản hồi trực tiếp' },
          ].map((item) => (
            <div key={item.title} className="glass-panel rounded-2xl p-4 flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm">{item.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Sản phẩm nổi bật */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl sm:text-2xl font-extrabold">Sản phẩm & Dịch vụ nổi bật</h2>
            <Link href="/products?featured=true" className="text-sm text-cyan-400 hover:underline flex items-center gap-1">
              <span>Xem tất cả</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {data.featuredProducts?.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {data.featuredProducts.map((product: ProductItem) => {
                const effectivePrice = product.salePrice ?? product.price;
                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    className="glass-panel rounded-2xl overflow-hidden flex flex-col hover:border-cyan-400/50 transition group"
                  >
                    <div className="h-40 bg-slate-900/70 overflow-hidden relative">
                      {product.images?.[0]?.url && (
                        <img
                          src={product.images[0].url}
                          alt={product.images[0].altText || product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base line-clamp-1">{product.name}</h3>
                        <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                          {product.shortDescription || 'Dịch vụ số chính hãng từ Hồng Hải Media.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/70">
                        <div>
                          <span className="text-sm sm:text-base font-extrabold text-cyan-400">
                            {formatCurrency(Number(effectivePrice))}
                          </span>
                          {product.salePrice && (
                            <span className="text-xs text-slate-500 line-through ml-2">
                              {formatCurrency(Number(product.price))}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          Còn {product.stockQuantity}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
              Chưa có sản phẩm nổi bật nào được xuất bản trong hệ thống.
            </div>
          )}
        </section>

        {/* Banner khuyến mãi */}
        {promoBanner && (
          <section className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border-cyan-400/25">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                Ưu đãi đặc quyền
              </span>
              <h3 className="text-lg sm:text-2xl font-extrabold">{promoBanner.title}</h3>
              {promoBanner.subtitle && (
                <p className="text-sm text-slate-400">{promoBanner.subtitle}</p>
              )}
            </div>
            <Link
              href={promoBanner.linkUrl || '/products'}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-white brand-gradient shrink-0"
            >
              Nhận ưu đãi ngay
            </Link>
          </section>
        )}

        {/* Hướng dẫn sử dụng nhanh */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-lg sm:text-xl font-extrabold">Quy trình sử dụng dịch vụ tại HỒNG HẢI MEDIA</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            {[
              { step: '01', title: 'Đăng ký & Bảo mật tài khoản', desc: 'Tạo tài khoản, xác thực thông tin và bật 2FA để bảo vệ tài sản số.' },
              { step: '02', title: 'Nạp ví qua VietQR / Chuyển khoản', desc: 'Số dư được ghi nhận vào sổ cái (Ledger) tự động sau khi xác thực webhook.' },
              { step: '03', title: 'Đặt hàng & Theo dõi tiến độ', desc: 'Nhận thông báo thời gian thực, tra cứu trạng thái đơn hàng và bảo hành.' },
            ].map((s) => (
              <div key={s.step} className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-extrabold">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Bước {s.step}</span>
                </div>
                <h3 className="font-bold">{s.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer đầy đủ */}
      <footer className="border-t border-slate-800/80 bg-slate-950/60 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-2">
            <h3 className="font-extrabold text-base brand-text-gradient">HỒNG HẢI MEDIA</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Nền tảng thương mại điện tử và dịch vụ kỹ thuật số chuyên nghiệp, minh bạch và bảo mật cao.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-200">Tài khoản & Ví</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li><Link href="/profile" className="hover:text-cyan-400">Hồ sơ cá nhân</Link></li>
              <li><Link href="/wallet" className="hover:text-cyan-400">Ví & Lịch sử giao dịch</Link></li>
              <li><Link href="/orders" className="hover:text-cyan-400">Lịch sử đơn hàng</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-200">Chính sách & Pháp lý</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li><Link href="/legal/terms" className="hover:text-cyan-400">Điều khoản dịch vụ</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-cyan-400">Chính sách bảo mật</Link></li>
              <li><Link href="/legal/refund-warranty" className="hover:text-cyan-400">Chính sách hoàn tiền & bảo hành</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-200">Hỗ trợ khách hàng</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li><Link href="/support" className="hover:text-cyan-400">Gửi Ticket hỗ trợ</Link></li>
              <li><Link href="/legal/contact" className="hover:text-cyan-400">Thông tin liên hệ</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800/60 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} HỒNG HẢI MEDIA. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
