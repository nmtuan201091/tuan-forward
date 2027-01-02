/**
 * Pre-render public pages sau `vite build` (không thêm dependency):
 * - Render React SSR cho /site và /quote-request bằng Vite SSR loader.
 * - Inject HTML + meta SEO/OG/Twitter/canonical/hreflang vào bản copy của dist/index.html.
 * - Ghi robots.txt + sitemap.xml theo VITE_SITE_URL.
 * Các trang nội bộ vẫn SPA và có robots noindex.
 */
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
const root = process.cwd();
const dist = path.join(root, "dist");
const siteUrl = (process.env.VITE_SITE_URL || "https://tunforwarder.example").replace(/\/+$/, "");
const template = fs.readFileSync(path.join(dist, "index.html"), "utf-8");

const pages = [
  {
    route: "/site", file: "site/index.html",
    title: "TunForwarder — Logistics & customs platform",
    description: "TunForwarder: báo giá vận tải, gợi ý C/O Form D/E theo tuyến, theo dõi lô, chứng từ và công cụ hải quan.",
    load: "/src/pages/PublicSitePage.tsx", exportName: "PublicSitePage",
  },
  {
    route: "/quote-request", file: "quote-request/index.html",
    title: "Yêu cầu báo giá — TunForwarder",
    description: "Gửi yêu cầu báo giá vận tải quốc tế FCL/LCL/AIR/ROAD. Đội ngũ TunForwarder phản hồi qua email/điện thoại.",
    load: "/src/pages/PublicQuotePage.tsx", exportName: "PublicQuotePage",
  },
];

const vite = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
  resolve: {
    alias: [
      { find: /^react-router-dom$/, replacement: path.join(root, "node_modules/react-router-dom/dist/index.mjs") },
      { find: /^react-router$/, replacement: path.join(root, "node_modules/react-router/dist/development/index.mjs") },
    ],
  },
  ssr: { noExternal: ["react-router-dom", "react-router", "@remix-run/router", "@tanstack/react-query", "@tanstack/query-core", "react-hook-form", "zod", "@hookform/resolvers"] },
});
function metaTags(page) {
  const canonical = `${siteUrl}${page.route}`;
  const altVi = `${canonical}?lang=vi`;
  const altEn = `${canonical}?lang=en`;
  return [
    `<link rel="alternate" hreflang="vi" href="${altVi}" />`,
    `<link rel="alternate" hreflang="en" href="${altEn}" />`,
    `<link rel="alternate" hreflang="x-default" href="${canonical}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="TunForwarder" />`,
    `<meta property="og:title" content="${page.title}" />`,
    `<meta property="og:description" content="${page.description}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    `<meta property="og:locale:alternate" content="en_US" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${page.title}" />`,
    `<meta name="twitter:description" content="${page.description}" />`,
  ].join("\n    ");
}

const ssr = await vite.ssrLoadModule("/scripts/ssr-entry.tsx");
for (const page of pages) {
  const html = ssr.renderPublic(page.route);
  let out = template.replace(/<title>[\s\S]*?<\/title>/, `<title>${page.title}</title>`);
  out = out.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${page.description}" />`);
  out = out.replace(/<meta name="robots"[^>]*>/, `<meta name="robots" content="index,follow" />`);
  out = out.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${siteUrl}${page.route}" />`);
  out = out.replace(/<\/head>/, `    ${metaTags(page)}\n  </head>`);
  out = out.replace('<div id="root"></div>', `<div id="root">${html}</div>`);
  const target = path.join(dist, page.file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, out, "utf-8");
  console.log(`[prerender] ${page.route} → ${page.file}`);
}

fs.writeFileSync(path.join(dist, "robots.txt"), `User-agent: *\nAllow: /\nAllow: /site\nAllow: /quote-request\nDisallow: /dashboard\nDisallow: /shipments\nDisallow: /quotes\nDisallow: /leads\nDisallow: /users\nSitemap: ${siteUrl}/sitemap.xml\n`, "utf-8");
fs.writeFileSync(path.join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${siteUrl}/site</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>${siteUrl}/quote-request</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>\n</urlset>\n`, "utf-8");
await vite.close();
console.log(`[prerender] sitemap/robots → ${siteUrl}`);
