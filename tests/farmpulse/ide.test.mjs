// Every IDE function is exercised on win32, darwin and linux.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  IDES, IDE_IDS, detectInstalled, locateInstalled, resolveIde, openCommand, ideEnv, withDefaults, expand,
  modKey, supportedOn,
} from '../../plugins/farmpulse/hooks/ui-kit/index.mjs'

// fake file system: a set of existing paths; `list` derives directory entries from it
function fakeFs(paths) {
  const set = new Set(paths)
  const exists = async (p) => set.has(p)
  const list = async (dir) => {
    const prefix = dir === '/' ? '/' : `${dir}/`
    const names = new Set()
    for (const p of set) if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0])
    if (names.size === 0) throw new Error(`ENOENT ${dir}`)
    return [...names]
  }
  return { exists, list }
}

const boom = async () => {
  throw new Error('EACCES')
}
const cands = (id, env) => IDES.find((s) => s.id === id).candidates(env)
const DETACH = ['sh', '-c', 'nohup "$0" "$1" >/dev/null 2>&1 &']

test('IDES covers every id with a label; claude has no candidates on any platform', () => {
  assert.deepEqual(IDES.map((s) => s.id), [...IDE_IDS])
  for (const s of IDES) assert.ok(s.label.length > 0)
  for (const platform of ['win32', 'darwin', 'linux']) assert.deepEqual(cands('claude', { home: '/h', platform }), [])
})

test('withDefaults with no platform or home', () => {
  assert.deepEqual(withDefaults({}), { home: '', platform: '' })
})

test('ideEnv tolerates a null env object', () => {
  assert.equal(ideEnv(null, 'linux').home, '')
  assert.equal(ideEnv(undefined, 'win32').home, '')
})

test('expand: generic glob behaviour', async () => {
  const { list } = fakeFs(['/opt/other/x', '/opt/W.x/y'])
  assert.deepEqual(await expand('/op*/other/x', list, 'linux'), ['/opt/other/x']) // glob right under /
  assert.deepEqual(await expand('/nope/*', list, 'linux'), []) // list throws
  assert.deepEqual(await expand('/opt/W.bStorm*', list, 'linux'), []) // regex chars are literal
  assert.deepEqual(await expand('/a/*/b', undefined, 'linux'), []) // no list: wildcard dropped
})

test('supportedOn rejects unknown ids', () => {
  assert.equal(supportedOn('emacs', 'linux'), false)
})

