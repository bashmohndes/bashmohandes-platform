// تنفيذ مميّز على المضيف: إرسال بريد Brevo من عملية المضيف المصرّح لها
// بالشبكة الخارجية، لأن fetch داخل بيئة إجراءات المنصة لا يصل إلى
// api.brevo.com (انتهت مهلة الاتصال في كل اختبار رغم صحة المفتاح
// والمرسل، بينما نفس الطلب من المضيف يرد في أقل من ثانية).
// المفتاح يصل هنا من إعدادات الخادم عبر العقد فقط، ولا يُسجَّل ولا
// يُعاد في أي رد. النسخة العامة (Cloudflare) لا مضيف لها، فتستخدم
// الإجراءات الإرسال المباشر احتياطيًا هناك.
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";
import { sendBrevoEmail } from "./brevo";

export const contracts = definePrivilegedContracts({
  sendBrevoEmail: {
    request: z.object({
      apiKey: z.string().min(1).max(500),
      senderName: z.string().max(200),
      senderEmail: z.string().min(3).max(200),
      toEmail: z.string().min(3).max(200),
      toName: z.string().max(200).optional(),
      subject: z.string().max(300),
      text: z.string().max(20000),
      replyToEmail: z.string().max(200).optional(),
      replyToName: z.string().max(200).optional(),
    }),
    response: z.object({
      ok: z.boolean(),
      status: z.number(),
      summary: z.string(),
      error: z.string(),
      providerRef: z.string(),
      attempts: z.number(),
      category: z.string(),
    }),
    // سماح شبكة خارجية صريح لهذا المضيف فقط: Brevo Transactional Email API
    capabilities: ["network:https://api.brevo.com"],
    timeoutMs: 90000,
  },
});

export const handlers = definePrivilegedHandlers(contracts, {
  sendBrevoEmail: async (args) => sendBrevoEmail(
    { apiKey: args.apiKey, senderName: args.senderName, senderEmail: args.senderEmail },
    {
      toEmail: args.toEmail,
      toName: args.toName,
      subject: args.subject,
      text: args.text,
      replyToEmail: args.replyToEmail,
      replyToName: args.replyToName,
    },
  ),
});
