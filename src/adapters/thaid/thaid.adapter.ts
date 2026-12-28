export const THAID_STATE_COOKIE = "gov_thaid_oauth_state";

export interface ThaIDVerifiedIdentity {
  thaidSubjectId: string;
  citizenId: string;
  fullNameTh: string;
  fullNameEn: string;
  phone: string;
}

export interface MockThaIDProfile extends ThaIDVerifiedIdentity {
  code: string;
  labelTh: string;
}

// Checksum-verified 13-digit Thai Citizen IDs for local development & UAT
const MOCK_THAID_PROFILES: MockThaIDProfile[] = [
  {
    code: "mock_thaid_somchai",
    thaidSubjectId: "thaid_mock_1100700123455",
    citizenId: "1100700123455",
    fullNameTh: "นายสมชาย ใจดี",
    fullNameEn: "Mr. Somchai Jaidee",
    phone: "0812345678",
    labelTh: "ประชาชนทั่วไป (เจ้าของที่ดินยื่นขออนุญาตสร้างบ้าน)",
  },
  {
    code: "mock_thaid_pimchanok",
    thaidSubjectId: "thaid_mock_1100700543217",
    citizenId: "1100700543217",
    fullNameTh: "นางสาวพิมพ์ชนก สุขสวัสดิ์",
    fullNameEn: "Ms. Pimchanok Suksawat",
    phone: "0898765432",
    labelTh: "ประชาชนทั่วไป (ยื่นขอดัดแปลงอาคารพาณิชย์)",
  },
];

export interface ThaIDProvider {
  readonly mode: "mock" | "production";
  getAuthorizationUrl(state: string): string;
  listMockProfiles(): MockThaIDProfile[];
  exchangeAuthorizationCode(code: string): Promise<ThaIDVerifiedIdentity>;
}

class MockThaIDAdapter implements ThaIDProvider {
  public readonly mode = "mock" as const;

  public getAuthorizationUrl(state: string): string {
    return `/thaid-mock?state=${encodeURIComponent(state)}`;
  }

  public listMockProfiles(): MockThaIDProfile[] {
    return MOCK_THAID_PROFILES;
  }

  public async exchangeAuthorizationCode(code: string): Promise<ThaIDVerifiedIdentity> {
    const profile = MOCK_THAID_PROFILES.find((item) => item.code === code);
    if (!profile) {
      throw new Error("รหัสยืนยันตัวตน ThaID (Mock) ไม่ถูกต้องหรือหมดอายุ");
    }
    return {
      thaidSubjectId: profile.thaidSubjectId,
      citizenId: profile.citizenId,
      fullNameTh: profile.fullNameTh,
      fullNameEn: profile.fullNameEn,
      phone: profile.phone,
    };
  }
}

class ProductionDopaThaIDAdapter implements ThaIDProvider {
  public readonly mode = "production" as const;

  public getAuthorizationUrl(state: string): string {
    const authUrl = process.env.THAID_AUTH_URL;
    const clientId = process.env.THAID_CLIENT_ID;
    const redirectUri = process.env.THAID_REDIRECT_URI;
    if (!authUrl || !clientId || !redirectUri) {
      throw new Error("Missing THAID_AUTH_URL, THAID_CLIENT_ID, or THAID_REDIRECT_URI.");
    }
    const url = new URL(authUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", "openid pid name given_name family_name");
    url.searchParams.set("state", state);
    return url.toString();
  }

  public listMockProfiles(): MockThaIDProfile[] {
    return [];
  }

  public async exchangeAuthorizationCode(_code: string): Promise<ThaIDVerifiedIdentity> {
    throw new Error(
      "Production DOPA ThaID OIDC exchange requires live GDCC/DOPA credentials configured in .env.",
    );
  }
}

export function getThaIDProvider(): ThaIDProvider {
  if (process.env.THAID_PROVIDER_MODE === "production") {
    return new ProductionDopaThaIDAdapter();
  }
  return new MockThaIDAdapter();
}
