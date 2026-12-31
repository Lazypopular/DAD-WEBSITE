import { BookOpenCheck } from "lucide-react";
import { OPENAPI_ENDPOINTS_CATALOG } from "@/modules/openapi/openapi-spec";
import { ApiExplorerClient } from "@/components/openapi/ApiExplorerClient";

export default function OpenApiDocsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-start gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gov-navy text-gov-gold shadow">
          <BookOpenCheck className="h-6 w-6" />
        </div>
        <div>
          <span className="inline-block rounded-full bg-teal-50 px-3 py-0.5 text-xs font-bold text-gov-teal ring-1 ring-gov-teal/20">
            OpenAPI 3.1.0 Standard • Government Interoperability
          </span>
          <h1 className="mt-1.5 text-2xl font-bold text-gov-navy sm:text-3xl">
            เอกสารจำเพาะ RESTful Open API สำหรับเชื่อมโยงระบบภาครัฐ
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            ออกแบบตามคุณลักษณะเฉพาะทางเทคนิค TOR ข้อ 3
            เพื่อรองรับการเชื่อมโยงข้อมูลกับหน่วยงานภาครัฐภายนอกภายใต้มาตรฐานความมั่นคงปลอดภัย สกมช. และ PDPA
          </p>
        </div>
      </div>

      <ApiExplorerClient endpoints={OPENAPI_ENDPOINTS_CATALOG} />
    </div>
  );
}
