export interface OpenApiEndpointSummary {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  tag: string;
  summaryTh: string;
  authRequired:
    "PUBLIC" | "CITIZEN_OR_STAFF" | "OFFICER_RBAC" | "EXECUTIVE_OR_ADMIN" | "SYSTEM_ADMIN";
  tryableInBrowser?: boolean;
  sampleBody?: Record<string, unknown>;
}

export const OPENAPI_ENDPOINTS_CATALOG: OpenApiEndpointSummary[] = [
  {
    method: "GET",
    path: "/api/v1/health",
    tag: "System & SLA",
    summaryTh:
      "ตรวจสอบสถานะความพร้อมของระบบ ฐานข้อมูล PostgreSQL และโหมดเชื่อมต่อระบบภายนอก (SLA Health Check)",
    authRequired: "PUBLIC",
    tryableInBrowser: true,
  },
  {
    method: "GET",
    path: "/api/v1/openapi.json",
    tag: "System & SLA",
    summaryTh:
      "ดึงเอกสารโครงสร้างมาตรฐาน OpenAPI 3.1.0 (JSON Specification) สำหรับเชื่อมโยงระบบภาครัฐภายนอก",
    authRequired: "PUBLIC",
    tryableInBrowser: true,
  },
  {
    method: "GET",
    path: "/api/v1/auth/thaid/start",
    tag: "Identity & RBAC",
    summaryTh: "เริ่มต้นกระบวนการยืนยันตัวตนดิจิทัล OAuth 2.0 / OIDC ผ่านแอปพลิเคชัน ThaID (กรมการปกครอง)",
    authRequired: "PUBLIC",
  },
  {
    method: "POST",
    path: "/api/v1/auth/otp/request",
    tag: "Identity & RBAC",
    summaryTh: "ขอรหัสยืนยันตัวตน SMS OTP สำหรับลงทะเบียนหรือเข้าสู่ระบบประชาชน/นิติบุคคล (พร้อม Rate Limit)",
    authRequired: "PUBLIC",
  },
  {
    method: "POST",
    path: "/api/v1/auth/otp/verify",
    tag: "Identity & RBAC",
    summaryTh: "ยืนยันรหัส OTP เข้ารหัสข้อมูลส่วนบุคคล AES-256-GCM ตาม PDPA และออกเซสชัน HttpOnly JWT",
    authRequired: "PUBLIC",
  },
  {
    method: "POST",
    path: "/api/v1/auth/staff/login",
    tag: "Identity & RBAC",
    summaryTh: "เข้าสู่ระบบเจ้าหน้าที่และผู้บริหาร อปท. พร้อมตรวจสอบสิทธิ์ RBAC และบันทึก Audit Log",
    authRequired: "PUBLIC",
  },
  {
    method: "GET",
    path: "/api/v1/me",
    tag: "Identity & RBAC",
    summaryTh: "ดึงข้อมูลผู้ใช้งานปัจจุบันแบบทำ Data Masking ตามมาตรฐาน PDPA",
    authRequired: "CITIZEN_OR_STAFF",
    tryableInBrowser: true,
  },
  {
    method: "GET",
    path: "/api/v1/services",
    tag: "Form Builder & Services",
    summaryTh:
      "ดึงรายการบริการ e-Service ที่เปิดใช้งาน พร้อม JSON Schema จาก Form Builder และขั้นตอน Workflow",
    authRequired: "PUBLIC",
    tryableInBrowser: true,
  },
  {
    method: "POST",
    path: "/api/v1/permits/calculate-fee",
    tag: "Building Permit (พ.ร.บ. ควบคุมอาคาร)",
    summaryTh: "คำนวณพื้นที่อาคารและอัตราค่าธรรมเนียมใบอนุญาต/ค่าตรวจแบบแปลนตามกฎกระทรวงอัตโนมัติ",
    authRequired: "PUBLIC",
    tryableInBrowser: true,
    sampleBody: {
      workType: "CONSTRUCTION",
      buildingUsageType: "RESIDENTIAL_SMALL",
      floorsCount: 2,
      totalAreaSqm: 180,
    },
  },
  {
    method: "POST",
    path: "/api/v1/documents/upload",
    tag: "Secure e-Document",
    summaryTh:
      "อัปโหลดโฉนด/แบบแปลน PDF, DWG, DXF พร้อมตรวจ Magic Bytes สแกนไวรัส และออก HMAC Signed Receipt",
    authRequired: "CITIZEN_OR_STAFF",
  },
  {
    method: "GET",
    path: "/api/v1/documents/{id}/download",
    tag: "Secure e-Document",
    summaryTh: "ดาวน์โหลดไฟล์เอกสารแนบจาก Private Bucket ภายใต้การตรวจสิทธิ์ RBAC และบันทึก Audit Log",
    authRequired: "CITIZEN_OR_STAFF",
  },
  {
    method: "GET",
    path: "/api/v1/applications",
    tag: "Building Permit (พ.ร.บ. ควบคุมอาคาร)",
    summaryTh: "ดึงรายการคำขออนุญาตของผู้ยื่นคำขอ (หรือรายการในระบบสำหรับเจ้าหน้าที่ตามสิทธิ์ RBAC)",
    authRequired: "CITIZEN_OR_STAFF",
    tryableInBrowser: true,
  },
  {
    method: "POST",
    path: "/api/v1/applications",
    tag: "Building Permit (พ.ร.บ. ควบคุมอาคาร)",
    summaryTh: "ยื่นคำขออนุญาตก่อสร้าง/ดัดแปลง/รื้อถอนออนไลน์ พร้อมคำนวณค่าธรรมเนียมฝั่ง Server และส่งแจ้งเตือน",
    authRequired: "CITIZEN_OR_STAFF",
  },
  {
    method: "POST",
    path: "/api/v1/applications/{id}/resubmit",
    tag: "Building Permit (พ.ร.บ. ควบคุมอาคาร)",
    summaryTh: "ประชาชนส่งเอกสารและแบบแปลนฉบับแก้ไขกลับเข้าสู่ขั้นตอนการพิจารณาเมื่อถูกตีกลับ",
    authRequired: "CITIZEN_OR_STAFF",
  },
  {
    method: "POST",
    path: "/api/v1/documents/{id}/markups",
    tag: "Digital Review & Workflow",
    summaryTh: "เจ้าหน้าที่ปักหมุดข้อคิดเห็นและจุดสั่งแก้ไขระบุเลขหน้าและพิกัด (X%, Y%) บนแบบแปลน PDF",
    authRequired: "OFFICER_RBAC",
  },
  {
    method: "PATCH",
    path: "/api/v1/markups/{markupId}",
    tag: "Digital Review & Workflow",
    summaryTh: "อัปเดตสถานะการตรวจจุดแก้ไขบนแบบแปลน (Resolved / Unresolved)",
    authRequired: "OFFICER_RBAC",
  },
  {
    method: "POST",
    path: "/api/v1/applications/{id}/workflow-action",
    tag: "Digital Review & Workflow",
    summaryTh:
      "บันทึกผลพิจารณา (เห็นชอบส่งต่อสายงาน / ตีกลับแก้ไข / ไม่อนุญาต) และออกใบ อ.1 PDF อัตโนมัติในขั้นสุดท้าย",
    authRequired: "OFFICER_RBAC",
  },
  {
    method: "GET",
    path: "/api/v1/permits/{permitId}/download",
    tag: "e-Signature & QR Verification",
    summaryTh: "ดาวน์โหลดไฟล์ PDF ใบอนุญาต อ.1 ที่ลงนามดิจิทัล พร้อมตรวจสอบค่าความสมบูรณ์ SHA-256 ก่อนส่งไฟล์",
    authRequired: "PUBLIC",
  },
  {
    method: "GET",
    path: "/api/v1/verify/{token}",
    tag: "e-Signature & QR Verification",
    summaryTh: "Open API สาธารณะตรวจสอบความถูกต้องของใบอนุญาต อ.1 และลายมือชื่อดิจิทัลผ่านรหัส QR Token",
    authRequired: "PUBLIC",
  },
  {
    method: "GET",
    path: "/api/v1/notifications",
    tag: "Notifications",
    summaryTh: "ดึงรายการประวัติการแจ้งเตือนหลายช่องทาง (Web In-App, Email, SMS, LINE OA)",
    authRequired: "CITIZEN_OR_STAFF",
    tryableInBrowser: true,
  },
  {
    method: "POST",
    path: "/api/v1/admin/form-templates",
    tag: "Platform Administration",
    summaryTh: "สร้างบริการใหม่หรือเผยแพร่ Dynamic Form Builder เวอร์ชันใหม่ (Immutable Schema Versioning)",
    authRequired: "SYSTEM_ADMIN",
  },
  {
    method: "PUT",
    path: "/api/v1/admin/workflows/{id}",
    tag: "Platform Administration",
    summaryTh: "ปรับแต่งลำดับขั้นตอนสายงานอนุมัติ ตำแหน่งผู้รับผิดชอบ และกรอบเวลา SLA",
    authRequired: "SYSTEM_ADMIN",
  },
  {
    method: "GET",
    path: "/api/v1/analytics/war-room",
    tag: "Executive & Audit",
    summaryTh: "ดึงสถิติภาพรวมผู้บริหาร อัตราการอนุมัติ รายได้ค่าธรรมเนียม และคอขวด SLA รายขั้นตอน",
    authRequired: "EXECUTIVE_OR_ADMIN",
    tryableInBrowser: true,
  },
  {
    method: "GET",
    path: "/api/v1/admin/audit-export",
    tag: "Executive & Audit",
    summaryTh: "ส่งออกบันทึกประวัติการใช้งานระบบ (Audit & Traffic Logs >= 90 วัน) ตาม พ.ร.บ. คอมพิวเตอร์ฯ",
    authRequired: "SYSTEM_ADMIN",
  },
];

