import { useAtom } from "jotai"
import { useState } from "react"
import { Button } from "@/components/ui/base-ui/button"
import { Input } from "@/components/ui/base-ui/input"
import { Label } from "@/components/ui/base-ui/label"
import { transcriptionConfigSchema } from "@/types/config/transcription"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"
import { ConfigSection } from "../../components/config-section"

export function TranscriptionSection() {
  const [{ transcription }, setVideoSubtitles] = useAtom(configFieldsAtomMap.videoSubtitles)
  const [status, setStatus] = useState<"invalid" | "error" | "saved" | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <ConfigSection id="transcription" title={i18n.t("subtitles.transcription.title")}>
      <p className="text-sm text-muted-foreground">
        {i18n.t("subtitles.transcription.description")}
      </p>
      <form
        className="flex max-w-xl flex-col gap-2"
        onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const endpointValue = data.get("endpoint")
          const apiKeyValue = data.get("apiKey")
          const endpoint = typeof endpointValue === "string" ? endpointValue.trim() : ""
          const apiKey = typeof apiKeyValue === "string" ? apiKeyValue.trim() : ""
          const parsed = endpoint ? transcriptionConfigSchema.safeParse({ endpoint, apiKey }) : null
          if (parsed && !parsed.success) {
            setStatus("invalid")
            return
          }
          setSaving(true)
          try {
            await setVideoSubtitles(() => ({ transcription: parsed?.data }))
            setStatus("saved")
          } catch {
            setStatus("error")
          } finally {
            setSaving(false)
          }
        }}
      >
        <Label htmlFor="transcription-endpoint">{i18n.t("subtitles.transcription.endpoint")}</Label>
        <Input
          key={transcription?.endpoint}
          id="transcription-endpoint"
          name="endpoint"
          type="url"
          defaultValue={transcription?.endpoint}
          placeholder="http://127.0.0.1:8000/transcribe"
        />
        <Label htmlFor="transcription-key">{i18n.t("subtitles.transcription.apiKey")}</Label>
        <Input
          key={transcription?.apiKey}
          id="transcription-key"
          name="apiKey"
          type="password"
          autoComplete="off"
          defaultValue={transcription?.apiKey}
        />
        <div className="flex items-center gap-2">
          <Button size="sm" type="submit" disabled={saving}>
            {i18n.t("subtitles.transcription.save")}
          </Button>
          <span role="status" className="text-sm">
            {status && i18n.t(`subtitles.transcription.${status}`)}
          </span>
        </div>
      </form>
    </ConfigSection>
  )
}
