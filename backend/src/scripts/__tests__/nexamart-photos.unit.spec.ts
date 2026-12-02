import { isCatalogPhoto, mediaBaseUrl, photoPaths } from "../nexamart/photos"

const leaf = {
  models: {
    "Kadai with Lid": ["/catalog/cookware/kadai-with-lid-1-1000.webp", "/catalog/cookware/kadai-with-lid-2-1000.webp"],
    "Tawa 28 cm": ["/catalog/cookware/tawa-28-cm-1-1000.webp"],
    "Cookware Set of 3": [],
  },
  category: ["/catalog/cookware/category-1-1000.webp", "/catalog/cookware/category-2-1000.webp"],
}

describe("NexaMart catalog photos", () => {
  it("gives a product its own model's photos, main image first", () => {
    expect(photoPaths(leaf, "Rasoi Ware Kadai with Lid", 1, 5)).toEqual(leaf.models["Kadai with Lid"])
    expect(photoPaths(leaf, "Rasoi Ware Tawa 28 cm", 2, 5)).toEqual(leaf.models["Tawa 28 cm"])
  })

  it("rotates the gallery for later editions so they lead with a different photo", () => {
    // Product 6 is the second edition ("II") of the first model when the leaf has 5 models.
    expect(photoPaths(leaf, "Rasoi Ware Kadai with Lid II", 6, 5)).toEqual([
      "/catalog/cookware/kadai-with-lid-2-1000.webp",
      "/catalog/cookware/kadai-with-lid-1-1000.webp",
    ])
  })

  it("falls back to one category photo when the model has none, and to nothing without category photos", () => {
    expect(photoPaths(leaf, "Sapna Home Cookware Set of 3", 3, 5)).toEqual(["/catalog/cookware/category-1-1000.webp"])
    expect(photoPaths(leaf, "Sapna Home Frying Pan 24 cm", 4, 5)).toEqual(["/catalog/cookware/category-2-1000.webp"])
    expect(photoPaths({ models: {}, category: [] }, "Anything", 1, 1)).toEqual([])
    expect(photoPaths(undefined, "Anything", 1, 1)).toEqual([])
  })

  it("prefers the longest matching model name", () => {
    const l = { models: { "Air Fryer": ["/a-1000.webp"], "Compact Air Fryer": ["/b-1000.webp"] }, category: [] }
    expect(photoPaths(l, "Shakti Compact Air Fryer", 1, 2)).toEqual(["/b-1000.webp"])
  })

  it("validates the media base URL", () => {
    expect(mediaBaseUrl({} as any)).toBe("http://localhost:8000")
    expect(mediaBaseUrl({ NEXAMART_MEDIA_BASE_URL: "https://shop.example.com/" } as any)).toBe("https://shop.example.com")
    expect(() => mediaBaseUrl({ NEXAMART_MEDIA_BASE_URL: "shop.example.com" } as any)).toThrow()
    expect(() => mediaBaseUrl({ NEXAMART_MEDIA_BASE_URL: "https://shop.example.com/catalog" } as any)).toThrow()
  })

  it("recognises catalog photo URLs on any origin", () => {
    expect(isCatalogPhoto("http://localhost:8000/catalog/tea/masala-chai-1-1000.webp")).toBe(true)
    expect(isCatalogPhoto("http://localhost:9100/static/nx-img-1.svg")).toBe(false)
  })
})
