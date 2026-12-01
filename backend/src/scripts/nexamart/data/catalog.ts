/**
 * NexaMart taxonomy: 8 root categories, 19 sub-categories and 44 leaf categories (71 in all), with HSN codes,
 * simulated GST slabs, attribute definitions, fictional brands and product templates per leaf.
 * Brands are fictional on purpose: demo products must not pass for real branded goods.
 */
import type { Rng } from "../rng"

export type AttrDef = {
  key: string
  label: string
  type: "text" | "number" | "boolean" | "enum"
  unit?: string
  options?: string[]
  required?: boolean
  filterable?: boolean
}

export type VariantAxis = { title: string; values: string[]; /** Price added per step along the axis. */ step: number }

export type LeafTemplate = {
  /** Model names combined with a brand into a title. */
  models: string[]
  /** Price band in rupees (tax-inclusive). */
  price: [number, number]
  variants?: VariantAxis
  /** Attribute values for one product; keys must be defined on the leaf or its ancestors. */
  values: (r: Rng) => Record<string, string | number | boolean>
  /** Sold to businesses only (not listed in Consumer). */
  businessOnly?: boolean
  description: string
}

export type CategoryNode = {
  handle: string
  name: string
  hsn?: string
  gst?: number
  featured?: boolean
  attrs?: AttrDef[]
  brands?: string[]
  template?: LeafTemplate
  children?: CategoryNode[]
}

const pick = <T,>(r: Rng, xs: readonly T[]) => r.pick(xs)
const COLOURS = ["Black", "Blue", "Grey", "White", "Red", "Green", "Maroon", "Mustard", "Beige", "Navy"]
const SIZES: VariantAxis = { title: "Size", values: ["S", "M", "L", "XL"], step: 0 }
const SHOE_SIZES: VariantAxis = { title: "UK size", values: ["6", "7", "8", "9", "10"], step: 0 }

