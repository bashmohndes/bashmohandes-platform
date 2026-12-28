// بناء واجهة المنصة للاستضافة الخارجية: نفس كود client/src، مع
// توجيه استيرادات @hatch/space-sdk إلى بدائل runtime/ المحلية.
// الناتج في client/dist ويقدّمه runtime/server.ts.
import tailwind from "bun-plugin-tailwind";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DIST = join(ROOT, "client", "dist");
rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, "assets"), { recursive: true });

const aliasPlugin: Bun.BunPlugin = {
  name: "external-sdk-alias",
  setup(build) {
    build.onResolve({ filter: /^@hatch\/space-sdk\/client$/ }, () => ({
      path: join(ROOT, "runtime", "sdk-client.tsx"),
    }));
    build.onResolve({ filter: /^@hatch\/space-sdk\/fields$/ }, () => ({
      path: join(ROOT, "runtime", "sdk-fields.ts"),
    }));
    build.onResolve({ filter: /^@hatch\/space-sdk$/ }, () => ({
      path: join(ROOT, "runtime", "sdk.ts"),
    }));
  },
};

const result = await Bun.build({
  entrypoints: [join(ROOT, "client", "src", "main.tsx")],
  outdir: join(DIST, "assets"),
  naming: "[name]-[hash].[ext]",
  splitting: true,
  minify: true,
  target: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [aliasPlugin, tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const outputs = result.outputs.map((o) => o.path.replace(`${DIST}/`, ""));
const entryJs = outputs.find((p) => /main-[^/]+\.js$/.test(p));
const entryCss = outputs.filter((p) => p.endsWith(".css"));
if (!entryJs) {
  console.error("لم يُعثر على ملف الدخول الرئيسي في ناتج البناء:", outputs);
  process.exit(1);
}

// أيقونة 512 للتثبيت على الهاتف ولخطوة APK لاحقًا (PWA/TWA)
copyFileSync(
  join(ROOT, "client", "src", "assets", "app-icon.png"),
  join(DIST, "icon-512.png"),
);
writeFileSync(
  join(DIST, "manifest.webmanifest"),
  JSON.stringify(
    {
      name: "باشمهندس التعليمية",
      short_name: "باشمهندس",
      description:
        "منصة سودانية لتعليم الإنجليزية العامة والأكاديمية والعلمية: Pre-A1 وA1–C2، تساهيل العلمي، والإنجليزية العميقة.",
      lang: "ar",
      dir: "rtl",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#0a4a30",
      theme_color: "#0a4a30",
      icons: [
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    2,
  ),
);

// حقن روابط البناء في index.html الأصلي (واجهة الدخول الثابتة فيه
// تبقى كما هي وتظهر فورًا قبل وصول حزمة التطبيق)
let html = readFileSync(join(ROOT, "client", "index.html"), "utf8");
const headTags = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<link rel="icon" type="image/png" href="/icon-512.png" />',
  '<link rel="apple-touch-icon" href="/icon-512.png" />',
  ...entryCss.map((css) => `<link rel="stylesheet" crossorigin href="/${css}" />`),
].join("\n    ");
html = html.replace("</head>", `    ${headTags}\n  </head>`);
html = html.replace(
  "</body>",
  `    <script type="module" crossorigin src="/${entryJs}"></script>\n  </body>`,
);
writeFileSync(join(DIST, "index.html"), html);

console.log(`تم بناء الواجهة: ${outputs.length} ملفًا في client/dist`);
for (const p of outputs) console.log(`  ${p}`);
