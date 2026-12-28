# Software Architecture & Security Contract

## สถาปัตยกรรมระบบและมาตรฐานความมั่นคงปลอดภัย (สกมช. / PDPA / TOR)

เอกสารนี้กำหนดสถาปัตยกรรมซอฟต์แวร์และข้อบังคับด้านความมั่นคงปลอดภัยของแพลตฟอร์มบริการดิจิทัลภาครัฐและระบบขออนุญาตก่อสร้างออนไลน์ โดยออกแบบให้รองรับการตรวจสอบ **Vulnerability Assessment (VA)** และ **Penetration Testing (Pentest)** จากผู้ตรวจอิสระภายนอกโดยไม่มีช่องโหว่ระดับ High หรือ Critical

---

## 1. ปรัชญาหลัก: "Never Trust the Client" (Zero-Trust Client Policy)

เบราว์เซอร์ของผู้ใช้งาน (Client) สามารถถูกดัดแปลง HTTP Request, แก้ไข JavaScript, หรือยิง API ตรงผ่านเครื่องมือภายนอกได้เสมอ ดังนั้นทุกระบบต้องปฏิบัติตามกฎเหล็ก 4 ข้อนี้:

1. **Client ส่งได้เฉพาะ "ความตั้งใจและข้อมูลดิบ" (Intent & Input Only):**
   - ตัวอย่าง: เมื่อประชาชนยื่นคำขออนุญาตก่อสร้าง Client ส่งเฉพาะขนาดพื้นที่ ประเภทอาคาร และไฟล์แนบไปยัง API
   - **ห้ามเด็ดขาด:** ห้าม Client ส่งค่าธรรมเนียมที่คำนวณเสร็จแล้ว (`feeAmount`), สถานะอนุมัติ (`status: "APPROVED"`), หรือ `role` ของตัวเองมาบันทึกในฐานข้อมูลโดยตรง ระบบฝั่ง Server ต้องคำนวณพื้นที่และค่าธรรมเนียมตามสูตรกฎกระทรวงใหม่ทุกครั้ง
2. **Server เป็นผู้ตรวจสอบสิทธิ์และข้อมูลทุกจุด (Server-Side Validation & RBAC):**
   - **Schema Validation:** ทุก API Endpoint และ Server Action ต้องผ่านการตรวจ Type และขอบเขตข้อมูลด้วย **Zod** ก่อนประมวลผล
   - **Strict RBAC & Workflow State Check:** ตรวจสอบทั้งบทบาท (`Role`), สังกัดกอง/ฝ่าย (`Department`), ตำแหน่งที่มีอำนาจลงนาม (`Position`), และตรวจสอบว่าคำขออยู่ในขั้นตอน (`WorkflowStep`) ที่เจ้าหน้าที่คนนั้นรับผิดชอบจริงหรือไม่ (ป้องกันช่องโหว่ IDOR / Broken Access Control)
   - **Rate Limiting:** จำกัดความถี่ในการขอ OTP, การเข้าสู่ระบบ, การอัปโหลดไฟล์ และการยิง API สาธารณะ เพื่อป้องกัน Brute-Force และ DoS
3. **ความปลอดภัยของไฟล์อัปโหลด (Zero-Trust File Handling):**
   - ห้ามเชื่อนามสกุลไฟล์หรือ `Content-Type` ที่ส่งมาจาก Client เพียงอย่างเดียว ต้องตรวจ **Magic Bytes (File Signature)** ฝั่ง Server เสมอ (อนุญาตเฉพาะ `PDF`, `PNG/JPG`, `DWG/DXF` ตามประเภทเอกสาร)
   - จำกัดขนาดไฟล์สูงสุดตามกำหนด สุ่มชื่อไฟล์ใหม่ด้วย UUID (ป้องกัน Path Traversal), ส่งสแกนไวรัสผ่าน **ClamAV Adapter**, และจัดเก็บใน **Private Bucket** (ห้ามเปิด Public URL ถาวร ต้องดาวน์โหลดผ่าน Signed URL ที่มีอายุสั้นและตรวจสิทธิ์ RBAC ก่อนออกลิงก์ทุกครั้ง)
4. **บันทึกหลักฐานทุกการกระทำ (Mandatory Audit Trail):**
   - ทุกการเปลี่ยนแปลงสถานะ การเข้าดูข้อมูลส่วนบุคคล การดาวน์โหลดแบบแปลน และการอนุมัติลงนาม ต้องเขียนลงตาราง `AuditLog` แบบ Append-Only (ห้ามแก้ไขหรือลบย้อนหลัง)

