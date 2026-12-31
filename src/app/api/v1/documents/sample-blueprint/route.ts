import fs from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";

/**
 * GET /api/v1/documents/sample-blueprint
 * Generates a 100% valid A4 architectural floor-plan PDF (with real xref table & Thai Sarabun text)
 * for development/UAT testing of the upload scanner and blueprint viewer.
 */
export async function GET() {
  const fontsDir = path.resolve(process.cwd(), "src", "assets", "fonts");
  const [reg, bld] = await Promise.all([
    fs.readFile(path.join(fontsDir, "Sarabun-Regular.ttf")),
    fs.readFile(path.join(fontsDir, "Sarabun-Bold.ttf")),
  ]);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const fontReg = await pdfDoc.embedFont(reg, { subset: true });
  const fontBold = await pdfDoc.embedFont(bld, { subset: true });

  const page = pdfDoc.addPage([841.89, 595.28]); // A4 Landscape architectural sheet
  const blueprintBlue = rgb(0.08, 0.24, 0.45);
  const lightGrid = rgb(0.86, 0.9, 0.95);

  // Sheet Border & Title Block
  page.drawRectangle({
    x: 24,
    y: 24,
    width: 793.89,
    height: 547.28,
    borderColor: blueprintBlue,
    borderWidth: 1.8,
  });

  for (let gx = 64; gx < 620; gx += 40) {
    page.drawLine({
      start: { x: gx, y: 40 },
      end: { x: gx, y: 550 },
      thickness: 0.4,
      color: lightGrid,
    });
  }
  for (let gy = 60; gy < 550; gy += 40) {
    page.drawLine({
      start: { x: 40, y: gy },
      end: { x: 620, y: gy },
      thickness: 0.4,
      color: lightGrid,
    });
  }

  // Sample Floor Plan Walls & Setback Lines
  page.drawRectangle({
    x: 90,
    y: 90,
    width: 460,
    height: 390,
    borderColor: rgb(0.55, 0.62, 0.7),
    borderWidth: 1,
  });
  page.drawText("แนวเขตที่ดิน (Property Boundary) — ระยะร่นรอบอาคาร >= 2.00 ม.", {
    x: 96,
    y: 488,
    size: 10,
    font: fontReg,
    color: blueprintBlue,
  });

  page.drawRectangle({
    x: 150,
    y: 145,
    width: 340,
    height: 270,
    borderColor: blueprintBlue,
    borderWidth: 2.2,
  });
  page.drawLine({
    start: { x: 320, y: 145 },
    end: { x: 320, y: 415 },
    thickness: 1.5,
    color: blueprintBlue,
  });
  page.drawLine({
    start: { x: 150, y: 280 },
    end: { x: 490, y: 280 },
    thickness: 1.5,
    color: blueprintBlue,
  });

  page.drawText("โถงรับแขก (Living Area)", {
    x: 185,
    y: 210,
    size: 11,
    font: fontBold,
    color: blueprintBlue,
  });
  page.drawText("ห้องอาหาร & ครัว", {
    x: 365,
    y: 210,
    size: 11,
    font: fontBold,
    color: blueprintBlue,
  });
  page.drawText("ห้องนอน 1 (Master)", {
    x: 190,
    y: 345,
    size: 11,
    font: fontBold,
    color: blueprintBlue,
  });
  page.drawText("ห้องน้ำ & บันได ค.ส.ล.", {
    x: 360,
    y: 345,
    size: 11,
    font: fontBold,
    color: blueprintBlue,
  });

  // Right Engineering Title Block
  page.drawRectangle({
    x: 635,
    y: 24,
    width: 182.89,
    height: 547.28,
    borderColor: blueprintBlue,
    borderWidth: 1.4,
  });
  page.drawText("แบบแปลนประกอบคำขอ ข.1", {
    x: 648,
    y: 535,
    size: 12,
    font: fontBold,
    color: blueprintBlue,
  });
  page.drawText("ผังบริเวณและแปลนพื้นชั้นที่ 1", {
    x: 648,
    y: 514,
    size: 10.5,
    font: fontReg,
    color: blueprintBlue,
  });
  page.drawText("มาตราส่วน 1 : 100  |  แผ่นที่ A-01", {
    x: 648,
    y: 494,
    size: 9.5,
    font: fontReg,
    color: blueprintBlue,
  });

  const pdfBytes = await pdfDoc.save();
  return new Response(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "no-store",
    },
  });
}
