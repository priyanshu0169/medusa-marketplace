import { escapeXml, generateProductImageSvg, imageFileName, imageTraits, wrapTitle } from "../images/generate"

describe("generateProductImageSvg", () => {
  const spec = { key: "nx-laptop-014", title: "Asus Vivobook 15", category: "Laptops" }

  it("is byte-identical for the same input", () => {
    expect(generateProductImageSvg(spec)).toBe(generateProductImageSvg({ ...spec }))
  })

  it("derives colours and pattern from the key only", () => {
    expect(imageTraits("nx-laptop-014")).toEqual(imageTraits("nx-laptop-014"))
    const a = generateProductImageSvg(spec)
    const b = generateProductImageSvg({ ...spec, key: "nx-laptop-015" })
    expect(a).not.toBe(b)
    const traits = new Set(Array.from({ length: 30 }, (_, i) => imageTraits(`k${i}`).pattern))
    expect(traits.size).toBe(3)
  })

  it("escapes text", () => {
    const svg = generateProductImageSvg({ ...spec, title: "Tom & Jerry <Deluxe>", category: `"Kids" & 'Toys'` })
    expect(svg).toContain("Tom &amp; Jerry &lt;Deluxe&gt;")
    expect(svg).not.toContain("<Deluxe>")
    expect(svg).toContain("&quot;Kids&quot; &amp; &apos;Toys&apos;")
  })

  it("contains no active content or external reference", () => {
    const svg = generateProductImageSvg({ ...spec, title: `<script>alert(1)</script> onload="x" href=javascript:1` })
    const tags = svg.match(/<[^>]+>/g)!
    const elements = new Set(tags.map((t) => /^<\/?([a-zA-Z]+)/.exec(t)![1]))
    const allowed = ["circle", "defs", "linearGradient", "path", "pattern", "rect", "stop", "svg", "text"]
    expect([...elements].filter((e) => !allowed.includes(e))).toEqual([])
    for (const tag of tags) {
      const attrs = [...tag.matchAll(/\s([a-zA-Z:-]+)="[^"]*"/g)].map((m) => m[1])
      expect(attrs.filter((a) => /^on/i.test(a) || /href$/i.test(a))).toEqual([])
    }
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(/https?:\/\//)
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg.endsWith("</svg>")).toBe(true)
  })

  it("strips control characters", () => {
    expect(generateProductImageSvg({ ...spec, title: "A\u0000B\u001fC" })).toContain(">ABC<")
  })
})

describe("wrapTitle", () => {
  it("wraps at 22 characters, splits long words and ellipsises after 3 lines", () => {
    expect(wrapTitle("Asus Vivobook 15")).toEqual(["Asus Vivobook 15"])
    expect(wrapTitle("Samsung Galaxy S24 Ultra 5G 256 GB Titanium Grey")).toEqual(["Samsung Galaxy S24", "Ultra 5G 256 GB", "Titanium Grey"])
    const long = wrapTitle("one two three four five six seven eight nine ten eleven twelve thirteen")
    expect(long).toHaveLength(3)
    expect(long[2].endsWith("…")).toBe(true)
    expect(wrapTitle("x".repeat(30))).toEqual(["x".repeat(22), "x".repeat(8)])
  })
})

describe("helpers", () => {
  it("escapes the five XML characters", () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;")
  })

  it("names files deterministically and safely", () => {
    expect(imageFileName("nx-laptop-014")).toBe(imageFileName("nx-laptop-014"))
    expect(imageFileName("vendor:ACME:SKU/1")).toMatch(/^nx-vendor-acme-sku-1-[0-9a-f]{8}\.svg$/)
    expect(imageFileName("a")).not.toBe(imageFileName("A "))
  })
})

describe("gallery views", () => {
  const spec = { key: "nx:product:laptops:1:detail", colourKey: "nx:product:laptops:1", title: "Zenbyte <Creator> 16", category: "Laptops" }

  it("are deterministic, differ from the main image and keep the product's colours", () => {
    const detail = generateProductImageSvg({ ...spec, view: "detail" })
    expect(generateProductImageSvg({ ...spec, view: "detail" })).toBe(detail)
    const lifestyle = generateProductImageSvg({ ...spec, view: "lifestyle" })
    const main = generateProductImageSvg({ key: spec.colourKey, title: spec.title, category: spec.category })
    expect(new Set([detail, lifestyle, main]).size).toBe(3)
    const { hue } = imageTraits(spec.colourKey)
    expect(detail).toContain(`hsl(${hue},`)
    expect(lifestyle).toContain(`hsl(${hue},`)
  })

  it("stay escaped and free of active content", () => {
    for (const view of ["detail", "lifestyle"] as const) {
      const svg = generateProductImageSvg({ ...spec, view })
      expect(svg).not.toContain("<Creator>")
      expect(svg).not.toMatch(/<script|<foreignObject|href=|\son\w+="/i)
      expect(svg.endsWith("</svg>")).toBe(true)
    }
  })
})
