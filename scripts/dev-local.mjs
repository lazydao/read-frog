import { execFileSync, spawn } from "node:child_process"
import { realpathSync } from "node:fs"
import { constants as osConstants } from "node:os"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const extensionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

export function resolveMonorepoRoot(requestedPath = "../read-frog-monorepo") {
  const chosenPath = realpathSync(resolve(extensionRoot, requestedPath))
  const gitRoot = realpathSync(
    execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: chosenPath,
      encoding: "utf8",
    }).trim(),
  )
  if (chosenPath !== gitRoot) {
    throw new Error(`WXT_MONOREPO_PATH must point at the monorepo root: ${gitRoot}`)
  }
  return gitRoot
}

export function createWxtEnvironment(source, monorepoRoot) {
  return {
    ...source,
    NODE_USE_SYSTEM_CA: "1",
    WXT_USE_LOCAL_PACKAGES: "true",
    WXT_MONOREPO_PATH: monorepoRoot,
  }
}

async function main() {
  const monorepoRoot = resolveMonorepoRoot(process.env.WXT_MONOREPO_PATH)
  const childEnv = createWxtEnvironment(process.env, monorepoRoot)
  console.log(`[dev:local] Worktree: ${monorepoRoot}`)
  const wxtCli = resolve(extensionRoot, "node_modules/wxt/bin/wxt.mjs")
  const child = spawn(process.execPath, [wxtCli, ...process.argv.slice(2)], {
    cwd: extensionRoot,
    env: childEnv,
    stdio: "inherit",
  })
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => child.kill(signal))
  }
  await new Promise((resolveExit, rejectExit) => {
    child.once("error", rejectExit)
    child.once("exit", (code, signal) => {
      process.exitCode = code ?? (signal ? 128 + osConstants.signals[signal] : 1)
      resolveExit()
    })
  })
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`[dev:local] ${error.message}`)
    process.exitCode = 1
  })
}
