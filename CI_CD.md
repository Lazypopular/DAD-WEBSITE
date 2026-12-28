# Continuous Integration & Security Quality Gate (CI/CD)

## ระบบตรวจสอบคุณภาพโค้ดและความมั่นคงปลอดภัยอัตโนมัติ

เอกสารนี้กำหนดขั้นตอนการทำงานของระบบตรวจสอบคุณภาพโค้ดอัตโนมัติบน **GitHub Actions** เพื่อรับประกันว่าโค้ดทุกชุดที่จะถูกรวมเข้าสู่สายงานหลัก (`develop` และ `main`) มีความถูกต้องตามหลัก TypeScript ผ่านการทดสอบหน่วยย่อย ไม่มีช่องโหว่แพ็กเกจระดับร้ายแรง และสามารถ Build ขึ้นใช้งานจริงได้ 100%

---

## 1. ลำดับการตรวจสอบใน Pipeline (Pipeline Stages)

ทุกครั้งที่มีการ Push หรือเปิด Pull Request เข้าสู่ `develop` และ `main` ระบบ CI จะตรวจสอบตามลำดับดังนี้:

```text
[Push / Pull Request]
       │
       ▼
 1. Checkout & Setup (Node.js 22 LTS + pnpm Cache)
       │
       ▼
 2. Prettier Format Check (ตรวจสอบการจัดระเบียบหน้าตาโค้ด)
       │
       ▼
 3. ESLint & TypeScript Strict Check (ตรวจจับข้อผิดพลาด Syntax และ Type)
       │
       ▼
 4. Prisma Schema Validation (ตรวจสอบความถูกต้องของโครงสร้างฐานข้อมูล PostgreSQL)
       │
       ▼
 5. Security Dependency Audit (ตรวจสอบช่องโหว่แพ็กเกจระดับ High / Critical)
       │
       ▼
 6. Unit & Integration Tests (ทดสอบสูตรคำนวณค่าธรรมเนียม, Workflow Engine, RBAC, Encryption)
       │
       ▼
 7. Production Build Verification (ทดสอบคอมไพล์ Next.js App & Open API ทั้งระบบ)
       │
       ▼
[ ผ่านการตรวจสอบครบทุกด่าน / Ready to Merge ]
```

---

## 2. ตัวอย่างไฟล์การตั้งค่า GitHub Actions

บันทึกไฟล์นี้ไว้ที่ตำแหน่ง `.github/workflows/ci.yml`:

```yaml
name: Government e-Service Quality & Security Gate

on:
  push:
    branches:
      - main
      - develop
  pull_request:
    branches:
      - main
      - develop

env:
  NODE_ENV: test
  DATABASE_URL: "postgresql://gov_test:gov_test_pass@localhost:5432/gov_permit_test?schema=public"
  AUTH_SECRET: "ci_test_only_32_byte_secret_key_0000000000"
  PII_ENCRYPTION_KEY_HEX: "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
  PII_BLIND_INDEX_PEPPER: "ci_test_only_blind_index_pepper_0000000000"
  THAID_PROVIDER_MODE: "mock"
  NOTIFICATION_PROVIDER_MODE: "mock"
  ANTIVIRUS_PROVIDER_MODE: "mock"
  ESIGNATURE_PROVIDER_MODE: "mock"

jobs:
  quality-and-security:
    name: Format, Lint, Typecheck, Test & Build
    runs-on: ubuntu-latest
    timeout-minutes: 15

    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: gov_test
          POSTGRES_PASSWORD: gov_test_pass
          POSTGRES_DB: gov_permit_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 9

      - name: Setup Node.js 22 LTS
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "pnpm"

      - name: Install Dependencies (Frozen Lockfile)
        run: pnpm install --frozen-lockfile

      # ขั้นตอนที่ 1: ตรวจสอบการจัดหน้าโค้ด
      - name: Check Code Formatting (Prettier)
        run: pnpm format:check

      # ขั้นตอนที่ 2: ตรวจสอบโครงสร้างฐานข้อมูลและสร้าง Prisma Client
      - name: Validate Prisma Schema & Generate Client
        run: |
          npx prisma validate
          pnpm db:generate

      # ขั้นตอนที่ 3: ตรวจสอบ Static Analysis & Strict TypeScript
      - name: Run ESLint & TypeScript Typecheck
        run: |
          pnpm lint
          pnpm typecheck

      # ขั้นตอนที่ 4: ตรวจสอบช่องโหว่ความปลอดภัยของ Dependencies
      - name: Security Audit (High & Critical Vulnerabilities)
        run: pnpm audit --audit-level=high

      # ขั้นตอนที่ 5: รัน Database Migrations และชุดทดสอบอัตโนมัติ
      - name: Apply Test Migrations & Run Unit/Integration Tests
        run: |
          pnpm db:deploy
          pnpm test

      # ขั้นตอนที่ 6: ทดสอบ Build ระบบจริงสำหรับ Production
      - name: Verify Next.js Production Build
        run: pnpm build
```

---

## 3. แนวทางการ Deployment และการตรวจความปลอดภัย (Staging UAT -> Production)

เพื่อให้สอดคล้องกับการส่งมอบงานภาครัฐ (งวดที่ 2 และงวดที่ 3 ของร่าง TOR):

1. **Staging / UAT Environment (เชื่อมกับ Branch `develop`):**
   - เมื่อ Merge เข้า `develop` ระบบจะ Deploy อัตโนมัติขึ้นเซิร์ฟเวอร์ทดสอบ (Staging) พร้อมรัน `pnpm db:deploy`
   - ใช้สำหรับการทดสอบร่วมกับเจ้าหน้าที่หน่วยงาน (UAT) และการยิงสแกนช่องโหว่อัตโนมัติเบื้องต้น (เช่น **OWASP ZAP Baseline Scan**) ก่อนส่งให้ผู้ตรวจอิสระทำ VA / Pentest
2. **Production Environment (เชื่อมกับ Branch `main` และ Git Tag `vX.Y.Z`):**
   - ติดตั้งผ่าน Docker Container (`Dockerfile` แบบ Multi-stage Non-root User) หลัง Reverse Proxy (Nginx / Cloudflare / WAF ของคลาวด์ภาครัฐ GDCC) ที่เปิดใช้งาน **TLS 1.3** และ **HSTS**
   - สำรองข้อมูลฐานข้อมูล PostgreSQL และ Object Storage อัตโนมัติรายวัน (Automated Daily Encrypted Backup) พร้อมระบบ Health Check (`/api/v1/health`) เพื่อแจ้งเตือนทีมดูแลระบบทันทีหากเกิดเหตุขัดข้องตามข้อกำหนด **SLA (เข้าแก้ไขภายใน 1 ชั่วโมงสำหรับเหตุการณ์ระดับ Critical)**
