# worktree-beacon

A Claude Code mod that makes every Claude window say **what it is working on, where, and whether another session is working in the same place**, so you don't send a prompt to the wrong window.

## The problem

When you run 4–8 full-screen Claude Code sessions across virtual desktops, several of them on the same repo in different git worktrees, every window looks the same: a dark terminal with scrolling text. Tab titles are tiny on a 4k monitor. It's easy to:

- type a prompt into the session on `main` when you meant the one on `feat/auth`
- have two sessions editing the **same worktree** without noticing
- lose track of which session finished a while ago and is waiting on you

## What it does

**1. Tints the whole terminal window per worktree.** Each worktree path hashes to its own dark background colour, set through the terminal's OSC 11 escape sequence. You can tell windows apart from across the room, before reading anything. The original background comes back when the session exits.

**2. A band above the prompt**, in the worktree's colour, right where you type:

```
 ✱ Auth refactor   ▸ api / feat-auth (feat/auth)                     last reply 7m ago
```

- **Title:** the session's `/rename` name if set, otherwise the title Claude generates for the terminal tab.
- **Repo / worktree (branch):** where the session is.
- **last reply:** time since Claude last finished a turn, updated every 30 seconds.

**3. Warnings when sessions share a repo.** Yellow when another live session is on the same repository:

```
 ⚠ 1 other session on api: main "Hotfix release"
```

Red when another session is in the **same worktree**:

```
 ⛔ ANOTHER SESSION IS IN THIS WORKTREE: "Docs cleanup"
```

## What's built into Claude Code, and why it wasn't enough

| Built-in | Why it wasn't enough |
|---|---|
| `/rename` / `claude -n` | Sets the title, but you have to remember to do it. |
| `/color` | A static colour you have to set by hand, and too subtle to notice. |
| Automatic terminal title | Good, but only shows in tab names, which are tiny on a large screen. |
| Status line | Tried it; easy to miss and crowded. |

This mod reuses what Claude Code already has: the automatic title (from the transcript), and Claude Code's own registry of live sessions (`~/.claude/sessions/*.json`). It keeps no state or tracking of its own.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install worktree-beacon --marketplace priorax/worktree-beacon
```

Or from a shell:

```zsh
claude plugin install worktree-beacon --marketplace priorax/worktree-beacon
```

Answer `y` to add the marketplace, and pick the user scope. Already-open sessions pick it up after `/reload-plugins`.

## Requirements

- Claude Code with mod (hooks module) support. Built against 2.1.340.
- macOS or Linux, with `git`, `ps`, `grep` and `sh` on the PATH.
- A terminal that supports OSC 11 for the window tint. Built for **Ghostty**; iTerm2, kitty and WezTerm also support it. Without OSC 11 support you still get the band.

## How it works

- `hooks/register.tsx`: on session start, and every 30 seconds after that, it:
  - finds the git top level and common git dir of the session's folder
  - reads the newest `custom-title` or `ai-title` row from the transcript
  - lists live sessions from Claude Code's registry and keeps those whose common git dir matches
  - writes the tint to the `claude` process's tty (hooks have no terminal of their own)
- `hooks/lib.ts`: maps a worktree path to its colours, and formats "7m ago".
- `tests/band.test.tsx`: run with `claude plugin test .`

## Known limits

- Colours come from a hash, so two worktrees can occasionally get similar hues.
- A move to another worktree mid-session shows up within 30 seconds, not instantly.
- The tint is set per terminal surface (tab or split), not per OS window.
