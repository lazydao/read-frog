import type { ProviderConfig, ProvidersConfig } from "@/types/config/provider"
import type { FeatureKey } from "@/utils/constants/feature-providers"
import { isLLMProviderConfig, isTranslateProviderConfig } from "@/types/config/provider"
import { BUILT_IN_AI_PROVIDER_IDS, type BuiltInAiProviderId } from "@/utils/constants/provider-ids"

export {
  BUILT_IN_AI_PROVIDER_ID,
  BUILT_IN_AI_ADVANCE_PROVIDER_ID,
} from "@/utils/constants/provider-ids"

export type ProviderCapability = FeatureKey | "customAction" | "languageDetection"
type ProviderConfigPredicate<T extends ProviderConfig = ProviderConfig> = (
  provider: ProviderConfig,
) => provider is T

export interface LocalProviderRef<T extends ProviderConfig = ProviderConfig> {
  kind: "local"
  config: T
  id: string
  name: string
}

export type ResolvedProviderRef<T extends ProviderConfig = ProviderConfig> = LocalProviderRef<T>

const predicates = {
  pageTranslation: isTranslateProviderConfig,
  videoSubtitles: isTranslateProviderConfig,
  selectionTranslation: isTranslateProviderConfig,
  inputTranslation: isTranslateProviderConfig,
  noteSuggestion: isLLMProviderConfig,
  customAction: isLLMProviderConfig,
  languageDetection: isLLMProviderConfig,
} as const satisfies Record<ProviderCapability, ProviderConfigPredicate>

export type ProviderConfigForCapability<C extends ProviderCapability> =
  (typeof predicates)[C] extends ProviderConfigPredicate<infer T> ? T : never

export type ProviderRefForCapability<C extends ProviderCapability> = LocalProviderRef<
  ProviderConfigForCapability<C>
>
export type CustomActionProviderRef = ProviderRefForCapability<"customAction">
export type SelectionTranslationProviderRef = ProviderRefForCapability<"selectionTranslation">

export function isBuiltInAiProviderId(providerId: string): providerId is BuiltInAiProviderId {
  return BUILT_IN_AI_PROVIDER_IDS.includes(providerId as BuiltInAiProviderId)
}

export function getLocalProviderPredicateForCapability<C extends ProviderCapability>(
  capability: C,
) {
  return predicates[capability] as ProviderConfigPredicate<ProviderConfigForCapability<C>>
}

export function isLocalProviderConfigCompatibleWithCapability<C extends ProviderCapability>(
  capability: C,
  providerConfig: ProviderConfig,
): providerConfig is ProviderConfigForCapability<C> {
  return getLocalProviderPredicateForCapability(capability)(providerConfig)
}

export function doesProviderSupportsCapability(
  capability: ProviderCapability,
  providersConfig: ProvidersConfig,
  providerId: string,
  options: { requireEnable?: boolean } = {},
): boolean {
  const provider = resolveProviderRefForCapability(capability, providersConfig, providerId)
  return !!provider && (!options.requireEnable || provider.config.enabled)
}

export function getProviderIdsForCapability(
  capability: ProviderCapability,
  providersConfig: ProvidersConfig,
  options: { requireEnable?: boolean } = {},
): string[] {
  return providersConfig
    .filter(
      (provider) =>
        !isBuiltInAiProviderId(provider.id) &&
        (!options.requireEnable || provider.enabled) &&
        isLocalProviderConfigCompatibleWithCapability(capability, provider),
    )
    .map((provider) => provider.id)
}

export function getSelectableProvidersForCapability(
  capability: ProviderCapability,
  providersConfig: ProvidersConfig,
): ProviderConfig[] {
  return providersConfig.filter(
    (provider) =>
      !isBuiltInAiProviderId(provider.id) &&
      provider.enabled &&
      isLocalProviderConfigCompatibleWithCapability(capability, provider),
  )
}

export function resolveProviderRefForCapability<C extends ProviderCapability>(
  capability: C,
  providersConfig: ProvidersConfig,
  providerId: string,
): ProviderRefForCapability<C> | null {
  if (isBuiltInAiProviderId(providerId)) return null
  const provider = providersConfig.find((entry) => entry.id === providerId)
  return provider && isLocalProviderConfigCompatibleWithCapability(capability, provider)
    ? { kind: "local", config: provider, id: provider.id, name: provider.name }
    : null
}
