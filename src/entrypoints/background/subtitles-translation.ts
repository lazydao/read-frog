import type { SubtitlePromptContext } from "@/types/content"
import { normalizeLanguageConfig } from "@/utils/config/languages"
import { cleanText } from "@/utils/content/utils"
import { db } from "@/utils/db/dexie/db"
import { Sha256Hex } from "@/utils/hash"
import { executeTranslate } from "@/utils/host/translate/execute-translate"
import { normalizePromptContextValue } from "@/utils/host/translate/translate-text"
import { onMessage } from "@/utils/message"
import { getSubtitlesTranslatePrompt } from "@/utils/prompts/subtitles"
import { canProviderRefGenerateText, requireLocalProvider } from "@/utils/providers/provider-ref"
import { withTabProcessing } from "./tab-processing-state"
import { getOrGenerateTranslationContextSummary } from "./translation-context-summary"
import { createSubtitlesTranslationQueues, shouldUseBatchQueue } from "./translation-queues"

/** Register handlers synchronously while queue initialization runs in the background. */
export function setupSubtitlesTranslationHandlers(): void {
  const queuesPromise = createSubtitlesTranslationQueues()

  onMessage("enqueueSubtitlesTranslateRequest", (message) =>
    withTabProcessing(message.sender?.tab, "subtitles", async () => {
      const { requestQueue, batchQueue } = await queuesPromise
      const {
        data: {
          text,
          langConfig: sentLangConfig,
          scheduleAt,
          hash,
          webTitle,
          webDescription,
          summary,
          glossaryTerms,
          glossaryRevision,
        },
      } = message
      const providerConfig = requireLocalProvider(message.data.providerRef).config
      const langConfig = normalizeLanguageConfig(sentLangConfig)

      if (hash) {
        const cached = await db.translationCache.get(hash)
        if (cached) {
          return cached.translation
        }
      }

      let result: string
      const context: SubtitlePromptContext = {
        webTitle: normalizePromptContextValue(webTitle),
        webDescription: normalizePromptContextValue(webDescription),
        videoSummary: normalizePromptContextValue(summary),
      }

      if (shouldUseBatchQueue(providerConfig)) {
        const data = {
          text,
          langConfig,
          provider: providerConfig,
          hash,
          scheduleAt,
          context,
          // Kept off `context`, which is part of the batch key — see
          // `mergeBatchGlossaryTerms`.
          glossaryTerms,
          glossaryRevision,
        }
        result = await batchQueue.enqueue(data)
      } else {
        const thunk = (signal?: AbortSignal) =>
          executeTranslate(text, langConfig, providerConfig, getSubtitlesTranslatePrompt, {
            signal,
            glossaryTerms,
          })
        result = await requestQueue.enqueue(thunk, scheduleAt, hash)
      }

      if (result && hash) {
        await db.translationCache.put({
          key: hash,
          translation: result,
          createdAt: new Date(),
        })
      }

      return result
    }),
  )

  onMessage("getSubtitlesSummary", async (message) => {
    const { requestQueue } = await queuesPromise
    const { videoTitle, subtitlesContext, providerRef } = message.data

    // Guarded on both sides: the content script should not send this for a
    // provider with no model to prompt, and the queue must not admit a task
    // that can only throw if it does.
    if (!videoTitle || !subtitlesContext || !canProviderRefGenerateText(providerRef)) {
      return null
    }

    return await getOrGenerateTranslationContextSummary({
      title: videoTitle,
      textContent: subtitlesContext,
      providerRef,
      // Deliberately without the title, matching the previous key: a video's
      // transcript identifies it, and including a title that players mutate
      // would miss the cache on every re-render.
      cacheKeyParts: [Sha256Hex(cleanText(subtitlesContext))],
      requestQueue,
    })
  })
}
