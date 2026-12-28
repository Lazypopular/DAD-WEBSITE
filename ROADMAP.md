# Implementation Roadmap, Database Blueprint & TOR Alignment

## แผนการพัฒนาระบบ โครงสร้างฐานข้อมูลหลัก และความสอดคล้องตามงวดงาน TOR

เอกสารนี้เชื่อมโยงความต้องการจาก **สไลด์ความสามารถหลักของแพลตฟอร์ม (Government Digital Service Platform)** เข้ากับ **ร่างขอบเขตของงาน (TOR) ระบบยื่นแบบและขออนุญาตก่อสร้างออนไลน์ (ใบ อ.1)** เพื่อใช้เป็นพิมพ์เขียวในการลงมือเขียนโค้ดอย่างเป็นลำดับขั้นตอน

---

## 1. พิมพ์เขียวโครงสร้างฐานข้อมูลหลัก (Core PostgreSQL Schema Blueprint)

ออกแบบให้เป็น **Platform-First** (รองรับ Form Builder และ Dynamic Workflow สำหรับบริการอื่นๆ ของ อปท. ในอนาคต) โดยมีโมดูลขออนุญาตก่อสร้างเชื่อมโยงอย่างสมบูรณ์:

```text
┌─────────────────────────┐       ┌──────────────────────────┐
│      User & RBAC        │       │   FormTemplateVersion    │
│ - id, email, phoneEnc   │       │ - serviceCode ("A1",...) │
│ - citizenIdEnc / Hash   │       │ - version, jsonSchema    │
│ - accountType (CITIZEN, │       │ - feeFormulaConfig       │
│   JURISTIC, OFFICER)    │       └────────────┬─────────────┘
│ - role, department,     │                    │
│   position, canSign     │                    ▼
└────────────┬────────────┘       ┌──────────────────────────┐
             │                    │    ServiceApplication    │
             ├───────────────────►│ - applicationNumber      │
             │                    │ - applicantId            │
             │                    │ - formVersionId          │
             │                    │ - formData (JSONB)       │
             │                    │ - buildingDetails (1:1)  │
             │                    │ - calculatedFee          │
             │                    │ - currentStepId, status  │
             │                    └─────┬──────────┬─────────┘
             │                          │          │
             ▼                          ▼          ▼
┌─────────────────────────┐  ┌──────────────────┐ ┌──────────────────────────┐
│   WorkflowDefinition    │  │ Document & Markup│ │   IssuedPermit (ใบ อ.1)   │
│ - steps[] (ลำดับกองช่าง: │  │ - storageKey     │ │ - permitNumber           │
│   นายช่าง -> หัวหน้าฝ่าย │  │ - mimeType, hash │ │ - pdfStorageKey          │
│   -> ผอ.กองช่าง -> ปลัด │  │ - virusScanState │ │ - documentSha256         │
│   -> ผู้บริหารอนุมัติ)    │  │ - markups[] (จุด │ │ - digitalSignature       │
│ - slaHoursPerStep       │  │   สั่งแก้บน PDF)  │ │ - verificationToken (QR) │
└─────────────────────────┘  └──────────────────┘ └──────────────────────────┘
                                        │
                                        ▼
             ┌──────────────────────────────────────────────────┐
             │      AuditLog & NotificationLog (90+ Days)       │
             │ - actorId, ipAddress, userAgent, action, diff    │
             │ - channel (WEB, EMAIL, SMS, LINE), deliveryState │
             └──────────────────────────────────────────────────┘
```

### รายละเอียดกลุ่มตารางสำคัญ:

1. **Identity & Strict RBAC (`User`, `Role`, `Department`, `ConsentLog`):**
   - แยกผู้ใช้ฝั่งประชาชน/นิติบุคคล (`CITIZEN`, `JURISTIC`) กับเจ้าหน้าที่รัฐ (`OFFICER`, `ADMIN`)
   - รองรับโครงสร้างตำแหน่งจริงของ อปท.: `นายช่างผู้ตรวจแบบ`, `หัวหน้าฝ่ายควบคุมอาคาร`, `ผู้อำนวยการกองช่าง`, `ปลัดองค์กรปกครองส่วนท้องถิ่น`, `นายกองค์กรปกครองส่วนท้องถิ่น (ผู้มีอำนาจลงนาม)` และ `ผู้ดูแลระบบ`
2. **Dynamic Form Builder (`ServiceDefinition`, `FormTemplateVersion`):**
   - เก็บนิยามฟอร์มเป็น JSON Schema แบบมีเลขเวอร์ชัน (เมื่อผู้ดูแลระบบแก้ฟอร์มในอนาคต คำขอเก่าที่ยื่นไปแล้วจะยังอ้างอิงฟอร์มเวอร์ชันเดิมได้อย่างถูกต้อง ไม่พังย้อนหลัง)
