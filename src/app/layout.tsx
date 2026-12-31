import type { Metadata } from "next";
import Link from "next/link";
import { Sarabun } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/layout/TopNav";

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sarabun",
  display: "swap",
});

export const metadata: Metadata = {
  title: "แพลตฟอร์มบริการดิจิทัลภาครัฐ | ระบบยื่นแบบและขออนุญาตก่อสร้างออนไลน์ (ใบ อ.1)",
  description:
    "ระบบบริการอิเล็กทรอนิกส์ (e-Service) องค์กรปกครองส่วนท้องถิ่น ตาม พ.ร.บ. การปฏิบัติราชการทางอิเล็กทรอนิกส์ พ.ศ. 2565 และ พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={sarabun.variable}>
      <body className="flex min-h-screen flex-col font-sans">
        <TopNav />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-gov-navy py-6 text-xs text-slate-300">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6 lg:px-8">
            <div>
              <p className="font-semibold text-white">
                {process.env.NEXT_PUBLIC_ORG_NAME ?? "องค์กรปกครองส่วนท้องถิ่น — แพลตฟอร์มบริการดิจิทัลภาครัฐ"}
              </p>
              <p className="mt-0.5 text-slate-400">
                มาตรฐานความมั่นคงปลอดภัย สกมช. (TLS 1.3 / HSTS) • คุ้มครองข้อมูลส่วนบุคคล PDPA (AES-256-GCM)
                • บันทึก Audit Log ตาม พ.ร.บ. คอมพิวเตอร์ฯ
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-slate-300">
              <Link
                href="/api-docs"
                prefetch={false}
                className="font-semibold text-amber-300 hover:underline"
              >
                OpenAPI 3.1 Docs
              </Link>
              <span>•</span>
              <Link href="/verify" prefetch={false} className="hover:text-white hover:underline">
                ตรวจสอบใบอนุญาต QR
              </Link>
              <span>•</span>
              <span>Responsive e-Service</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
