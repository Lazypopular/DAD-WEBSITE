# Government Digital Service Platform & e-Filing Building Permit System

## มาตรฐานโครงการและกรอบการพัฒนาระบบบริการดิจิทัลภาครัฐ (อปท.)

เอกสารชุดนี้กำหนดโครงสร้าง สถาปัตยกรรม มาตรฐานความมั่นคงปลอดภัย และระเบียบวิธีการพัฒนาสำหรับ **แพลตฟอร์มบริการดิจิทัลภาครัฐ (Government Digital Service Platform)** โดยมีบริการหลักตามขอบเขตงาน (TOR) คือ **ระบบยื่นแบบและขออนุญาตก่อสร้างออนไลน์ (e-Filing Building Permit System — ใบ อ.1)** สำหรับองค์กรปกครองส่วนท้องถิ่น (อปท.)

การออกแบบทั้งหมดยึดตามมาตรฐานระดับ Enterprise และข้อกำหนดทางกฎหมายภาครัฐ:

- **พ.ร.บ. การปฏิบัติราชการทางอิเล็กทรอนิกส์ พ.ศ. 2565**
- **พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522** (และกฎกระทรวงเรื่องอัตราค่าธรรมเนียม/พื้นที่อาคาร)
- **มาตรฐานความมั่นคงปลอดภัยไซเบอร์ สกมช. (NCSA)** และ **OWASP Top 10** (พร้อมรับการตรวจ VA / Penetration Testing)
- **พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)** (Data Encryption at Rest & Consent Management)
- **พ.ร.บ. ว่าด้วยการกระทำความผิดเกี่ยวกับคอมพิวเตอร์** (จัดเก็บ Audit Logs & Traffic Logs ไม่น้อยกว่า 90 วัน)

---

## ภาพรวมความสามารถของแพลตฟอร์ม (Platform Capabilities)

| โมดูลหลัก (Module)                      | ขอบเขตหน้าที่การทำงานของระบบ                                                                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Public & Citizen Portal**        | ลงทะเบียนประชาชน/นิติบุคคล, ยืนยันตัวตนผ่าน **ThaID / ทางรัฐ** และ **OTP**, จัดการโปรไฟล์และความยินยอม (PDPA)                                                                      |
| **2. Form Builder & e-Form**          | เครื่องมือสร้าง/แก้ไขแบบฟอร์มแบบ Dynamic JSON Schema พร้อม **Multi-Step Wizard** สำหรับคำขออนุญาตก่อสร้าง/ดัดแปลง/รื้อถอน/เคลื่อนย้ายอาคาร และระบบคำนวณพื้นที่/ค่าธรรมเนียมอัตโนมัติ             |
| **3. Secure e-Document**              | อัปโหลดเอกสารสิทธิ์ (โฉนด/น.ส.4), ใบรับรองวิศวกร/สถาปนิก และไฟล์แบบแปลน (`PDF`, `DWG`/`DXF`) พร้อมตรวจขนาดไฟล์, Magic Bytes, สแกนไวรัส (ClamAV) และจัดเก็บใน Private Object Storage |
| **4. Workflow Engine**                | กำหนดเส้นทางเดินเอกสารตามโครงสร้าง อปท. (เช่น `นายช่างผู้ตรวจแบบ` -> `หัวหน้าฝ่าย` -> `ผอ.กองช่าง` -> `ปลัด` -> `ผู้บริหารท้องถิ่นอนุมัติ`) พร้อมแจ้งเตือนงานค้าง (Pending Tasks & SLA)         |
| **5. Digital Review & Markup**        | เครื่องมือตรวจพิจารณาแบบแปลนออนไลน์ ปักหมุดข้อคิดเห็น/จุดแก้ไขบนเอกสาร PDF สั่งแก้ไขหรือส่งคืนคำขอพร้อมระบุเหตุผลชัดเจน                                                                      |
| **6. e-Approval & License (ใบ อ.1)**  | ออกเอกสารใบอนุญาต (เช่น ใบ อ.1) เป็น PDF อัตโนมัติ ลงลายมือชื่อดิจิทัล (**e-Signature**) ของผู้มีอำนาจลงนาม และฝัง **QR Code** ป้องกันการปลอมแปลง                                        |
| **7. Public Verification Portal**     | หน้าเว็บสาธารณะสำหรับสแกน QR Code บนใบอนุญาต เพื่อตรวจสอบความถูกต้องและสถานะใบอนุญาตจากฐานข้อมูลหลักแบบเรียลไทม์                                                                     |
| **8. Tracking & Notification**        | ติดตามสถานะคำร้องแบบเรียลไทม์พร้อม Timeline ประวัติขั้นตอน และแจ้งเตือนอัตโนมัติผ่าน **Web / Email / SMS / LINE Official Account**                                                    |
| **9. Executive Dashboard / War Room** | แดชบอร์ดรายงานสถิติคำขอ เวลาเฉลี่ยในการพิจารณา (SLA) และภาพรวมการให้บริการสำหรับผู้บริหาร                                                                                          |
| **10. RBAC & Immutable Audit Log**    | กำหนดสิทธิ์ตามบทบาท ฝ่าย/กอง และตำแหน่งอย่างเข้มงวด พร้อมบันทึกประวัติการใช้งาน (User, IP, Timestamp, CRUD Diff) ครบทุกขั้นตอน                                                         |

