// IDE detection and launch commands. Pure: file-system access is injected.
//
// Candidate paths use forward slashes (backslash input is accepted). A path segment may contain `*`
// (versioned folders such as `WebStorm 2026.2.1`); those are expanded only when a `list(dir)`
// function is injected. Exact names always come first, so detection works without `list`.

const norm = (p) => String(p).replace(/\\/g, '/').replace(/(.)\/+$/, '$1')
const uniq = (xs) => [...new Set(xs)]

/** Fill in per-platform defaults for the optional env fields. */
export function withDefaults(env) {
  const home = norm(env.home ?? '')
  const platform = env.platform ?? ''
  const out = { ...env, home, platform }
  if (platform === 'win32') {
    out.localAppData = norm(env.localAppData || `${home}/AppData/Local`)
    out.programFiles = norm(env.programFiles || 'C:/Program Files')
    out.programFilesX86 = norm(env.programFilesX86 || 'C:/Program Files (x86)')
  }
  return out
}

/**
 * Build the detection env from an environment-like object (keys matched case-insensitively).
 * Home is %USERPROFILE% on Windows and $HOME elsewhere (each falls back to the other).
 */
export function ideEnv(vars, platform, home) {
  const lower = {}
  for (const [k, v] of Object.entries(vars ?? {})) lower[k.toLowerCase()] = v
  const envHome = platform === 'win32' ? lower.userprofile ?? lower.home : lower.home ?? lower.userprofile
  return withDefaults({
    home: home ?? envHome ?? '',
    platform,
    localAppData: lower.localappdata,
    programFiles: lower.programfiles,
    programFilesX86: lower['programfiles(x86)'],
    path: lower.path,
  })
}

/** "⌘" on macOS, "Ctrl" elsewhere: the modifier to name in shortcut hints. */
export const modKey = (platform) => (platform === 'darwin' ? '⌘' : 'Ctrl')

// CLI launchers on macOS / Linux: the well-known bin folders, then every PATH entry
function cliCandidates(env, names) {
  const dirs = ['/usr/local/bin']
  if (env.platform === 'darwin') dirs.push('/opt/homebrew/bin')
  if (env.platform === 'linux') dirs.unshift('/usr/bin')
  for (const d of String(env.path ?? '').split(':')) if (d.startsWith('/')) dirs.push(norm(d))
  return uniq(dirs).flatMap((d) => names.map((n) => `${d}/${n}`))
}

// macOS bundles: exact names in /Applications and ~/Applications first, then versioned (`*`) names
function macApps(env, names, glob) {
  const roots = ['/Applications', `${env.home}/Applications`]
  return [...roots.flatMap((r) => names.map((n) => `${r}/${n}.app`)), ...(glob ? roots.map((r) => `${r}/${glob}.app`) : [])]
}

// JetBrains IDE: standalone installers (versioned folders), Toolbox 2.x (`%LOCALAPPDATA%/Programs/<Name>`,
// `~/Applications/<Name>.app`, `~/.local/share/JetBrains/Toolbox/apps/<slug>`), Toolbox 1.x
// (`apps/<code>/ch-*/<build>`) and the Toolbox / "Create command-line launcher" scripts.
function jetbrains({ folder, winExe, shExe, script, toolboxCodes, toolboxSlug, appNames, snaps, optGlobs }) {
  return (raw) => {
    const env = withDefaults(raw)
    const { home, platform } = env
    if (platform === 'win32') {
      const lad = env.localAppData
      return [
        `${lad}/Programs/${folder}/bin/${winExe}.exe`,
        `${lad}/Programs/${folder}*/bin/${winExe}.exe`,
        `${env.programFiles}/JetBrains/${folder}*/bin/${winExe}.exe`,
        ...toolboxCodes.map((c) => `${lad}/JetBrains/Toolbox/apps/${c}/ch-*/*/bin/${winExe}.exe`),
        `${lad}/JetBrains/Toolbox/scripts/${script}.cmd`,
      ]
    }
    if (platform === 'darwin') {
      const tb = `${home}/Library/Application Support/JetBrains/Toolbox`
      return uniq([
        ...macApps(env, appNames, `${folder}*`),
        ...toolboxCodes.map((c) => `${tb}/apps/${c}/ch-*/*/${folder}*.app`),
        `${tb}/scripts/${script}`,
        ...cliCandidates(env, [script]),
      ])
    }
    const tb = `${home}/.local/share/JetBrains/Toolbox`
    return uniq([
      `${tb}/scripts/${script}`,
      `${tb}/apps/${toolboxSlug}/bin/${shExe}.sh`,
      ...toolboxCodes.map((c) => `${tb}/apps/${c}/ch-*/*/bin/${shExe}.sh`),
      ...snaps.map((s) => `/snap/bin/${s}`),
      ...optGlobs.map((g) => `/opt/${g}/bin/${shExe}.sh`),
      ...cliCandidates(env, [script]),
    ])
  }
}