---

## 2. สถาปัตยกรรมเชื่อมต่อระบบภายนอก (Provider Adapter Pattern)

เพื่อให้พัฒนาและทดสอบระบบได้ครบทุกกระบวนการ (End-to-End) ทันทีโดยไม่ต้องรอ Credential จริงจากหน่วยงานรัฐ และสามารถสลับขึ้น Production ได้โดยไม่ต้องแก้ Business Logic ระบบเชื่อมต่อภายนอกทั้งหมดต้องเขียนผ่าน **Interface / Adapter Pattern** ควบคุมด้วย Environment Variable:

| บริการภายนอก                        | `MOCK` Adapter (สำหรับ Dev / Demo / Automated Test)                 | `PRODUCTION` Adapter (สำหรับติดตั้งใช้งานจริง)                                  |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| **Digital ID (`ThaID` / `ทางรัฐ`)** | หน้าจำลอง OAuth2 Consent ของ ThaID เลือกบัญชีประชาชนทดสอบได้ทันที         | OAuth 2.0 / OpenID Connect เชื่อมต่อระบบ DOPA ThaID จริง                      |
| **OTP & SMS / LINE / Email**       | บันทึกข้อความและรหัส OTP ลงฐานข้อมูล Dev Inbox + แสดงบนหน้าจอ Dev Toolbar | เชื่อมต่อ SMS Gateway ภาครัฐ, LINE Messaging API (LINE OA), และ SMTP          |
| **Virus Scanner**                  | ตรวจสอบไฟล์จำลองมาตรฐาน `EICAR-Test-File` และตรวจ Magic Bytes       | ส่งไฟล์สแกนผ่าน **ClamAV Daemon (`clamd`)** บน Docker / Internal Network     |
| **e-Signature (ลงนามใบ อ.1)**      | สร้างลายเซ็นดิจิทัลด้วย Development RSA/ECDSA Certificate + ประทับเวลา    | เชื่อมต่อ PKI / Hardware Token / CA Certificate ของผู้มีอำนาจลงนามตามกฎหมาย     |
| **Document Storage**               | MinIO (S3-Compatible Local Container) หรือ Local Encrypted Storage  | Private S3-Compatible Object Storage บน Cloud ภาครัฐ (GDCC) หรือ On-Premise |

---

## 3. โครงสร้างโฟลเดอร์ของโปรเจกต์ (Project Directory Layout)

ใช้โครงสร้าง **Modular Clean Architecture** บน Next.js (App Router + TypeScript) โดยแยกชั้น UI, API Routes, Domain Services และ Infrastructure ออกจากกันอย่างชัดเจน:

