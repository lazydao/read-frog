// @vitest-environment jsdom
import type { ReactElement } from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import ProviderSelector from "@/components/llm-providers/provider-selector"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { FeatureProvidersConfig } from "@/entrypoints/options/pages/api-providers/feature-providers"
import { DEFAULT_PROVIDER_CONFIG } from "@/utils/constants/providers"

const google = DEFAULT_PROVIDER_CONFIG["google-translate"]
const openai = DEFAULT_PROVIDER_CONFIG.openai
const placeholder = "options.selectionToolbar.customActions.form.selectProvider"

function renderWithTheme(component: ReactElement) {
  return render(<ThemeProvider forcedTheme="light">{component}</ThemeProvider>)
}

describe("provider selector", () => {
  it("renders options-page feature assignments even when built-in actions still have legacy provider IDs", () => {
    renderWithTheme(<FeatureProvidersConfig />)

    expect(screen.getByText("options.apiProviders.featureProviders.title")).toBeInTheDocument()
    expect(screen.getAllByText(placeholder).length).toBeGreaterThan(0)
  })

  it.each([
    { name: "grouped providers", providers: [openai, google] },
    { name: "a single provider group", providers: [openai] },
    { name: "no available providers", providers: [] },
  ])("shows the placeholder for a missing selection with $name", ({ providers }) => {
    const onChange = vi.fn<(id: string) => void>()
    renderWithTheme(
      <ProviderSelector providers={providers} value="retired-provider" onChange={onChange} />,
    )

    const trigger = screen.getByRole("combobox")
    expect(trigger).toHaveTextContent(placeholder)
    expect(trigger).toHaveProperty("disabled", providers.length === 0)
    expect(onChange).not.toHaveBeenCalled()
  })

  it("updates the label when a missing selection is replaced with a valid provider", async () => {
    const onChange = vi.fn<(id: string) => void>()
    const props = { providers: [openai, google], onChange, placeholder: "Choose a service" }
    const rendered = renderWithTheme(<ProviderSelector {...props} value="retired-provider" />)

    const trigger = screen.getByRole("combobox")
    expect(trigger).toHaveTextContent("Choose a service")
    fireEvent.click(trigger)
    const listbox = await screen.findByRole("listbox")
    const option = within(listbox).getByRole("option", { name: google.name })
    fireEvent.pointerDown(option, { pointerType: "mouse" })
    fireEvent.click(option)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(google.id)

    rendered.rerender(
      <ThemeProvider forcedTheme="light">
        <ProviderSelector {...props} value={google.id} />
      </ThemeProvider>,
    )
    expect(trigger).toHaveTextContent(google.name)
  })
})
