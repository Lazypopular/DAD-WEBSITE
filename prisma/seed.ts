import { AccountType, IdentityProvider, PrismaClient, RoleCode } from "@prisma/client";
import { blindIndexPii, encryptPii, getCitizenIdLast4, maskPhone } from "../src/lib/crypto";
import { hashSecret } from "../src/lib/password";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log(
    "[Seed] Seeding Municipal Organization, RBAC Roles, Workflow & Building Permit A1...",
  );

  // 1. Municipal Departments (กอง/สำนัก ของ อปท.)
  const engineeringDept = await prisma.department.upsert({
    where: { code: "ENGINEERING" },
    update: { nameTh: "กองช่าง", nameEn: "Bureau of Engineering" },
    create: {
      code: "ENGINEERING",
      nameTh: "กองช่าง",
      nameEn: "Bureau of Engineering",
    },
  });

  const clerkDept = await prisma.department.upsert({
    where: { code: "MUNICIPAL_OFFICE" },
    update: { nameTh: "สำนักปลัดเทศบาล", nameEn: "Office of the Municipal Clerk" },
    create: {
      code: "MUNICIPAL_OFFICE",
      nameTh: "สำนักปลัดเทศบาล",
      nameEn: "Office of the Municipal Clerk",
    },
  });

  const executiveDept = await prisma.department.upsert({
    where: { code: "EXECUTIVE" },
    update: { nameTh: "คณะผู้บริหารท้องถิ่น", nameEn: "Municipal Executive Office" },
    create: {
      code: "EXECUTIVE",
      nameTh: "คณะผู้บริหารท้องถิ่น",
      nameEn: "Municipal Executive Office",
    },
  });

  const itDept = await prisma.department.upsert({
    where: { code: "DIGITAL_ADMIN" },
    update: { nameTh: "ศูนย์บริการดิจิทัลและสารสนเทศ", nameEn: "Digital Service & IT Center" },
    create: {
      code: "DIGITAL_ADMIN",
      nameTh: "ศูนย์บริการดิจิทัลและสารสนเทศ",
      nameEn: "Digital Service & IT Center",
    },
  });

  // 2. Seed Municipal Staff Accounts (ครบตามสายงานอนุมัติ TOR ข้อ 2.2)
  const defaultStaffPasswordHash = await hashSecret("GovStaff@2569");

  const staffUsers = [
    {
      id: "seed_staff_engineer",
      email: "engineer@municipality.go.th",
      fullNameTh: "นายวิศรุต ตรวจแบบ",
      positionTitle: "นายช่างโยธาชำนาญงาน (ผู้ตรวจแบบ)",
      role: RoleCode.ENGINEER_REVIEWER,
      accountType: AccountType.OFFICER,
      departmentId: engineeringDept.id,
      canSignPermit: false,
    },
    {
      id: "seed_staff_head",
      email: "head.building@municipality.go.th",
      fullNameTh: "นางสาวศิริพร ควบคุมอาคาร",
      positionTitle: "หัวหน้าฝ่ายควบคุมอาคารและผังเมือง",
      role: RoleCode.SECTION_HEAD,
      accountType: AccountType.OFFICER,
      departmentId: engineeringDept.id,
      canSignPermit: false,
    },
    {
      id: "seed_staff_director",
      email: "director.eng@municipality.go.th",
      fullNameTh: "นายพงศ์ศักดิ์ ช่างหลวง",
      positionTitle: "ผู้อำนวยการกองช่าง",
      role: RoleCode.DIVISION_DIRECTOR,
      accountType: AccountType.OFFICER,
      departmentId: engineeringDept.id,
      canSignPermit: false,
    },
    {
      id: "seed_staff_clerk",
      email: "clerk@municipality.go.th",
      fullNameTh: "นายเกรียงไกร บริหารท้องถิ่น",
      positionTitle: "ปลัดเทศบาล",
      role: RoleCode.MUNICIPAL_CLERK,
      accountType: AccountType.OFFICER,
      departmentId: clerkDept.id,
      canSignPermit: false,
    },
    {
      id: "seed_staff_mayor",
      email: "mayor@municipality.go.th",
      fullNameTh: "นายธนากร พัฒนาเมือง",
      positionTitle: "นายกเทศมนตรี (ผู้มีอำนาจลงนามใบอนุญาต อ.1)",
      role: RoleCode.MAYOR_APPROVER,
      accountType: AccountType.OFFICER,
      departmentId: executiveDept.id,
      canSignPermit: true,
    },
    {
      id: "seed_staff_admin",
      email: "admin@municipality.go.th",
      fullNameTh: "ผู้ดูแลระบบกลาง แพลตฟอร์มดิจิทัล",
      positionTitle: "นักวิชาการคอมพิวเตอร์ชำนาญการ",
      role: RoleCode.SYSTEM_ADMIN,
      accountType: AccountType.ADMIN,
      departmentId: itDept.id,
      canSignPermit: false,
    },
  ];

  for (const staff of staffUsers) {
    await prisma.user.upsert({
      where: { email: staff.email },
      update: {
        fullNameTh: staff.fullNameTh,
        positionTitle: staff.positionTitle,
        role: staff.role,
        accountType: staff.accountType,
        departmentId: staff.departmentId,
        canSignPermit: staff.canSignPermit,
      },
      create: {
        ...staff,
        passwordHash: defaultStaffPasswordHash,
        identityProvider: IdentityProvider.STAFF_CREDENTIALS,
        verifiedAt: new Date(),
        pdpaConsentedAt: new Date(),
      },
    });
  }

  // 3. Seed Demo Verified Citizen Account (Valid 13-digit Thai ID checksum: 1100500000018 -> check sum!)
  // Let's compute a valid 13-digit test Citizen ID: 1100700123455
  const demoCitizenId = "1100700123455";
  const demoPhone = "0812345678";
  await prisma.user.upsert({
    where: { citizenIdHash: blindIndexPii(demoCitizenId) },
    update: {
      fullNameTh: "นายสมชาย ใจดี (ประชาชนผู้ยื่นคำขอ)",
    },
    create: {
      id: "seed_citizen_somchai",
      accountType: AccountType.CITIZEN,
      role: RoleCode.CITIZEN,
      fullNameTh: "นายสมชาย ใจดี (ประชาชนผู้ยื่นคำขอ)",
      email: "somchai.citizen@example.com",
      citizenIdEncrypted: encryptPii(demoCitizenId),
      citizenIdHash: blindIndexPii(demoCitizenId),
      citizenIdLast4: getCitizenIdLast4(demoCitizenId),
      phoneEncrypted: encryptPii(demoPhone),
      phoneMasked: maskPhone(demoPhone),
      identityProvider: IdentityProvider.THAID,
      thaidSubjectId: "thaid_mock_1100700123455",
      verifiedAt: new Date(),
      pdpaConsentedAt: new Date(),
    },
  });

  // 4. Seed Standard Municipal Building Permit Workflow (5 Steps per TOR Section 2.2)
  const permitWorkflow = await prisma.workflowDefinition.upsert({
    where: { code: "WF_BUILDING_PERMIT_A1" },
    update: {
      nameTh: "กระบวนการพิจารณาอนุญาตก่อสร้าง ดัดแปลง รื้อถอนอาคาร (ใบ อ.1)",
    },
    create: {
      code: "WF_BUILDING_PERMIT_A1",
      nameTh: "กระบวนการพิจารณาอนุญาตก่อสร้าง ดัดแปลง รื้อถอนอาคาร (ใบ อ.1)",
      description: "เส้นทางเดินเอกสารมาตรฐานตาม พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522 ขององค์กรปกครองส่วนท้องถิ่น",
      version: 1,
    },
  });

  const workflowSteps = [
    {
      stepOrder: 1,
      stepKey: "ENGINEER_INSPECTION",
      nameTh: "นายช่างผู้ตรวจแบบ ตรวจสอบความครบถ้วนของเอกสารและแบบแปลน",
      requiredRole: RoleCode.ENGINEER_REVIEWER,
      departmentCode: "ENGINEERING",
      slaHours: 72,
      allowReturnForRevision: true,
      requiresDigitalSignature: false,
    },
    {
      stepOrder: 2,
      stepKey: "SECTION_HEAD_REVIEW",
      nameTh: "หัวหน้าฝ่ายควบคุมอาคาร/นายช่างตรวจร่วม พิจารณาความถูกต้องตามกฎหมาย",
      requiredRole: RoleCode.SECTION_HEAD,
      departmentCode: "ENGINEERING",
      slaHours: 48,
      allowReturnForRevision: true,
      requiresDigitalSignature: false,
    },
    {
      stepOrder: 3,
      stepKey: "DIRECTOR_ENDORSEMENT",
      nameTh: "ผู้อำนวยการกองช่าง เห็นชอบผลการตรวจพิจารณา",
      requiredRole: RoleCode.DIVISION_DIRECTOR,
      departmentCode: "ENGINEERING",
      slaHours: 24,
      allowReturnForRevision: true,
      requiresDigitalSignature: false,
    },
    {
      stepOrder: 4,
      stepKey: "CLERK_SCREENING",
      nameTh: "ปลัดองค์กรปกครองส่วนท้องถิ่น กลั่นกรองก่อนเสนอผู้บริหาร",
      requiredRole: RoleCode.MUNICIPAL_CLERK,
      departmentCode: "MUNICIPAL_OFFICE",
      slaHours: 24,
      allowReturnForRevision: true,
      requiresDigitalSignature: false,
    },
    {
      stepOrder: 5,
      stepKey: "MAYOR_APPROVAL_SIGN",
      nameTh: "นายก อปท. อนุมัติและลงลายมือชื่อดิจิทัลออกใบอนุญาต (ใบ อ.1)",
      requiredRole: RoleCode.MAYOR_APPROVER,
      departmentCode: "EXECUTIVE",
      slaHours: 24,
      allowReturnForRevision: false,
      requiresDigitalSignature: true,
    },
  ];

  for (const step of workflowSteps) {
    await prisma.workflowStep.upsert({
      where: {
        workflowId_stepOrder: {
          workflowId: permitWorkflow.id,
          stepOrder: step.stepOrder,
        },
      },
      update: step,
      create: {
        workflowId: permitWorkflow.id,
        ...step,
      },
    });
  }

  // 5. Seed Default Form Builder Service & Schema for "คำขออนุญาตก่อสร้าง ดัดแปลง รื้อถอน หรือเคลื่อนย้ายอาคาร (ข.1 -> ใบ อ.1)"
  const buildingService = await prisma.serviceDefinition.upsert({
    where: { code: "BUILDING_PERMIT_A1" },
    update: {
      activeWorkflowId: permitWorkflow.id,
    },
    create: {
      code: "BUILDING_PERMIT_A1",
      nameTh: "คำขออนุญาตก่อสร้าง ดัดแปลง รื้อถอน หรือเคลื่อนย้ายอาคาร (ข.1 / ใบ อ.1)",
      categoryTh: "งานควบคุมอาคารและผังเมือง (กองช่าง)",
      descriptionTh:
        "บริการยื่นแบบแปลนและขออนุญาตก่อสร้างออนไลน์ตาม พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522 พร้อมคำนวณค่าธรรมเนียมและออกใบอนุญาตดิจิทัล",
      activeWorkflowId: permitWorkflow.id,
    },
  });

  await prisma.formTemplateVersion.upsert({
    where: {
      serviceId_version: {
        serviceId: buildingService.id,
        version: 1,
      },
    },
    update: { isPublished: true },
    create: {
      serviceId: buildingService.id,
      version: 1,
      isPublished: true,
      schemaJson: {
        wizardSteps: [
          { key: "applicant", titleTh: "ข้อมูลผู้ขออนุญาต" },
          { key: "location", titleTh: "สถานที่ตั้งและเอกสารสิทธิ์ที่ดิน" },
          { key: "building", titleTh: "ลักษณะอาคารและการคำนวณค่าธรรมเนียม" },
          { key: "documents", titleTh: "แนบเอกสารรับรองและไฟล์แบบแปลน (PDF / CAD)" },
        ],
      },
      feeRuleJson: {
        permitIssueFeeBaht: {
          CONSTRUCTION: 20,
          MODIFICATION: 10,
          DEMOLITION: 10,
          RELOCATION: 10,
          CHANGE_OF_USE: 20,
        },
        inspectionRatePerSqmBaht: {
          RESIDENTIAL_UP_TO_3_FLOORS: 0.5,
          COMMERCIAL_OR_INDUSTRIAL: 2.0,
          LARGE_OR_HIGH_RISE: 4.0,
        },
      },
    },
  });

  console.log("[Seed] Completed successfully.");
}

main()
  .catch((error) => {
    console.error("[Seed] Failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
