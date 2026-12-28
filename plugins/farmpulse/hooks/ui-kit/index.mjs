// farmpulse ui-kit: theme / layout / IDE / config helpers.
// Pure ESM: no claude-code imports and no Node built-ins (file-system access is injected).

export {
  DEFAULTS, CONFIG_FILE_REL, CONFIG_KEYS, THEMES, LAYOUTS, IDE_IDS, IDE_CHOICES,
  mergeConfig, validateValue, applySetting, showsPanel, showsBand,
} from './config.mjs'
export { theme } from './theme.mjs'
export { FARM_UNSET, farmSections, farmBand, farmLines, latestByRole } from './farm.mjs'
export { IDES, detectInstalled, locateInstalled, resolveIde, openCommand, ideEnv, withDefaults, expand, modKey, supportedOn } from './ide.mjs'
