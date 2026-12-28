# Modern Web Toolchain & Project Configuration

## ชุดเครื่องมือพัฒนาและการตั้งค่าโปรเจกต์มาตรฐาน

เอกสารนี้อธิบายชุดเครื่องมือสำหรับพัฒนาแพลตฟอร์มบริการดิจิทัลภาครัฐและระบบขออนุญาตก่อสร้างออนไลน์ เพื่อให้ทีมพัฒนาทำงานบนมาตรฐานเดียวกัน ตั้งแต่การเขียนโค้ด การจำลองฐานข้อมูลและ Object Storage บนเครื่อง ไปจนถึงการทดสอบอัตโนมัติ

---

## 1. รายชื่อเครื่องมือหลัก (Core Tools)

| เครื่องมือ                          | หน้าที่                       | คำอธิบาย                                                                                        |
| -------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| **Node.js (22 LTS)**             | JavaScript Runtime         | รันไทม์หลักที่เสถียรและได้รับการอัปเดตแพตช์ความปลอดภัยระยะยาว                                             |
| **pnpm**                         | Package Manager            | จัดการแพ็กเกจด้วยความเร็วสูง ประหยัดพื้นที่ดิสก์ และล็อกเวอร์ชันแม่นยำผ่าน `pnpm-lock.yaml`                     |
| **Next.js (App Router)**         | Full-Stack Web Framework   | รองรับทั้ง Responsive Web UI, Server Components และ RESTful Open API (`/api/v1/*`) ในโครงสร้างเดียว |
| **TypeScript (`strict`)**        | Static Type System         | ป้องกันข้อผิดพลาดของชนิดข้อมูลตั้งแต่ตอนเขียนโค้ด ทั้งฝั่ง Frontend, API และ Database                          |
| **PostgreSQL 16 + Prisma**       | Relational DB & ORM        | ฐานข้อมูลเชิงสัมพันธ์มาตรฐานตามเกณฑ์ TOR พร้อมระบบ Schema Migration และป้องกัน SQL Injection             |
| **Zod**                          | Schema & Payload Validator | ตรวจสอบความถูกต้องของข้อมูลทุกจุดที่รับจาก Client และใช้ตรวจ JSON Schema ของ Form Builder                |
| **Tailwind CSS**                 | Responsive Styling         | ออกแบบ UI รองรับทั้งคอมพิวเตอร์ แท็บเล็ต และสมาร์ตโฟนตามมาตรฐานเว็บไซต์ภาครัฐ                             |
| **PDF-Lib / React-PDF + QRCode** | Document & License Engine  | เปิดตรวจแบบแปลน PDF พร้อมปักหมุดแก้ไข และสร้างใบอนุญาต อ.1 พร้อมฝัง QR Code อัตโนมัติ                      |
| **ESLint + Prettier**            | Linter & Code Formatter    | ตรวจจับโค้ดที่อาจเกิดช่องโหว่/ข้อผิดพลาด และจัดระเบียบหน้าตาโค้ดให้อัตโนมัติ                                    |
| **Vitest + Playwright**          | Automated Testing          | ทดสอบ Unit Test (สูตรคำนวณค่าธรรมเนียม/Workflow/RBAC) และ End-to-End Browser Test                 |
| **Docker Compose**               | Local Infrastructure       | จำลอง PostgreSQL, MinIO (Private Document Storage) และ ClamAV (สแกนไวรัส) บนเครื่องนักพัฒนา         |

---

## 2. ตัวอย่างไฟล์ Configuration มาตรฐานในโปรเจกต์

### 2.1 `package.json` (Scripts มาตรฐานของโปรเจกต์)

```json
{
  "name": "gov-eservice-building-permit",
  "version": "0.1.0",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "engines": {
    "node": ">=22.0.0"
  },
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "lint": "next lint --max-warnings 0",
    "typecheck": "tsc --noEmit",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:seed": "tsx prisma/seed.ts",
    "db:studio": "prisma studio",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test"
  }
}
```

### 2.2 `tsconfig.json` (บังคับโหมด Strict ป้องกันข้อผิดพลาดเชิงชนิดข้อมูล)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "forceConsistentCasingInFileNames": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

