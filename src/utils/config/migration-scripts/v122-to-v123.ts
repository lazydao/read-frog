// Retire Read Frog hosted providers without discarding users' keys, prompts, or settings.
// Migration constants are frozen here instead of importing live defaults.
const retired = (id: unknown) => id === "read-frog-free-ai" || id === "read-frog-advance-ai"

interface Provider {
  id: string
  name: string
  provider: string
  enabled: boolean
  apiKey?: string
}

interface PreviousConfig {
  providersConfig: Provider[]
  pageTranslation: { providerId: string; mode: string }
  videoSubtitles: { providerId: string }
  languageDetection: { mode: string; providerId?: string }
}

export function migrate(input: unknown): unknown {
  if (!input || typeof input !== "object") return input
  const config = input as PreviousConfig
  const needsPageProvider = retired(config.pageTranslation?.providerId)
  const needsSubtitleProvider = retired(config.videoSubtitles?.providerId)
  const needsBasicDetection = retired(config.languageDetection?.providerId)
  const originalProviders = config.providersConfig ?? []
  const providers = originalProviders.filter((provider) => !retired(provider.id))
  if (
    !needsPageProvider &&
    !needsSubtitleProvider &&
    !needsBasicDetection &&
    providers.length === originalProviders.length
  ) {
    return input
  }
  const chooseProvider = (needsMarkup: boolean) => {
    const enabled = providers.filter(
      (provider) =>
        provider.enabled && (!needsMarkup || provider.provider !== "microsoft-translate"),
    )
    const fallback =
      enabled.find(
        (provider) =>
          provider.provider === "google-translate" || provider.provider === "microsoft-translate",
      ) ??
      enabled.find(
        (provider) => provider.apiKey?.trim() || ["deeplx", "ollama"].includes(provider.provider),
      )
    if (fallback) return fallback.id

    const google = providers.find((provider) => provider.provider === "google-translate")
    if (google) {
      providers[providers.indexOf(google)] = { ...google, enabled: true }
      return google.id
    }
    let id = "google-translate-default"
    while (providers.some((provider) => provider.id === id)) id += "-local"
    let name = "Google Translate"
    while (providers.some((provider) => provider.name === name)) name += " (local)"
    providers.push({ id, name, provider: "google-translate", enabled: true })
    return id
  }

  return {
    ...config,
    providersConfig: providers,
    ...(needsPageProvider && {
      pageTranslation: {
        ...config.pageTranslation,
        providerId: chooseProvider(config.pageTranslation.mode === "translationOnly"),
      },
    }),
    ...(needsSubtitleProvider && {
      videoSubtitles: { ...config.videoSubtitles, providerId: chooseProvider(false) },
    }),
    ...(needsBasicDetection && { languageDetection: { mode: "basic" } }),
  }
}
