/** @type {import('next').NextConfig} */
/* Content-Security-Policy, report-only for now: the browser logs what it would
   block and blocks nothing. Next.js writes inline scripts and the app uses inline
   styles, so script-src and style-src keep 'unsafe-inline' until nonces are set.
   The hosts are the ones the code talks to: Supabase, the API on Render, PostHog,
   Sentry, Stripe, Google Fonts and Vercel Analytics. Move to enforcing only after
   a clean run of the browser suites with no violation. */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://js.stripe.com https://va.vercel-scripts.com https://eu-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.onrender.com https://eu.i.posthog.com https://eu-assets.i.posthog.com https://*.sentry.io https://api.stripe.com https://vitals.vercel-insights.com",
  "frame-src https://js.stripe.com https://hooks.stripe.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

/* S-7: headers every page carries. */
const securityHeaders = [
  { key: "Content-Security-Policy-Report-Only", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
]

const nextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      /* PH-SCAN: the camera, on the scan page only (founder approved, 2026-12-24). It is the page the browser LOADS that
         counts, so go to /scan with a full page load, never with the router. */
      { source: "/scan", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }] },
      /* Pictures in public/ are not fingerprinted: a day in the browser, a week
         served stale while it refreshes. Nothing here is per company. */
      ...["png", "avif", "svg", "ico"].map((ext) => ({
        source: `/:file(.+\\.${ext})`,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      })),
    ]
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
