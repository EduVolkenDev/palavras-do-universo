import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";
const canonicalSiteUrl = "https://palavrasdouniverso.com";
const legacyHosts = [
  "palavrasdouniverso.volynx.world",
  "www.palavrasdouniverso.volynx.world",
  "palavrasdouniverso.volinx.world",
  "www.palavrasdouniverso.volinx.world",
  "www.palavrasdouniverso.com",
];
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com",
  `script-src 'self' 'unsafe-inline'${isProduction ? " https://static.cloudflareinsights.com" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  ...(isProduction ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), usb=(), payment=(self)" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Frame-Options", value: "DENY" },
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains; preload",
        },
      ]
    : []),
];

const supabaseBrowserConfig = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
};

if (
  isProduction &&
  Object.values(supabaseBrowserConfig).some((value) => !value?.trim())
) {
  throw new Error(
    "Production builds require NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for browser authentication."
  );
}

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Vinext does not inline dynamic `process.env.NEXT_PUBLIC_*` lookups in
  // client bundles on Cloudflare. Keep the two intentionally public Supabase
  // values explicit so browser authentication can initialize at build time.
  env: {
    ...supabaseBrowserConfig,
    NEXT_PUBLIC_DIARY_ORIGIN: process.env.NEXT_PUBLIC_DIARY_ORIGIN || "https://diario.palavrasdouniverso.com",
  },
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  images: {
    qualities: [72, 74, 75, 84, 86, 88, 90, 95],
  },
  async redirects() {
    return [
      ...legacyHosts.map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${canonicalSiteUrl}/:path*`,
        permanent: true,
      })),
      // Rede de segurança: /daily nunca foi uma rota de página (a Carta do Dia vive em /carta-do-dia)
      {
        source: "/daily",
        destination: "/carta-do-dia",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/",
        headers: securityHeaders,
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/auth/diario",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy.replace("frame-ancestors 'none'", "frame-ancestors https://diario.palavrasdouniverso.com") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/meu-universo",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/acao/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
