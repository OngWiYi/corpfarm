import type { Register } from 'claude-code'

import { register as engine, startEngine } from './ui/engine'
import { register as plugin, start } from './state'

// hooks.json names one module per plugin, and a plugin may hook session.start once:
// this module owns that hook, starts the shared engine, then runs the plugin's own `start`.
export const register: Register = (on, options) => {
  on('session.start', async ($, e, next) => {
    await startEngine($)

    return start($, e, next)
  })
  engine(on, options)
  plugin(on, options)
}
