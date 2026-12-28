// فحص توليد PDF الشهادة بنفس دالة الواجهة (buildCertificatePdf +
// validateCertificatePdf) مع صورة JPEG حقيقية، وكتابة الناتج لفحصه
// بـ pdfinfo/pdftoppm خارجيًا. الرسم البصري على Canvas يبقى في المتصفح.
import { buildCertificatePdf, validateCertificatePdf, PDF_PAGE_WIDTH, PDF_PAGE_HEIGHT } from "../client/src/cert-render";

const jpeg = new Uint8Array(await Bun.file(new URL("./fixtures/cert-test.jpg", import.meta.url)).arrayBuffer());
const cert = {
  id: "cert-test", userId: "user-test", kind: "level", status: "valid", level: "A1",
  code: "BASH-A1-2026-TEST01", studentName: "طالب اختبار الشهادة",
  academyAr: "أكاديمية الإنجليزية الأساسية", academyEn: "Basic English Academy",
  courseAr: "الإنجليزية العامة", courseEn: "General English",
  levelAr: "المبتدئ A1", levelEn: "Beginner A1", score: 95,
  startedAt: null, completedAt: new Date().toISOString(),
  issuedAt: new Date().toISOString(), issueSource: "auto",
};
const pdf = buildCertificatePdf(jpeg, cert as any);
const v = validateCertificatePdf(pdf, jpeg);
console.log(JSON.stringify({ bytes: pdf.length, page: [PDF_PAGE_WIDTH, PDF_PAGE_HEIGHT], validation: v }, null, 2));
if (!v.ok) throw new Error(`PDF validation failed: ${JSON.stringify(v)}`);
const out = process.env.OUT || "/tmp/bash-cert-test.pdf";
await Bun.write(out, pdf);
console.log(`CERT-PDF OK -> ${out}`);
