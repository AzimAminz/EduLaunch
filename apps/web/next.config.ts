import type { NextConfig } from "next";

const gatewayUrl = process.env.GATEWAY_URL ?? "http://127.0.0.1:4000";
const isDev = process.env.NODE_ENV === "development";
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";

// Without nonces (pages are prerendered), so inline scripts stay allowed; everything else is limited to this site
// and Supabase sign-in. upgrade-insecure-requests only in production, where the site is served over HTTPS.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "font-src 'self'",
  `connect-src 'self' ${supabaseOrigin}${isDev ? " ws: wss:" : ""}`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // The result-slip reader takes a photo through a file input, which needs no camera permission.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Remind us (in next dev / next build) when the installed version has a security fix to take.
    agentUpgrade: "security",
    // Result slips and (admins only) prospectus PDFs up to 20 MB are uploaded through Server Actions; slip photos are
    // shrunk in the browser first. Each action checks the size and the caller's role again.
    serverActions: { bodySizeLimit: "21mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // The browser only talks to this app; /api/* is forwarded to the API gateway.
  rewrites() {
    return [{ source: "/api/:path*", destination: `${gatewayUrl}/api/:path*` }];
  },
};

export default nextConfig;