3. **Building Permit Extension (`BuildingPermitDetail`):**
   - เก็บข้อมูลเฉพาะตาม พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522: ประเภทคำขอ (`ก่อสร้าง`, `ดัดแปลง`, `รื้อถอน`, `เคลื่อนย้าย`, `เปลี่ยนการใช้อาคาร`), ชนิดอาคาร, จำนวนชั้น, พื้นที่อาคารรวม (ตร.ม.), เลขที่โฉนด/น.ส.4, พิกัดที่ตั้ง, เลขใบอนุญาตวิศวกร/สถาปนิกผู้รับรอง และการคำนวณค่าธรรมเนียมตรวจแบบ/ใบอนุญาตอัตโนมัติ
4. **Workflow Engine & Digital Review (`WorkflowDefinition`, `WorkflowStep`, `ApplicationStepHistory`, `DocumentMarkup`):**
   - จัดการสถานะของคำร้อง (`DRAFT` -> `SUBMITTED` -> `UNDER_ENGINEER_REVIEW` -> `REVISION_REQUESTED` -> `HEAD_REVIEW` -> `DIRECTOR_REVIEW` -> `CLERK_REVIEW` -> `PENDING_MAYOR_SIGNATURE` -> `APPROVED` / `REJECTED`)
   - บันทึกพิกัดจุดปักหมุด (`pageNumber`, `x`, `y`, `comment`, `resolved`) บนไฟล์ PDF แบบแปลนเพื่อให้ประชาชนเห็นจุดที่ต้องแก้ไขอย่างชัดเจน
5. **e-Signature & Public Verification (`IssuedPermit`):**
   - เก็บเลขที่ใบอนุญาต (เช่น `อ.1 เลขที่ .../2569`), ลายมือชื่อดิจิทัล, ค่า Hash ของเอกสาร และ `verificationToken` สำหรับหน้าสแกน QR Code สาธารณะ

---

## 2. แผนการลงมือพัฒนาระบบ 5 ระยะ (Development Phases)

เพื่อให้งานเดินหน้าเป็นระบบ ทดสอบได้จริงในทุกระยะ และครอบคลุมทั้ง **MVP Scope** และ **ข้อกำหนด TOR ครบทุกข้อ**:

### Phase 1: Foundation, Database, Security Core & RBAC

- ขึ้นโครงโปรเจกต์ Next.js (App Router + TypeScript) + Tailwind CSS + Prisma + PostgreSQL
- สร้างโมดูลเข้ารหัสข้อมูลส่วนบุคคล `AES-256-GCM` + `Blind Index`, ระบบ `AuditLog` อัตโนมัติ และ Security Headers (`HSTS`, `CSP`)
- พัฒนาระบบยืนยันตัวตน: ลงทะเบียนเลขบัตรประชาชน/นิติบุคคล + OTP (Mock/Prod Adapter) + ปุ่มเข้าสู่ระบบผ่าน **ThaID / ทางรัฐ**
- วางระบบ RBAC แยกสิทธิ์ตามบทบาท กอง/ฝ่าย และอำนาจลงนาม พร้อม Seed บัญชีทดสอบครบทุกตำแหน่งใน อปท.

### Phase 2: Form Builder, Workflow Configurator & Citizen Portal (e-Submission)

- สร้างระบบ **Form Builder** (สร้าง/แก้ไขฟอร์มด้วย UI และพรีวิวแบบเรียลไทม์) และ **Workflow Engine** (กำหนดลำดับขั้นการอนุมัติและ SLA)
- สร้างหน้า **Citizen Portal**:
  - ระบบยื่นคำขออนุญาตก่อสร้างแบบ **Multi-Step Wizard** (ข้อมูลผู้ขอ -> สถานที่ตั้ง/โฉนด -> รายละเอียดอาคาร -> คำนวณพื้นที่และค่าธรรมเนียมตามกฎกระทรวงอัตโนมัติ -> แนบเอกสารสิทธิ์/รับรองวิศวกร/แบบแปลน `PDF`, `DWG` พร้อมตรวจไวรัสและขนาดไฟล์ -> ยืนยันการยื่นคำขอ)
  - หน้า **Tracking Timeline** ติดตามสถานะแบบเรียลไทม์ และส่งคำขอฉบับแก้ไขเมื่อเจ้าหน้าที่ตีกลับ

### Phase 3: Officer Back-Office, Digital Review/Markup & Multi-Channel Notification

- สร้างหน้า **Officer Back-Office Portal**:
  - กล่องงานค้าง (**Pending Tasks**) แยกตามตำแหน่งและแจ้งเตือนคำขอใกล้ครบกำหนด SLA
  - หน้า **Digital Review & PDF Markup**: เปิดดูเอกสารและแบบแปลน ปักหมุดความคิดเห็นบนหน้ากระดาษ สั่งให้ประชาชนแก้ไขเพิ่มเติม หรือกดผ่านเรื่องส่งต่อตามสายงาน อปท.
