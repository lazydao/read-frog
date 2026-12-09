import type { SyncedGlossary, SyncedTerm } from "@/utils/glossary/sync/document"
import { Entity } from "dexie"

/** Local glossary import undo. The existing store also accepts legacy Drive snapshots. */
export default class GlossarySyncSnapshot extends Entity {
  /** `base` or `undo`. */
  id!: string

  /** Kept for compatibility with the existing store. Empty on import undo rows. */
  email!: string

  /** Only undo rows written by an import are restored. */
  source?: "sync" | "import"

  /**
   * On an `undo` row, a `fingerprint()` of the rows the operation LEFT behind.
   *
   * Undo replaces both tables wholesale, so it is only safe while they still
   * hold what the operation put there. Anything the user typed afterwards would
   * be thrown away without a word — the toast can outlive the state it promises
   * to restore. Absent on a `base` row, and on an `undo` row written before this
   * field existed.
   */
  fingerprintAfter?: string

  capturedAt!: Date

  glossaries!: SyncedGlossary[]

  terms!: SyncedTerm[]
}

export const GLOSSARY_SYNC_UNDO_ID = "undo"
