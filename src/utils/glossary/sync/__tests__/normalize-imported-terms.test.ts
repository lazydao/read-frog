import type { SyncedTerm } from "../document"
import { describe, expect, it } from "vitest"
import { withDistinctIds, withStoredTargetLangs } from "../normalize-imported-terms"

function term(source: string, overrides: Partial<SyncedTerm> = {}): SyncedTerm {
  return {
    id: source,
    glossaryId: "g",
    matchKey: `i:${source.toLowerCase()}`,
    targetLang: "cmn",
    source,
    target: source,
    caseSensitive: false,
    enabled: true,
    updatedAt: new Date("2026-01-01"),
    ...overrides,
  }
}

describe("normalizing imported glossary terms", () => {
  it("stores old language codes under their current tags", () => {
    expect(withStoredTargetLangs([term("Go")]).map((t) => t.targetLang)).toEqual(["zh-Hans"])
  })

  it("keeps the all-languages value and a language this build does not list", () => {
    const terms = [term("Go", { targetLang: "all" }), term("Rust", { targetLang: "tok" })]
    expect(withStoredTargetLangs(terms).map((t) => t.targetLang)).toEqual(["all", "tok"])
  })

  it("keeps the newer of one term written under both spellings", () => {
    const coded = term("Go", { id: "coded", target: "围棋" })
    const tagged = term("Go", {
      id: "tagged",
      targetLang: "zh-Hans",
      updatedAt: new Date("2026-02-01"),
    })
    expect(withStoredTargetLangs([tagged, coded])).toEqual([tagged])
    expect(withStoredTargetLangs([coded, tagged])).toEqual([tagged])
  })

  it("keeps different terms when the file uses the same ID for them", () => {
    const first = term("Go", { id: "id" })
    const second = term("Rust", { id: "id" })
    expect(withDistinctIds([first, second])).toEqual([first, { ...second, id: "id-2" }])
  })
})