export const IDES = Object.freeze([
  {
    id: 'webstorm',
    label: 'WebStorm',
    candidates: jetbrains({
      folder: 'WebStorm',
      winExe: 'webstorm64',
      shExe: 'webstorm',
      script: 'webstorm',
      toolboxCodes: ['WebStorm'],
      toolboxSlug: 'webstorm',
      appNames: ['WebStorm'],
      snaps: ['webstorm'],
      optGlobs: ['webstorm', 'WebStorm*'],
    }),
  },
  {
    id: 'intellij',
    label: 'IntelliJ IDEA',
    candidates: jetbrains({
      folder: 'IntelliJ IDEA', // also matches "IntelliJ IDEA 2026.1", "… Ultimate", "… Community Edition 2024.3"
      winExe: 'idea64',
      shExe: 'idea',
      script: 'idea',
      toolboxCodes: ['IDEA-U', 'IDEA-C'],
      toolboxSlug: 'intellij-idea*',
      appNames: ['IntelliJ IDEA', 'IntelliJ IDEA Ultimate', 'IntelliJ IDEA CE'],
      snaps: ['intellij-idea-ultimate', 'intellij-idea-community'],
      optGlobs: ['idea*', 'intellij*'],
    }),
  },
  {
    id: 'vscode',
    label: 'VS Code',
    candidates: (raw) => {
      const env = withDefaults(raw)
      if (env.platform === 'win32') {
        return [
          `${env.localAppData}/Programs/Microsoft VS Code/Code.exe`,
          `${env.programFiles}/Microsoft VS Code/Code.exe`,
          `${env.programFilesX86}/Microsoft VS Code/Code.exe`,
        ]
      }
      if (env.platform === 'darwin') return [...macApps(env, ['Visual Studio Code']), ...cliCandidates(env, ['code'])]
      return uniq(['/snap/bin/code', '/usr/share/code/bin/code', `${env.home}/.local/bin/code`, ...cliCandidates(env, ['code'])])
    },
  },
  {
    id: 'cursor',
    label: 'Cursor',
    candidates: (raw) => {
      const env = withDefaults(raw)
      if (env.platform === 'win32') {
        return [`${env.localAppData}/Programs/cursor/Cursor.exe`, `${env.programFiles}/Cursor/Cursor.exe`]
      }
      if (env.platform === 'darwin') return [...macApps(env, ['Cursor']), ...cliCandidates(env, ['cursor'])]
      return uniq([
        `${env.home}/.local/bin/cursor`,
        '/opt/Cursor/cursor',
        `${env.home}/Applications/Cursor*.AppImage`,
        `${env.home}/Applications/cursor*.AppImage`,
        ...cliCandidates(env, ['cursor']),
      ])
    },
  },
  {
    id: 'claude',
    label: 'Claude (in app)',
    candidates: () => [], // always available, opens inside Claude
  },
  {
    id: 'notepadpp',
    label: 'Notepad++',
    platforms: Object.freeze(['win32']), // Windows-only: never offered on darwin or linux
    candidates: (raw) => {
      const env = withDefaults(raw)
      if (env.platform !== 'win32') return []
      return [`${env.programFiles}/Notepad++/notepad++.exe`, `${env.programFilesX86}/Notepad++/notepad++.exe`]
    },
  },
])

const JETBRAINS = new Set(['webstorm', 'intellij'])
const AUTO_ORDER = ['webstorm', 'intellij', 'cursor', 'vscode', 'notepadpp']

