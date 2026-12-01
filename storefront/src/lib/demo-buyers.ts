// Accounts created by the backend seed (reserved .example domains). The sign-in pages list them only when
// DEMO_MODE=true (lib/demo-mode.ts); the seed gives them these passwords only on a local database.
export const DEMO_BUYERS = [
  // NexaMart (npm run seed)
  { email: "asha.rao@example.in", password: "nexamart-shopper-1", label: "Asha Rao (consumer)" },
  { email: "purchase@ganesh-traders.example.in", password: "nexamart-business-1", label: "Ganesh Traders (verified business)" },
  { email: "accounts@kaveri-foods.example.in", password: "nexamart-business-2", label: "Kaveri Foods (business, verification pending)" },
  // Legacy USD fixture (npm run seed:legacy)
  { email: "purchasing@northside-clinic.example", password: "demo-buyer-1", label: "Morgan Lee, Northside Family Clinic (business)" },
  { email: "orders@harbor-physio.example", password: "demo-buyer-2", label: "Sam Okafor, Harbor Physio Group (business)" },
  { email: "jamie.rivera@example.com", password: "demo-buyer-3", label: "Jamie Rivera (consumer)" },
]

export const DEMO_VENDORS = [
  { email: "ganesh-electronics@sellers.example.in", password: "nexamart-vendor-1", label: "Ganesh Electronics (NexaMart, active)" },
  { email: "khiladi-sports@sellers.example.in", password: "nexamart-vendor-1", label: "Khiladi Sports (NexaMart, pending review)" },
  { email: "orders@cedar-wellness.example", password: "demo-vendor-1", label: "Cedar Wellness Goods (active)" },
  { email: "applications@northwind-linen.example", password: "demo-vendor-2", label: "Northwind Linen Co. (pending review)" },
]

/** Prefilled checkout address per region country: India for NexaMart, the US for the legacy USD fixture. */
const DEMO_ADDRESSES = {
  in: { address_1: "12 MG Road", city: "Bengaluru", province: "KA", postal_code: "560001", country_code: "in", country: "India", postalLabel: "PIN code" },
  us: { address_1: "100 Demo Street", city: "Austin", province: "TX", postal_code: "78701", country_code: "us", country: "United States", postalLabel: "ZIP code" },
} as const

export function demoAddress(countryCode: string | null | undefined) {
  return countryCode === "us" ? DEMO_ADDRESSES.us : DEMO_ADDRESSES.in
}
