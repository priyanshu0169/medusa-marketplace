import { distinctImages } from "../engine"

describe("distinctImages", () => {
  it("gives each category tile an image no earlier tile used, falling back to the first candidate", () => {
    const rows = [
      { handle: "electronics", images: ["/phone.webp", "/laptop.webp"] },
      { handle: "smartphones", images: ["/phone.webp", "/phone-2.webp"] },
      { handle: "laptops", images: ["/laptop.webp"] },
      { handle: "empty", images: null },
    ]
    expect(distinctImages(rows).map((r) => r.image)).toEqual(["/phone.webp", "/phone-2.webp", "/laptop.webp", null])
  })
})
