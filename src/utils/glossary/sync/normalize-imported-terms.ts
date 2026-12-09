import type { SyncedTerm } from "./document"
import { normalizeStoredTargetLang } from "../target-language"

export function withStoredTargetLangs(terms: readonly SyncedTerm[]): SyncedTerm[] {
  const byIdentity = new Map<string, SyncedTerm>()
  for (const term of terms) {
    const stored = { ...term, targetLang: normalizeStoredTargetLang(term.targetLang) }
    // Old ISO 639-3 codes and current tags can name the same language. Deduplicate
    // by the table's unique index after normalization, keeping the newer row.
    const identity = `${stored.glossaryId}\u0000${stored.targetLang}\u0000${stored.matchKey}`
    const kept = byIdentity.get(identity)
    if (kept === undefined || Number(stored.updatedAt) >= Number(kept.updatedAt)) {
      byIdentity.set(identity, stored)
    }
  }
  return [...byIdentity.values()]
}

/** Preserve distinct terms even if the imported file reuses a primary key. */
export function withDistinctIds(terms: readonly SyncedTerm[]): SyncedTerm[] {
  const used = new Set<string>()
  return terms.map((term) => {
    if (!used.has(term.id)) {
      used.add(term.id)
      return term
    }
    let suffix = 2
    let candidate = `${term.id}-${suffix}`
    while (used.has(candidate)) candidate = `${term.id}-${++suffix}`
    used.add(candidate)
    return { ...term, id: candidate }
  })
}
