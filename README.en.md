# dsh-archive-keeper

[![DSH 0.2.3+ / 0.3.x](https://img.shields.io/badge/DSH-0.2.3%2B%20%7C%200.3.x-4B6BFB)](https://github.com/Isle-ux/dsh-archive-keeper-plugin#compatibility)
[![npm](https://img.shields.io/npm/v/dsh-archive-keeper)](https://www.npmjs.com/package/dsh-archive-keeper)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/Isle-ux/dsh-archive-keeper-plugin?label=release)](https://github.com/Isle-ux/dsh-archive-keeper-plugin/releases)
[![GitHub stars](https://img.shields.io/github/stars/Isle-ux/dsh-archive-keeper-plugin?style=social)](https://github.com/Isle-ux/dsh-archive-keeper-plugin/stargazers)

> English | [中文](README.md)

Archiving a session in DSH only flips a flag — it never touches the disk. Over time,
`$DSH_HOME/sessions/` piles up with raw transcripts you will never open again.

This plugin **automatically condenses archived sessions into structured digests**, and adds an
"Archive Keeper" panel to the conversation header so you can decide, one by one, what to keep —
and **every deletion goes to a trash folder first, fully recoverable**.

> Ships with all runtime code included. Installs and runs standalone.

**Who it's for:** people who use DSH long-term, whose archive keeps growing, and who want to free disk space without losing the context that mattered.

---

## Features

### 1. Auto-digest after archiving

Watches the archived-session list. As soon as a new session is archived, it runs the digest
pipeline and compresses the whole session into structured notes:

summary / decisions / facts / deliverables / open threads / obsolete items, plus a
"worth keeping" judgement.

**One session per run** (since v1.4.0). Every digest spawns a fresh `dsh --profile headless`
child process for the model call; a dozen at once means a minute or two of continuous model
traffic during which the conversation view cannot send anything. One per round keeps each round to
about ten seconds, with gaps in between, so you can always cut in and keep chatting. A backlog of N
sessions takes N rounds — longer overall, but the UI stays responsive.

### 2. You decide what stays

Inside the "Archive Keeper" panel, every archived session is an expandable card:

| Option | Meaning |
| --- | --- |
| **Keep original** | Deletes nothing |
| **Summary only** | Deletes the transcript, keeps the digest |
| **Delete entirely** | Moves both transcript and digest to trash |
| **Restore original** | Moves a previously trashed transcript back |

### 3. Grouped by time and label

Sessions are grouped in four levels — **year → date → part of day → label**:

- Year and date: newest first (oldest at the bottom)
- Part of day: **morning / afternoon / evening** (< 12:00 / 12:00–17:59 / ≥ 18:00)
- Label: defined by you in the gear panel; unlabeled sessions fall under "Uncategorized"

### 4. Customize what counts as "worth keeping"

Click the **⚙** button to open the personalization panel:

- **Labels** — a set of built-in common labels (Important / Environment fact / User preference /
  Lesson / Follow-up / Reusable / Project / Idea), plus your own. Label any session manually.
- **Admission rules** — combine conditions on **keywords / category / user-turn range**
  (multiple conditions are AND-ed). **Sessions matching a rule are admitted to "worth keeping"
  first**; only when nothing matches does it fall back to the default judgement.
- **Auto-labeling** — applies labels only, never changes admission.

### 5. Trash

Everything deleted (transcripts and digests) is moved to `trash/` first. The panel shows trash
usage, and you can restore individual items or empty it.

### 6. Live counters

Next to the "Archive Keeper" button in the conversation header you will see the counters
(items in brackets only appear when non-zero):

```
归档总数 15 · 已提炼 15 · 待提炼 0 · 提炼失败 0 · 无法提炼 0
(15 archived · 15 digested · 0 pending · 0 failed · 0 unprocessable)
```

They are always self-consistent
(`archived = digested + pending + failed + unprocessable`) and they track
**which archived sessions still exist right now**:

- Un-archive a session → the archived count drops immediately
- A digest file is deleted → the digested count drops and pending rises
- The source session file is gone from disk → counted as "unprocessable" and never retried
- A failure whose retries are exhausted → counted as "failed", never as "pending"
- While a run is in progress, `· 提炼中…` (extracting) is appended

### 7. Extraction failures

Extraction is **fully automatic**: archive a session and the plugin notices and starts on its own —
there is **no button to click**.

Transient failures (network timeouts, quota exhaustion) are **retried automatically, up to 3 times**.
Only when every retry is exhausted does the session show up under **"提炼失败 N"** in the filter bar
(red, and hidden entirely when there is nothing to show).

Opening such a session shows the failure reason and timestamp, plus the single available action:
**"删除" (Delete)**. These sessions never produced a digest, so deleting simply removes them from the
archive list (recovery falls back to DSH's own `workspace.json` backup).

> **Why is there no "re-refine" button?** v1.1.0 had one, but it could freeze the UI: the endpoint
> behind it performed full disk I/O while the frontend polled it, and the two together locked up the
> conversation view. v1.3.0 removes the button along with the `/run` and `/retry` routes behind it —
> **removing the trigger rather than fixing the trigger**, so this class of freeze cannot recur.

---

## Changelog

### v1.5.2

Stability, readability, and performance fixes: live turn atoms are preserved; memory index
refreshes from source fingerprints; canvas rendering is on-demand instead of a permanent
30fps loop; graph entities/tasks/confidence are exposed; same-prefix grouping skips generic
words; narrow layouts stack cleanly; the memory index can be cleared locally; graph `max`
is clamped; tests and a test workflow were added.

### v1.5.0

**Major feature and interface release.**

1. **Quote into a new conversation** from any expanded archive card. Existing source
   sessions use a native `@session` reference; trimmed archives fall back to a digest blockquote.
2. **Two selectable skins** — `Mist Glass` (dsh-go-style translucent glass) and `Dark`
   (solid). The header entry itself remains transparent.
3. **Background task sessions are counted, not listed.** A user conversation shows `(N)`;
   clicking it offers only a confirmed permanent delete of those child sessions.
4. **Mnemon internal sessions are hard-excluded** by `mnemon-review-*` / `mnemon-task-*`
   id prefix: no entry, no count, no digest, no retries.
5. **Zero-user-turn empty sessions** no longer produce a digest; the keeper records an
   `empty` terminal state and skips them.
6. **Resolve extraction failures**: retry one, retry all, or move out of the archive.
   Headless refinement now injects existing provider keys from `.credentials.yaml`,
   fixing the batch `MISSING_CREDENTIAL` failures.
7. Removed the “worth keeping” filter and automatic label; the gear now only manages
   labels and rules.
8. All 14 `/archive-keeper/*` routes explicitly declare `auth: 'required'`.

### v1.4.3

**Route-admission disclosure fixed, following the awesome-dsh-plugin maintainer's suggestion.**

1. **All 11 `/archive-keeper/*` HTTP routes now declare `auth: 'required'` explicitly** instead of relying on the default.
2. **`engines.dsh` is tightened to `">=0.2.3-0 <0.4.0-0"`** — explicit route admission requires DSH 0.2.3+.
3. The directory entry's "without DSH route admission" disclosure has a removal PR.

### v1.4.2

**Compatibility update for DSH 0.3.0 (including the `0.3.0-rc.1` / `0.3.0-rc.2` desktop builds).**

1. **`engines.dsh` is widened to `">=0.2.0-0 <0.4.0-0"`.** The old upper bound `<0.3.0-0` made
   DSH 0.3.x refuse to install or start the plugin. The new range admits all of `0.2.x` and `0.3.x`
   (prereleases included) and still refuses `0.4.0` and up.
2. **Checked against the 0.3.0 upgrade guides — no runtime code change is needed.** The
   `conversation.session.header.utilities` slot is still `kind: list, scope: session`; the
   `ctx.webServer.register` routes, the `window.__ModuleLoader__.load` client contract, the
   `global.archivedSessionIds` field in `workspace.json`, the `session.v4.jsonl.zstd` session files,
   and the `dsh --profile headless -` stdin call are unchanged. The rc.1 / rc.2 upgrade items only
   cover Computer Use and the removal of rewind, neither of which this plugin uses.
3. **README compatibility section updated to match.**

### v1.4.1

**Metadata and docs only — the runtime code is untouched.**

1. **`package.json` now declares `engines.dsh = ">=0.2.0-0 <0.3.0-0"`.**
   This is the field the DSH installer reads: outside the range the install is refused outright
   instead of failing silently later. All of `0.2.x` (prereleases included) is allowed; `0.3.0` and
   up (including `0.3.0-alpha`) is refused. To force an install, exempt one exact
   plugin@version / dsh-version pair at a time with `dsh plugin allow-version`.
2. **The README compatibility section is now three layers:** what the author exercised
   (`0.2.0-rc.2` / `0.2.1-rc.5`), what was statically verified (`0.2.2-rc.1`), and the declared range;
   the old "no version constraint is declared" paragraph is gone.

### v1.4.0

**One session per run, plus a fix for a bookkeeping bug in the automatic trigger.**

1. **Only one session is digested per round, so model traffic no longer blocks the UI.**
   Previously a single tick ran every pending session back to back; each one spawns a headless
   child process for the model call, so a backlog of five meant 70+ seconds of continuous model
   traffic during which the conversation view could not send. Now the host lets keeper process
   exactly one session (`--max-items 1`), which releases the lock and exits; the rest waits for
   the next 30-second tick. Explicit `--all` / full runs are unaffected.

2. **Skips decided locally no longer consume the per-round budget.**
   A missing transcript or a session with no events never reaches the model, so it must not eat
   the round's quota. Without this, one `missing` entry could swallow the whole round and the
   background would barely make progress whenever a few of them sat in the queue.

3. **Fixed "the automatic trigger got skipped, so that session stayed pending forever".**
   The old order was *record first, launch second*: when a run was skipped because another digest
   was already in flight, the key had already been recorded, the archive list had not changed, so
   the trigger never came back — only the 30-second fallback sweep saved it, which is why the log
   showed the same sessions processed twice 30 seconds apart. Now the key is only recorded after a
   run **actually starts**, and the fallback sweep counts sessions that have not settled yet
   instead of spinning on an empty queue.

4. **The data root can be overridden by an environment variable.**
   `ARCHIVE_KEEPER_ROOT` takes precedence over the built-in default (`config.root` still wins).
   Sandbox / mirror verification can point the whole plugin at a fake data root and never touch
   your real digests and state.

5. **`--max-items` added to the CLI; `--retry-failed` / `--no-purge` documented.**
   Running `node lib/keeper.cjs` yourself can cap a round the same way the host does.

6. **UI details.**
   - The counter line now includes "提炼失败 N", matching the grouping exactly
   - The "已删除" (deleted) filter moved in the filter bar (failed → worth keeping → deleted)

> Packaging is unchanged from v1.3.0: the CJS modules (`state` / `keeper` / `extract` /
> `decisions` / `tags`) ship with the package and load from **the plugin's own `lib/`**, and the
> data directory is passed explicitly via `ARCHIVE_KEEPER_ROOT` — so an install under
> `node_modules` never writes user data into the package directory.

### v1.3.0

**Extraction is now fully automatic, and the "re-refine" button is gone.**

1. **Extraction no longer needs any manual action.**
   Previously it only fired when the archive list *grew*, and the "re-refine" button was the only way
   to catch up. Now: any change to the archive list triggers a check, and every startup does a
   fallback sweep. **Archive a session and you are done — nothing else to click.**

2. **The "re-refine" button is removed, along with the `/run` and `/retry` routes behind it.**
   v1.1.0 claimed to fix the "clicking re-refine freezes the UI" bug, but that fix was symptomatic —
   it only greyed the button out during a run, while the real cause was **the endpoint itself**:
   full disk I/O, polled by the frontend. This release removes the trigger entirely, eliminating the
   freeze structurally (see "Extraction failures" above).

3. **Failures are retried automatically; "extraction failed" is only recorded once retries run out.**
   A new `attempts` counter (max 3, tunable via `ARCHIVE_KEEPER_MAX_ATTEMPTS`). Before this, a single
   failure marked the session `error` permanently with no further retries. Now:
   - A failure that still has retries left **counts as "pending"**, so it does not bother you early
   - Only after 3 attempts does it enter the separate "提炼失败" group (red; hidden when empty)
   - That group offers exactly one action: **"删除" (Delete)**

4. **Fixed "sessions kept as summary-only show as never extracted".**
   The predicate changed from "state says ok" to **"state says ok, OR the digest file actually
   exists"**. Previously "summary only" deleted the digest too, leaving those sessions with
   `status: ok` but no digest and not counted as digested — the numbers could never reconcile
   (observed as "15 archived / 11 digested", 4 stuck forever). Now it reads 15/15.

5. **Sessions whose source is gone are cleaned up automatically.**
   `missing` used to occupy the "unprocessable" counter forever. Now, once the source is confirmed
   absent from disk, the session is removed from the archive list (disable with `--no-purge`).
   **`error` is never purged** — these are two different states: one has nothing left to recover,
   the other can still be retried.

6. **The extraction prompt was rewritten, and the resulting points are markedly better.**
   It now states the writing requirements explicitly (self-contained, concrete, useful, no invention,
   no filler) and lists what to look for: user preferences and dislikes, corrections and complaints,
   environment facts, technical decisions *with reasons*, absolute paths of deliverables, pitfalls
   and their fixes, and unfinished items — with bad/good examples. On the same real session, the
   points went from filler like "troubleshot an error and applied a fix" to 8 independently
   readable conclusions carrying concrete paths and version numbers.

7. **The "extraction failed" delete action has two layers of gating.**
   The host requires the session to actually be in `error` state *and* to have exhausted its retries;
   the keeper re-validates the state. Both must pass, so there is no arbitrary-delete backdoor.

### v1.2.0

**Three bugs fixed, plus one hidden crash:**

1. **Already-processed sessions are no longer retried forever.**
   Some sessions can **never** be extracted — the source file was deleted from disk (`missing`), or
   extraction genuinely failed (`error`). The old rule was "anything that isn't `ok` is pending", so
   these dead entries were **re-selected on every run**, the pending count never reached zero, and
   the UI looked frozen. They are now marked **terminal** and skipped:

   - Their count is shown separately as "unprocessable", no longer mixed into "pending"
   - Every run states how many were skipped and why
   - To retry on purpose, pass `--retry-failed` (CLI); there is no automatic retry

   > ℹ️ Superseded by v1.3.0: failures are now retried automatically up to 3 times, and `--retry-failed`
   > is what the scheduler invokes on every check. `missing` entries are auto-purged instead.

2. **Extraction log is now written to disk.**
   `state/keeper.log` records each run, each session's outcome, skip reasons, and the tail of the
   output when the child process exits abnormally. No more reproducing by hand to debug.
   The log rotates automatically past 1 MB, keeping the last 2000 lines.

3. **Truncated model output no longer wastes a whole run.**
   Model replies are occasionally cut off by the length limit — a missing `}`, half an array — and
   `JSON.parse` then fails, marking the session as `error`. Now the incomplete JSON is **repaired and
   re-parsed**: whatever fields can be recovered are kept (e.g. the summary and the key points listed
   so far), and only genuinely unrecoverable output fails.
   > Bailing out is deliberate in one case: if the truncation lands in the middle of a string value,
   > stitching it back together yields a half-sentence summary, which misleads more than having none —
   > so that case is always rejected.

4. **Fixed a hidden `ReferenceError` in `extract.cjs`.**
   When session metadata was missing it threw `file is not defined` (`file` is another function's
   parameter and not in that scope), guaranteeing failure for that session. Real sessions carry the
   id at the top level of the event, so the path was never hit in practice — the worst kind of bug:
   unavoidable when triggered, and very hard to trace. Fixed as well.

### v1.1.0

**Two bugs fixed:**

1. **Clicking "Re-extract" after a run finished could freeze the UI.**
   The host route reported "started" whether or not extraction had actually begun, so the client
   waited forever; and the button neither greyed out nor blocked repeat clicks during a run.
   The mitigation at the time was:

   - During extraction the button reads "提炼中…" and is disabled; clicking it does nothing
   - The host truthfully reports whether a run actually started, and the client reports accordingly
   - Polling speeds up while a run is in progress and the button recovers as soon as it finishes

   > ⚠️ **That fix was incomplete** — the problem recurred before v1.3.0 (the endpoint did full disk
   > I/O synchronously while the frontend polled it). v1.3.0 removes the button and the related
   > routes entirely; treat v1.3.0's behaviour as authoritative.

2. **The archived / digested counters only ever accumulated history.**
   Both numbers were derived from the all-time processed-session record, so they only grew and
   could disagree with the visible list. They are now **live counts** based on the current archive
   list, updating immediately when you un-archive a session or delete a digest.

### v1.0.0

First stable release.

---

## Install

Four options — pick any one.

### Option 1: install from npm (recommended)

```bash
npm i dsh-archive-keeper
```

This is the most reliable route: npm serves the published release (currently `1.5.0`), with no
GitHub connectivity or SSH setup involved. Add it to your profile as described below.

### Option 2: install straight from GitHub

```bash
npm i git+https://github.com/Isle-ux/dsh-archive-keeper-plugin.git
```

> ⚠️ Do **not** use `npm i github:Isle-ux/dsh-archive-keeper-plugin`. npm rewrites the
> `github:` shorthand to **SSH** (`ssh://git@github.com/...`), which fails with
> `Permission denied (publickey)` on any machine without an SSH key. The explicit
> `git+https://` form above goes over HTTPS and works for everyone.

If GitHub is slow or flaky on your network, add a mirror registry:

```bash
npm i git+https://github.com/Isle-ux/dsh-archive-keeper-plugin.git --registry=https://registry.npmmirror.com
```

### Option 3: download the tarball from Releases

Grab `dsh-archive-keeper-<version>.tgz` from the
[Releases](https://github.com/Isle-ux/dsh-archive-keeper-plugin/releases) page, then install it
locally:

```bash
npm i ./dsh-archive-keeper-1.5.0.tgz
```

This route does not depend on GitHub connectivity, so it is the most reliable when the network
is unstable.

Each release also ships a `.sha256` checksum so you can confirm the download is intact:

```bash
sha256sum -c dsh-archive-keeper-1.5.0.tgz.sha256        # Linux / macOS
certutil -hashfile dsh-archive-keeper-1.5.0.tgz SHA256  # Windows
```

### Option 4: clone the source

```bash
git clone https://github.com/Isle-ux/dsh-archive-keeper-plugin.git
```

---

Then add the plugin to your profile's `dsh.profile.bundles` (or however your DSH version loads
plugins). This package **bundles all runtime code** — no extra dependencies to install.

### Compatibility

- **Exercised by the author: DSH `0.2.0-rc.2` (development) and `0.2.1-rc.5`**
  (Windows 11 desktop, full plugin stack, real browser, 0 errors).
- **Statically verified: DSH `0.2.2-rc.1` and `0.3.0-rc.1` / `0.3.0-rc.2`** — the
  `conversation.session.header.utilities` slot still exists (`kind: list`, `scope: session`), the
  host half only touches `ctx.webServer / ctx.on / ctx.logger`, the client-side
  `window.__ModuleLoader__.load` contract and `ctx.slots.inject/register` usage are unchanged, and
  `lib/` imports cleanly under Node 24 with intact exports. Also checked: the `workspace.json`
  archive field, `session.v4.jsonl.zstd`, and the `dsh --profile headless -` call. This is a
  static/load-time check, **not a full interaction regression**.
- **Declared range: `engines.dsh = ">=0.2.3-0 <0.4.0-0"`** — `0.2.3+` and `0.3.x`
  (prereleases included) are allowed; `0.4.0` and up is refused by default. `0.2.0`–`0.2.2` are no
  longer supported because explicit route admission needs 0.2.3+. To force an install
  outside the range, exempt one exact version at a time with
  `dsh plugin allow-version <name>@<version> <dsh-version>`.
- **Route admission:** every `/archive-keeper/*` HTTP route declares `auth: 'required'` explicitly
  and goes through DSH's `webserver/authorize` admission instead of relying on the default.
- **Desktop / web only.** The client half registers into the
  `conversation.session.header.utilities` slot, which only hosts with a conversation view
  declare. In headless, TUI and similar hosts the plugin simply does not activate.
- Requires Node.js ≥ 20.
- The digest step calls a model, so you need a working model route configured in DSH.

> ⚠️ This plugin was originally developed against DSH `0.2.0-rc.2`, re-verified on `0.2.1-rc.5`, and
> statically checked on `0.2.2-rc.1`, `0.3.0-rc.1` and `0.3.0-rc.2`. The version range lives in
> `package.json` as `engines.dsh` and the DSH installer enforces it (`0.4.0` and up is refused). If
> your DSH version has different requirements for plugin manifests (e.g. the `dsh.client` field
> format), you may still need to adjust `package.json` for your version.

### How it compares

Three kinds of plugins touch "session archiving" in the DSH ecosystem, and they solve different problems:

| Plugin | What it solves | Difference from Archive Keeper |
| --- | --- | --- |
| **dsh-archive-keeper** (this plugin) | Auto-digests an archived session, then lets you choose keep original / summary only / hard delete, with every deletion recoverable | — |
| [dsh-session-flow](https://github.com/YeqingTang/dsh-session-flow) | Rebuilds the session stream into a folded timeline, cross-session archive, lineage tree and ZIP export | A review/export workbench; it does not make keep-or-delete decisions or offer recoverable deletion |
| [dsh-session-manager](https://github.com/SunshineR04/dsh-session-manager) | Lists, restores and permanently deletes archived sessions from Settings (physical delete, no backup layer) | Management actions only — no digest, and deletion is not recoverable |
| [dsh-session-digest](https://github.com/dengwei84/dsh-session-digest) | Reads another session into a compact digest as a tool for the current context | Aimed at agent reading, not at digesting archives or managing their fate |

In one line: **the others help you look at history; Archive Keeper helps you decide what history to keep** — and every step is reversible.

### Compatibility with other plugins

**Short answer: this plugin does not conflict with other plugins.** The reason is that DSH's slot
mechanism is built for coexistence — here are the exact boundaries, and the single case that
would actually break.

**① The slot is a *list*, designed for side-by-side entries**

`conversation.session.header.utilities` is a `kind: "list"` slot, meaning it accepts **multiple**
registrations and renders them in `priority` → `order` sequence. It is not an exclusive
"one-plugin-only" seat.

**The only way to conflict** is if another plugin registers into the **same slot with an identical
`id` *and* the same `priority`**. In that case DSH throws outright:

```
list slot "..." already has an entry with id "..." (registered by ...)
```

This plugin's ids are namespaced, so they will not collide with common plugins. In practice this
case does not arise.

**② You do not have to choose between this plugin and your other plugins**

If your DSH also has other plugins that add buttons to the conversation header (usage stats, model
switchers, and so on), they render **alongside** Archive Keeper rather than replacing it. The
author's machine runs 12 plugins at once (several with client-side UI), and there is no
registration conflict on this plugin's slot.

**③ One known slot conflict, unrelated to this plugin (for reference)**

On the author's machine, `@ychris12138/dsh-usage-stats` and `@changfenhuang/dsh-genui` both
register into `panel.badge`. That is between those two plugins and has nothing to do with Archive
Keeper — it is mentioned only as an example of what a slot conflict looks like.

**④ What I cannot guarantee (stated honestly)**

- **Slot names may differ across DSH versions.** `conversation.session.header.utilities` has been the
  slot name since DSH `0.2.0-rc.2` and is still declared in `0.3.0-rc.1` / `0.3.0-rc.2` (`kind: list`,
  `scope: session`). If your DSH version does not declare that slot, the client half will **not
  error — it simply will not appear**. The host half (digesting, routes, trash) keeps working.
- **This plugin has not been interaction-tested on every DSH version.** Full interaction verification
  was done on DSH `0.2.0-rc.2` and `0.2.1-rc.5` (Windows 11 desktop); `0.2.2-rc.1`,
  `0.3.0-rc.1` / `0.3.0-rc.2` were statically/load checked. If you hit a problem, please open an Issue
  with your DSH version number.
- **A version range is declared, but it is not an all-version promise.** `package.json` carries
  `engines.dsh = ">=0.2.3-0 <0.4.0-0"`, which is the field the DSH installer actually reads
  (`engines.dsh` wins over any `@deepseek-ai/dsh*` peer). Outside the range the install is refused
  outright instead of failing silently at runtime. Inside `0.2.3+` and `0.3.x` I stand behind the
  checks above; from `0.4.0` on, widen the range only after running it yourself.

---

## Configuration

| Key | Default | Description |
| --- | --- | --- |
| `root` | `<home>\Documents\deepseek-harness\archive-keeper` | User data root (digests, choices, trash) |
| `pollMs` | `30000` | Archive list polling interval in milliseconds |
| `maxRetryAttempts` | `3` | How many retries before the UI calls a session "failed" |

Optional environment variables:

| Variable | Description |
| --- | --- |
| `ARCHIVE_KEEPER_ROOT` | Overrides the data root (below `config.root`, above the built-in default) |
| `ARCHIVE_KEEPER_BIN` | Explicit keeper entry path (sandbox verification only) |
| `ARCHIVE_KEEPER_MAX_ATTEMPTS` | How many retries keeper actually performs, default `3`. **Keep it equal to `maxRetryAttempts`**, otherwise the UI and the background disagree |
| `ARCHIVE_KEEPER_PROFILE` | headless profile name used for digests |

> `root` points at **your data directory**, independent of where the plugin is installed.
> Upgrading or reinstalling the plugin will not touch existing data.

---

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/archive-keeper/list` | All digests + your choices + transcript/trash status |
| POST | `/archive-keeper/retry` | Retry one failed digest |
| POST | `/archive-keeper/retry-failed` | Retry every user session currently in `error` |
| POST | `/archive-keeper/delete-background-tasks` | Permanently delete a user conversation's background-task sessions after confirmation |
| GET | `/archive-keeper/customize` | Read labels and rules |
| POST | `/archive-keeper/tag` | Add/remove labels, label or unlabel sessions |
| POST | `/archive-keeper/rule` | Add/update/remove admission and auto-label rules |
| POST | `/archive-keeper/decide` | Record keep / summary-only, trashing the transcript as needed |
| POST | `/archive-keeper/restore` | Restore a transcript from the trash |
| POST | `/archive-keeper/hard-delete` | Delete both transcript and digest (into trash), moving to "deleted" |
| POST | `/archive-keeper/restore-deleted` | Restore a "deleted" item to its previous state |
| GET | `/archive-keeper/trash` | Trash listing (for confirming a purge) |
| POST | `/archive-keeper/empty-trash` | Actually purge the trash (irreversible, needs `confirm: true`) |
| POST | `/archive-keeper/drop-failed` | Remove a "failed" session from the archive list |

> Since v1.3.0 there is **no** `/run` and no `/retry`: extraction is fully automatic and the manual
> trigger was removed together with its button.

---

## Safety boundaries (important)

- **This plugin never deletes anything automatically.** Deletion only happens after you click it
  explicitly and confirm a second time.
- Deletion is a **move** to `trash/<session-id>__<timestamp>/`, not an erase. You can move it back.
- Every cleanup is logged to `state/purge-log.json` (original path, destination, byte size).
- **Emptying the trash is the only irreversible action**, and it double-confirms before removing
  digests along with transcripts.

---

## Layout

### Plugin package

```
dsh-archive-keeper/
  lib/index.js       Host half: archive watcher + HTTP routes
  lib/client.js      Browser half: the "Archive Keeper" panel
  lib/state.cjs      State machine / exclusive lock / digest I/O
  lib/keeper.cjs     Main flow: scan -> extract -> model digest -> persist
  lib/extract.cjs    Session file parsing (multi-frame zstd + thread extraction)
  lib/decisions.cjs  Keep/delete choices, trash, permanent delete
  lib/tags.cjs       Labels and custom value rules
  cordis.patch.yml   Bundle patch (inserts only its own row)
```

### User data directory (where `root` points)

```
archive-keeper/
  digests/<session-id>.json   Structured digest per archived session
  state/state.json            Processed-session record
  state/decisions.json        Your choices
  state/tags.json             Labels and rules (created on first customization)
  state/latest.json           Report from the most recent run
  state/purge-log.json        Cleanup log
  trash/<session-id>__<ts>/   Trashed transcripts (recoverable)
```

---

## CLI (without the UI)

```bash
node lib/keeper.cjs                 # incremental digest of new archives
node lib/keeper.cjs --all           # re-run everything
node lib/keeper.cjs --retry-failed  # also retry previously failed sessions
node lib/keeper.cjs --max-items 1   # stop after one session (what the host uses per round)
node lib/keeper.cjs --no-llm        # extract only, no model call (offline self-check)
node lib/keeper.cjs --no-purge      # do not auto-clean records whose transcript is gone
node lib/decisions.cjs list         # show current choices
```

---

## Model used for digests

Defaults to the `headless` profile. To use a different route, set the environment variable
`ARCHIVE_KEEPER_PROFILE=<profile-name>`.

---

## License

MIT
