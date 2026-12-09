import { expect, test } from 'claude-code/testing'

import { ago, colorsFor } from '../hooks/lib'

const BAND = {
  plugin: 'worktree-beacon',
  component: 'AbovePrompt',
  surface: 'terminal',
  props: { hasSurvey: false },
} as const

const beacon = {
  title: 'Auth refactor',
  repo: 'api',
  worktree: 'feat-auth',
  branch: 'feat/auth',
  tint: '#111111',
  band: '#333333',
  peers: [] as { worktree: string; title: string; isSameWorktree: boolean }[],
}

function seed(on: any, values: Record<string, unknown>) {
  const all: Record<string, unknown> = { lastReplyAt: 0, now: 0, ...values }
  on('state.get', (_: unknown, e: { key: string }) => ({ value: { value: all[e.key], version: 1 } }))
}

test('colours are stable per path, distinct across paths, valid hex', () => {
  const a = colorsFor('/r/wt-a')
  expect(colorsFor('/r/wt-a')).toEqual(a)
  expect(colorsFor('/r/wt-b').tint).not.toBe(a.tint)
  expect(a.tint).toMatch(/^#[0-9a-f]{6}$/)
  expect(a.band).toMatch(/^#[0-9a-f]{6}$/)
})

test('ago reads naturally', () => {
  expect(ago(10_000)).toBe('just now')
  expect(ago(7 * 60_000)).toBe('7m ago')
  expect(ago(125 * 60_000)).toBe('2h 5m ago')
})

test('band shows title, worktree and last reply', async ($, on) => {
  seed(on, { beacon, lastReplyAt: 1_000, now: 1_000 + 7 * 60_000 })
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /Auth refactor/ }))?.text).toContain('api / feat-auth (feat/auth)')
  expect((await ui.find({ type: 'Text', text: /last reply/ }))?.text).toBe('last reply 7m ago')
  expect(await ui.find({ type: 'Text', text: /other session|ANOTHER/ })).toBeFalsy()
  await ui.unmount()
})

test('band warns about other sessions on the same repo', async ($, on) => {
  seed(on, { beacon: { ...beacon, peers: [{ worktree: 'main', title: 'Hotfix', isSameWorktree: false }] } })
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /other session/ }))?.text).toBe('⚠ 1 other session on api: main "Hotfix"')
  await ui.unmount()
})

test('same worktree is the loud one', async ($, on) => {
  seed(on, { beacon: { ...beacon, peers: [{ worktree: 'feat-auth', title: 'Docs', isSameWorktree: true }] } })
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /ANOTHER/ }))?.text).toBe('⛔ ANOTHER SESSION IS IN THIS WORKTREE: "Docs"')
  await ui.unmount()
})