export function buildOpenApi31Document(baseUrl = "http://localhost:3000") {
  const pathsObject: Record<string, Record<string, unknown>> = {};

  for (const ep of OPENAPI_ENDPOINTS_CATALOG) {
    const methodLower = ep.method.toLowerCase();
    const existingPath = pathsObject[ep.path] ?? {};
    existingPath[methodLower] = {
      tags: [ep.tag],
      summary: ep.summaryTh,
      security: ep.authRequired === "PUBLIC" ? [] : [{ SessionCookieAuth: [] }],
      responses: {
        "200": {
          description: "Standard Government Open API Envelope Response",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StandardSuccessEnvelope" },
            },
          },
        },
        "401": {
          description: "Unauthorized / Session Required",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StandardErrorEnvelope" },
            },
          },
        },
        "403": {
          description: "Forbidden by Municipal RBAC or CSRF Guard",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StandardErrorEnvelope" },
            },
          },
        },
      },
    };
    pathsObject[ep.path] = existingPath;
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Government Digital Service Platform & e-Filing Building Permit Open API",
      version: "1.0.0",
      description:
        "มาตรฐาน Open API (RESTful) สำหรับแพลตฟอร์มบริการดิจิทัลองค์กรปกครองส่วนท้องถิ่น และระบบยื่นแบบขออนุญาตก่อสร้างออนไลน์ (ใบ อ.1) ตามมาตรฐาน สกมช. และ PDPA",
    },
    servers: [{ url: baseUrl, description: "Primary Municipal e-Service Server" }],
    components: {
      securitySchemes: {
        SessionCookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "gov_eservice_session",
          description: "HttpOnly HS256 Signed JWT Session Cookie",
        },
      },
      schemas: {
        StandardSuccessEnvelope: {
          type: "object",
          required: ["success", "data", "meta"],
          properties: {
            success: { type: "boolean", const: true },
            data: { type: "object" },
            meta: {
              type: "object",
              properties: {
                requestId: { type: "string" },
                timestamp: { type: "string", format: "date-time" },
              },
            },
          },
        },
        StandardErrorEnvelope: {
          type: "object",
          required: ["success", "error", "meta"],
          properties: {
            success: { type: "boolean", const: false },
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
              },
            },
            meta: {
              type: "object",
              properties: {
                requestId: { type: "string" },
                timestamp: { type: "string", format: "date-time" },
              },
            },
          },
        },
      },
    },
    paths: pathsObject,
  };
}
