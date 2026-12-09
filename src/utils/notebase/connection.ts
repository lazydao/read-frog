import type {
  SelectionToolbarCustomAction,
  SelectionToolbarCustomActionNotebaseAccount,
  SelectionToolbarCustomActionNotebaseConnection,
  SelectionToolbarCustomActionOutputField,
} from "@/types/config/selection-toolbar"
import { selectionToolbarCustomActionNotebaseAccountSchema } from "@/types/config/selection-toolbar"

function createNotebaseConnectedAccountSnapshot(
  account: unknown,
): SelectionToolbarCustomActionNotebaseAccount | undefined {
  const parsedAccount = selectionToolbarCustomActionNotebaseAccountSchema.safeParse(account)
  return parsedAccount.success ? parsedAccount.data : undefined
}

// Sanitize legacy saved action data for local config imports.
function sanitizeCustomActionNotebaseConnection(
  connection: SelectionToolbarCustomActionNotebaseConnection | undefined,
  outputSchema: SelectionToolbarCustomActionOutputField[],
): SelectionToolbarCustomActionNotebaseConnection | undefined {
  if (!connection) {
    return undefined
  }

  const notebaseId = connection.notebaseId.trim()
  if (!notebaseId) {
    return undefined
  }

  const outputFieldIds = new Set(outputSchema.map((field) => field.id))
  const connectedAccount = createNotebaseConnectedAccountSnapshot(connection.connectedAccount)
  if (!connectedAccount) {
    return undefined
  }

  const mappingIds = new Set<string>()
  const localFieldIds = new Set<string>()
  const notebaseColumnIds = new Set<string>()
  const mappings = connection.mappings
    .filter((mapping) => {
      if (!outputFieldIds.has(mapping.localFieldId)) {
        return false
      }

      if (!mapping.localFieldId.trim() || !mapping.notebaseColumnId.trim()) {
        return false
      }

      if (
        mappingIds.has(mapping.id) ||
        localFieldIds.has(mapping.localFieldId) ||
        notebaseColumnIds.has(mapping.notebaseColumnId)
      ) {
        return false
      }

      mappingIds.add(mapping.id)
      localFieldIds.add(mapping.localFieldId)
      notebaseColumnIds.add(mapping.notebaseColumnId)
      return true
    })
    .map((mapping) => ({
      ...mapping,
      notebaseColumnNameSnapshot:
        mapping.notebaseColumnNameSnapshot.trim() || mapping.notebaseColumnId,
    }))

  // A field leaves the list once it is mapped. An empty list is left out, so
  // a connection that never had one reads exactly as it did.
  const skippedFieldIds = [
    ...new Set(
      (connection.skippedFieldIds ?? []).filter(
        (id) => outputFieldIds.has(id) && !localFieldIds.has(id),
      ),
    ),
  ]

  return {
    notebaseId,
    notebaseNameSnapshot: connection.notebaseNameSnapshot.trim() || notebaseId,
    connectedAccount,
    mappings,
    ...(skippedFieldIds.length > 0 ? { skippedFieldIds } : {}),
  }
}

export function sanitizeSelectionToolbarCustomAction(
  action: SelectionToolbarCustomAction,
): SelectionToolbarCustomAction {
  return {
    ...action,
    notebaseConnection: sanitizeCustomActionNotebaseConnection(
      action.notebaseConnection,
      action.outputSchema,
    ),
  }
}