- เชื่อมระบบแจ้งเตือนอัตโนมัติ (**Notification Center** + Email / SMS / LINE OA Adapter) ทุกครั้งที่สถานะคำขอเปลี่ยน

### Phase 4: e-Signature, ใบอนุญาต อ.1 PDF, QR Verification & Executive War Room

- สร้างระบบออกใบอนุญาตตามแบบฟอร์มกฎหมาย (**ใบ อ.1**) เป็นไฟล์ PDF อัตโนมัติ พร้อมระบบลงนามดิจิทัล (**e-Signature**) สำหรับผู้บริหารท้องถิ่น และฝัง **QR Code** ลงบนใบอนุญาต
- สร้างหน้า **Public Verification Portal (`/verify/[token]`)** สำหรับสแกน QR Code ตรวจสอบใบอนุญาตจริง ป้องกันการปลอมแปลง
- สร้างหน้า **Executive Dashboard / War Room** แสดงกราฟสถิติคำขอ อัตราการอนุมัติ งานค้างรายขั้นตอน และรายงานสรุปสำหรับผู้บริหาร

### Phase 5: Open API Docs, Security Hardening (VA/Pentest Prep) & Deliverables

- จัดทำ RESTful Open API (`/api/v1/*`) พร้อมหน้าเอกสาร OpenAPI / Swagger สำหรับเชื่อมระบบภาครัฐอื่น
- เขียนชุดทดสอบอัตโนมัติ (Unit + E2E Tests) ตรวจสอบช่องโหว่ตามแนวทาง OWASP Top 10 (IDOR, XSS, SQLi, File Upload, Rate Limit) และจัดเตรียมเอกสารส่งมอบตามงวดงาน TOR

---

## 3. ตารางเทียบความสอดคล้องกับงวดการส่งมอบงานในร่าง TOR

| งวดงานตาม TOR | สัดส่วน | สิ่งที่ต้องส่งมอบ (Deliverables)                                                                                                 | ความเชื่อมโยงกับเอกสารและโค้ดในโปรเจกต์                                                                   |
| ------------- | ----- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **งวดที่ 1**    | 20%   | รายงานวิเคราะห์และออกแบบระบบ (System Design & DB Schema), แผนการดำเนินงานและสถาปัตยกรรมความมั่นคงปลอดภัย                          | เอกสาร `ARCHITECTURE.md`, `ROADMAP.md`, `prisma/schema.prisma` และ OpenAPI Specification             |
| **งวดที่ 2**    | 40%   | ระบบฝั่งประชาชน (Citizen Portal) และระบบฝั่งเจ้าหน้าที่ (Back-Office Portal) พร้อมทดสอบ UAT ร่วมกับหน่วยงาน                            | โค้ดระบบครบตั้งแต่ **Phase 1 ถึง Phase 4** รันบนเซิร์ฟเวอร์ Staging พร้อมชุดข้อมูลทดสอบ UAT                       |
| **งวดที่ 3**    | 40%   | ติดตั้งบน Production จริง, รายงานผลทดสอบ Pentest (แก้ไขช่องโหว่ Critical/High ครบถ้วน), อบรมเจ้าหน้าที่, คู่มือ 3 ชุด และ Full Source Code | ระบบผ่าน CI/CD Pipeline (`CI_CD.md`), ปรับ Provider Mode เป็น `production`, คู่มือประชาชน/เจ้าหน้าที่/ผู้ดูแลระบบ |

---

## 4. การออกแบบรองรับ SLA และการบำรุงรักษา (Warranty & SLA Readiness)

เพื่อให้ทีมสามารถปฏิบัติตามข้อตกลงระดับการให้บริการ (SLA ระยะเวลารับประกันไม่น้อยกว่า 1 ปี ตาม TOR ข้อ 6):

- **ระดับรุนแรงมาก (Critical — เข้าแก้ใน 1 ชม. / เสร็จใน 6 ชม.):** มี Endpoint `/api/v1/health` ตรวจสอบสถานะ Database และ Storage ตลอดเวลา พร้อมระบบ Structured Error Logging ที่ระบุ `requestId` ชัดเจนและสคริปต์สำรอง/กู้คืนฐานข้อมูลอัตโนมัติ
- **ระดับปานกลาง (Major — เข้าแก้ใน 2 ชม. / เสร็จใน 24 ชม.):** โมดูลแยกส่วนอิสระ (`src/modules/*`) และมีชุดทดสอบอัตโนมัติใน CI ทำให้แก้ไขเฉพาะจุดและ Deploy ซ้ำได้อย่างปลอดภัยโดยไม่กระทบส่วนอื่น
- **ระดับน้อย (Minor — แก้ไขเสร็จภายใน 3 วันทำการ):** ระบบ UI แยก Component กลางและรองรับการปรับแก้ฟิลด์แบบฟอร์มผ่าน **Form Builder** ได้ทันทีโดยไม่ต้อง Build ระบบใหม่ทุกครั้ง
