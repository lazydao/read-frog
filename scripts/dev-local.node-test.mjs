import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createWxtEnvironment } from "./dev-local.mjs"

describe("local package development", () => {
  it("sets up source aliases without configuring a cloud backend", () => {
    const root = "/path/to/read-frog-monorepo"
    assert.deepEqual(createWxtEnvironment({ EXISTING_SETTING: "keep" }, root), {
      EXISTING_SETTING: "keep",
      NODE_USE_SYSTEM_CA: "1",
      WXT_USE_LOCAL_PACKAGES: "true",
      WXT_MONOREPO_PATH: root,
    })
  })
})
