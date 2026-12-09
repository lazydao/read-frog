import { z } from "zod"

type RawEnvValue = string | boolean | undefined
export type RawExtensionEnv = Record<string, RawEnvValue>

const rawBooleanSchema = z
  .union([z.stringbool({ truthy: ["true"], falsy: ["false"] }), z.boolean()])
  .optional()

export function isLocalPackagesEnabled(rawEnv: RawExtensionEnv) {
  return rawBooleanSchema.parse(rawEnv.WXT_USE_LOCAL_PACKAGES) ?? false
}

// With local packages, the aliased layout engine source lives in the monorepo
// and imports these (its peer dependencies) from there. Vite must resolve them
// from here instead, or the bundle and the tests get a second React or
// CodeMirror.
export const LOCAL_PACKAGES_DEDUPE = [
  "react",
  "react-dom",
  "liquidjs",
  "dompurify",
  "morphdom",
  "@codemirror/lang-liquid",
  "@codemirror/lint",
  "@codemirror/state",
  "@codemirror/view",
]
