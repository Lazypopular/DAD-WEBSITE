import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  FileCheck2,
  FileSignature,
  FolderLock,
  GitBranchPlus,
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";

const PLATFORM_CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: "Identity & Digital ID (ThaID / OTP)",
    desc: "ลงทะเบียนประชาชนและนิติบุคคล ยืนยันตัวตนผ่านแอปพลิเคชัน ThaID และระบบ OTP พร้อมเข้ารหัสข้อมูลส่วนบุคคล AES-256-GCM ตาม PDPA",
  },
  {
    icon: SlidersHorizontal,
    title: "Dynamic Form Builder & Multi-Step Wizard",
    desc: "สร้างและปรับแต่งแบบฟอร์มบริการภาครัฐได้เอง พร้อมระบบคำนวณพื้นที่อาคารและค่าธรรมเนียมเบื้องต้นตามกฎกระทรวงอัตโนมัติ",
  },
  {
    icon: FolderLock,
    title: "Secure e-Document & Malware Scan",
    desc: "อัปโหลดโฉนดที่ดิน เอกสารรับรองวิศวกร/สถาปนิก และแบบแปลน PDF, DWG/CAD พร้อมตรวจ Magic Bytes และสแกนไวรัสก่อนจัดเก็บ",
  },
  {
    icon: GitBranchPlus,
    title: "Municipal Workflow Engine & Markup",
    desc: "ส่งต่อแฟ้มคำขอตามลำดับสายงานกองช่าง อปท. พร้อมเครื่องมือตรวจแบบแปลน บันทึกข้อสั่งการ และตีกลับแก้ไขระบุจุดชัดเจน",
  },
  {
    icon: FileSignature,
    title: "e-Signature & ใบอนุญาต อ.1 อัตโนมัติ",
    desc: "ออกใบอนุญาตก่อสร้างตามแบบฟอร์มกฎหมาย (ใบ อ.1) เป็นไฟล์ PDF ลงลายมือชื่อดิจิทัลของผู้มีอำนาจอนุมัติพร้อมฝัง QR Code",
  },
  {
    icon: LayoutDashboard,
    title: "Tracking, Notification & Executive War Room",
    desc: "ติดตามสถานะเรียลไทม์ แจ้งเตือนผ่าน Web / Email / SMS / LINE OA พร้อมแดชบอร์ดสถิติผู้บริหารและ Audit Log ไม่น้อยกว่า 90 วัน",
  },
];

const WORKFLOW_STEPS = [
  { order: 1, role: "นายช่างผู้ตรวจแบบ", detail: "ตรวจเอกสารสิทธิ์และแบบแปลน (SLA 72 ชม.)" },
  { order: 2, role: "หัวหน้าฝ่ายควบคุมอาคาร", detail: "ตรวจร่วมความถูกต้องตามกฎหมาย (SLA 48 ชม.)" },
  { order: 3, role: "ผู้อำนวยการกองช่าง", detail: "พิจารณาเห็นชอบทางวิศวกรรม (SLA 24 ชม.)" },
  { order: 4, role: "ปลัด อปท.", detail: "กลั่นกรองสำนวนคำขอก่อนเสนอผู้บริหาร (SLA 24 ชม.)" },
  { order: 5, role: "นายก อปท.", detail: "อนุมัติและลงนามดิจิทัลออกใบอนุญาต อ.1" },
];

export default async function HomePage() {
  const session = await getCurrentSession();

  return (
    <div>
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-gov-navy via-slate-900 to-gov-teal text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-gov-gold/40 bg-gov-gold/15 px-3.5 py-1 text-xs font-medium text-amber-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-gov-gold" />
                ตาม พ.ร.บ. การปฏิบัติราชการทางอิเล็กทรอนิกส์ พ.ศ. 2565 &amp; พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522
              </div>
              <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                ระบบยื่นแบบและขออนุญาตก่อสร้างออนไลน์
                <span className="mt-1 block text-gov-gold">(e-Filing Building Permit System)</span>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
                ยกระดับการให้บริการประชาชนขององค์กรปกครองส่วนท้องถิ่นแบบครบวงจร (End-to-End e-Service)
                ยื่นคำขอ แนบแบบแปลน ติดตามสถานะทุกขั้นตอน และรับใบอนุญาตดิจิทัล (ใบ อ.1) พร้อมระบบตรวจสอบ QR
                Code ป้องกันการปลอมแปลง
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href={session ? getDefaultPortalPath(session.role) : "/login"}
                  className="inline-flex items-center gap-2 rounded-lg bg-gov-gold px-6 py-3.5 text-sm font-bold text-gov-navy shadow-lg transition hover:bg-amber-400"
                >
                  {session ? "เข้าสู่แดชบอร์ดของคุณ" : "ยื่นคำขอออนไลน์ / เข้าสู่ระบบประชาชน"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login?tab=staff"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <FileCheck2 className="h-4 w-4 text-amber-300" />
                  สำหรับเจ้าหน้าที่และผู้บริหาร อปท.
                </Link>
              </div>
            </div>

            {/* Summary Highlight Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/15 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      End-to-End Municipal Workflow
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-white">
                      เส้นทางพิจารณาอนุมัติใบอนุญาต อ.1
                    </h2>
                  </div>
                  <QrCode className="h-8 w-8 text-gov-gold" />
                </div>
                <ol className="mt-4 space-y-3">
                  {WORKFLOW_STEPS.map((step) => (
                    <li
                      key={step.order}
                      className="flex items-start gap-3 rounded-xl bg-slate-900/50 p-3 text-sm"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gov-gold text-xs font-bold text-gov-navy">
                        {step.order}
                      </span>
                      <div>
                        <p className="font-semibold text-white">{step.role}</p>
                        <p className="text-xs text-slate-300">{step.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                  <BellRing className="h-4 w-4 shrink-0 text-emerald-300" />
                  แจ้งเตือนอัตโนมัติผ่าน Web, Email, SMS และ LINE OA ทุกครั้งที่สถานะเปลี่ยน
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-gov-teal">
            Government Digital Service Platform
          </p>
          <h2 className="mt-1 text-2xl font-bold text-gov-navy sm:text-3xl">
            ความสามารถหลักของแพลตฟอร์มตามมาตรฐาน TOR ภาครัฐ
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            ออกแบบด้วยโครงสร้าง Modular Clean Architecture รองรับ Responsive Design บนทุกอุปกรณ์
            และเปิดเชื่อมโยงข้อมูลผ่านมาตรฐาน Open API (RESTful)
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-gov-teal/40 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gov-navy/5 text-gov-navy">
                  <Icon className="h-6 w-6 text-gov-teal" />
                </div>
                <h3 className="mt-4 text-base font-bold text-gov-navy">{cap.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
