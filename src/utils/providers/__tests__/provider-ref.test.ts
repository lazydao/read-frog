import { describe, expect, it } from "vitest"
import { DEFAULT_PROVIDER_CONFIG } from "@/utils/constants/providers"
import {
  canProviderRefGenerateText,
  getProviderCacheIdentity,
  requireLocalProvider,
  serializeProviderRef,
} from "../provider-ref"
import {
  getSelectableProvidersForCapability,
  resolveProviderRefForCapability,
} from "../provider-registry"

const llm = DEFAULT_PROVIDER_CONFIG.openai
const google = DEFAULT_PROVIDER_CONFIG["google-translate"]

describe("configured providers", () => {
  it("serializes a configured model while preserving the provider cache identity", () => {
    const resolved = resolveProviderRefForCapability("videoSubtitles", [llm], llm.id)
    const ref = serializeProviderRef(resolved!)
    expect(canProviderRefGenerateText(ref)).toBe(true)
    expect(getProviderCacheIdentity(ref)).toBe(JSON.stringify(llm))
    expect(canProviderRefGenerateText({ kind: "local", config: google })).toBe(false)
  })

  it("does not select or run retired IDs, even if a client supplies a config with one", () => {
    const retired = { ...llm, id: "read-frog-free-ai" }
    const providers = [retired, google, { ...llm, enabled: false }]
    expect(getSelectableProvidersForCapability("videoSubtitles", providers)).toEqual([google])
    expect(resolveProviderRefForCapability("pageTranslation", providers, retired.id)).toBeNull()
    expect(() => requireLocalProvider({ kind: "local", config: retired })).toThrow(
      "Only configured providers",
    )
    expect(() => requireLocalProvider({ kind: "system", providerId: retired.id } as never)).toThrow(
      "Only configured providers",
    )
  })
})
