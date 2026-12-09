import type { SubtitlesFragment } from "@/utils/subtitles/types"
import { i18n } from "@/utils/i18n"
import { sendMessage } from "@/utils/message"
import { sleep } from "@/utils/sleep"
import { OverlaySubtitlesError } from "@/utils/subtitles/errors"

export interface AiSubtitlesContext {
  videoId: string
  durationSec: number
}

export type TranscriptionRequest =
  | ({ type: "start" } & AiSubtitlesContext)
  | { type: "poll"; location: string }

export type TranscriptionResult =
  | { status: "pending"; location: string }
  | { status: "complete"; segments: SubtitlesFragment[]; detectedLanguage: string }

const POLL_INTERVAL_MS = 2_000
const POLL_TIMEOUT_MS = 20 * 60_000

export async function requestAiSubtitles(
  ctx: AiSubtitlesContext,
  { signal }: { signal?: AbortSignal } = {},
): Promise<{ segments: SubtitlesFragment[]; detectedLanguage: string }> {
  const deadline = Date.now() + POLL_TIMEOUT_MS
  let request: TranscriptionRequest = { type: "start", ...ctx }

  try {
    while (Date.now() < deadline) {
      signal?.throwIfAborted()
      const result: TranscriptionResult = await sendMessage("transcribeVideo", request)
      signal?.throwIfAborted()
      if (result.status === "complete") return result
      request = { type: "poll", location: result.location }
      await sleep(POLL_INTERVAL_MS)
    }
  } catch {
    signal?.throwIfAborted()
    throw new OverlaySubtitlesError(i18n.t("subtitles.errors.aiRequestFailed"))
  }

  throw new OverlaySubtitlesError(i18n.t("subtitles.errors.aiStillProcessing"))
}