```text
src/
├── app/                            # [Next.js App Router] Routing, Layouts & Entry Points
│   ├── (public)/                   # หน้าสาธารณะ (หน้าแรก, คู่มือขออนุญาต, /verify/[token] สแกน QR ตรวจใบ อ.1)
│   ├── (auth)/                     # เข้าสู่ระบบประชาชน/เจ้าหน้าที่, ลงทะเบียน, OTP, ThaID Callback
│   ├── (citizen)/                  # [Citizen Portal] ยื่นคำขอ Multi-Step Wizard, แนบแบบแปลน, ติดตามสถานะ
│   ├── (officer)/                  # [Officer Back-Office] งานค้าง, ตรวจแบบ/Markup PDF, ส่งต่อ Workflow, ลงนาม
│   ├── (admin)/                    # [Admin & Executive] Dashboard/War Room, Form Builder, Workflow Config, RBAC, Audit Logs
│   └── api/v1/                     # [RESTful Open API] มาตรฐาน OpenAPI 3.1 รองรับการเชื่อมโยงระบบภาครัฐภายนอก
│
├── modules/                        # [Core Business Domains] แยกตามขอบเขตธุรกิจ (ห้ามผูกติดกับ UI Component)
│   ├── auth/                       # Authentication, Session, ThaID OIDC, OTP Verification, RBAC Guards
│   ├── form-builder/               # Dynamic Form Schema Engine, Versioning, Field Validation Generator
│   ├── workflow/                   # Workflow State Machine, Step Routing, SLA Timer, Escalation Rules
│   ├── building-permit/            # กฎหมายควบคุมอาคาร, สูตรคำนวณพื้นที่/ค่าธรรมเนียม, คำขอ ข.1 -> ใบอนุญาต อ.1
│   ├── documents/                  # Upload Pipeline, Magic-Byte Validator, PDF Markup Annotations, Signed URLs
│   ├── license/                    # สร้างไฟล์ PDF ใบอนุญาต อ.1, ฝัง QR Code, Digital Signature & Hash Verification
│   ├── notifications/              # Multi-channel Dispatcher (In-App, Email, SMS, LINE OA)
│   ├── analytics/                  # Aggregation Queries สำหรับผู้บริหาร (War Room / SLA Metrics)
│   └── audit/                      # Append-Only Audit Logger & Traffic Logger (มาตรฐาน 90+ วัน)
│
├── adapters/                       # [External Integrations] ตัวสลับโหมด Mock <-> Production ตาม .env
│   ├── thaid/                      # ThaIDAuthProvider (MockThaIDAdapter / DopaThaIDAdapter)
│   ├── messaging/                  # SmsProvider, LineProvider, EmailProvider
│   ├── storage/                    # StorageProvider (S3 / MinIO Private Bucket)
│   ├── antivirus/                  # VirusScanProvider (MockScanner / ClamAVScanner)
│   └── signature/                  # DigitalSignatureProvider (DevCertSigner / ProductionPKISigner)
│
├── components/                     # [Shared UI Layer] Reusable Responsive Components (Tailwind CSS)
│   ├── ui/                         # Base Design System Components (Buttons, Forms, Modals, Tables)
│   ├── form-renderer/              # ตัวแปลง JSON Schema จาก Form Builder เป็น Multi-Step Form อัตโนมัติ
│   └── pdf-markup/                 # เครื่องมือเปิดดูไฟล์แบบแปลน PDF และปักหมุดความคิดเห็นสำหรับนายช่าง
│
├── lib/                            # [Core Infrastructure & Utilities]
│   ├── db.ts                       # Prisma Client Singleton
│   ├── crypto.ts                   # AES-256-GCM Encryption/Decryption & HMAC-SHA256 Blind Indexing (PDPA)
│   ├── rate-limit.ts               # API Rate Limiter
│   └── api-response.ts             # มาตรฐาน Envelope Response & Error Handler กลาง
│
└── types/                          # Global TypeScript Interfaces & Shared DTOs

prisma/
├── schema.prisma                   # โครงสร้างฐานข้อมูลเชิงสัมพันธ์ PostgreSQL ทั้งระบบ
├── migrations/                     # ประวัติการเปลี่ยนแปลงโครงสร้างฐานข้อมูล (Versioned SQL Migrations)
└── seed.ts                         # ข้อมูลตั้งต้น: บทบาท อปท., เส้นทางอนุมัติมาตรฐาน, และฟอร์มคำขออนุญาตก่อสร้าง (ใบ อ.1)
```

---

## 4. มาตรฐานความมั่นคงปลอดภัยตามเกณฑ์ สกมช. และ PDPA

### 4.1 การเข้ารหัสข้อมูลส่วนบุคคล (Data Encryption in Transit & at Rest)

1. **In Transit:** บังคับใช้ HTTPS (`TLS 1.3` หรือขั้นต่ำ `TLS 1.2` แข็งแรงสูง) พร้อมตั้งค่า HTTP Headers มาตรฐาน:
   - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (HSTS)
   - `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`
2. **At Rest (สำหรับข้อมูลอ่อนไหวตาม PDPA):**
   - ข้อมูลเลขประจำตัวประชาชน 13 หลัก, เลขทะเบียนนิติบุคคล, และเบอร์โทรศัพท์ ต้องเข้ารหัสระดับฟิลด์ด้วยอัลกอริทึม **`AES-256-GCM`** (ใช้ IV สุ่มไม่ซ้ำกันทุกครั้ง) ก่อนบันทึกลงฐานข้อมูล
   - เมื่อต้องการค้นหาผู้ใช้จากเลขบัตรประชาชน ให้ค้นหาผ่านฟิลด์ **`citizenIdHash`** ที่สร้างด้วย `HMAC-SHA256(citizenId, PEPPER_SECRET)` (Blind Index) เพื่อไม่ให้มี Plaintext ของเลขบัตรประชาชนปรากฏในฐานข้อมูลหรือ Database Dump
   - การแสดงผลบนหน้าจอต้องทำ **Data Masking** เป็นค่าเริ่มต้น (เช่น `1-1005-XXXXX-12-3`) และบันทึก Audit Log ทุกครั้งที่มีเจ้าหน้าที่กดดูข้อมูลเต็มตามสิทธิ์

