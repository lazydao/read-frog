import type { ResolvedProviderRef } from "./provider-registry"
import type { Config } from "@/types/config/config"
import type { LLMProviderConfig, TranslateProviderConfig } from "@/types/config/provider"
import { isLLMProviderConfig } from "@/types/config/provider"
import { isBuiltInAiProviderId, resolveProviderRefForCapability } from "./provider-registry"

export interface SerializableProviderRef<
  T extends TranslateProviderConfig = TranslateProviderConfig,
> {
  kind: "local"
  config: T
}

export type PromptableProviderRef = SerializableProviderRef<LLMProviderConfig>

export function resolvePageTranslationProvider(config: Config) {
  const resolved = resolvePageTranslationProviderOrNull(config)
  if (!resolved)
    throw new Error(`No page translation provider for id "${config.pageTranslation.providerId}"`)
  return resolved
}

export function resolvePageTranslationProviderOrNull(config: Config) {
  return resolveProviderRefForCapability(
    "pageTranslation",
    config.providersConfig,
    config.pageTranslation.providerId,
  )
}

/** Old content scripts may still send retired system refs after an update. */
export function isLocalProviderRef(ref: SerializableProviderRef): boolean {
  return ref?.kind === "local" && !!ref.config && !isBuiltInAiProviderId(ref.config.id)
}

export function requireLocalProvider<T extends SerializableProviderRef>(ref: T): T {
  if (!isLocalProviderRef(ref)) {
    throw new Error(
      "Only configured providers are supported. Select a provider and reload the page.",
    )
  }
  return ref
}

export function getProviderCacheIdentity(ref: SerializableProviderRef): string {
  return JSON.stringify(requireLocalProvider(ref).config)
}

export function canProviderRefGenerateText(
  ref: SerializableProviderRef,
): ref is PromptableProviderRef {
  return isLocalProviderRef(ref) && isLLMProviderConfig(ref.config)
}

export function canResolvedProviderRefGenerateText(
  ref: ResolvedProviderRef,
): ref is ResolvedProviderRef<LLMProviderConfig> {
  return isLLMProviderConfig(ref.config)
}

export function serializeProviderRef<T extends TranslateProviderConfig>(
  provider: ResolvedProviderRef<T>,
): SerializableProviderRef<T> {
  return { kind: "local", config: provider.config }
}
