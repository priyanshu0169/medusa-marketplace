import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Keep the dev-mode badge out of demo screenshots.
  devIndicators: false,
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
