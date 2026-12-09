import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchTranscriptionStep } from "../transcription"

const config = {
  endpoint: "https://transcriber.example/v1/transcription",
  apiKey: "local-test-token",
}
const start = { type: "start", videoId: "dQw4w9WgXcQ", durationSec: 30 } as const

afterEach(() => vi.unstubAllGlobals())

describe("configured transcription endpoint", () => {
  it("sends the canonical video URL and converts timings to milliseconds", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        detectedLanguage: "en",
        segments: [{ start: 1.25, end: 2, text: "Hello" }],
      }),
    )
    vi.stubGlobal("fetch", fetch)

    await expect(fetchTranscriptionStep(config, start)).resolves.toEqual({
      status: "complete",
      detectedLanguage: "en",
      segments: [{ start: 1250, end: 2000, text: "Hello" }],
    })
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      new URL(config.endpoint),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          durationSec: 30,
        }),
        credentials: "omit",
        redirect: "error",
      }),
    )
    expect(new Headers(fetch.mock.calls[0]![1]?.headers).get("Authorization")).toBe(
      "Bearer local-test-token",
    )
  })

  it("resolves relative job locations and polls the same origin", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 202, headers: { Location: "jobs/1" } }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
    vi.stubGlobal("fetch", fetch)
    const location = "https://transcriber.example/v1/jobs/1"

    await expect(fetchTranscriptionStep(config, start)).resolves.toEqual({
      status: "pending",
      location,
    })
    await expect(fetchTranscriptionStep(config, { type: "poll", location })).resolves.toEqual({
      status: "pending",
      location,
    })
    expect(fetch).toHaveBeenLastCalledWith(
      new URL(location),
      expect.objectContaining({ method: "GET" }),
    )
  })

  it("refuses to send the configured token to another origin", async () => {
    const location = "https://other.example/jobs/1"
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 202, headers: { Location: location } }))
    vi.stubGlobal("fetch", fetch)
    await expect(fetchTranscriptionStep(config, start)).rejects.toThrow(
      "configured endpoint's origin",
    )
    await expect(fetchTranscriptionStep(config, { type: "poll", location })).rejects.toThrow(
      "configured endpoint's origin",
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("rejects malformed video IDs and invalid subtitle times", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json({ segments: [{ start: 4, end: 1, text: "Invalid" }] }))
    vi.stubGlobal("fetch", fetch)
    await expect(fetchTranscriptionStep(config, { ...start, videoId: "invalid" })).rejects.toThrow(
      /Invalid string/,
    )
    expect(fetch).not.toHaveBeenCalled()
    await expect(fetchTranscriptionStep(config, start)).rejects.toThrow(/segments/)
  })
})
