// رسم شهادة الإكمال على Canvas بدقة عالية (2970×2100، نسبة A4 أفقي)
// ثم تغليفها في ملف PDF أحادي الصفحة بمقاس A4 Landscape حقيقي.
// الرسم بالمتصفح يضمن تشكيل العربية واتصال حروفها واتجاه RTL كما يظهر
// للطالب تمامًا، بلا انقلاب أو انفصال، على الهاتف والكمبيوتر والطباعة.

import { qrModules } from "./qrcode";

export interface CertSnapshot {
  id: string;
  userId: string;
  kind: string;
  status: string;
  level: string;
  code: string;
  studentName: string;
  academyAr: string;
  academyEn: string;
  courseAr: string;
  courseEn: string;
  levelAr: string;
  levelEn: string;
  score: number | null;
  startedAt: string | null;
  completedAt: string;
  issuedAt: string;
  issueSource: string;
}

export interface CertTemplate {
  version: number;
  platformNameAr: string;
  platformNameEn: string;
  titleEn: string;
  titleAr: string;
  certifyAr: string;
  certifyEn: string;
  bodyAr: string;
  bodyEn: string;
  footerAr: string;
  signatoryName: string;
  signatoryTitleAr: string;
  signatoryTitleEn: string;
  primaryColor: string;
  accentColor: string;
  paperColor: string;
  fontFamily: string;
  verifyBaseUrl: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  stampUrl: string | null;
}

export const CERT_WIDTH = 2970;
export const CERT_HEIGHT = 2100;

const AR_FONTS: Record<string, string> = {
  kufi: '"Noto Kufi Arabic","Segoe UI",Tahoma,system-ui,sans-serif',
  naskh: '"Noto Naskh Arabic","Traditional Arabic","Amiri",Georgia,serif',
  serif: 'Georgia,"Noto Naskh Arabic","Traditional Arabic",serif',
};
const EN_FONT = 'Georgia,"Times New Roman",serif';
const INK = "#1c2b24";
const MUTED = "#5a6a61";

const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

function fontFor(template: CertTemplate, text: string, size: number, weight = 700): string {
  const family = hasArabic(text)
    ? (AR_FONTS[template.fontFamily] ?? AR_FONTS.kufi)
    : EN_FONT;
  return `${weight} ${size}px ${family}`;
}

function fitSize(
  ctx: CanvasRenderingContext2D,
  template: CertTemplate,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  weight = 700,
): number {
  let size = start;
  ctx.font = fontFor(template, text, size, weight);
  while (size > min && ctx.measureText(text).width > maxWidth) {
    size -= 4;
    ctx.font = fontFor(template, text, size, weight);
  }
  return size;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    // إن تبقّت كلمات بعد آخر سطر نضمّها إليه ثم نصغّر الخط عند الرسم
    const used = lines.join(" ").split(/\s+/).filter(Boolean).length
      + current.split(/\s+/).filter(Boolean).length;
    if (used < words.length) current = `${current} ${words.slice(used).join(" ")}`;
    lines.push(current);
  }
  return lines.length ? lines : [text];
}

function drawCentered(
  ctx: CanvasRenderingContext2D,
  template: CertTemplate,
  text: string,
  cx: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  maxWidth = 2400,
  minSize = 24,
): number {
  const fitted = fitSize(ctx, template, text, maxWidth, size, minSize, weight);
  ctx.font = fontFor(template, text, fitted, weight);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = hasArabic(text) ? "rtl" : "ltr";
  ctx.fillText(text, cx, y);
  return fitted;
}

function fillBody(template: CertTemplate, cert: CertSnapshot, ar: boolean): string {
  const raw = ar ? template.bodyAr : template.bodyEn;
  return raw
    .replaceAll("{name}", cert.studentName)
    .replaceAll("{level}", ar ? cert.levelAr : cert.levelEn)
    .replaceAll("{course}", ar ? cert.courseAr : cert.courseEn)
    .replaceAll("{academy}", ar ? cert.academyAr : cert.academyEn);
}

