# Nexus Office

An offline-first desktop office suite: Writer, Sheets, Slides, Files, Calendar and Sites, in one lightweight app.

- **No accounts, no cloud, no Nexus servers.** Documents live in your folders; app data lives in a local SQLite database.
- **Lightweight:** Rust core, Tauri 2 shell (uses the system webview instead of bundling Chromium), Svelte 5 UI.
- **AI (planned):** circle what you don't like and a commercial AI provider you connect edits only that part, as tracked changes.

## Status

Milestone 1 (desktop shell + local persistence) is done: the app opens a window, creates `nexus.db` in the OS app-data folder, runs schema migrations, and persists the light/dark theme.

| Milestone | Scope | Status |
|---|---|---|
| 0 | Rattle spike (verified engine, Linux x86-64 only) | Not started; needs a 32 GiB Linux machine |
| 1 | Desktop shell + SQLite persistence | Done |
| 2 | Design system | Next |
| 3 | Local database (workspaces, recents, metadata) | |
| 4 | Nexus Files | |
| 5 | Nexus Writer | |
| 6 | Nexus Sheets (formula engine in Rust, Rattle twin on Linux) | |
| 7 | Nexus Slides | |
| 8 | Nexus Calendar | |
| 9 | Nexus Sites | |
| 10 | Circle-to-edit with AI | |

## Layout

```
apps/desktop/          Tauri app
  src/                 Svelte 5 + TypeScript UI (SvelteKit, static SPA)
  src-tauri/src/       Rust backend: lib.rs (commands), db.rs (SQLite + migrations)
docs/adr/              Architecture decision records
```

Folders for later milestones (`crates/nexus-core`, `rattle/`, `protocol/`) are added when their milestone starts.

## Develop

Prerequisites: Rust (stable), Node 22+, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. On Ubuntu/Debian:

```sh
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```sh
cd apps/desktop
npm ci
npm run check                     # Svelte + TypeScript type check
(cd src-tauri && cargo test)      # Rust tests (database)
npm run tauri dev                 # run the app with hot reload
npm run tauri build               # release build + installers
```

The database is created at the OS app-data folder for `app.nexus.office` (on Linux, `~/.local/share/app.nexus.office/nexus.db`).