### 4.2 ระบบบันทึกประวัติการใช้งาน (Audit Logs & Traffic Logs >= 90 วัน)

- บันทึกทุกเหตุการณ์สำคัญ (`LOGIN`, `LOGIN_FAILED`, `SUBMIT_APPLICATION`, `UPLOAD_DOCUMENT`, `VIEW_PII`, `WORKFLOW_APPROVE`, `WORKFLOW_RETURN`, `SIGN_PERMIT`, `RBAC_CHANGE`)
- ข้อมูลที่ต้องบันทึกในทุกแถว:
  - `actorId`, `actorRole`, `actorDepartment`
  - `ipAddress`, `userAgent`, `requestId`
  - `action`, `resourceType`, `resourceId`
  - `metadata` / `diff` (ค่าก่อนแก้ไขและหลังแก้ไข โดยตัดข้อมูลรหัสผ่านและคีย์ลับออกทั้งหมด)
  - `createdAt` (Timestamp มาตรฐาน UTC / ISO-8601)
- ตาราง `AuditLog` ห้ามมี API สำหรับ `UPDATE` หรือ `DELETE` และตั้งนโยบาย Retention เก็บรักษาขั้นต่ำ **90 วัน** (แนะนำ 1–3 ปีสำหรับเอกสารราชการ) ตาม พ.ร.บ. คอมพิวเตอร์ฯ

### 4.3 การป้องกันการปลอมแปลงใบอนุญาต (e-Signature & QR Verification)

- เมื่อผู้บริหารท้องถิ่นอนุมัติขั้นสุดท้าย ระบบจะสร้างเอกสาร PDF (เช่น **ใบ อ.1**) พร้อมคำนวณค่า **`SHA-256 Document Hash`** ของข้อมูลสำคัญและไฟล์ใบอนุญาต
- ลงลายมือชื่อดิจิทัล (`Digital Signature`) กำกับ Hash ดังกล่าว และสร้างรหัสตรวจสอบ (`verificationToken` แบบ Cryptographically Random) ฝังเป็น **QR Code** ลงบนมุมเอกสาร PDF
- ประชาชนหรือหน่วยงานภายนอกสามารถสแกน QR Code เพื่อเปิดหน้า `/verify/[token]` ซึ่งจะดึงสถานะใบอนุญาตจริง ชื่อผู้ได้รับอนุญาต ประเภทอาคาร วันออกใบอนุญาต/วันหมดอายุ และสถานะความสมบูรณ์ของลายมือชื่อดิจิทัลจากฐานข้อมูลหลักทันที

---

## 5. ข้อตกลงการสื่อสารผ่าน RESTful Open API (Networking & API Contract)

เพื่อให้รองรับการเชื่อมโยงข้อมูลกับระบบอื่นของภาครัฐในอนาคตตาม TOR ข้อ 3:

1. **Versioning & Base Path:** ทุก Endpoint ของระบบเปิดให้บริการภายใต้ `/api/v1/...` และมีเอกสารจำเพาะตามมาตรฐาน **OpenAPI 3.1**
2. **Standard JSON Envelope:**
   - กรณีสำเร็จ (`200 OK`, `201 Created`):
     ```json
     {
       "success": true,
       "data": { "applicationNumber": "BP-2569-000142", "status": "UNDER_REVIEW" },
       "meta": { "requestId": "req_01J9XYZ...", "timestamp": "2026-12-28T06:00:00.000Z" }
     }
     ```
   - กรณีเกิดข้อผิดพลาด (`400`, `401`, `403`, `404`, `422`, `429`, `500`):
     ```json
     {
       "success": false,
       "error": {
         "code": "VALIDATION_ERROR",
         "message": "ข้อมูลพื้นที่อาคารไม่ถูกต้อง",
         "details": [{ "field": "totalFloorAreaSqm", "issue": "ต้องมากกว่า 0 ตารางเมตร" }]
       },
       "meta": { "requestId": "req_01J9XYZ...", "timestamp": "2026-12-28T06:00:00.000Z" }
     }
     ```
3. **Zero Stack-Trace Leak:** ในโหมด Production ห้ามส่ง Stack Trace, ชื่อตารางฐานข้อมูล หรือข้อความ Error ดิบจาก Prisma/PostgreSQL ออกไปยัง Client โดยเด็ดขาด ให้บันทึกรายละเอียดไว้ใน Server Log พร้อม `requestId` เท่านั้น