### 2.3 `.prettierrc` (มาตรฐานการจัดหน้าโค้ด)

```json
{
  "semi": true,
  "singleQuote": false,
  "tabWidth": 2,
  "useTabs": false,
  "trailingComma": "all",
  "printWidth": 100,
  "endOfLine": "lf",
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

### 2.4 `docker-compose.yml` (ระบบฐานข้อมูลและ Storage สำหรับเครื่องพัฒนา)

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: gov_permit_db
    restart: unless-stopped
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: gov_admin
      POSTGRES_PASSWORD: dev_only_change_in_prod
      POSTGRES_DB: gov_building_permit
    volumes:
      - postgres_data:/var/lib/postgresql/data

  minio:
    image: minio/minio:latest
    container_name: gov_permit_storage
    restart: unless-stopped
    command: server /data --console-address ":9001"
    ports:
      - "9000:9000"
      - "9001:9001"
    environment:
      MINIO_ROOT_USER: minio_admin
      MINIO_ROOT_PASSWORD: dev_only_minio_password
    volumes:
      - minio_data:/data

volumes:
  postgres_data:
  minio_data:
```

### 2.5 `.env.example` (ต้นแบบตัวแปรสภาพแวดล้อม — ห้าม Commit ไฟล์ `.env` จริงขึ้น Git)

```dotenv
# Application
NODE_ENV="development"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_ORG_NAME="เทศบาลตัวอย่าง (ระบบบริการดิจิทัล)"

# Database (PostgreSQL)
DATABASE_URL="postgresql://gov_admin:dev_only_change_in_prod@localhost:5432/gov_building_permit?schema=public"

# Security & PDPA Encryption Keys (ต้องสุ่มใหม่ด้วย openssl rand -hex 32 บน Production)
AUTH_SECRET="replace-with-32-byte-hex-session-secret"
PII_ENCRYPTION_KEY_HEX="000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
PII_BLIND_INDEX_PEPPER="replace-with-32-byte-hex-hmac-pepper"

# External Provider Modes ("mock" | "production")
THAID_PROVIDER_MODE="mock"
NOTIFICATION_PROVIDER_MODE="mock"
ANTIVIRUS_PROVIDER_MODE="mock"
ESIGNATURE_PROVIDER_MODE="mock"
STORAGE_PROVIDER_MODE="s3"

# Private Object Storage (MinIO / S3)
S3_ENDPOINT="http://localhost:9000"
S3_REGION="ap-southeast-1"
S3_ACCESS_KEY="minio_admin"
S3_SECRET_KEY="dev_only_minio_password"
S3_PRIVATE_BUCKET="gov-permit-documents"
```

---

## 3. ขั้นตอนการเริ่มต้นใช้งานครั้งแรก (Quickstart Workflow)

1. **เปิดบริการฐานข้อมูลและ Object Storage ผ่าน Docker:**
   ```bash
   docker compose up -d
   ```
2. **ติดตั้งแพ็กเกจทั้งหมดผ่าน `pnpm`:**
   ```bash
   pnpm install
   ```
3. **คัดลอกไฟล์ตั้งค่าตัวแปรสภาพแวดล้อม:**
   ```bash
   cp .env.example .env
   ```
4. **สร้างตารางฐานข้อมูลและเติมข้อมูลตั้งต้น (Roles อปท., Workflow กองช่าง, ฟอร์มขออนุญาต อ.1):**
   ```bash
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   ```
5. **เริ่มต้นเซิร์ฟเวอร์สำหรับพัฒนา:**
   ```bash
   pnpm dev
   ```
   เปิดเบราว์เซอร์ไปที่ `http://localhost:3000` เพื่อเข้าใช้งาน:
   - **Citizen Portal:** ยื่นคำขออนุญาตก่อสร้าง ทดลองล็อกอิน ThaID จำลอง และติดตามสถานะ
   - **Officer Back-Office:** ตรวจแบบแปลน ปักหมุดสั่งแก้ไข ส่งต่อตามลำดับกองช่าง และออกใบอนุญาต อ.1 พร้อม QR Code
   - **Admin & War Room:** จัดการสิทธิ์ RBAC, ปรับแต่ง Form Builder / Workflow และดูรายงานผู้บริหาร
