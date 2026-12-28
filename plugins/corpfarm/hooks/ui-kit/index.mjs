// corpfarm ui-kit: theme / layout / IDE / config helpers.
// Pure ESM: no claude-code imports and no Node built-ins (file-system access is injected).

export {
  DEFAULTS, CONFIG_FILE_REL, CONFIG_KEYS, THEMES, LAYOUTS, IDE_IDS, IDE_CHOICES,
  mergeConfig, validateValue, applySetting, showsPanel, showsBand,
} from './config.mjs'
export { addSpend, budgetRow, monthOf, openLedger, setSpent } from './budget.mjs'
export { theme } from './theme.mjs'
export { activeFarm, farmLines, farmProgress, farmWorkers, latest, seatText } from './farm.mjs'
export { ICON_NAMES, iconSvg, mascotSvg, meterSvg, checkerSvg } from './pixels.mjs'
export { IDES, detectInstalled, locateInstalled, resolveIde, openCommand, ideEnv, withDefaults, expand, modKey, supportedOn } from './ide.mjs'