---

## สารบัญเอกสารมาตรฐานโครงการ (Documentation Index)

1. **[ARCHITECTURE.md](./ARCHITECTURE.md) — สถาปัตยกรรมซอฟต์แวร์และสัญญาความมั่นคงปลอดภัย**
   - กฎเหล็ก `"Never Trust the Client"` สำหรับระบบภาครัฐและการป้องกันช่องโหว่ OWASP Top 10
   - สถาปัตยกรรม Provider Adapter (สลับโหมด `Mock` ในช่วงพัฒนา กับ `Production` สำหรับ ThaID, SMS OTP, LINE OA, ClamAV, Digital Signature)
   - โครงสร้างโฟลเดอร์โปรเจกต์ Next.js (App Router) + Modular Clean Architecture
   - มาตรฐานการจัดเก็บข้อมูล (PostgreSQL + Prisma), การเข้ารหัสข้อมูลอ่อนไหว (AES-256-GCM + Blind Index) และ Audit Log 90 วัน
   - ข้อตกลงการสื่อสารผ่าน RESTful Open API (`/api/v1/*`)

2. **[TOOLCHAIN.md](./TOOLCHAIN.md) — ชุดเครื่องมือพัฒนาและการตั้งค่าสภาพแวดล้อม**
   - รายละเอียดเครื่องมือหลัก (Node.js LTS, pnpm, Next.js, TypeScript, Prisma, Zod, Tailwind CSS, Docker, ESLint/Prettier, Vitest/Playwright)
   - ตัวอย่างไฟล์ Configuration มาตรฐาน (`package.json`, `tsconfig.json`, `docker-compose.yml`, `.env.example`)
   - ขั้นตอนการติดตั้งและเริ่มต้นรันระบบครั้งแรก (Quickstart Workflow)

3. **[CONTRIBUTING.md](./CONTRIBUTING.md) — ระเบียบการทำงานร่วมกันและมาตรฐานคุณภาพโค้ด**
   - กลยุทธ์การแบ่งสายงาน Git Branch (`main`, `develop`, `feat/*`, `fix/*`, `sec/*`)
   - มาตรฐานการเขียน Commit Message (Conventional Commits)
   - กฎการเขียนโค้ด TypeScript แบบ Strict, การจัดการ Transaction และ Security Hygiene
   - Pull Request Checklist ก่อนนำโค้ดเข้าสู่ระบบ (รวมรายการตรวจ PDPA, RBAC และ Pentest Readiness)

4. **[CI_CD.md](./CI_CD.md) — ระบบตรวจสอบคุณภาพและความปลอดภัยอัตโนมัติ (Automated Quality Gate)**
   - ลำดับขั้นตอนตรวจสอบบน GitHub Actions (Format -> Lint -> Typecheck -> Prisma Schema -> Test -> Security Audit -> Build)
   - Template ไฟล์ `.github/workflows/ci.yml` ที่พร้อมใช้งานได้ทันที
   - แนวทางการทำ Automated Deployment แยกสภาพแวดล้อม Staging (UAT) และ Production พร้อม SLA Monitoring

5. **[ROADMAP.md](./ROADMAP.md) — แผนการพัฒนาระบบ โครงสร้างฐานข้อมูลหลัก และการส่งมอบตามงวดงาน TOR**
   - โครงสร้างตารางฐานข้อมูลหลัก (Core Database Entities: Users/RBAC, Form Builder, Workflow Engine, Building Permit Applications, Documents/Markups, Permits/Signatures, Audit Logs)
   - แผนการแบ่งเฟสพัฒนา (Phase 1–5) ให้สอดคล้องกับ MVP Scope และงวดการส่งมอบงาน TOR (งวดที่ 1–3)
   - ข้อตกลงระดับการให้บริการ (SLA) และการเตรียมความพร้อมก่อนตรวจรับงาน

---

## ชุดเอกสารส่งมอบงานตามข้อกำหนด TOR ข้อ 4 (Project Deliverables)

- **[คู่มือการใช้งานสำหรับประชาชนและนิติบุคคล](./docs/USER_MANUAL_CITIZEN.md)**
- **[คู่มือการปฏิบัติงานสำหรับเจ้าหน้าที่และผู้บริหาร อปท.](./docs/USER_MANUAL_OFFICER.md)**
- **[คู่มือสำหรับผู้ดูแลระบบและคู่มือเทคนิคการติดตั้งใช้งานจริง](./docs/ADMIN_AND_TECHNICAL_MANUAL.md)**
- **[รายงานมาตรการความมั่นคงปลอดภัยและการเตรียมความพร้อมรับการตรวจ VA / Pentest (OWASP Top 10)](./docs/SECURITY_AND_PENTEST_READINESS.md)**
- **เอกสารจำเพาะ OpenAPI 3.1.0:** เปิดดูผ่านหน้าเว็บที่ `/api-docs` หรือดาวน์โหลด JSON ที่ `/api/v1/openapi.json`
