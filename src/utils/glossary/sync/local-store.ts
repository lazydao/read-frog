import type { LanguageTag } from "@read-frog/definitions"
import type { SyncedGlossary, SyncedTerm } from "./document"
import type GlossaryTerm from "@/utils/db/dexie/tables/glossary-term"
import { MAX_GLOSSARIES, MAX_GLOSSARY_TERMS } from "@/utils/constants/glossary"
import { db } from "@/utils/db/dexie/db"
import { GLOSSARY_SYNC_UNDO_ID } from "@/utils/db/dexie/tables/glossary-sync-snapshot"
import { bumpGlossaryRevision } from "../repository"
import { normalizeStoredTargetLang } from "../target-language"
import { withDistinctIds, withStoredTargetLangs } from "./normalize-imported-terms"

interface GlossarySnapshot {
  glossaries: readonly SyncedGlossary[]
  terms: readonly SyncedTerm[]
}

/** The glossary data included in a settings export. */
export async function readLocalGlossary(): Promise<GlossarySnapshot> {
  const [glossaries, terms] = await Promise.all([db.glossary.toArray(), db.glossaryTerm.toArray()])
  return { glossaries, terms }
}

/** Describes the current glossary so undo does not overwrite later edits. */
function fingerprint(snapshot: GlossarySnapshot): string {
  const glossaries = snapshot.glossaries
    .map((g) => `${g.id}:${g.updatedAt.getTime()}:${g.name}:${g.enabled}:${g.matchPatterns.join()}`)
    .sort()
  const terms = snapshot.terms
    .map((t) => `${t.id}:${t.updatedAt.getTime()}:${t.target}:${t.enabled}`)
    .sort()
  return `${glossaries.length}|${terms.length}|${glossaries.join("\u0000")}|${terms.join("\u0000")}`
}

/** Restores the glossary replaced by the latest settings import. */
export async function restoreUndoSnapshot(): Promise<boolean> {
  const restored = await db.transaction(
    "rw",
    db.glossary,
    db.glossaryTerm,
    db.glossarySyncSnapshot,
    async () => {
      const undo = await db.glossarySyncSnapshot.get(GLOSSARY_SYNC_UNDO_ID)
      if (undo?.source !== "import") return false
      // The user has edited the glossary since. This replaces both tables
      // wholesale, so going ahead would silently delete every one of those
      // edits — an undo that destroys newer work is not an undo.
      if (
        undo.fingerprintAfter !== undefined &&
        undo.fingerprintAfter !== fingerprint(await readLocalGlossary())
      ) {
        return false
      }

      await db.glossary.clear()
      await db.glossaryTerm.clear()
      await db.glossary.bulkPut(undo.glossaries.map((glossary) => ({ ...glossary })))
      // Taken by a build from before tags, the snapshot can hold codes, and a
      // term under both spellings.
      await db.glossaryTerm.bulkPut(withStoredTargetLangs(undo.terms).map(toStoredTerm))

      await db.glossarySyncSnapshot.delete(GLOSSARY_SYNC_UNDO_ID)
      return true
    },
  )

  if (restored) await bumpGlossaryRevision()
  return restored
}

/**
 * `targetLang` travels as a plain string so that a value written by a newer
 * build survives the round trip instead of being dropped — see the document
 * schema. The column holds a string either way; a value this build does not
 * recognise simply never matches a page, and reaches the other device intact.
 */
function toStoredTerm(term: SyncedTerm): GlossaryTerm {
  return {
    ...term,
    targetLang: normalizeStoredTargetLang(term.targetLang) as LanguageTag,
  } as GlossaryTerm
}

export type GlossaryCapOverflow = {
  reason: "termCapExceeded" | "glossaryCapExceeded"
  overflowBy: number
}

export type ReplaceGlossaryResult =
  | { ok: true; glossaries: number; terms: number }
  | ({ ok: false } & GlossaryCapOverflow)

/**
 * Whether a document would fit, without writing anything.
 *
 * Separate from `replaceGlossary` so a caller that replaces OTHER things in the
 * same operation can ask before it starts. The settings import does: it writes
 * the config first, so discovering the overflow inside the replace left exactly
 * the half import its own comment says it prevents — settings swapped, terms
 * not — under a message reading "Nothing was changed."
 */
export function checkGlossaryCaps(document: {
  glossaries: readonly SyncedGlossary[]
  terms: readonly SyncedTerm[]
}): GlossaryCapOverflow | null {
  if (document.glossaries.length > MAX_GLOSSARIES) {
    return {
      reason: "glossaryCapExceeded",
      overflowBy: document.glossaries.length - MAX_GLOSSARIES,
    }
  }
  if (document.terms.length > MAX_GLOSSARY_TERMS) {
    return { reason: "termCapExceeded", overflowBy: document.terms.length - MAX_GLOSSARY_TERMS }
  }
  return null
}

/**
 * Replaces the whole glossary with what a file carried.
 *
 * Like the rest of a settings import, this replaces data rather than merging
 * it. The previous rows go to the undo slot so the toast can restore them.
 */
export async function replaceGlossary(document: {
  glossaries: readonly SyncedGlossary[]
  terms: readonly SyncedTerm[]
}): Promise<ReplaceGlossaryResult> {
  const overflow = checkGlossaryCaps(document)
  if (overflow) return { ok: false, ...overflow }

  // Two glossary rows under one id: `bulkPut` keeps the last, so the tables end
  // up differing from the `fingerprintAfter` recorded below and the import's
  // Undo then refuses forever, stranding the glossary it replaced. Deduped
  // here, before both the fingerprint and the write, exactly as the terms are.
  const glossaries = [...new Map(document.glossaries.map((row) => [row.id, row])).values()]

  // A term whose glossary is not in the same file would be unreachable from
  // every screen while still counting against the cap.
  const ids = new Set(glossaries.map((glossary) => glossary.id))
  const owned = document.terms.filter((term) => ids.has(term.glossaryId))

  // Two rows the database cannot hold at once, deduped here rather than left to
  // `bulkPut`. A file is not required to have come from this extension, and a
  // hand-edited one can carry the same `(glossaryId, targetLang, matchKey)`
  // twice under different uuids — as can a backup holding one term under both
  // its ISO 639-3 code and its tag: the unique index rejects that, the
  // transaction rolls back, and the settings import that already replaced the
  // config reports failure with the new settings installed. The newer row wins.
  // ...and two rows sharing one primary key, which `bulkPut` would silently
  // collapse to whichever came last.
  const terms = withDistinctIds(withStoredTargetLangs(owned))

  await db.transaction("rw", db.glossary, db.glossaryTerm, db.glossarySyncSnapshot, async () => {
    const current = await readLocalGlossary()
    await db.glossarySyncSnapshot.put({
      id: GLOSSARY_SYNC_UNDO_ID,
      email: "",
      source: "import",
      fingerprintAfter: fingerprint({ glossaries, terms }),
      capturedAt: new Date(),
      glossaries: [...current.glossaries],
      terms: [...current.terms],
    })

    await db.glossary.clear()
    await db.glossaryTerm.clear()
    await db.glossary.bulkPut(glossaries.map((glossary) => ({ ...glossary })))
    await db.glossaryTerm.bulkPut(terms.map(toStoredTerm))
  })

  await bumpGlossaryRevision()
  return { ok: true, glossaries: glossaries.length, terms: terms.length }
}
