import { createRng } from "../nexamart/rng"

describe("createRng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = createRng(42)
    const b = createRng(42)
    const seqA = Array.from({ length: 20 }, () => a.next())
    const seqB = Array.from({ length: 20 }, () => b.next())
    expect(seqA).toEqual(seqB)
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(createRng(43).next()).not.toBe(seqA[0])
  })

  it("keeps ints in range and covers it", () => {
    const r = createRng(1)
    const seen = new Set(Array.from({ length: 500 }, () => r.int(1, 6)))
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it("forks independent, repeatable streams", () => {
    const x = createRng(7).fork("vendors").next()
    expect(createRng(7).fork("vendors").next()).toBe(x)
    expect(createRng(7).fork("products").next()).not.toBe(x)
  })

  it("shuffles without losing items and refuses empty picks", () => {
    const r = createRng(3)
    expect(r.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5])
    expect(() => r.pick([])).toThrow()
  })
})
