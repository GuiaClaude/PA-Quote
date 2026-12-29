import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  // Next.js writes small inline scripts into each static page; nothing is loaded from other sites.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase} https://fums.api.bible`,
  "font-src 'self' data:",
  `connect-src 'self' data: blob: ${supabase} ${supabase.replace(/^http/, "ws")} https://fums.api.bible${dev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].map((s) => s.replace(/\s+/g, " ").trim()).join("; ");

export default {
  poweredByHeader: false,
  // The companion reads public-domain Scripture from these files on the server.
  outputFileTracingIncludes: { "/api/companion": ["./public/bible/bsb/*.json", "./public/bible/kjv/*.json"] },
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/bible/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
} satisfies NextConfig;
