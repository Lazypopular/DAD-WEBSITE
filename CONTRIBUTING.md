# Contributing Guidelines & Git Workflow

## คู่มือการทำงานร่วมกัน มาตรฐานโค้ด และการตรวจสอบก่อนรวมระบบ

เอกสารนี้กำหนดระเบียบการจัดการเวอร์ชัน (Version Control) มาตรฐานการเขียนโค้ด และรายการตรวจสอบความมั่นคงปลอดภัยก่อนนำโค้ดเข้าสู่ระบบจริง เพื่อให้สอดคล้องกับข้อกำหนดการส่งมอบงานภาครัฐและการตรวจสอบความปลอดภัย (VA / Pentest)

---

## 1. การแบ่งสายงาน Branch (Branching Strategy)

โปรเจกต์แยกสภาพแวดล้อมการพัฒนา การทดสอบ (UAT) และการใช้งานจริงอย่างเข้มงวด:

- **`main` (Production Branch):**
  - ตัวแทนของระบบที่ติดตั้งบนสภาพแวดล้อมจริงของหน่วยงาน (Production Environment)
  - **ห้าม Push โค้ดตรงเข้า `main` ทุกกรณี** (เปิด Branch Protection บังคับผ่าน CI และ Code Review)
  - รับโค้ดผ่าน Pull Request จาก `develop` ที่ผ่านการทดสอบ UAT แล้ว หรือ `hotfix/*` กรณีแก้ปัญหาระดับ Critical ตาม SLA เท่านั้น
- **`develop` (Staging / UAT Branch):**
  - ตัวแทนของเซิร์ฟเวอร์ทดสอบสำหรับตรวจรับงานร่วมกับเจ้าหน้าที่หน่วยงาน (User Acceptance Test)
  - ใช้รวมฟีเจอร์ใหม่ทั้งหมดเพื่อทดสอบการทำงานร่วมกันตั้งแต่ต้นจนจบ (End-to-End Flow)
- **Feature Branches (`feat/<module-feature>`):**
  - แตกกิ่งจาก `develop` เพื่อพัฒนาแต่ละระบบย่อย
  - ตัวอย่าง: `feat/citizen-permit-wizard`, `feat/pdf-markup-viewer`, `feat/form-builder-schema`, `feat/qr-license-verify`
- **Fix & Security Branches (`fix/<issue>` / `sec/<vulnerability>`):**
  - ใช้สำหรับแก้ไขบั๊กทั่วไปหรือปิดช่องโหว่ด้านความปลอดภัย
  - ตัวอย่าง: `fix/fee-calculation-rounding`, `sec/enforce-signed-url-expiry`

---

## 2. ข้อกำหนดการเขียน Commit (Conventional Commits)

ใช้รูปแบบมาตรฐานเพื่อให้ตรวจสอบประวัติการพัฒนาย้อนหลังและสร้างบันทึกการส่งมอบงานแต่ละงวดได้ชัดเจน:

`<type>(<scope>): <short description>`

### Types ที่อนุญาต:

- `feat`: เพิ่มฟีเจอร์หรือความสามารถใหม่ในระบบ
- `fix`: แก้ไขบั๊กหรือข้อผิดพลาดในการทำงาน
- `sec`: ปรับปรุงมาตรการความปลอดภัย การเข้ารหัส PDPA หรือปิดช่องโหว่ Pentest
- `refactor`: ปรับโครงสร้างโค้ดให้สะอาดขึ้นโดยไม่เปลี่ยนผลลัพธ์ทางธุรกิจ
- `perf`: ปรับปรุงความเร็วของ Query, การโหลดไฟล์ PDF หรือขนาด Bundle
- `style`: จัดหน้าตาโค้ด (Prettier / Whitespace)
- `docs`: เพิ่มหรืออัปเดตเอกสารสถาปัตยกรรม คู่มือผู้ใช้ หรือ OpenAPI Spec
- `db`: เพิ่มหรือปรับปรุง Prisma Schema และ Migration
- `test`: เพิ่มหรือแก้ไข Unit Test / Integration Test / E2E Test
- `chore`: อัปเดตแพ็กเกจ ตั้งค่า CI/CD หรือแก้ไขไฟล์ Config

### Scopes มาตรฐานของโปรเจกต์:

