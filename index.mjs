// dsh-quick-action — host half.
//
// The host entry owns one plugin activation. The browser half (lib/client.js)
// still provides the tab strip, switcher and other quick actions, while the
// optional shell sub-feature (`/cmd`) lives in lib/shell-host.mjs.
//
// Top-level inject stays empty on purpose: `commands`, `shell` and
// `workingDirectory` are optional. If any of them is unavailable the rest of
// quick-action must remain active; the shell feature alone waits for them via
// ctx.inject([...]) below.

import { installShellCommand, normalizeShellConfig } from './lib/shell-host.mjs'

const name = 'quick-action'
const inject = []

/**
 * Compose the host half.
 * @param ctx Host plugin context.
 * @param config quick-action row config (enabled / timeoutMs / maxOutputChars / nameSession / useSessionPolicy).
 */
function apply(ctx, config) {
  try {
    ctx.logger.info('dsh-quick-action: host half composed; lib/client.js provides the UI')
  } catch (_) {}
  const settings = normalizeShellConfig(config)
  if (!settings.enabled) {
    try {
      ctx.logger.info('dsh-quick-action: shell sub-feature disabled by quick-action row config')
    } catch (_) {}
    return
  }
  // Optional-service isolation: only the shell sub-feature waits for these services.
  ctx.inject(['commands', 'shell', 'workingDirectory'], (scope) => {
    try {
      installShellCommand(scope, config)
    } catch (error) {
      try {
        scope.logger.warn(`dsh-quick-action: shell sub-feature unavailable: ${String(error)}`)
      } catch (_) {}
    }
  })
}

export { apply, inject, name }
