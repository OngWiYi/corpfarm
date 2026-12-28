import type { Register } from 'claude-code'

import { register as plugin, start } from './state'

// This plugin only publishes state for farmpulse (the UI plugin); it draws nothing.
// A failure here must never break the session, so start is guarded and next always runs.
export const register: Register = (on, options) => {
  on('session.start', async ($, e, next) => {
    await start($, e).catch(() => undefined)
    return next(e)
  })
  plugin(on, options)
}
