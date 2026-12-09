import type { TranscriptionConfig } from "@/types/config/transcription"
import type {
  TranscriptionRequest,
  TranscriptionResult,
} from "@/utils/subtitles/ai/request-ai-subtitles"
import { z } from "zod"
import { transcriptionEndpointSchema } from "@/types/config/transcription"
import { onMessage } from "@/utils/message"
import { ensureInitializedConfig } from "./config"

const requestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    durationSec: z.number().positive(),
  }),
  z.object({ type: z.literal("poll"), location: z.string().min(1) }),
])

const transcriptSchema = z.object({
  detectedLanguage: z.string().nullish(),
  segments: z
    .array(
      z
        .object({ start: z.number().min(0), end: z.number().min(0), text: z.string() })
        .refine(({ start, end }) => end > start && Number.isFinite(end * 1000)),
    )
    .min(1),
})

export async function fetchTranscriptionStep(
  config: TranscriptionConfig,
  data: TranscriptionRequest,
): Promise<TranscriptionResult> {
  const endpoint = new URL(transcriptionEndpointSchema.parse(config.endpoint))
  const request = requestSchema.parse(data)
  const isStart = request.type === "start"
  const url = isStart ? endpoint : new URL(request.location, endpoint)
  if (url.origin !== endpoint.origin || url.username || url.password || url.hash) {
    throw new Error("Transcription job must stay on the configured endpoint's origin")
  }

  const headers = new Headers({ Accept: "application/json" })
  if (config.apiKey) headers.set("Authorization", `Bearer ${config.apiKey}`)
  let body: string | undefined
  if (isStart) {
    const { videoId, durationSec } = request
    const videoUrl = new URL("https://www.youtube.com/watch")
    videoUrl.searchParams.set("v", videoId)
    headers.set("Content-Type", "application/json")
    body = JSON.stringify({ url: videoUrl.href, durationSec })
  }

  const response = await fetch(url, {
    method: isStart ? "POST" : "GET",
    headers,
    body,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
  })
  if (response.status === 202) {
    const location = response.headers.get("Location")
    if (!location && isStart) throw new Error("Missing transcription job Location")
    const next = location ? new URL(location, url) : url
    if (next.origin !== endpoint.origin || next.username || next.password || next.hash) {
      throw new Error("Transcription job must stay on the configured endpoint's origin")
    }
    return { status: "pending", location: next.href }
  }
  if (!response.ok) throw new Error(`Transcription request failed (${response.status})`)

  const { detectedLanguage, segments } = transcriptSchema.parse(await response.json())
  return {
    status: "complete",
    detectedLanguage: detectedLanguage ?? "",
    segments: segments.map(({ start, end, text }) => ({
      start: start * 1000,
      end: end * 1000,
      text,
    })),
  }
}

export function setupTranscription() {
  onMessage("transcribeVideo", async ({ data }) => {
    const config = (await ensureInitializedConfig())?.videoSubtitles.transcription
    if (!config) throw new Error("No transcription endpoint configured")
    return await fetchTranscriptionStep(config, data)
  })
}
