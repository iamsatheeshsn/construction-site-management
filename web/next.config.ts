import type { NextConfig } from "next";

// Only our own scripts run on the app's page, and no other website can show it inside a frame.
const PAGE_POLICY = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:", "frame-src blob:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/adapter-mariadb", "mariadb"],
  turbopack: { root: import.meta.dirname },
  // The app's screens are plain files in public/. Next.js adds the server side under /api.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/index.html" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      ...["/", "/index.html"].map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: PAGE_POLICY }, { key: "Cache-Control", value: "no-cache" }] })),
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "same-origin" }, { key: "Strict-Transport-Security", value: "max-age=31536000" }] },
    ];
  },
};

export default nextConfig;
