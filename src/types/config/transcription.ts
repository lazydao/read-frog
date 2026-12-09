import { z } from "zod"

export const transcriptionEndpointSchema = z.url().pipe(
  z.string().refine((value) => {
    const url = new URL(value)
    return (
      !url.username &&
      !url.password &&
      !url.hash &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    )
  }),
)

export const transcriptionConfigSchema = z.object({
  endpoint: transcriptionEndpointSchema,
  apiKey: z.string().optional(),
})

export type TranscriptionConfig = z.infer<typeof transcriptionConfigSchema>
