import { atom, read, update } from 'claude-code'
import type { Engine as $, Register } from 'claude-code'

import type { Beacon, Peer } from '../types'
import { ago, colorsFor } from './lib'

const beacon = atom({ plugin: 'worktree-beacon', key: 'beacon' } as const, null)
const lastReplyAt = atom({ plugin: 'worktree-beacon', key: 'lastReplyAt' } as const, 0)
const now = atom({ plugin: 'worktree-beacon', key: 'now' } as const, 0)

// Hooks have no terminal of their own: write the escape to the claude process's tty.
const OSC = 't=$(ps -o tty= -p "$1" | tr -d " "); [ -n "$t" ] && [ "$t" != "??" ] && printf "\\033]%s\\007" "$2" > "/dev/$t"'
// Newest /rename title wins over the newest auto title.
const TITLE = 'set -- "$1"/projects/*/"$2".jsonl; { grep -h \'"type":"ai-title"\' "$@" | tail -1; grep -h \'"type":"custom-title"\' "$@" | tail -1; } 2>/dev/null | tail -1'

const osc = ($: $, pid: string, seq: string) => $.process.run(['sh', '-c', OSC, 'sh', pid, seq])

async function git($: $, cwd: string, ...args: string[]): Promise<string> {
  const r = await $.process.run(['git', '-C', cwd, ...args])
  return r.exitCode === 0 ? r.stdout.trim() : ''
}

async function titleOf($: $, cfg: string, id: string): Promise<string> {
  const { stdout } = await $.process.run(['sh', '-c', TITLE, 'sh', cfg, id])
  try {
    const row = JSON.parse(stdout)
    return row.customTitle ?? row.aiTitle ?? ''
  } catch {
    return ''
  }
}

const base = (p: string) => p.replace(/\/+$/, '').split('/').pop() ?? p
const where = ($: $, cwd: string) =>
  git($, cwd, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir').then(s => s.split('\n'))

async function probe($: $, me: string, colorBy: string): Promise<Beacon> {
  const { transcriptPath } = await $.session.info()
  const cfg = transcriptPath.split('/').slice(0, -3).join('/') // <cfg>/projects/<slug>/<id>.jsonl
  const cwd = await $.session.cwd()
  const [top = '', common = ''] = await where($, cwd)
  const root = top || cwd
  const peers: Peer[] = []

  if (common) {
    // Claude Code's own live-session registry: <cfg>/sessions/<pid>.json
    const files = (await $.fs.list(`${cfg}/sessions`)).filter(f => /^\d+\.json$/.test(f.name) && f.name !== `${me}.json`)
    const rows = (await Promise.all(files.map(f => $.fs.read(`${cfg}/sessions/${f.name}`).then(JSON.parse).catch(() => null))))
      .filter(r => r?.pid && r.cwd && r.sessionId)
    const alive = rows.length === 0 ? '' : (await $.process.run(['ps', '-o', 'pid=', '-p', rows.map(r => r.pid).join(',')])).stdout
    const pids = new Set(alive.split(/\s+/).filter(Boolean))

    for (const r of rows.filter(r => pids.has(String(r.pid)))) {
      const [ptop = '', pcommon = ''] = await where($, r.cwd)
      if (pcommon !== common) continue
      peers.push({
        worktree: base(ptop || r.cwd),
        title: (await titleOf($, cfg, r.sessionId)) || r.name || '',
        isSameWorktree: ptop === top,
      })
    }
  }

  const id = await $.session.id()

  return {
    title: await titleOf($, cfg, id),
    repo: common ? base(common.replace(/\/\.git$/, '')).replace(/\.git$/, '') : base(cwd),
    worktree: base(root),
    branch: common ? await git($, cwd, 'rev-parse', '--abbrev-ref', 'HEAD') : '',
    peers,
    // window: the session id hashes to a stable "random" colour; repo: shared by every worktree of it
    ...colorsFor(colorBy === 'repo' ? common || root : id),
  }
}

let me = '' // this session's claude pid
let colorBy = 'window'
let tinted = ''

async function refresh($: $) {
  const b = await probe($, me, colorBy)
  await update($, beacon, () => b)
  await update($, now, () => Date.now())
  if (b.tint !== tinted) {
    tinted = b.tint
    await osc($, me, `11;${b.tint}`)
  }
}

export const register: Register = (on, options) => {
  colorBy = String(options.colorBy ?? 'window')


  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (!e.isInteractive) return started

    me = (await $.process.hookEnv()).CLAUDE_PID ?? ''
    void refresh($).catch(err => $.ui.log(`worktree-beacon: ${err}`, { to: 'debug' }))
    // Re-probe so titles, peers and a worktree move show up; also ticks "last reply".
    $.clock.every(30_000, () => refresh($).catch(() => {}))

    return started
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const t = await $.clock.now()
      await update($, lastReplyAt, () => t)
      await update($, now, () => t)
    }
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (tinted && me) await osc($, me, '111').catch(() => {})
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const b = await read($, beacon)
    if (b === null || e.props.hasSurvey) return next(e)

    const at = await read($, lastReplyAt)
    const t = await read($, now)
    const same = b.peers.filter(p => p.isSameWorktree)
    const { Box, Text } = $.ui.resolve(e)
    const head = `✱ ${b.title || 'untitled session'}   ▸ ${b.repo} / ${b.worktree}${b.branch ? ` (${b.branch})` : ''}`

    return (
      <Box flexDirection="column" width="100%">
        <Box backgroundColor={b.band} paddingX={1} justifyContent="space-between">
          <Text bold color="#ffffff">{head}</Text>
          {at > 0 ? <Text bold color="#ffffff">last reply {ago(Math.max(0, t - at))}</Text> : null}
        </Box>
        {b.peers.length > 0 ? (
          <Box backgroundColor={same.length > 0 ? '#c0392b' : '#d4a017'} paddingX={1}>
            <Text bold color={same.length > 0 ? '#ffffff' : '#000000'}>
              {same.length > 0
                ? `⛔ ANOTHER SESSION IS IN THIS WORKTREE: ${same.map(p => `"${p.title}"`).join(', ')}`
                : `⚠ ${b.peers.length} other session${b.peers.length > 1 ? 's' : ''} on ${b.repo}: ${b.peers.map(p => `${p.worktree} "${p.title}"`).join(' · ')}`}
            </Text>
          </Box>
        ) : null}
      </Box>
    )
  })
}
