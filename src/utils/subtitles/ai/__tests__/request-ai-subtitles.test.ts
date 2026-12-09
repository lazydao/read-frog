import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { requestAiSubtitles } from "../request-ai-subtitles"

const sendMessage = vi.hoisted(() => vi.fn<(name: string, data: unknown) => Promise<unknown>>())
vi.mock("@/utils/message", () => ({ sendMessage }))

const context = { videoId: "dQw4w9WgXcQ", durationSec: 120 }
const complete = {
  status: "complete",
  segments: [{ start: 0, end: 2500, text: "Hello" }],
  detectedLanguage: "en",
}

describe("requestAiSubtitles", () => {
  beforeEach(() => {
    sendMessage.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it("returns the finished transcript without polling", async () => {
    sendMessage.mockResolvedValue(complete)
    await expect(requestAiSubtitles(context)).resolves.toMatchObject(complete)
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith("transcribeVideo", {
      type: "start",
      ...context,
    })
  })

  it("polls the job until the transcript is ready", async () => {
    vi.useFakeTimers()
    const location = "https://transcriber.example/jobs/1"
    sendMessage
      .mockResolvedValueOnce({ status: "pending", location })
      .mockResolvedValueOnce(complete)
    const result = requestAiSubtitles(context)
    await vi.advanceTimersByTimeAsync(2_000)
    await expect(result).resolves.toMatchObject(complete)
    expect(sendMessage).toHaveBeenLastCalledWith("transcribeVideo", { type: "poll", location })
  })

  it("does not poll after cancellation", async () => {
    vi.useFakeTimers()
    sendMessage.mockResolvedValue({ status: "pending", location: "/jobs/1" })
    const controller = new AbortController()
    const result = requestAiSubtitles(context, { signal: controller.signal })
    controller.abort()
    await Promise.all([
      expect(result).rejects.toThrow(expect.objectContaining({ name: "AbortError" })),
      vi.advanceTimersByTimeAsync(2_000),
    ])
    expect(sendMessage).toHaveBeenCalledTimes(1)
  })

  it("does not display raw endpoint errors", async () => {
    sendMessage.mockRejectedValue(new Error("Internal connection details"))
    await expect(requestAiSubtitles(context)).rejects.toThrow("subtitles.errors.aiRequestFailed")
  })
})
