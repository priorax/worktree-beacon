export type Peer = { worktree: string; title: string; isSameWorktree: boolean }

export type Beacon = {
  title: string
  repo: string
  worktree: string
  branch: string
  tint: string
  band: string
  peers: Peer[]
}

declare module 'claude-code' {
  interface PluginState {
    'worktree-beacon': { beacon: Beacon | null; lastReplyAt: number; now: number }
  }
}
