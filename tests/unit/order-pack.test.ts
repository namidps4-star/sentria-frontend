import { describe, expect, it } from "vitest"

import { packShape, packWords } from "@/components/sentria/order-pack"

describe("the drawn pack of a medicine", () => {
  it("reads the shape from the name, in French and in English", () => {
    const shapes = ["AMOXICILLINE 250MG CP BT12", "Doliprane sirop 125 ml", "COLLYRE BLEU 10ML", "Eye drops 10 ml", "Sels de réhydratation", "Smecta sachet", "Bétaméthasone crème 0,05 %", "Voltarene gel"].map(packShape)
    expect(shapes).toEqual(["box", "bottle", "dropper", "dropper", "sachet", "sachet", "tube", "tube"])
  })
  it("a word inside another word does not count", () => {
    expect(["GELUPRANE 500MG", "ORSTANORM", "FLAGYL 500MG"].map(packShape)).toEqual(["box", "box", "box"])
  })
  it("writes a short name and the strength", () => {
    expect(packWords("AMOXICILLINE 250MG CP BT12")).toEqual(["AMOXICILLINE", "250MG"])
    expect(packWords("Hydrochlorothiazide 25 mg")).toEqual(["Hydrochloro…", "25 mg"])
    expect(packWords("Vitamin C 500 mg")).toEqual(["Vitamin C", "500 mg"])
    expect(packWords("Compresses")).toEqual(["Compresses", ""])
    expect(packWords("")).toEqual(["", ""])
  })
})