`auth`, `rbac`, `form-builder`, `workflow`, `permit`, `documents`, `license`, `verify`, `notify`, `dashboard`, `audit`, `api`

### ตัวอย่าง Commit Message ที่ถูกต้อง:

```text
feat(permit): implement ministerial building area and fee calculator
feat(workflow): add multi-tier municipal approval routing and return flow
sec(documents): verify PDF/DWG magic bytes before uploading to private bucket
db(audit): add append-only audit_logs table with 90-day retention index
fix(license): embed verifiable QR token on generated A1 permit PDF
```

---

## 3. มาตรฐานการเขียนโค้ดและความปลอดภัย (Code Quality & Security Rules)

1. **Strict TypeScript (ห้ามใช้ `any`):**
   - ห้ามใช้ `any` หรือ `@ts-ignore` โดยไม่มีเหตุผลจำเป็น หากรับข้อมูลจากภายนอก (API Body, Query Params, Form Builder JSON) ต้องใช้ `unknown` แล้วแปลงผ่าน **Zod Schema** เสมอ
2. **Database Transaction สำหรับงานสำคัญ:**
   - การเปลี่ยนสถานะคำขอใน Workflow พร้อมการบันทึกประวัติขั้นตอนและเขียน `AuditLog` ต้องรันภายใต้ `prisma.$transaction(...)` เสมอ เพื่อป้องกันข้อมูลไม่สอดคล้องกันเมื่อเกิดข้อผิดพลาดกลางคัน
3. **การป้องกันข้อมูลรั่วไหล (PDPA & Secret Hygiene):**
   - ห้าม `console.log` ข้อมูลส่วนบุคคล (เลขบัตรประชาชน, เบอร์โทร, OTP, Token, รหัสผ่าน) ลงใน Log ทุกกรณี
   - ห้ามส่ง Model จากฐานข้อมูลออกไปที่ Frontend ตรงๆ โดยไม่คัดกรองฟิลด์ (ต้องใช้ `select` หรือ DTO Mapper เพื่อตัดฟิลด์ความลับ เช่น `citizenIdEncrypted`, `citizenIdHash`, `passwordHash` ออกเสมอ)
4. **มาตรฐานโค้ดสะอาด (Prettier & ESLint):**
   - ต้องรัน `pnpm format:check`, `pnpm lint`, และ `pnpm typecheck` ผ่านโดยไม่มี Error หรือ Warning ค้างก่อนเปิด Pull Request

---

## 4. Pull Request Checklist (รายการตรวจสอบก่อน Merge โค้ด)

ผู้เปิด PR และผู้ตรวจโค้ด (Reviewer) ต้องตรวจสอบครบทุกข้อด้านล่างก่อนกด Merge:

- [ ] **Server-Side Authority & Validation:** ตรวจสอบข้อมูลขาเข้าด้วย Zod ฝั่ง Server ครบทุกฟิลด์ และไม่มีการเชื่อค่าคำนวณเงิน/สิทธิ์/สถานะที่ส่งมาจาก Client
- [ ] **RBAC & Ownership Enforcement:** ตรวจสอบสิทธิ์การเข้าถึงทั้งระดับ `Role`, `Department` และตรวจความเป็นเจ้าของคำขอ (ประชาชนดู/แก้ได้เฉพาะคำขอของตนเอง เจ้าหน้าที่อนุมัติได้เฉพาะขั้นตอนที่ตนรับผิดชอบ)
- [ ] **PDPA & File Security:** ข้อมูลอ่อนไหวถูกเข้ารหัสก่อนบันทึกและทำ Masking ก่อนแสดงผล / ไฟล์อัปโหลดผ่านการตรวจขนาดและ Magic Bytes และไม่อยู่ในโฟลเดอร์ `public/`
- [ ] **Audit Trail Completeness:** หากเป็นการกระทำที่มีผลต่อข้อมูลราชการหรือข้อมูลส่วนบุคคล มีการเรียกบันทึก `AuditLog` พร้อม IP Address และรายละเอียดครบถ้วน
- [ ] **Responsive & Accessibility:** หน้าจอที่เพิ่มหรือแก้ไขแสดงผลได้ถูกต้องทั้งบน Desktop และ Mobile (Responsive Design ตามเกณฑ์ TOR)
- [ ] **Automated Checks Passed:** ผ่าน `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` และ `pnpm build` โดยไม่มีข้อผิดพลาด
