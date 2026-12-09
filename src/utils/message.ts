import type { LanguageTag } from "@read-frog/definitions"
import type { FeatureUsageContext } from "@/types/analytics"
import type {
  BackgroundGenerateTextPayload,
  BackgroundGenerateTextResponse,
} from "@/types/background-generate-text"
import type { Config } from "@/types/config/config"
import type { ThemeMode } from "@/types/config/theme"
import type { TranslationTextFormat } from "@/types/config/translate"
import type { ProxyRequest, ProxyResponse } from "@/types/proxy-fetch"
import type { GlossarySnapshot } from "@/utils/glossary/active-matcher"
import type { MatchedTerm } from "@/utils/glossary/types"
import type { PromptableProviderRef, SerializableProviderRef } from "@/utils/providers/provider-ref"
import type {
  TranscriptionRequest,
  TranscriptionResult,
} from "@/utils/subtitles/ai/request-ai-subtitles"
import { defineExtensionMessaging } from "@webext-core/messaging"

interface ProtocolMap {
  // navigation
  openPage: (data: { url: string; active?: boolean }) => void
  openOptionsPage: (data?: { route?: `/${string}` }) => void
  // config
  getInitialConfig: () => Config | null
  setConfig: (data: Config) => void
  configChanged: (data: Config) => void
  getThemeMode: () => ThemeMode
  setThemeMode: (data: ThemeMode) => void
  themeModeChanged: (data: ThemeMode) => void
  // glossary — the terms live in IndexedDB, which a content script cannot open,
  // so it asks the background once per page and compiles a matcher locally.
  // `url` says which page is asking; glossaries scoped to other sites are left
  // out of the answer rather than filtered on arrival.
  getGlossarySnapshot: (data: {
    url: string | undefined
    targetLang: LanguageTag
  }) => Promise<GlossarySnapshot>
  // translation state
  getEnablePageTranslationByTabId: (data: { tabId: number }) => boolean | undefined
  getEnablePageTranslationFromContentScript: () => Promise<boolean>
  tryToSetEnablePageTranslationByTabId: (data: {
    tabId: number
    enabled: boolean
    analyticsContext?: FeatureUsageContext<"page_translation">
  }) => void
  tryToSetEnablePageTranslationOnContentScript: (data: {
    enabled: boolean
    analyticsContext?: FeatureUsageContext<"page_translation">
  }) => void
  setAndNotifyPageTranslationStateChangedByManager: (data: {
    enabled: boolean
    url?: string
    userInitiated?: boolean
  }) => void
  notifyTranslationStateChanged: (data: { enabled: boolean }) => void
  ensureIframeHostContentInjected: (data: { tabId?: number }) => void
  injectCurrentIframesAfterTopFrameNodeTranslation: () => void
  reportDetectedPageLanguage: (data: {
    detectedCodeOrUnd: LanguageTag | "und"
    url: string
  }) => void
  refreshDetectedPageLanguage: () => void
  getDetectedCode: () => LanguageTag
  detectedPageLanguageChanged: (data: { detectedCode: LanguageTag }) => void
  // ask host to start page translation
  askManagerToTogglePageTranslation: (data: {
    enabled: boolean
    analyticsContext?: FeatureUsageContext<"page_translation">
  }) => void
  // request
  enqueueTranslateRequest: (data: {
    providerRef: SerializableProviderRef
    text: string
    langConfig: Config["language"]
    scheduleAt: number
    hash: string
    textFormat?: TranslationTextFormat
    // Source line breaks are semantic (newline-preserving container or typed
    // input); providers whose transport collapses "\n" must protect them.
    preserveLineBreaks?: boolean
    webTitle?: string | null
    webDescription?: string | null
    webContent?: string | null
    webSummary?: string | null
    // Page-translation session this request belongs to; scopes the request
    // for cancelPageTranslationRequests. Absent for non-page requests
    // (input/selection translation), which are never cancellable.
    sessionId?: string
    forceRetranslation?: boolean
    // Glossary terms the SENDER found in `text`. Resolved where the page URL
    // is known, so a glossary scoped to this site reaches the prompt and one
    // scoped elsewhere does not — the background serves every tab and cannot
    // tell them apart. Passing `[]` means "nothing matched", which is not the
    // same as omitting the field: omitting it lets the background fall back to
    // resolving unscoped glossaries itself.
    glossaryTerms?: MatchedTerm[]
    // Which glossary revision `glossaryTerms` was read from. A batch can hold
    // requests resolved either side of an edit made while the page was still
    // translating; without this the background would settle a disagreement by
    // message arrival order, which is a coin flip. See
    // `mergeBatchGlossaryTerms`.
    glossaryRevision?: number
  }) => Promise<string>
  // Drain queued/in-flight page-translation requests of one session (#1881).
  // The background composes the scope as `${sender.tab.id}:${sessionId}`, so a
  // tab can only ever cancel its own requests.
  cancelPageTranslationRequests: (data: { sessionId: string }) => void
  getOrGenerateWebPageSummary: (data: {
    providerRef: PromptableProviderRef
    webTitle: string
    webContent: string
  }) => Promise<string | null>
  enqueueSubtitlesTranslateRequest: (data: {
    text: string
    langConfig: Config["language"]
    providerRef: SerializableProviderRef
    scheduleAt: number
    hash: string
    webTitle?: string | null
    webDescription?: string | null
    summary?: string | null
    // See `enqueueTranslateRequest`.
    glossaryTerms?: MatchedTerm[]
    glossaryRevision?: number
  }) => Promise<string>
  getSubtitlesSummary: (data: {
    videoTitle: string
    subtitlesContext: string
    providerRef: PromptableProviderRef
  }) => Promise<string | null>
  getCachedVideoSummary: (data: {
    transcript: string
    targetLanguage: string
    providerRef: PromptableProviderRef
  }) => Promise<string | null>
  saveVideoSummary: (data: {
    transcript: string
    targetLanguage: string
    providerRef: PromptableProviderRef
    summary: string
  }) => Promise<void>
  backgroundGenerateText: (
    data: BackgroundGenerateTextPayload,
  ) => Promise<BackgroundGenerateTextResponse>
  // AI subtitle segmentation
  aiSegmentSubtitles: (data: {
    jsonContent: string
    providerRef: PromptableProviderRef
  }) => Promise<string>
  transcribeVideo: (data: TranscriptionRequest) => Promise<TranscriptionResult>
  // network proxy
  backgroundFetch: (data: ProxyRequest) => Promise<ProxyResponse>
  // cache management
  clearAllTranslationRelatedCache: () => Promise<void>
  clearAiSegmentationCache: () => Promise<void>
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>()
