/**
 * Fifteen fictional sellers. Statuses use today's vendor model (active, onboarding, rejected, suspended); the
 * extended status machine arrives with expand-vendor-management. `roots` are the root categories they sell in.
 */
export type SeedVendor = {
  code: string
  name: string
  status: "active" | "onboarding" | "rejected" | "suspended"
  state: string
  city: string
  contact: string
  roots: string[]
  description: string
  note?: string
}

export const SEED_VENDORS: SeedVendor[] = [
  { code: "nx-ganesh-electronics", name: "Ganesh Electronics", status: "active", state: "MH", city: "Mumbai", contact: "Rohit Kulkarni", roots: ["electronics"], description: "Phones, laptops and accessories from Lamington Road." },
  { code: "nx-silicon-bazaar", name: "Silicon Bazaar", status: "active", state: "KA", city: "Bengaluru", contact: "Karthik Reddy", roots: ["electronics", "office-industrial"], description: "Computers and office electronics for homes and small offices." },
  { code: "nx-kaveri-handlooms", name: "Kaveri Handlooms", status: "active", state: "TN", city: "Coimbatore", contact: "Lakshmi Subramanian", roots: ["fashion"], description: "Handloom sarees, kurtis and cotton wear." },
  { code: "nx-jaipur-threads", name: "Jaipur Threads", status: "active", state: "RJ", city: "Jaipur", contact: "Pooja Rathore", roots: ["fashion"], description: "Block-printed kurtas, dupattas and ethnic wear." },
  { code: "nx-surat-silk-house", name: "Surat Silk House", status: "active", state: "GJ", city: "Surat", contact: "Harsh Mehta", roots: ["fashion", "home-kitchen"], description: "Silk and synthetic sarees, bedsheets and home linen." },
  { code: "nx-annapurna-kitchenware", name: "Annapurna Kitchenware", status: "active", state: "PB", city: "Ludhiana", contact: "Gurpreet Gill", roots: ["home-kitchen"], description: "Steel cookware, pressure cookers and kitchen appliances." },
  { code: "nx-ghar-sajavat", name: "Ghar Sajavat", status: "active", state: "UP", city: "Lucknow", contact: "Ayesha Qureshi", roots: ["home-kitchen"], description: "Home decor, lamps and wall clocks." },
  { code: "nx-ayur-glow", name: "Ayur Glow Naturals", status: "active", state: "KL", city: "Kochi", contact: "Meera Nair", roots: ["beauty-personal-care"], description: "Ayurvedic skin and hair care." },
  { code: "nx-desi-pantry", name: "Desi Pantry", status: "active", state: "MP", city: "Indore", contact: "Anil Agarwal", roots: ["grocery-gourmet"], description: "Staples, tea and coffee sourced from Indian farms." },
  { code: "nx-vidya-books", name: "Vidya Book Depot", status: "active", state: "WB", city: "Kolkata", contact: "Ananya Banerjee", roots: ["books-stationery", "sports-fitness"], description: "Books, stationery and sports goods near College Street." },
  { code: "nx-khiladi-sports", name: "Khiladi Sports", status: "onboarding", state: "PB", city: "Jalandhar", contact: "Harpreet Singh", roots: ["sports-fitness"], description: "Cricket bats and fitness gear. Application under review." },
  { code: "nx-udyog-supplies", name: "Udyog Office Supplies", status: "onboarding", state: "HR", city: "Gurugram", contact: "Varun Malhotra", roots: ["office-industrial"], description: "Paper, chairs and safety gear for offices. Application under review." },
  { code: "nx-quickcart-deals", name: "QuickCart Deals", status: "rejected", state: "DL", city: "New Delhi", contact: "Manish Gupta", roots: ["electronics"], description: "Refurbished electronics.", note: "Documents incomplete" },
  { code: "nx-shakti-appliances", name: "Shakti Appliances", status: "suspended", state: "TG", city: "Hyderabad", contact: "Sai Naidu", roots: ["home-kitchen"], description: "Kitchen appliances.", note: "Repeated late dispatch" },
  { code: "nx-coastal-fashion", name: "Coastal Fashion Co.", status: "suspended", state: "GA", city: "Panaji", contact: "Mary Fernandes", roots: ["fashion"], description: "Casual and beach wear.", note: "Quality complaints under review" },
]