export const CATEGORY_TREE: CategoryNode[] = [
  {
    handle: "electronics", name: "Electronics", hsn: "8543", gst: 1800, featured: true,
    attrs: [{ key: "warranty_months", label: "Warranty", type: "number", unit: "months", required: true, filterable: true }],
    children: [
      {
        handle: "mobiles-accessories", name: "Mobiles & Accessories", hsn: "8517",
        children: [
          {
            handle: "smartphones", name: "Smartphones", hsn: "8517", featured: true,
            attrs: [
              { key: "ram_gb", label: "RAM", type: "number", unit: "GB", required: true, filterable: true },
              { key: "screen_inches", label: "Screen size", type: "number", unit: "inches", filterable: true },
              { key: "battery_mah", label: "Battery", type: "number", unit: "mAh" },
              { key: "network", label: "Network", type: "enum", options: ["4G", "5G"], required: true, filterable: true },
            ],
            brands: ["veda", "zenbyte", "orbit-mobile", "tarang"],
            template: {
              models: ["Nova 5G", "Spark Lite", "Pro Max", "Edge 12", "Neo 8", "Play X"],
              price: [8999, 54999],
              variants: { title: "Storage", values: ["128 GB", "256 GB"], step: 3000 },
              values: (r) => ({ warranty_months: 12, ram_gb: pick(r, [4, 6, 8, 12]), screen_inches: pick(r, [6.5, 6.6, 6.7]), battery_mah: pick(r, [5000, 5500, 6000]), network: pick(r, ["4G", "5G", "5G"]) }),
              description: "Dual SIM smartphone with fast charging and an AMOLED display.",
            },
          },
          {
            handle: "power-banks", name: "Power Banks", hsn: "8507",
            attrs: [{ key: "capacity_mah", label: "Capacity", type: "number", unit: "mAh", required: true, filterable: true }],
            brands: ["urja", "orbit-mobile", "tarang"],
            template: {
              models: ["PowerCell 10K", "PowerCell 20K", "Slim 10000", "Turbo 27000"],
              price: [799, 2999],
              values: (r) => ({ warranty_months: pick(r, [6, 12]), capacity_mah: pick(r, [10000, 20000, 27000]) }),
              description: "Fast-charging power bank with dual USB output.",
            },
          },
          {
            handle: "mobile-cases", name: "Mobile Cases & Covers", hsn: "3926", gst: 1800,
            attrs: [{ key: "material", label: "Material", type: "enum", options: ["Silicone", "Polycarbonate", "Leather", "TPU"], required: true, filterable: true }],
            brands: ["kavach", "tarang"],
            template: {
              models: ["Armour Case", "Clear Shield", "Leather Flip", "Slim Fit Cover"],
              price: [199, 1299],
              values: (r) => ({ warranty_months: 0, material: pick(r, ["Silicone", "Polycarbonate", "Leather", "TPU"]) }),
              description: "Shock-absorbing case with raised edges for camera protection.",
            },
          },
        ],
      },
      {
        handle: "computers", name: "Computers & Laptops", hsn: "8471",
        children: [
          {
            handle: "laptops", name: "Laptops", hsn: "8471", featured: true,
            attrs: [
              { key: "ram_gb", label: "RAM", type: "number", unit: "GB", required: true, filterable: true },
              { key: "storage_gb", label: "Storage", type: "number", unit: "GB", filterable: true },
              { key: "processor", label: "Processor", type: "enum", options: ["Intel Core i3", "Intel Core i5", "Intel Core i7", "AMD Ryzen 5", "AMD Ryzen 7"], required: true, filterable: true },
              { key: "screen_inches", label: "Screen size", type: "number", unit: "inches", filterable: true },
            ],
            brands: ["zenbyte", "veda", "nimbus-computing"],
            template: {
              models: ["UltraSlim 14", "ProBook 15", "Air 13", "Creator 16", "WorkMate 15", "Student 14"],
              price: [32999, 119999],
              variants: { title: "Colour", values: ["Silver", "Graphite"], step: 0 },
              values: (r) => ({ warranty_months: 12, ram_gb: pick(r, [8, 16, 32]), storage_gb: pick(r, [512, 1024]), processor: pick(r, ["Intel Core i3", "Intel Core i5", "Intel Core i7", "AMD Ryzen 5", "AMD Ryzen 7"]), screen_inches: pick(r, [14, 15.6, 16]) }),
              description: "Thin and light laptop with a full HD display and backlit keyboard.",
            },
          },
          {
            handle: "monitors", name: "Monitors", hsn: "8528",
            attrs: [
              { key: "screen_inches", label: "Screen size", type: "number", unit: "inches", required: true, filterable: true },
              { key: "panel", label: "Panel", type: "enum", options: ["IPS", "VA", "TN"], filterable: true },
            ],
            brands: ["nimbus-computing", "zenbyte"],
            template: {
              models: ["ViewPro 24", "ClearView 27", "Office 22", "Curve 32"],
              price: [7499, 34999],
              values: (r) => ({ warranty_months: 36, screen_inches: pick(r, [22, 24, 27, 32]), panel: pick(r, ["IPS", "VA", "TN"]) }),
              description: "Full HD monitor with thin bezels and eye-care mode.",
            },
          },
          {
            handle: "keyboards-mice", name: "Keyboards & Mice", hsn: "8471",
            attrs: [{ key: "wireless", label: "Wireless", type: "boolean", required: true, filterable: true }],
            brands: ["kunjika", "nimbus-computing"],
            template: {
              models: ["Combo 200", "Silent Mouse", "Mechanical K87", "Ergo Desk Set"],
              price: [499, 4999],
              values: (r) => ({ warranty_months: 12, wireless: r.chance(0.6) }),
              description: "Comfortable keyboard and mouse for long working hours.",
            },
          },
        ],
      },
      {
        handle: "audio", name: "Audio", hsn: "8518",
        attrs: [{ key: "connectivity", label: "Connectivity", type: "enum", options: ["Bluetooth", "Wired"], required: true, filterable: true }],
        children: [
          {
            handle: "headphones", name: "Headphones & Earbuds", hsn: "8518", featured: true,
            attrs: [{ key: "noise_cancelling", label: "Noise cancelling", type: "boolean", filterable: true }],
            brands: ["tarang", "dhwani-audio", "orbit-mobile"],
            template: {
              models: ["Buds Air", "Bass Pro", "Studio ANC", "Sport Neckband", "Pods Lite"],
              price: [699, 9999],
              values: (r) => ({ warranty_months: 12, connectivity: pick(r, ["Bluetooth", "Bluetooth", "Wired"]), noise_cancelling: r.chance(0.4) }),
              description: "Deep bass, clear calls and all-day battery.",
            },
          },
          {
            handle: "bluetooth-speakers", name: "Bluetooth Speakers", hsn: "8518",
            attrs: [{ key: "output_watts", label: "Output", type: "number", unit: "W", filterable: true }],
            brands: ["dhwani-audio", "tarang"],
            template: {
              models: ["Boom 10", "Party Box 40", "Mini Go", "Soundbar 120"],
              price: [999, 12999],
              values: (r) => ({ warranty_months: 12, connectivity: "Bluetooth", output_watts: pick(r, [5, 10, 20, 40, 120]) }),
              description: "Portable speaker with rich sound and splash resistance.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "fashion", name: "Fashion", hsn: "6200", gst: 500, featured: true,
    attrs: [{ key: "material", label: "Material", type: "text", required: true, filterable: true }],
    children: [
      {
        handle: "mens-clothing", name: "Men's Clothing",
        attrs: [{ key: "fit", label: "Fit", type: "enum", options: ["Regular", "Slim", "Relaxed"], filterable: true }],
        children: [
          {
            handle: "mens-kurtas", name: "Men's Kurtas", hsn: "6203",
            brands: ["rangoli", "khadi-craft", "desi-loom"],
            template: {
              models: ["Straight Kurta", "Chikankari Kurta", "Short Kurta", "Festive Kurta Set"],
              price: [699, 3499],
              variants: SIZES,
              values: (r) => ({ material: pick(r, ["Cotton", "Linen", "Khadi", "Silk blend"]), fit: pick(r, ["Regular", "Slim"]) }),
              description: "Breathable kurta for daily and festive wear.",
            },
          },
          {
            handle: "mens-shirts", name: "Men's Shirts", hsn: "6205",
            brands: ["urban-tailor", "desi-loom"],
            template: {
              models: ["Oxford Shirt", "Linen Shirt", "Checked Casual Shirt", "Formal White Shirt"],
              price: [599, 2499],
              variants: SIZES,
              values: (r) => ({ material: pick(r, ["Cotton", "Linen", "Cotton blend"]), fit: pick(r, ["Regular", "Slim"]) }),
              description: "Easy-iron shirt with a classic collar.",
            },
          },
          {
            handle: "mens-jeans", name: "Men's Jeans", hsn: "6203",
            brands: ["urban-tailor", "indigo-street"],
            template: {
              models: ["Slim Fit Jeans", "Straight Jeans", "Stretch Denim", "Relaxed Jeans"],
              price: [999, 2999],
              variants: { title: "Waist", values: ["30", "32", "34", "36"], step: 0 },
              values: (r) => ({ material: "Denim", fit: pick(r, ["Regular", "Slim", "Relaxed"]) }),
              description: "Comfort-stretch denim with a mid-rise waist.",
            },
          },
        ],
      },
      {
        handle: "womens-clothing", name: "Women's Clothing",
        children: [
          {
            handle: "sarees", name: "Sarees", hsn: "5407", featured: true,
            attrs: [{ key: "blouse_piece", label: "Blouse piece included", type: "boolean", filterable: true }],
            brands: ["kanchi-weaves", "rangoli", "banaras-looms"],
            template: {
              models: ["Kanjivaram Silk Saree", "Banarasi Saree", "Chanderi Cotton Saree", "Printed Georgette Saree", "Handloom Cotton Saree"],
              price: [999, 14999],
              values: (r) => ({ material: pick(r, ["Silk", "Cotton", "Georgette", "Chanderi"]), blouse_piece: r.chance(0.8) }),
              description: "Six-yard saree with a contrast border.",
            },
          },
          {
            handle: "womens-kurtis", name: "Women's Kurtis", hsn: "6204",
            attrs: [{ key: "sleeve", label: "Sleeve", type: "enum", options: ["Sleeveless", "Half", "Three-quarter", "Full"], filterable: true }],
            brands: ["rangoli", "desi-loom", "khadi-craft"],
            template: {
              models: ["A-line Kurti", "Anarkali Kurti", "Straight Kurti", "Kurti with Palazzo"],
              price: [499, 2999],
              variants: SIZES,
              values: (r) => ({ material: pick(r, ["Cotton", "Rayon", "Linen"]), sleeve: pick(r, ["Half", "Three-quarter", "Full"]) }),
              description: "Printed kurti in soft fabric.",
            },
          },
          {
            handle: "dupattas", name: "Dupattas & Stoles", hsn: "6214",
            brands: ["banaras-looms", "kanchi-weaves"],
            template: {
              models: ["Bandhani Dupatta", "Phulkari Dupatta", "Silk Stole", "Cotton Dupatta"],
              price: [299, 2499],
              values: (r) => ({ material: pick(r, ["Silk", "Cotton", "Chiffon"]) }),
              description: "Lightweight dupatta with traditional craft.",
            },
          },
        ],
      },
      {
        handle: "footwear", name: "Footwear", gst: 1200,
        attrs: [{ key: "closure", label: "Closure", type: "enum", options: ["Lace-up", "Slip-on", "Velcro", "Buckle"], filterable: true }],
        children: [
          {
            handle: "sports-shoes", name: "Sports Shoes", hsn: "6404",
            brands: ["daud-sports", "paadukaa"],
            template: {
              models: ["Runner 2", "Court Pro", "Trail X", "Walk Comfort"],
              price: [999, 5999],
              variants: SHOE_SIZES,
              values: (r) => ({ material: pick(r, ["Mesh", "Synthetic", "Knit"]), closure: "Lace-up" }),
              description: "Cushioned shoe with a grippy rubber sole.",
            },
          },
          {
            handle: "sandals", name: "Sandals & Chappals", hsn: "6402",
            brands: ["paadukaa", "kolhapuri-craft"],
            template: {
              models: ["Kolhapuri Chappal", "Comfort Sandal", "Flip Flop", "Juttis"],
              price: [299, 2499],
              variants: SHOE_SIZES,
              values: (r) => ({ material: pick(r, ["Leather", "Rubber", "Synthetic"]), closure: pick(r, ["Slip-on", "Buckle", "Velcro"]) }),
              description: "Everyday sandal with a soft footbed.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "home-kitchen", name: "Home & Kitchen", hsn: "7323", gst: 1200, featured: true,
    children: [
      {
        handle: "kitchen", name: "Kitchen & Dining",
        attrs: [{ key: "material", label: "Material", type: "enum", options: ["Stainless steel", "Aluminium", "Cast iron", "Hard anodised", "Glass"], required: true, filterable: true }],
        children: [
          {
            handle: "cookware", name: "Cookware", hsn: "7323",
            attrs: [{ key: "induction_ready", label: "Induction ready", type: "boolean", filterable: true }],
            brands: ["annapurna", "rasoi-ware", "tawa-co"],
            template: {
              models: ["Kadai with Lid", "Tawa 28 cm", "Cookware Set of 3", "Frying Pan 24 cm", "Tope Set"],
              price: [499, 4999],
              values: (r) => ({ material: pick(r, ["Stainless steel", "Cast iron", "Hard anodised"]), induction_ready: r.chance(0.7) }),
              description: "Even heating and a sturdy handle.",
            },
          },
          {
            handle: "pressure-cookers", name: "Pressure Cookers", hsn: "7615",
            attrs: [{ key: "capacity_litres", label: "Capacity", type: "number", unit: "L", required: true, filterable: true }],
            brands: ["annapurna", "rasoi-ware"],
            template: {
              models: ["Classic Cooker", "Inner Lid Cooker", "Clip-on Cooker", "Handi Cooker"],
              price: [999, 3999],
              values: (r) => ({ material: pick(r, ["Aluminium", "Stainless steel", "Hard anodised"]), capacity_litres: pick(r, [2, 3, 5, 7.5]) }),
              description: "ISI-marked cooker with safety valve.",
            },
          },
          {
            handle: "tiffin-storage", name: "Tiffins & Storage", hsn: "7323",
            brands: ["rasoi-ware", "dabba-co"],
            template: {
              models: ["Steel Tiffin 3 Tier", "Masala Dabba", "Container Set of 6", "Insulated Lunch Box"],
              price: [299, 1999],
              values: (r) => ({ material: pick(r, ["Stainless steel", "Glass"]) }),
              description: "Leak-proof containers that keep food fresh.",
            },
          },
        ],
      },
      {
        handle: "home-decor", name: "Home Decor & Furnishing", gst: 1800,
        children: [
          {
            handle: "bedsheets", name: "Bedsheets", hsn: "6302", gst: 500,
            attrs: [{ key: "thread_count", label: "Thread count", type: "number", filterable: true }, { key: "bed_size", label: "Bed size", type: "enum", options: ["Single", "Double", "King"], required: true, filterable: true }],
            brands: ["sapna-home", "jaipur-prints"],
            template: {
              models: ["Jaipuri Print Bedsheet", "Cotton Double Bedsheet", "Floral King Bedsheet", "Solid Bedsheet Set"],
              price: [499, 3499],
              values: (r) => ({ thread_count: pick(r, [144, 180, 210, 300]), bed_size: pick(r, ["Single", "Double", "King"]) }),
              description: "Bedsheet with two pillow covers.",
            },
          },
          {
            handle: "wall-clocks", name: "Wall Clocks", hsn: "9105",
            attrs: [{ key: "diameter_cm", label: "Diameter", type: "number", unit: "cm" }],
            brands: ["samay", "sapna-home"],
            template: {
              models: ["Silent Sweep Clock", "Wooden Wall Clock", "Pendulum Clock", "Modern Metal Clock"],
              price: [399, 3999],
              values: (r) => ({ diameter_cm: pick(r, [25, 30, 35, 45]) }),
              description: "Silent movement clock for living rooms and offices.",
            },
          },
          {
            handle: "lamps", name: "Lamps & Lighting", hsn: "9405",
            attrs: [{ key: "wattage", label: "Wattage", type: "number", unit: "W" }],
            brands: ["deepak-lighting", "sapna-home"],
            template: {
              models: ["LED Desk Lamp", "Floor Lamp", "Diya String Lights", "Bedside Lamp"],
              price: [299, 4999],
              values: (r) => ({ wattage: pick(r, [5, 9, 12, 20]) }),
              description: "Warm light with an energy-efficient LED.",
            },
          },
        ],
      },
      {
        handle: "kitchen-appliances", name: "Kitchen Appliances", gst: 1800,
        attrs: [{ key: "power_watts", label: "Power", type: "number", unit: "W", required: true, filterable: true }, { key: "warranty_months", label: "Warranty", type: "number", unit: "months" }],
        children: [
          {
            handle: "mixer-grinders", name: "Mixer Grinders", hsn: "8509",
            attrs: [{ key: "jars", label: "Jars", type: "number" }],
            brands: ["shakti-home", "annapurna"],
            template: {
              models: ["Mixer Grinder 750W", "Juicer Mixer", "Compact Mixer 500W", "Wet Grinder"],
              price: [1999, 8999],
              values: (r) => ({ power_watts: pick(r, [500, 750, 1000]), warranty_months: 24, jars: pick(r, [2, 3, 4]) }),
              description: "Powerful motor with stainless steel jars.",
            },
          },
          {
            handle: "air-fryers", name: "Air Fryers", hsn: "8516",
            attrs: [{ key: "capacity_litres", label: "Capacity", type: "number", unit: "L", filterable: true }],
            brands: ["shakti-home", "garam-tech"],
            template: {
              models: ["Air Fryer 4.2L", "Digital Air Fryer", "Air Fryer Oven", "Compact Air Fryer"],
              price: [3499, 12999],
              values: (r) => ({ power_watts: pick(r, [1200, 1400, 1500]), warranty_months: 24, capacity_litres: pick(r, [2.5, 4.2, 5.5]) }),
              description: "Crispy snacks with little or no oil.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "beauty-personal-care", name: "Beauty & Personal Care", hsn: "3304", gst: 1800,
    attrs: [{ key: "volume_ml", label: "Volume", type: "number", unit: "ml", required: true }],
    children: [
      {
        handle: "skin-care", name: "Skin Care",
        attrs: [{ key: "skin_type", label: "Skin type", type: "enum", options: ["All", "Oily", "Dry", "Sensitive"], filterable: true }],
        children: [
          {
            handle: "face-wash", name: "Face Wash", hsn: "3304",
            brands: ["ayur-glow", "tulsi-naturals"],
            template: {
              models: ["Neem Face Wash", "Turmeric Face Wash", "Charcoal Face Wash", "Aloe Face Wash"],
              price: [149, 599],
              values: (r) => ({ volume_ml: pick(r, [100, 150, 200]), skin_type: pick(r, ["All", "Oily", "Dry", "Sensitive"]) }),
              description: "Gentle daily cleanser with natural extracts.",
            },
          },
          {
            handle: "sunscreen", name: "Sunscreen", hsn: "3304",
            attrs: [{ key: "spf", label: "SPF", type: "number", required: true, filterable: true }],
            brands: ["ayur-glow", "suraksha-skin"],
            template: {
              models: ["Matte Sunscreen", "Gel Sunscreen", "Tinted Sunscreen", "Sport Sunscreen"],
              price: [249, 899],
              values: (r) => ({ volume_ml: pick(r, [50, 80, 100]), skin_type: pick(r, ["All", "Oily"]), spf: pick(r, [30, 50]) }),
              description: "Broad-spectrum protection without a white cast.",
            },
          },
        ],
      },
      {
        handle: "hair-care", name: "Hair Care",
        children: [
          {
            handle: "hair-oil", name: "Hair Oil", hsn: "3305",
            brands: ["tulsi-naturals", "keshavardhini"],
            template: {
              models: ["Coconut Hair Oil", "Bhringraj Oil", "Amla Hair Oil", "Onion Hair Oil"],
              price: [149, 699],
              values: (r) => ({ volume_ml: pick(r, [100, 200, 300]) }),
              description: "Nourishing oil for strong, shiny hair.",
            },
          },
          {
            handle: "shampoo", name: "Shampoo", hsn: "3305",
            attrs: [{ key: "sulphate_free", label: "Sulphate free", type: "boolean", filterable: true }],
            brands: ["keshavardhini", "ayur-glow"],
            template: {
              models: ["Herbal Shampoo", "Anti-dandruff Shampoo", "Shikakai Shampoo", "Repair Shampoo"],
              price: [199, 799],
              values: (r) => ({ volume_ml: pick(r, [180, 340, 650]), sulphate_free: r.chance(0.5) }),
              description: "Mild shampoo for everyday use.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "grocery-gourmet", name: "Grocery & Gourmet", hsn: "1006", gst: 500,
    attrs: [{ key: "net_weight_g", label: "Net weight", type: "number", unit: "g", required: true }, { key: "veg", label: "Vegetarian", type: "boolean", filterable: true }],
    children: [
      {
        handle: "staples", name: "Staples",
        children: [
          {
            handle: "basmati-rice", name: "Basmati Rice", hsn: "1006",
            brands: ["desi-pantry", "kisan-gold"],
            template: {
              models: ["Classic Basmati", "Extra Long Basmati", "Everyday Basmati", "Brown Basmati"],
              price: [149, 1499],
              values: (r) => ({ net_weight_g: pick(r, [1000, 5000]), veg: true }),
              description: "Aged basmati rice with long, fluffy grains.",
            },
          },
          {
            handle: "atta-flours", name: "Atta & Flours", hsn: "1101",
            brands: ["kisan-gold", "chakki-fresh"],
            template: {
              models: ["Whole Wheat Atta", "Multigrain Atta", "Besan", "Ragi Flour"],
              price: [69, 599],
              values: (r) => ({ net_weight_g: pick(r, [1000, 5000, 10000]), veg: true }),
              description: "Stone-ground flour for soft rotis.",
            },
          },
          {
            handle: "dals-pulses", name: "Dals & Pulses", hsn: "0713",
            brands: ["desi-pantry", "kisan-gold"],
            template: {
              models: ["Toor Dal", "Moong Dal", "Masoor Dal", "Chana Dal", "Rajma"],
              price: [99, 399],
              values: (r) => ({ net_weight_g: pick(r, [500, 1000]), veg: true }),
              description: "Unpolished, cleaned and sorted pulses.",
            },
          },
        ],
      },
      {
        handle: "beverages", name: "Tea & Coffee",
        children: [
          {
            handle: "tea", name: "Tea", hsn: "0902",
            brands: ["chai-bagan", "assam-valley"],
            template: {
              models: ["Assam CTC Tea", "Darjeeling Leaf Tea", "Masala Chai", "Green Tea"],
              price: [99, 899],
              values: (r) => ({ net_weight_g: pick(r, [250, 500, 1000]), veg: true }),
              description: "Strong, aromatic tea from Indian estates.",
            },
          },
          {
            handle: "coffee", name: "Coffee", hsn: "0901",
            brands: ["coorg-roasters", "chai-bagan"],
            template: {
              models: ["Filter Coffee Powder", "Instant Coffee", "Arabica Beans", "Chicory Blend"],
              price: [149, 999],
              values: (r) => ({ net_weight_g: pick(r, [100, 250, 500]), veg: true }),
              description: "South Indian coffee, freshly roasted.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "books-stationery", name: "Books & Stationery", hsn: "4901", gst: 0,
    children: [
      {
        handle: "books", name: "Books",
        attrs: [{ key: "language", label: "Language", type: "enum", options: ["English", "Hindi", "Tamil", "Bengali", "Marathi"], required: true, filterable: true }, { key: "pages", label: "Pages", type: "number" }],
        children: [
          {
            handle: "fiction", name: "Fiction", hsn: "4901",
            brands: ["kitab-ghar", "pustak-press"],
            template: {
              models: ["The Monsoon House", "Letters from Madras", "City of Lamps", "The Last Tram", "Rivers Remember"],
              price: [199, 699],
              values: (r) => ({ language: pick(r, ["English", "Hindi", "Tamil", "Bengali"]), pages: r.int(180, 480) }),
              description: "A novel by an Indian author. Fictional demo title.",
            },
          },
          {
            handle: "academic", name: "Academic & Exam Prep", hsn: "4901",
            brands: ["pustak-press", "gyan-books"],
            template: {
              models: ["JEE Physics Workbook", "NEET Biology Guide", "UPSC General Studies", "Class 10 Maths"],
              price: [249, 1299],
              values: (r) => ({ language: pick(r, ["English", "Hindi"]), pages: r.int(300, 900) }),
              description: "Solved examples and practice papers.",
            },
          },
        ],
      },
      {
        handle: "stationery", name: "Stationery", gst: 1200,
        children: [
          {
            handle: "notebooks", name: "Notebooks", hsn: "4820",
            attrs: [{ key: "ruling", label: "Ruling", type: "enum", options: ["Ruled", "Plain", "Squared"], filterable: true }],
            brands: ["likho", "gyan-books"],
            template: {
              models: ["Long Notebook 6 Pack", "Spiral Notebook A4", "Hardbound Diary", "Practical Notebook"],
              price: [99, 599],
              values: (r) => ({ ruling: pick(r, ["Ruled", "Plain", "Squared"]) }),
              description: "Smooth paper that doesn't bleed.",
            },
          },
          {
            handle: "pens", name: "Pens", hsn: "9608", gst: 1800,
            attrs: [{ key: "ink", label: "Ink", type: "enum", options: ["Blue", "Black", "Red", "Assorted"], filterable: true }],
            brands: ["likho", "kalam-co"],
            template: {
              models: ["Gel Pen Pack of 10", "Ball Pen Pack of 20", "Fountain Pen", "Roller Pen Set"],
              price: [49, 1499],
              values: (r) => ({ ink: pick(r, ["Blue", "Black", "Assorted"]) }),
              description: "Smooth-writing pens for school and office.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "sports-fitness", name: "Sports & Fitness", hsn: "9506", gst: 1200,
    children: [
      {
        handle: "fitness", name: "Fitness Equipment",
        attrs: [{ key: "weight_kg", label: "Weight", type: "number", unit: "kg" }],
        children: [
          {
            handle: "yoga-mats", name: "Yoga Mats", hsn: "3918",
            attrs: [{ key: "thickness_mm", label: "Thickness", type: "number", unit: "mm", required: true, filterable: true }],
            brands: ["daud-sports", "yogshala"],
            template: {
              models: ["Anti-skid Yoga Mat", "TPE Yoga Mat", "Cork Yoga Mat", "Travel Yoga Mat"],
              price: [399, 2499],
              values: (r) => ({ weight_kg: pick(r, [0.8, 1, 1.5]), thickness_mm: pick(r, [4, 6, 8]) }),
              description: "Cushioned mat with a non-slip surface.",
            },
          },
          {
            handle: "dumbbells", name: "Dumbbells & Weights", hsn: "9506",
            brands: ["daud-sports", "pehlwan-fitness"],
            template: {
              models: ["PVC Dumbbell Pair", "Hex Dumbbell", "Adjustable Dumbbell Set", "Kettlebell"],
              price: [499, 6999],
              values: (r) => ({ weight_kg: pick(r, [2, 5, 10, 20]) }),
              description: "Durable weights for home workouts.",
            },
          },
        ],
      },
      {
        handle: "cricket", name: "Cricket",
        children: [
          {
            handle: "cricket-bats", name: "Cricket Bats", hsn: "9506",
            attrs: [{ key: "willow", label: "Willow", type: "enum", options: ["Kashmir willow", "English willow"], required: true, filterable: true }],
            brands: ["khiladi", "daud-sports"],
            template: {
              models: ["Tennis Ball Bat", "Leather Ball Bat", "Junior Bat", "Pro Edition Bat"],
              price: [799, 14999],
              values: (r) => ({ willow: pick(r, ["Kashmir willow", "English willow"]) }),
              description: "Well-balanced bat with a thick edge.",
            },
          },
        ],
      },
    ],
  },
  {
    handle: "office-industrial", name: "Office & Industrial", hsn: "4802", gst: 1800,
    children: [
      {
        handle: "office-supplies", name: "Office Supplies",
        children: [
          {
            handle: "printer-paper", name: "Printer Paper", hsn: "4802", gst: 1200,
            attrs: [{ key: "gsm", label: "Paper weight", type: "number", unit: "GSM", required: true, filterable: true }, { key: "sheets", label: "Sheets per ream", type: "number" }],
            brands: ["kagaz-mills", "likho"],
            template: {
              models: ["A4 Copier Paper 5 Reams", "A4 Premium Paper", "A3 Copier Paper", "Legal Size Paper"],
              price: [299, 1999],
              businessOnly: true,
              values: (r) => ({ gsm: pick(r, [70, 75, 80]), sheets: 500 }),
              description: "Jam-free paper for laser and inkjet printers.",
            },
          },
          {
            handle: "office-chairs", name: "Office Chairs", hsn: "9401",
            attrs: [{ key: "adjustable_height", label: "Adjustable height", type: "boolean", required: true, filterable: true }],
            brands: ["aasan-furniture", "kunjika"],
            template: {
              models: ["Ergonomic Mesh Chair", "Executive Chair", "Task Chair", "Visitor Chair Pair"],
              price: [2999, 18999],
              values: (r) => ({ adjustable_height: r.chance(0.85) }),
              description: "Supportive chair with lumbar support.",
            },
          },
        ],
      },
      {
        handle: "safety", name: "Safety & PPE", gst: 1200,
        children: [
          {
            handle: "safety-shoes", name: "Safety Shoes", hsn: "6403",
            attrs: [{ key: "steel_toe", label: "Steel toe", type: "boolean", required: true, filterable: true }],
            brands: ["suraksha-gear", "paadukaa"],
            template: {
              models: ["Steel Toe Safety Shoe", "Ankle Safety Boot", "Electrical Safety Shoe", "Composite Toe Shoe"],
              price: [799, 3999],
              variants: SHOE_SIZES,
              businessOnly: true,
              values: (r) => ({ steel_toe: r.chance(0.8) }),
              description: "IS-certified shoe for factories and sites.",
            },
          },
          {
            handle: "safety-gloves", name: "Safety Gloves", hsn: "4015",
            attrs: [{ key: "glove_material", label: "Glove material", type: "enum", options: ["Nitrile", "Latex", "Cotton", "Leather"], required: true, filterable: true }],
            brands: ["suraksha-gear", "kavach"],
            template: {
              models: ["Nitrile Gloves Box of 100", "Cut-resistant Gloves", "Cotton Knitted Gloves 12 Pairs", "Leather Welding Gloves"],
              price: [199, 1499],
              businessOnly: true,
              values: (r) => ({ glove_material: pick(r, ["Nitrile", "Latex", "Cotton", "Leather"]) }),
              description: "Protective gloves for workshops and warehouses.",
            },
          },
        ],
      },
    ],
  },
]

/** Sixty fictional brands; `roots` limits where they appear. */
export const SEED_BRANDS: Array<{ slug: string; name: string; description: string }> = [
  ["veda", "Veda Electronics", "Smartphones and laptops designed in Bengaluru."],
  ["zenbyte", "Zenbyte", "Computers and phones for work and study."],
  ["orbit-mobile", "Orbit Mobile", "Affordable phones and accessories."],
  ["tarang", "Tarang", "Audio and mobile accessories."],
  ["urja", "Urja Power", "Power banks and chargers."],
  ["kavach", "Kavach", "Protective cases and safety gloves."],
  ["nimbus-computing", "Nimbus Computing", "Monitors, laptops and peripherals."],
  ["kunjika", "Kunjika", "Keyboards, mice and office seating."],
  ["dhwani-audio", "Dhwani Audio", "Headphones and speakers."],
  ["rangoli", "Rangoli", "Ethnic wear for every occasion."],
  ["khadi-craft", "Khadi Craft", "Handspun khadi clothing."],
  ["desi-loom", "Desi Loom", "Everyday cotton wear."],
  ["urban-tailor", "Urban Tailor", "Shirts and denim."],
  ["indigo-street", "Indigo Street", "Denim and casual wear."],
  ["kanchi-weaves", "Kanchi Weaves", "Silk sarees from Kanchipuram weavers."],
  ["banaras-looms", "Banaras Looms", "Banarasi sarees and dupattas."],
  ["daud-sports", "Daud Sports", "Shoes and fitness equipment."],
  ["paadukaa", "Paadukaa", "Footwear for work and play."],
  ["kolhapuri-craft", "Kolhapuri Craft", "Handmade Kolhapuri chappals."],
  ["annapurna", "Annapurna Home", "Cookware and kitchen appliances."],
  ["rasoi-ware", "Rasoi Ware", "Steel kitchenware."],
  ["tawa-co", "Tawa & Co.", "Cast iron cookware."],
  ["dabba-co", "Dabba Co.", "Tiffins and storage."],
  ["sapna-home", "Sapna Home", "Bed linen and decor."],
  ["jaipur-prints", "Jaipur Prints", "Block-printed furnishings."],
  ["samay", "Samay", "Wall clocks."],
  ["deepak-lighting", "Deepak Lighting", "Lamps and festive lights."],
  ["shakti-home", "Shakti Home Appliances", "Mixers and air fryers."],
  ["garam-tech", "Garam Tech", "Cooking appliances."],
  ["ayur-glow", "Ayur Glow", "Ayurvedic skin care."],
  ["tulsi-naturals", "Tulsi Naturals", "Herbal personal care."],
  ["suraksha-skin", "Suraksha Skin", "Sun care."],
  ["keshavardhini", "Keshavardhini", "Hair oils and shampoos."],
  ["desi-pantry", "Desi Pantry", "Rice and pulses."],
  ["kisan-gold", "Kisan Gold", "Staples direct from farmer groups."],
  ["chakki-fresh", "Chakki Fresh", "Stone-ground flours."],
  ["chai-bagan", "Chai Bagan", "Tea from Assam and Darjeeling."],
  ["assam-valley", "Assam Valley", "Estate teas."],
  ["coorg-roasters", "Coorg Roasters", "Coffee from Kodagu."],
  ["kitab-ghar", "Kitab Ghar", "Fiction in Indian languages."],
  ["pustak-press", "Pustak Press", "Fiction and academic titles."],
  ["gyan-books", "Gyan Books", "Exam preparation and notebooks."],
  ["likho", "Likho", "Notebooks, pens and paper."],
  ["kalam-co", "Kalam & Co.", "Writing instruments."],
  ["yogshala", "Yogshala", "Yoga mats and accessories."],
  ["pehlwan-fitness", "Pehlwan Fitness", "Weights for home gyms."],
  ["khiladi", "Khiladi", "Cricket bats."],
  ["kagaz-mills", "Kagaz Mills", "Office paper."],
  ["aasan-furniture", "Aasan Furniture", "Office chairs."],
  ["suraksha-gear", "Suraksha Gear", "Industrial safety gear."],
  // Brands without products yet: they exist in the catalog for vendors to use.
  ["nirmal-care", "Nirmal Care", "Home cleaning products."],
  ["sona-jewels", "Sona Jewels", "Imitation jewellery."],
  ["bal-khilona", "Bal Khilona", "Wooden toys."],
  ["pet-pyaar", "Pet Pyaar", "Pet food and accessories."],
  ["safar-bags", "Safar Bags", "Luggage and backpacks."],
  ["vastra-kids", "Vastra Kids", "Children's clothing."],
  ["bagicha", "Bagicha", "Gardening tools."],
  ["sangeet-instruments", "Sangeet Instruments", "Musical instruments."],
  ["gadi-care", "Gadi Care", "Car accessories."],
  ["old-mill-retro", "Old Mill Retro", "Discontinued label (inactive)."],
].map(([slug, name, description]) => ({ slug, name, description }))

/** One inactive brand shows that inactive brands are hidden and can't be assigned. */
export const INACTIVE_BRANDS = new Set(["old-mill-retro"])

export function walkCategories(nodes: CategoryNode[], parent: CategoryNode | null = null, out: Array<{ node: CategoryNode; parent: CategoryNode | null; rank: number }> = []) {
  nodes.forEach((node, rank) => {
    out.push({ node, parent, rank })
    if (node.children) walkCategories(node.children, node, out)
  })
  return out
}

export const leafCategories = () => walkCategories(CATEGORY_TREE).filter((c) => c.node.template).map((c) => c.node)

/** The root category handle of every category handle. */
export function rootOf(): Map<string, string> {
  const map = new Map<string, string>()
  const visit = (nodes: CategoryNode[], root: string | null) =>
    nodes.forEach((n) => {
      map.set(n.handle, root ?? n.handle)
      if (n.children) visit(n.children, root ?? n.handle)
    })
  visit(CATEGORY_TREE, null)
  return map
}
