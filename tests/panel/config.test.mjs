import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULTS, CONFIG_FILE_REL, CONFIG_KEYS, IDE_CHOICES, mergeConfig, validateValue, applySetting, showsPanel, showsBand,
} from '../../plugins/corpfarm/hooks/ui-kit/index.mjs'

test('defaults are the documented ones', () => {
  assert.deepEqual({ ...DEFAULTS }, { theme: 'sakura', layout: 'both', ide: 'auto', showChangedRepos: true, pipelineUrl: '', monthlyBudget: 0 })
  assert.ok(Object.isFrozen(DEFAULTS))
  assert.equal(CONFIG_FILE_REL, '.claude/corpfarm/config.json')
  assert.deepEqual([...CONFIG_KEYS], ['theme', 'layout', 'ide', 'showChangedRepos', 'pipelineUrl', 'monthlyBudget'])
  assert.deepEqual([...IDE_CHOICES], ['auto', 'webstorm', 'intellij', 'vscode', 'cursor', 'claude', 'notepadpp'])
})

test('mergeConfig layers left to right and skips null / non-objects', () => {
  const c = mergeConfig(null, undefined, 'x', 7, { theme: 'neon', layout: 'band' }, { theme: 'clean' })
  assert.deepEqual(c, { ...DEFAULTS, theme: 'clean', layout: 'band' })
  assert.deepEqual(mergeConfig(), { ...DEFAULTS })
  assert.notEqual(mergeConfig(), DEFAULTS) // a fresh object
})

test('mergeConfig drops invalid values and unknown keys, keeping the earlier layer', () => {
  const c = mergeConfig(
    { theme: 'playful', ide: 'cursor', pipelineUrl: 'https://ci/{repo}' },
    { theme: 'pink', layout: 3, ide: 'emacs', showChangedRepos: 'maybe', pipelineUrl: 'ftp://x', extra: 1 },
  )
  assert.deepEqual(c, { ...DEFAULTS, theme: 'playful', ide: 'cursor', pipelineUrl: 'https://ci/{repo}' })
  assert.equal('extra' in c, false)
})

test('validateValue normalises strings and booleans', () => {
  assert.equal(validateValue('theme', '  NEON '), 'neon')
  assert.equal(validateValue('layout', 'Panel'), 'panel')
  assert.equal(validateValue('ide', 'AUTO'), 'auto')
  assert.equal(validateValue('ide', null), undefined)
  for (const t of [true, 'true', 'ON', 'yes', '1']) assert.equal(validateValue('showChangedRepos', t), true)
  for (const f of [false, 'false', 'off', 'No', '0']) assert.equal(validateValue('showChangedRepos', f), false)
  assert.equal(validateValue('showChangedRepos', 1), undefined)
  assert.equal(validateValue('showChangedRepos', 'perhaps'), undefined)
  assert.equal(validateValue('pipelineUrl', '  '), '')
  assert.equal(validateValue('pipelineUrl', ' http://jenkins/job/{repo}/ '), 'http://jenkins/job/{repo}/')
  assert.equal(validateValue('pipelineUrl', 'https://a b'), undefined)
  assert.equal(validateValue('pipelineUrl', 5), undefined)
  assert.equal(validateValue('nope', 'x'), undefined)
  assert.equal(validateValue('toString', 'x'), undefined) // not fooled by prototype keys
})

test('applySetting: ok, unknown key, invalid value', () => {
  const ok = applySetting({ layout: 'panel' }, ' Theme ', 'neon')
  assert.deepEqual(ok, { ok: true, key: 'theme', config: { ...DEFAULTS, layout: 'panel', theme: 'neon' } })
  assert.equal(applySetting(null, 'showchangedrepos', 'off').config.showChangedRepos, false)
  const unknown = applySetting(DEFAULTS, 'colour', 'red')
  assert.equal(unknown.ok, false)
  assert.match(unknown.error, /unknown setting "colour".*theme, layout/)
  for (const [k, hint] of [
    ['theme', /sakura, night, modern, playful, clean, neon/],
    ['layout', /panel, band, both/],
    ['ide', /auto, webstorm/],
    ['showChangedRepos', /true or false/],
    ['pipelineUrl', /http\(s\)/],
  ]) {
    const r = applySetting(DEFAULTS, k, 'ftp:bad value')
    assert.equal(r.ok, false)
    assert.match(r.error, hint)
  }
})

test('showsPanel / showsBand', () => {
  assert.deepEqual(['panel', 'band', 'both', 'x'].map(showsPanel), [true, false, true, false])
  assert.deepEqual(['panel', 'band', 'both', 'x'].map(showsBand), [false, true, true, false])
})