/** Whether an IDE can exist on this platform (Notepad++ is win32-only). */
export function supportedOn(id, platform) {
  const spec = IDES.find((s) => s.id === id)
  return spec !== undefined && (spec.platforms === undefined || spec.platforms.includes(platform))
}

const safe = async (fn, fallback) => {
  try {
    return await fn()
  } catch {
    return fallback
  }
}

const globRe = (seg, caseInsensitive) =>
  new RegExp(`^${seg.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, caseInsensitive ? 'i' : '')

const newestFirst = (a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' })

/** Expand `*` segments with `list(dir)`; newest (highest version) first. Without `list`, wildcard paths are dropped. */
export async function expand(pattern, list, platform) {
  const segs = norm(pattern).split('/')
  const i = segs.findIndex((s) => s.includes('*'))
  if (i === -1) return [segs.join('/')]
  if (typeof list !== 'function') return []
  const dir = segs.slice(0, i).join('/') || '/'
  // Windows and (default) APFS are case-insensitive; never rely on case there
  const re = globRe(segs[i], platform === 'win32' || platform === 'darwin')
  const names = (await safe(() => list(dir), [])).filter((n) => re.test(n)).sort(newestFirst)
  const rest = segs.slice(i + 1)
  const out = []
  for (const n of names) {
    const base = dir === '/' ? `/${n}` : `${dir}/${n}`
    out.push(...(await expand([base, ...rest].join('/'), list, platform)))
  }
  return out
}

/** The first existing launcher per installed IDE, e.g. `{ webstorm: 'C:/…/webstorm64.exe', claude: '' }`. */
export async function locateInstalled(exists, env, list) {
  const found = {}
  for (const spec of IDES) {
    if (spec.id === 'claude') continue
    for (const pattern of spec.candidates(env)) {
      let hit
      for (const p of await expand(pattern, list, env.platform)) {
        if (await safe(() => exists(p), false)) {
          hit = p
          break
        }
      }
      if (hit !== undefined) {
        found[spec.id] = hit
        break
      }
    }
  }
  found.claude = ''
  return found
}

/** Installed IDE ids in IDES order; always includes 'claude'. */
export async function detectInstalled(exists, env, list) {
  const found = await locateInstalled(exists, env, list)
  return IDES.map((s) => s.id).filter((id) => Object.hasOwn(found, id))
}

/**
 * An explicit installed choice wins; 'claude' always works; otherwise the first installed of the auto
 * order. With `platform`, IDEs that cannot run there (Notepad++ off Windows) are ignored.
 */
export function resolveIde(choice, installed, platform) {
  const ok = (id) => installed.includes(id) && (platform === undefined || supportedOn(id, platform))
  if (choice === 'claude') return 'claude'
  if (choice !== 'auto' && ok(choice)) return choice
  return AUTO_ORDER.find(ok) ?? 'claude'
}

const psQuote = (s) => s.replace(/'/g, "''")

/** argv for `$.process.run` that opens `target` in the IDE at `exe`; null for 'claude' or a missing exe. */
export function openCommand(ide, exe, target, platform) {
  if (ide === 'claude' || !exe) return null
  if (platform === 'win32') {
    // one -Command string: PowerShell re-joins separate args, which would split a spaced exe path.
    // The inner double quotes keep a spaced target as one argument for the IDE.
    const hidden = /\.(cmd|bat)$/i.test(exe) ? ' -WindowStyle Hidden' : ''
    const script = `Start-Process -FilePath '${psQuote(exe)}' -ArgumentList '"${psQuote(target)}"'${hidden}`
    return ['powershell', '-NoProfile', '-NonInteractive', '-Command', script]
  }
  if (platform === 'darwin') {
    if (/\.app$/i.test(exe)) {
      // JetBrains takes the path as a program argument; VS Code / Cursor accept it as a document
      return JETBRAINS.has(ide) ? ['open', '-na', exe, '--args', target] : ['open', '-a', exe, target]
    }
    return [exe, target] // CLI launcher (Toolbox script, Homebrew / PATH `code`, `cursor`, …)
  }
  // linux: detach so a launcher script that stays in the foreground does not hold the call open;
  // exe and target are passed as positional args, never spliced into the script
  return ['sh', '-c', 'nohup "$0" "$1" >/dev/null 2>&1 &', exe, target]
}