export function formatCertDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG-u-ca-gregory-nu-latn", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Khartoum",
  }).format(d);
}
export function formatCertDateEn(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Khartoum",
  }).format(d);
}

async function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(null), 8000);
    img.crossOrigin = "anonymous";
    img.onload = () => { window.clearTimeout(timer); resolve(img); };
    img.onerror = () => { window.clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number, cy: number, maxW: number, maxH: number,
) {
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

/** شعار افتراضي مرسوم: درع أخضر بكتاب مفتوح ونجمة ذهبية. */
function drawEmblem(
  ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number,
  primary: string, accent: string,
) {
  const r = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = primary;
  ctx.fill();
  ctx.lineWidth = size * 0.035;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.lineWidth = size * 0.012;
  ctx.stroke();
  // كتاب مفتوح
  const bw = size * 0.52; const bh = size * 0.34; const by = cy + size * 0.04;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(cx, by - bh * 0.32);
  ctx.quadraticCurveTo(cx - bw * 0.28, by - bh * 0.55, cx - bw / 2, by - bh * 0.38);
  ctx.lineTo(cx - bw / 2, by + bh * 0.42);
  ctx.quadraticCurveTo(cx - bw * 0.28, by + bh * 0.22, cx, by + bh * 0.45);
  ctx.quadraticCurveTo(cx + bw * 0.28, by + bh * 0.22, cx + bw / 2, by + bh * 0.42);
  ctx.lineTo(cx + bw / 2, by - bh * 0.38);
  ctx.quadraticCurveTo(cx + bw * 0.28, by - bh * 0.55, cx, by - bh * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = size * 0.016;
  ctx.beginPath();
  ctx.moveTo(cx, by - bh * 0.32);
  ctx.lineTo(cx, by + bh * 0.45);
  ctx.stroke();
  // نجمة ذهبية فوق الكتاب
  const sx = cx; const sy = cy - size * 0.27; const sr = size * 0.085;
  ctx.fillStyle = accent;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? sr : sr * 0.45;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = sx + rad * Math.cos(ang);
    const py = sy + rad * Math.sin(ang);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** ختم افتراضي مرسوم إن لم ترفع الإدارة صورة ختم. */
function drawSeal(
  ctx: CanvasRenderingContext2D, template: CertTemplate,
  cx: number, cy: number, diameter: number,
) {
  const r = diameter / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = template.primaryColor;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = template.accentColor;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = template.primaryColor;
  ctx.stroke();
  drawCentered(ctx, template, template.platformNameAr, 0, -r * 0.68, 34, template.primaryColor, 800, diameter * 0.78, 20);
  drawCentered(ctx, template, "ختم المنصة", 0, -r * 0.18, 44, template.primaryColor, 900, diameter * 0.7, 24);
  drawCentered(ctx, template, "OFFICIAL SEAL", 0, r * 0.16, 30, template.accentColor, 700, diameter * 0.7, 18);
  drawCentered(ctx, template, template.platformNameEn, 0, r * 0.68, 24, template.primaryColor, 700, diameter * 0.78, 14);
  ctx.restore();
}

function drawCorner(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  sx: number, sy: number, accent: string, primary: string,
) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + sx * 150, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, y + sy * 150);
  ctx.stroke();
  ctx.fillStyle = primary;
  ctx.save();
  ctx.translate(x + sx * 34, y + sy * 34);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-13, -13, 26, 26);
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x + sx * 150, y, 9, 0, Math.PI * 2);
  ctx.arc(x, y + sy * 150, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface RenderOptions {
  sample?: boolean;
  verifyPayload?: string;
}

export interface RenderResult {
  canvas: HTMLCanvasElement;
  qrOk: boolean;
  usedLogo: boolean;
  usedSignature: boolean;
  usedStamp: boolean;
}

export async function renderCertificate(
  cert: CertSnapshot,
  template: CertTemplate,
  opts: RenderOptions = {},
): Promise<RenderResult> {
  const canvas = document.createElement("canvas");
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");
  const W = CERT_WIDTH; const H = CERT_HEIGHT; const cx = W / 2;
  const primary = template.primaryColor;
  const accent = template.accentColor;

  const [logo, signature, stamp] = await Promise.all([
    loadImage(template.logoUrl),
    loadImage(template.signatureUrl),
    loadImage(template.stampUrl),
  ]);

  // خلفية الورق
  ctx.fillStyle = template.paperColor;
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createRadialGradient(cx, H / 2, 300, cx, H / 2, 1900);
  grad.addColorStop(0, "rgba(255,255,255,0.65)");
  grad.addColorStop(1, "rgba(0,0,0,0.045)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // علامة مائية خفيفة خلف النص
  ctx.save();
  ctx.globalAlpha = 0.05;
  drawEmblem(ctx, cx, H / 2 + 60, 980, primary, accent);
  ctx.restore();

  // الإطار
  ctx.strokeStyle = primary;
  ctx.lineWidth = 14;
  ctx.strokeRect(52, 52, W - 104, H - 104);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(86, 86, W - 172, H - 172);
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(112, 112, W - 224, H - 224);
  drawCorner(ctx, 112, 112, 1, 1, accent, primary);
  drawCorner(ctx, W - 112, 112, -1, 1, accent, primary);
  drawCorner(ctx, 112, H - 112, 1, -1, accent, primary);
  drawCorner(ctx, W - 112, H - 112, -1, -1, accent, primary);

  // الشعار واسم المنصة
  if (logo) drawContain(ctx, logo, cx, 238, 340, 172);
  else drawEmblem(ctx, cx, 238, 164, primary, accent);
  drawCentered(ctx, template, template.platformNameAr, cx, 382, 66, primary, 900, 1800, 36);
  drawCentered(ctx, template, template.platformNameEn.toUpperCase(), cx, 434, 33, MUTED, 700, 2000, 20);

  // العنوان
  drawCentered(ctx, template, template.titleEn, cx, 542, 104, primary, 800, 2350, 52);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 520, 602);
  ctx.lineTo(cx - 46, 602);
  ctx.moveTo(cx + 46, 602);
  ctx.lineTo(cx + 520, 602);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, 602);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = accent;
  ctx.fillRect(-15, -15, 30, 30);
  ctx.restore();
  drawCentered(ctx, template, template.titleAr, cx, 672, 60, accent, 900, 1600, 34);

  // عبارة الشهادة
  drawCentered(ctx, template, template.certifyAr, cx, 758, 54, INK, 700, 2000, 32);
  drawCentered(ctx, template, template.certifyEn, cx, 806, 34, MUTED, 400, 1600, 22);

  // اسم الطالب — أبرز عنصر بعد العنوان، يصغّر أو يلتف لسطرين عند الطول
  const name = cert.studentName.trim() || "—";
  const nameMaxWidth = 2380;
  let nameBottom = 1010;
  const singleSize = fitSize(ctx, template, name, nameMaxWidth, 142, 66, 900);
  ctx.font = fontFor(template, name, singleSize, 900);
  if (ctx.measureText(name).width <= nameMaxWidth) {
    drawCentered(ctx, template, name, cx, 902, singleSize, primary, 900, nameMaxWidth, 40);
    nameBottom = 972;
  } else {
    ctx.font = fontFor(template, name, 104, 900);
    const lines = wrapLines(ctx, name, nameMaxWidth, 2);
    const size = Math.min(...lines.map((l) => fitSize(ctx, template, l, nameMaxWidth, 104, 48, 900)));
    lines.forEach((line, i) => {
      drawCentered(ctx, template, line, cx, 860 + i * 104, size, primary, 900, nameMaxWidth, 40);
    });
    nameBottom = 860 + lines.length * 104 - 28;
  }
  // زخرفة تحت الاسم
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 420, nameBottom);
  ctx.quadraticCurveTo(cx, nameBottom + 26, cx + 420, nameBottom);
  ctx.stroke();

  // نص الإكمال عربي ثم إنجليزي
  const bodyAr = fillBody(template, cert, true);
  ctx.font = fontFor(template, bodyAr, 52, 600);
  const arLines = wrapLines(ctx, bodyAr, 2280, 3);
  const arBase = arLines.length >= 3 ? 44 : 52;
  const arSize = Math.min(...arLines.map((l) => fitSize(ctx, template, l, 2280, arBase, 34, 600)));
  let y = nameBottom + 72;
  for (const line of arLines) {
    drawCentered(ctx, template, line, cx, y, arSize, INK, 600, 2280, 30);
    y += arLines.length >= 3 ? 56 : 68;
  }
  const bodyEn = fillBody(template, cert, false);
  ctx.font = fontFor(template, bodyEn, 38, 400);
  const enLines = wrapLines(ctx, bodyEn, 2280, 2);
  const enBase = enLines.length >= 2 ? 34 : 38;
  const enSize = Math.min(...enLines.map((l) => fitSize(ctx, template, l, 2280, enBase, 26, 400)));
  y += 4;
  for (const line of enLines) {
    drawCentered(ctx, template, line, cx, y, enSize, MUTED, 400, 2280, 24);
    y += enLines.length >= 2 ? 46 : 50;
  }

  // بطاقات الأكاديمية / الكورس / المستوى
  const chips: Array<{ label: string; value: string }> = [
    { label: "الأكاديمية · Academy", value: cert.academyAr },
    { label: "الكورس · Course", value: cert.courseAr },
    {
      label: cert.kind === "academy" ? "الإكمال · Completion" : "المستوى · Level",
      value: cert.levelAr,
    },
  ];
  const chipY = Math.max(y + 26, 1286);
  const chipW = 760; const chipH = 118; const gap = 44;
  const totalW = chipW * 3 + gap * 2;
  chips.forEach((chip, i) => {
    // ترتيب بصري من اليمين لليسار بما يناسب العربية
    const x = cx + totalW / 2 - chipW - i * (chipW + gap);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, chipY, chipW, chipH, 26);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    drawCentered(ctx, template, chip.label, x + chipW / 2, chipY + 34, 29, MUTED, 700, chipW - 60, 20);
    drawCentered(ctx, template, chip.value, x + chipW / 2, chipY + 80, 40, primary, 800, chipW - 56, 24);
  });

  // التواريخ والنتيجة
  const dateParts = [
    `تاريخ الإكمال: ${formatCertDate(cert.completedAt)}`,
    `تاريخ الإصدار: ${formatCertDate(cert.issuedAt)}`,
  ];
  if (cert.score !== null && Number.isFinite(cert.score)) {
    dateParts.push(`النتيجة: ${Math.round(cert.score)}%`);
  }
  drawCentered(ctx, template, dateParts.join("   ·   "), cx, chipY + chipH + 50, 38, INK, 700, 2300, 26);
  drawCentered(
    ctx, template,
    `Completed: ${formatCertDateEn(cert.completedAt)}   ·   Issued: ${formatCertDateEn(cert.issuedAt)}`,
    cx, chipY + chipH + 96, 30, MUTED, 400, 2300, 20,
  );

  const bottomY = chipY + chipH + 138;

  // QR ورقم الشهادة (يسار)
  const qrSize = Math.max(168, Math.min(292, 1830 - bottomY));
  const qrCx = 512;
  const qrTop = bottomY;
  const modules = qrModules(opts.verifyPayload || cert.code);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(qrCx - qrSize / 2 - 14, qrTop - 14, qrSize + 28, qrSize + 28, 22);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  if (modules) {
    const n = modules.length;
    const module = qrSize / (n + 8);
    ctx.fillStyle = "#10231a";
    modules.forEach((row, yy) => {
      row.forEach((dark, xx) => {
        if (dark) {
          ctx.fillRect(
            qrCx - qrSize / 2 + (xx + 4) * module,
            qrTop + (yy + 4) * module,
            Math.ceil(module), Math.ceil(module),
          );
        }
      });
    });
  } else {
    drawCentered(ctx, template, cert.code, qrCx, qrTop + qrSize / 2, 40, primary, 800, qrSize - 30, 22);
  }
  drawCentered(ctx, template, "امسح للتحقق · Scan to verify", qrCx, qrTop + qrSize + 48, 31, MUTED, 700, 560, 20);
  ctx.font = `700 38px "Courier New",monospace`;
  ctx.fillStyle = primary;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "ltr";
  ctx.fillText(cert.code, qrCx, qrTop + qrSize + 98);

  // الختم (وسط)
  const sealSize = qrSize + 18;
  if (stamp) drawContain(ctx, stamp, cx, bottomY + qrSize / 2 + 16, sealSize + 30, sealSize + 30);
  else drawSeal(ctx, template, cx, bottomY + qrSize / 2 + 16, sealSize);

  // التوقيع (يمين)
  const sigCx = W - 512;
  if (signature) {
    drawContain(ctx, signature, sigCx, bottomY + qrSize * 0.32, 560, Math.min(190, qrSize * 0.66));
  } else {
    ctx.save();
    ctx.translate(sigCx, bottomY + qrSize * 0.33);
    ctx.rotate((-4 * Math.PI) / 180);
    const sigText = template.signatoryName;
    const sigSize = fitSize(ctx, template, sigText, 540, 64, 34, 700);
    ctx.font = hasArabic(sigText)
      ? `italic 700 ${sigSize}px ${AR_FONTS[template.fontFamily] ?? AR_FONTS.kufi}`
      : `italic 700 ${sigSize}px "Segoe Script","Brush Script MT",cursive`;
    ctx.fillStyle = primary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = hasArabic(sigText) ? "rtl" : "ltr";
    ctx.fillText(sigText, 0, 0);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-230, 52);
    ctx.quadraticCurveTo(0, 84, 250, 40);
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = MUTED;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sigCx - 290, bottomY + qrSize * 0.74);
  ctx.lineTo(sigCx + 290, bottomY + qrSize * 0.74);
  ctx.stroke();
  drawCentered(ctx, template, template.signatoryName, sigCx, bottomY + qrSize * 0.74 + 42, 40, INK, 800, 600, 24);
  drawCentered(
    ctx, template,
    `${template.signatoryTitleAr} · ${template.signatoryTitleEn}`,
    sigCx, bottomY + qrSize * 0.74 + 88, 30, MUTED, 600, 620, 20,
  );

  // تذييل الصدق
  drawCentered(ctx, template, template.footerAr, cx, H - 134, 29, MUTED, 600, 2300, 20);

  // علامات الحالة / المعاينة
  const watermark = opts.sample
    ? "SAMPLE · بيانات تجريبية"
    : cert.status === "revoked"
      ? "REVOKED · ملغاة"
      : cert.status === "superseded"
        ? "REPLACED · مستبدلة"
        : "";
  if (watermark) {
    ctx.save();
    ctx.translate(cx, H / 2);
    ctx.rotate((-18 * Math.PI) / 180);
    ctx.globalAlpha = opts.sample ? 0.13 : 0.2;
    ctx.fillStyle = opts.sample ? accent : "#b91c1c";
    ctx.font = `900 190px ${EN_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(watermark, 0, 0);
    ctx.restore();
    if (opts.sample) {
      ctx.save();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(cx - 430, 132, 860, 64, 32);
      ctx.fill();
      ctx.restore();
      drawCentered(ctx, template, "بيانات تجريبية للمعاينة فقط — ليست شهادة حقيقية", cx, 165, 36, "#ffffff", 900, 820, 24);
    }
  }

  return {
    canvas,
    qrOk: modules !== null,
    usedLogo: logo !== null,
    usedSignature: signature !== null,
    usedStamp: stamp !== null,
  };
}

// ---------- بناء PDF أحادي الصفحة A4 Landscape ----------

export const PDF_PAGE_WIDTH = 841.89;
export const PDF_PAGE_HEIGHT = 595.28;

function escapePdfText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, "");
}

export function buildCertificatePdf(jpeg: Uint8Array, cert: CertSnapshot): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (num: number, body: string) => {
    offsets[num] = length;
    push(`${num} 0 obj\n${body}\nendobj\n`);
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] `
    + "/Resources << /XObject << /Im1 5 0 R >> /Font << /F1 7 0 R >> >> /Contents 4 0 R >>");
  const content = [
    "q",
    `${PDF_PAGE_WIDTH} 0 0 ${PDF_PAGE_HEIGHT} 0 0 cm`,
    "/Im1 Do",
    "Q",
    // طبقة نص إنجليزية غير مرئية برقم الشهادة للبحث والتحقق الآلي
    "BT /F1 8 Tf 3 Tr 36 24 Td",
    `(Bashmohandis Educational Platform - Certificate of Completion - ${escapePdfText(cert.code)}) Tj`,
    "ET",
    "",
  ].join("\n");
  obj(4, `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`);
  offsets[5] = length;
  push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${CERT_WIDTH} /Height ${CERT_HEIGHT} `
    + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  push("\nendstream\nendobj\n");
  obj(6, `<< /Title (Certificate of Completion - ${escapePdfText(cert.code)}) `
    + "/Author (Bashmohandis Educational Platform) "
    + `/Subject (Level completion certificate ${escapePdfText(cert.code)}) `
    + "/Creator (BAASHMOHANDIS CERTIFICATE MANAGEMENT SYSTEM) >>");
  obj(7, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  const xrefPos = length;
  let xref = `xref\n0 8\n0000000000 65535 f \n`;
  for (let i = 1; i <= 7; i++) {
    xref += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size 8 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  push(xref);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

export interface PdfValidation {
  ok: boolean;
  reason: string;
}

/** تحقق قبل إتاحة التنزيل: لا يُسلَّم ملف فارغ أو تالف أبدًا. */
export function validateCertificatePdf(pdf: Uint8Array, jpeg: Uint8Array): PdfValidation {
  if (jpeg.length < 20000) return { ok: false, reason: "صورة الشهادة صغيرة بصورة غير طبيعية" };
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return { ok: false, reason: "بيانات الصورة غير سليمة" };
  if (pdf.length < jpeg.length + 500) return { ok: false, reason: "حجم ملف PDF غير سليم" };
  const head = new TextDecoder("latin1").decode(pdf.slice(0, 8));
  if (!head.startsWith("%PDF-")) return { ok: false, reason: "ترويسة PDF مفقودة" };
  const text = new TextDecoder("latin1").decode(pdf.slice(0, Math.min(pdf.length, 4000)));
  if (!text.includes(`/MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}]`)) {
    return { ok: false, reason: "مقاس الصفحة ليس A4 أفقيًا" };
  }
  if (!text.includes("/Count 1")) return { ok: false, reason: "عدد الصفحات غير سليم" };
  const tail = new TextDecoder("latin1").decode(pdf.slice(-64));
  if (!tail.includes("%%EOF")) return { ok: false, reason: "نهاية ملف PDF مفقودة" };
  return { ok: true, reason: "" };
}

export async function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.95);
  });
  if (!blob) throw new Error("jpeg_failed");
  return new Uint8Array(await blob.arrayBuffer());
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