describe('win32', () => {
  const P = 'win32'
  const ENV = { home: 'C:\\Users\\me', platform: P }

  test('withDefaults normalises backslashes and fills LOCALAPPDATA / Program Files', () => {
    assert.deepEqual(withDefaults(ENV), {
      home: 'C:/Users/me',
      platform: P,
      localAppData: 'C:/Users/me/AppData/Local',
      programFiles: 'C:/Program Files',
      programFilesX86: 'C:/Program Files (x86)',
    })
    assert.deepEqual(
      withDefaults({ ...ENV, localAppData: 'D:\\L\\', programFiles: 'D:\\PF', programFilesX86: 'D:\\PF86' }),
      { home: 'C:/Users/me', platform: P, localAppData: 'D:/L', programFiles: 'D:/PF', programFilesX86: 'D:/PF86' },
    )
  })

  test('ideEnv: %USERPROFILE% wins, keys are case-insensitive, HOME is the fallback', () => {
    const env = ideEnv(
      { USERPROFILE: 'C:\\Users\\me', HOME: '/c/Users/git-bash', LocalAppData: 'C:\\Users\\me\\AppData\\Local', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\PF86', Path: 'C:\\bin' },
      P,
    )
    assert.equal(env.home, 'C:/Users/me')
    assert.equal(env.localAppData, 'C:/Users/me/AppData/Local')
    assert.equal(env.programFilesX86, 'C:/PF86')
    assert.equal(env.path, 'C:\\bin')
    assert.equal(ideEnv({ HOME: 'C:\\h' }, P).home, 'C:/h')
    assert.equal(ideEnv({ USERPROFILE: 'C:\\x' }, P, 'C:\\given').home, 'C:/given')
  })

  test('modKey and supportedOn', () => {
    assert.equal(modKey(P), 'Ctrl')
    for (const id of IDE_IDS) assert.equal(supportedOn(id, P), true)
  })

  test('candidates: Toolbox 2 + versioned standalone JetBrains, VS Code, Cursor, Notepad++; no PATH probing', () => {
    const env = { ...ENV, path: '/usr/bin:C:/bin' }
    assert.deepEqual(cands('webstorm', env), [
      'C:/Users/me/AppData/Local/Programs/WebStorm/bin/webstorm64.exe',
      'C:/Users/me/AppData/Local/Programs/WebStorm*/bin/webstorm64.exe',
      'C:/Program Files/JetBrains/WebStorm*/bin/webstorm64.exe',
      'C:/Users/me/AppData/Local/JetBrains/Toolbox/apps/WebStorm/ch-*/*/bin/webstorm64.exe',
      'C:/Users/me/AppData/Local/JetBrains/Toolbox/scripts/webstorm.cmd',
    ])
    assert.ok(cands('intellij', env).includes('C:/Program Files/JetBrains/IntelliJ IDEA*/bin/idea64.exe'))
    assert.ok(cands('intellij', env).includes('C:/Users/me/AppData/Local/JetBrains/Toolbox/apps/IDEA-C/ch-*/*/bin/idea64.exe'))
    assert.deepEqual(cands('vscode', env), [
      'C:/Users/me/AppData/Local/Programs/Microsoft VS Code/Code.exe',
      'C:/Program Files/Microsoft VS Code/Code.exe',
      'C:/Program Files (x86)/Microsoft VS Code/Code.exe',
    ])
    assert.deepEqual(cands('cursor', env), ['C:/Users/me/AppData/Local/Programs/cursor/Cursor.exe', 'C:/Program Files/Cursor/Cursor.exe'])
    assert.deepEqual(cands('notepadpp', env), ['C:/Program Files/Notepad++/notepad++.exe', 'C:/Program Files (x86)/Notepad++/notepad++.exe'])
    for (const id of IDE_IDS) for (const c of cands(id, env)) assert.ok(c.startsWith('C:/'), c)
  })

  test('expand: case-insensitive, newest version first', async () => {
    const { list } = fakeFs([
      'C:/P/WebStorm 2025.3/bin/w.exe',
      'C:/P/webstorm 2026.10/bin/w.exe',
      'C:/P/WebStorm 2026.9/bin/w.exe',
    ])
    assert.deepEqual(await expand('C:\\P\\WebStorm*\\bin\\w.exe', list, P), [
      'C:/P/webstorm 2026.10/bin/w.exe',
      'C:/P/WebStorm 2026.9/bin/w.exe',
      'C:/P/WebStorm 2025.3/bin/w.exe',
    ])
    assert.deepEqual(await expand('C:\\a\\b.exe', undefined, P), ['C:/a/b.exe'])
  })

  test('locateInstalled / detectInstalled: versioned folders need list(); claude always present', async () => {
    const { exists, list } = fakeFs([
      'C:/Users/me/AppData/Local/Programs/WebStorm 2026.2.1/bin/webstorm64.exe',
      'C:/Program Files/JetBrains/IntelliJ IDEA Community Edition 2025.1/bin/idea64.exe',
      'C:/Program Files (x86)/Notepad++/notepad++.exe',
      'C:/Users/me/AppData/Local/Programs/Microsoft VS Code/Code.exe',
    ])
    assert.deepEqual(await detectInstalled(exists, ENV, list), ['webstorm', 'intellij', 'vscode', 'claude', 'notepadpp'])
    const found = await locateInstalled(exists, ENV, list)
    assert.equal(found.webstorm, 'C:/Users/me/AppData/Local/Programs/WebStorm 2026.2.1/bin/webstorm64.exe')
    assert.equal(found.notepadpp, 'C:/Program Files (x86)/Notepad++/notepad++.exe')
    assert.equal(found.claude, '')
    assert.deepEqual(await detectInstalled(exists, ENV), ['vscode', 'claude', 'notepadpp'])
    assert.deepEqual(await detectInstalled(boom, ENV, list), ['claude'])
    // Toolbox 2.x: unversioned folder, found without list()
    const tb2 = fakeFs(['C:/Users/me/AppData/Local/Programs/WebStorm/bin/webstorm64.exe'])
    assert.deepEqual(await detectInstalled(tb2.exists, ENV), ['webstorm', 'claude'])
  })

  test('resolveIde keeps Notepad++ on Windows', () => {
    assert.equal(resolveIde('notepadpp', ['notepadpp', 'vscode'], P), 'notepadpp')
    assert.equal(resolveIde('auto', ['notepadpp', 'claude'], P), 'notepadpp')
    assert.equal(resolveIde('auto', ['vscode', 'notepadpp'], P), 'vscode')
  })

  test('openCommand: PowerShell Start-Process, quoted; .cmd launchers hidden', () => {
    const argv = openCommand('webstorm', 'C:/Users/me/Programs/WebStorm 2026.2.1/bin/webstorm64.exe', "C:/repos/it's mine", P)
    assert.deepEqual(argv, [
      'powershell', '-NoProfile', '-NonInteractive', '-Command',
      `Start-Process -FilePath 'C:/Users/me/Programs/WebStorm 2026.2.1/bin/webstorm64.exe' -ArgumentList '"C:/repos/it''s mine"'`,
    ])
    assert.match(openCommand('webstorm', 'C:/x/Toolbox/scripts/webstorm.CMD', 'C:/r', P)[4], / -WindowStyle Hidden$/)
    assert.equal(openCommand('claude', 'C:/x.exe', 'C:/r', P), null)
    assert.equal(openCommand('vscode', '', 'C:/r', P), null)
  })
})

describe('darwin', () => {
  const P = 'darwin'
  const ENV = { home: '/Users/me', platform: P }

  test('withDefaults adds no Windows folders', () => {
    assert.deepEqual(withDefaults(ENV), ENV)
    assert.deepEqual(withDefaults({ home: '/Users/me/', platform: P }), ENV)
  })

  test('ideEnv: $HOME wins, USERPROFILE is the fallback, PATH is kept', () => {
    assert.deepEqual(ideEnv({ HOME: '/Users/me', USERPROFILE: 'C:\\x', PATH: '/opt/homebrew/bin:/usr/bin' }, P), {
      home: '/Users/me', platform: P, localAppData: undefined, programFiles: undefined, programFilesX86: undefined,
      path: '/opt/homebrew/bin:/usr/bin',
    })
    assert.equal(ideEnv({ USERPROFILE: '/Users/u' }, P).home, '/Users/u')
  })

  test('modKey and supportedOn: ⌘, and no Notepad++', () => {
    assert.equal(modKey(P), '⌘')
    assert.equal(supportedOn('notepadpp', P), false)
    for (const id of ['webstorm', 'intellij', 'vscode', 'cursor', 'claude']) assert.equal(supportedOn(id, P), true)
  })

  test('candidates: exact .app names first, then versioned, Toolbox, Homebrew and PATH launchers', () => {
    const env = { ...ENV, path: '/Users/me/bin:/usr/local/bin:relative:' }
    const ws = cands('webstorm', env)
    assert.deepEqual(ws.slice(0, 4), [
      '/Applications/WebStorm.app',
      '/Users/me/Applications/WebStorm.app',
      '/Applications/WebStorm*.app',
      '/Users/me/Applications/WebStorm*.app',
    ])
    for (const p of [
      '/Users/me/Library/Application Support/JetBrains/Toolbox/apps/WebStorm/ch-*/*/WebStorm*.app',
      '/Users/me/Library/Application Support/JetBrains/Toolbox/scripts/webstorm',
      '/usr/local/bin/webstorm',
      '/opt/homebrew/bin/webstorm',
      '/Users/me/bin/webstorm',
    ]) assert.ok(ws.includes(p), p)
    assert.equal(ws.filter((p) => p === '/usr/local/bin/webstorm').length, 1) // PATH entries de-duplicated
    assert.ok(!ws.some((p) => p.includes('relative')))
    const ij = cands('intellij', env)
    for (const n of ['IntelliJ IDEA', 'IntelliJ IDEA Ultimate', 'IntelliJ IDEA CE']) assert.ok(ij.includes(`/Applications/${n}.app`), n)
    assert.ok(ij.includes('/opt/homebrew/bin/idea'))
    assert.ok(ij.includes('/Users/me/Library/Application Support/JetBrains/Toolbox/apps/IDEA-U/ch-*/*/IntelliJ IDEA*.app'))
    assert.deepEqual(cands('vscode', ENV), [
      '/Applications/Visual Studio Code.app', '/Users/me/Applications/Visual Studio Code.app', '/usr/local/bin/code', '/opt/homebrew/bin/code',
    ])
    assert.deepEqual(cands('cursor', ENV), [
      '/Applications/Cursor.app', '/Users/me/Applications/Cursor.app', '/usr/local/bin/cursor', '/opt/homebrew/bin/cursor',
    ])
    assert.deepEqual(cands('notepadpp', env), [])
    for (const id of IDE_IDS) for (const c of cands(id, env)) assert.ok(c.startsWith('/'), c)
  })

  test('expand: case-insensitive (APFS), newest first', async () => {
    const { list } = fakeFs(['/Applications/WebStorm 2026.1.app', '/Applications/webstorm 2026.3.app', '/Applications/Safari.app'])
    assert.deepEqual(await expand('/Applications/WebStorm*.app', list, P), [
      '/Applications/webstorm 2026.3.app', '/Applications/WebStorm 2026.1.app',
    ])
  })

  test('locateInstalled / detectInstalled: /Applications, ~/Applications, Toolbox, Homebrew', async () => {
    const { exists, list } = fakeFs([
      '/Applications/IntelliJ IDEA CE.app',
      '/Users/me/Applications/WebStorm.app',
      '/opt/homebrew/bin/code',
      '/Applications/Cursor.app',
      '/Applications/Notepad++.app', // not a real macOS build: ignored
    ])
    assert.deepEqual(await locateInstalled(exists, ENV), {
      webstorm: '/Users/me/Applications/WebStorm.app',
      intellij: '/Applications/IntelliJ IDEA CE.app',
      vscode: '/opt/homebrew/bin/code',
      cursor: '/Applications/Cursor.app',
      claude: '',
    })
    assert.deepEqual(await detectInstalled(exists, ENV, list), ['webstorm', 'intellij', 'vscode', 'cursor', 'claude'])
    const tb = fakeFs(['/Users/me/Library/Application Support/JetBrains/Toolbox/apps/IDEA-U/ch-0/253.1/IntelliJ IDEA.app'])
    assert.deepEqual(await locateInstalled(tb.exists, ENV, tb.list), {
      intellij: '/Users/me/Library/Application Support/JetBrains/Toolbox/apps/IDEA-U/ch-0/253.1/IntelliJ IDEA.app',
      claude: '',
    })
    const viaPath = fakeFs(['/Users/me/bin/cursor'])
    assert.deepEqual(await detectInstalled(viaPath.exists, { ...ENV, path: '/Users/me/bin' }), ['cursor', 'claude'])
    assert.deepEqual(await detectInstalled(boom, ENV, list), ['claude'])
  })

  test('resolveIde: a Notepad++ choice falls back to auto on a Mac', () => {
    assert.equal(resolveIde('notepadpp', ['notepadpp', 'vscode', 'claude'], P), 'vscode')
    assert.equal(resolveIde('notepadpp', ['notepadpp', 'claude'], P), 'claude')
    assert.equal(resolveIde('auto', ['notepadpp'], P), 'claude')
    assert.equal(resolveIde('webstorm', ['webstorm'], P), 'webstorm')
  })

  test('openCommand: open -na for JetBrains apps, open -a for editors, CLI argv directly, never PowerShell', () => {
    assert.deepEqual(openCommand('webstorm', '/Applications/WebStorm.app', '/Users/me/my repo', P), [
      'open', '-na', '/Applications/WebStorm.app', '--args', '/Users/me/my repo',
    ])
    assert.deepEqual(openCommand('intellij', '/Applications/IntelliJ IDEA CE.app', '/r', P), [
      'open', '-na', '/Applications/IntelliJ IDEA CE.app', '--args', '/r',
    ])
    assert.deepEqual(openCommand('vscode', '/Applications/Visual Studio Code.app', '/r', P), [
      'open', '-a', '/Applications/Visual Studio Code.app', '/r',
    ])
    assert.deepEqual(openCommand('cursor', '/Applications/Cursor.app', '/r', P), ['open', '-a', '/Applications/Cursor.app', '/r'])
    assert.deepEqual(openCommand('vscode', '/opt/homebrew/bin/code', '/Users/me/my repo', P), ['/opt/homebrew/bin/code', '/Users/me/my repo'])
    assert.deepEqual(openCommand('webstorm', '/usr/local/bin/webstorm', '/r', P), ['/usr/local/bin/webstorm', '/r'])
    assert.equal(openCommand('claude', '', '/r', P), null)
    assert.equal(openCommand('cursor', '', '/r', P), null)
    for (const id of ['webstorm', 'intellij', 'vscode', 'cursor']) {
      assert.ok(!openCommand(id, '/Applications/X.app', '/r', P).includes('powershell'))
    }
  })
})

describe('linux', () => {
  const P = 'linux'
  const ENV = { home: '/home/me', platform: P }

  test('withDefaults adds no Windows folders', () => {
    assert.deepEqual(withDefaults(ENV), ENV)
    assert.deepEqual(withDefaults({ home: '/', platform: P }), { home: '/', platform: P }) // root kept
  })

  test('ideEnv: $HOME, explicit home override', () => {
    assert.equal(ideEnv({ HOME: '/home/me' }, P).home, '/home/me')
    assert.equal(ideEnv({ HOME: '/x' }, P, '/given').home, '/given')
  })

  test('modKey and supportedOn', () => {
    assert.equal(modKey(P), 'Ctrl')
    assert.equal(supportedOn('notepadpp', P), false)
    assert.equal(supportedOn('intellij', P), true)
  })

  test('candidates: Toolbox, snap, /opt, /usr/bin and PATH; no Notepad++', () => {
    const env = { ...ENV, path: '/home/me/.npm/bin' }
    const ws = cands('webstorm', env)
    for (const p of [
      '/home/me/.local/share/JetBrains/Toolbox/scripts/webstorm',
      '/home/me/.local/share/JetBrains/Toolbox/apps/webstorm/bin/webstorm.sh',
      '/snap/bin/webstorm',
      '/opt/WebStorm*/bin/webstorm.sh',
      '/usr/bin/webstorm',
      '/home/me/.npm/bin/webstorm',
    ]) assert.ok(ws.includes(p), p)
    const ij = cands('intellij', env)
    for (const p of ['/opt/idea*/bin/idea.sh', '/snap/bin/intellij-idea-community', '/snap/bin/intellij-idea-ultimate']) assert.ok(ij.includes(p), p)
    assert.ok(!ij.some((p) => p.includes('homebrew')))
    assert.ok(cands('vscode', env).includes('/usr/bin/code'))
    assert.ok(cands('vscode', env).includes('/snap/bin/code'))
    assert.ok(cands('cursor', env).includes('/home/me/Applications/Cursor*.AppImage'))
    assert.ok(cands('cursor', env).includes('/usr/bin/cursor'))
    assert.deepEqual(cands('notepadpp', env), [])
  })

  test('expand: case-sensitive, newest first', async () => {
    const { list } = fakeFs(['/opt/WebStorm 2025.3/bin/webstorm.sh', '/opt/WebStorm 2026.9/bin/webstorm.sh', '/opt/webstorm-old/bin/webstorm.sh'])
    assert.deepEqual(await expand('/opt/WebStorm*/bin/webstorm.sh', list, P), [
      '/opt/WebStorm 2026.9/bin/webstorm.sh', '/opt/WebStorm 2025.3/bin/webstorm.sh',
    ])
  })

  test('locateInstalled / detectInstalled: snap, /usr/bin, AppImage; Notepad++ snap ignored', async () => {
    const { exists, list } = fakeFs([
      '/snap/bin/intellij-idea-ultimate',
      '/usr/bin/code',
      '/home/me/Applications/Cursor-1.2.AppImage',
      '/snap/bin/notepad-plus-plus',
    ])
    assert.deepEqual(await detectInstalled(exists, ENV, list), ['intellij', 'vscode', 'cursor', 'claude'])
    assert.equal((await locateInstalled(exists, ENV, list)).cursor, '/home/me/Applications/Cursor-1.2.AppImage')
    assert.deepEqual(await detectInstalled(boom, ENV, list), ['claude'])
  })

  test('resolveIde: auto order, explicit choice, fallbacks; no platform keeps legacy behaviour', () => {
    assert.equal(resolveIde('vscode', ['vscode', 'webstorm', 'claude'], P), 'vscode')
    assert.equal(resolveIde('claude', ['webstorm'], P), 'claude')
    assert.equal(resolveIde('auto', ['vscode', 'cursor', 'intellij', 'claude'], P), 'intellij')
    assert.equal(resolveIde('auto', ['vscode', 'cursor', 'claude'], P), 'cursor')
    assert.equal(resolveIde('auto', ['claude'], P), 'claude')
    assert.equal(resolveIde('auto', [], P), 'claude')
    assert.equal(resolveIde('webstorm', ['cursor', 'claude'], P), 'cursor') // not installed: auto
    assert.equal(resolveIde('notepadpp', ['notepadpp'], P), 'claude')
    assert.equal(resolveIde('notepadpp', ['notepadpp']), 'notepadpp') // §3 signature without platform
    assert.equal(resolveIde('auto', ['notepadpp', 'vscode']), 'vscode')
  })

  test('openCommand: detached sh with positional args; null for claude / missing exe', () => {
    assert.deepEqual(openCommand('intellij', '/snap/bin/intellij-idea-ultimate', '/home/me/my repo', P), [
      ...DETACH, '/snap/bin/intellij-idea-ultimate', '/home/me/my repo',
    ])
    assert.deepEqual(openCommand('vscode', '/usr/bin/code', '/r; rm -rf ~', P), [...DETACH, '/usr/bin/code', '/r; rm -rf ~'])
    assert.equal(openCommand('claude', '', '/r', P), null)
    assert.equal(openCommand('vscode', '', '/r', P), null)
  })
})
