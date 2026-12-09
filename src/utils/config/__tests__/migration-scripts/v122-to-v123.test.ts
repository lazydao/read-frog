import { describe, expect, it } from "vitest"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { migrateConfig } from "../../migration"

const hostedPage = "read-frog-free-ai"
const hostedSubtitles = "read-frog-advance-ai"

describe("retire hosted AI configuration", () => {
  it("reassigns active translation and language detection without discarding other settings", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.pageTranslation.providerId = hostedPage
    config.pageTranslation.mode = "translationOnly"
    config.videoSubtitles.providerId = hostedSubtitles
    config.videoSubtitles.aiSegmentation = true
    config.languageDetection = { mode: "llm", providerId: hostedPage }

    const result = await migrateConfig(config, 122)

    expect(result.pageTranslation).toEqual({
      ...config.pageTranslation,
      providerId: "google-translate-default",
    })
    expect(result.videoSubtitles).toEqual({
      ...config.videoSubtitles,
      providerId: "google-translate-default",
    })
    expect(result.languageDetection).toEqual({ mode: "basic" })
    expect(result.providersConfig).toEqual(config.providersConfig)
    expect(result.glossary).toEqual(config.glossary)
    expect(result.siteRules).toEqual(config.siteRules)
  })

  it("restores a markup-capable fallback when the only configured translator is Microsoft", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.providersConfig = config.providersConfig.filter(
      ({ provider }) => provider !== "google-translate",
    )
    config.pageTranslation.providerId = hostedPage
    config.pageTranslation.mode = "translationOnly"
    // Keep a disabled local LLM row, but no active features depending on it.
    config.providersConfig = config.providersConfig.map((provider) =>
      provider.provider === "microsoft-translate" ? provider : { ...provider, enabled: false },
    )
    config.selectionToolbar.noteSuggestion.providerId = hostedPage

    const result = await migrateConfig(config, 122)

    expect(result.pageTranslation.providerId).toBe("google-translate-default")
    expect(result.providersConfig).toContainEqual(
      expect.objectContaining({ provider: "google-translate", enabled: true }),
    )
    expect(result.videoSubtitles.providerId).toBe(config.videoSubtitles.providerId)
  })
})
