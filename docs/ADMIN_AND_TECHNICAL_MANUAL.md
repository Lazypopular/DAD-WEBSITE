# คู่มือผู้ดูแลระบบและคู่มือเทคนิคการติดตั้งใช้งานจริง (Admin & Technical Manual)

## การบริหารจัดการแพลตฟอร์ม การตั้งค่า Production และการรองรับ SLA

คู่มือฉบับนี้จัดทำขึ้นสำหรับนักวิชาการคอมพิวเตอร์ ผู้ดูแลระบบกลาง (`SYSTEM_ADMIN`) และทีมวิศวกรระบบ สำหรับการดูแลรักษา ปรับแต่งแบบฟอร์ม/Workflow และการติดตั้งบนเซิร์ฟเวอร์จริง (GDCC Cloud หรือ On-Premise)

---

## 1. การจัดการแบบฟอร์มและเส้นทางอนุมัติโดยไม่ต้องแก้โค้ด

1. **Dynamic Form Builder (`/admin/form-builder`):**
   - สามารถสร้างบริการ e-Service ใหม่ของ อปท. หรือเพิ่มฟิลด์ข้อมูลพิเศษ (`text`, `number`, `textarea`, `select`, `checkbox`) ในบริการเดิมได้ทันที
   - ทุกครั้งที่กด **Publish** ระบบจะสร้าง `FormTemplateVersion` เลขเวอร์ชันใหม่แบบ Immutable ทำให้คำขอเก่าที่ยื่นไปแล้วไม่สูญเสียโครงสร้างข้อมูลเดิม
2. **Dynamic Workflow Configurator (`/admin/workflows`):**
   - ปรับลำดับขั้นตอนพิจารณา ตำแหน่งผู้รับผิดชอบ (`RoleCode`), สังกัดกอง/สำนัก, กรอบเวลา `slaHours`, สิทธิ์การตีกลับแก้ไข และเงื่อนไขการลงนามดิจิทัลได้ตามคำสั่งมอบอำนาจของหน่วยงาน
3. **การส่งออกบันทึกประวัติระบบ (`/admin` -> ส่งออก Audit Logs 90 วัน):**
   - ดาวน์โหลดไฟล์บันทึก `AuditLog` ย้อนหลังไม่น้อยกว่า 90 วันในรูปแบบ JSON มาตรฐาน เพื่อใช้ประกอบการตรวจสอบตาม พ.ร.บ. ว่าด้วยการกระทำความผิดเกี่ยวกับคอมพิวเตอร์

---

## 2. การติดตั้งขึ้นระบบจริงด้วย Docker (Production Deployment)

### 2.1 การเตรียมตัวแปรความลับบน Production (`.env`)

ก่อนรันบนสภาพแวดล้อมจริง **ต้องเปลี่ยนคีย์ความลับและสลับโหมด Adapter เป็น `production`**:

```bash
# สุ่มคีย์เข้ารหัส 32 ไบต์ (64 ตัวอักษรฐานสิบหก) แยกกันแต่ละค่า
openssl rand -hex 32
```

- `NODE_ENV="production"`
- `AUTH_SECRET="<สุ่ม 32-byte hex>"`
- `PII_ENCRYPTION_KEY_HEX="<สุ่ม 64-char hex สำหรับเข้ารหัสเลขบัตรประชาชน AES-256-GCM>"`
- `PII_BLIND_INDEX_PEPPER="<สุ่ม 32-byte hex สำหรับค้นหา Blind Index>"`
- `THAID_PROVIDER_MODE="production"` (พร้อมระบุ `THAID_AUTH_URL`, `THAID_CLIENT_ID`, `THAID_REDIRECT_URI` จากกรมการปกครอง)
- `NOTIFICATION_PROVIDER_MODE="production"` / `ANTIVIRUS_PROVIDER_MODE="production"` / `ESIGNATURE_PROVIDER_MODE="production"`

### 2.2 ขั้นตอน Build & Run Container

```bash
# 1. สร้าง Production Container Image (Multi-stage Non-root UID 1001)
docker build -t gov-eservice-permit:1.0.0 .

# 2. อัปเดตโครงสร้างฐานข้อมูล PostgreSQL 16
pnpm db:deploy

# 3. รันแอปพลิเคชันหลัง Reverse Proxy (Nginx / Cloudflare / WAF ที่เปิด TLS 1.3 + HSTS)
docker run -d --name gov-permit-app \
  --env-file .env.production \
  -p 3000:3000 \
  gov-eservice-permit:1.0.0
```

---

## 3. การเฝ้าระวังระบบและการปฏิบัติตามข้อตกลง SLA (ระยะเวลารับประกัน 1 ปี)

- **Health Check Endpoint:** ตั้งระบบ Monitoring ยิงตรวจ `GET /api/v1/health` ทุก 60 วินาที (ตรวจสอบการเชื่อมต่อ PostgreSQL และเวลาตอบสนอง `latencyMs`)
- **การสำรองข้อมูล (Backup Policy):** ตั้ง Cron สำรองฐานข้อมูล `pg_dump` แบบเข้ารหัส และสำรอง Private Object Storage รายวัน เก็บย้อนหลังอย่างน้อย 30 วัน (และเก็บตาราง `AuditLog` ไม่น้อยกว่า 90 วัน)
- **แนวทางรับมือตามระดับความรุนแรงใน TOR ข้อ 6:**
  - **Critical (เข้าแก้ใน 1 ชม. / เสร็จใน 6 ชม.):** ตรวจสอบ Container Health, Database Connection และสลับกู้คืนจาก Snapshot ล่าสุด
  - **Major (เข้าแก้ใน 2 ชม. / เสร็จใน 24 ชม.):** ตรวจสอบ `requestId` จาก Error Log แก้ไขผ่านกิ่ง `hotfix/*` และรันผ่าน GitHub Actions CI ก่อน Deploy
  - **Minor (เสร็จภายใน 3 วันทำการ):** ปรับปรุงหน้าจอหรือปรับฟิลด์ผ่าน Form Builder
