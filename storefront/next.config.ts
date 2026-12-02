import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Keep the dev-mode badge out of demo screenshots.
  devIndicators: false,
  async headers() {
    return [
      {
        // Catalog photos (scripts/catalog-photos.mjs) rarely change: cache them for a week, refresh in the background.
        source: "/catalog/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ]
  },
  async redirects() {
    return [
      // Phase 1 linked a supplier's products as /?vendor=<code>; the seller's storefront is /vendors/<code>.
      {
        source: "/",
        has: [{ type: "query", key: "vendor", value: "(?<code>[a-z0-9][a-z0-9-]{0,119})" }],
        destination: "/vendors/:code",
        permanent: false,
      },
    ]
  },
}

export default nextConfig
