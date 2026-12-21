# Nexus Office

An offline-first desktop office suite: Writer, Sheets, Slides, Files, Calendar and Sites, in one lightweight app.

- **No accounts, no cloud, no Nexus servers.** Documents live in your folders; app data lives in a local SQLite database.
- **Lightweight:** Rust core, Tauri 2 shell (uses the system webview instead of bundling Chromium), Svelte 5 UI.
- **AI (planned):** circle what you don't like and a commercial AI provider you connect edits only that part, as tracked changes.

## Status

Milestones 1 and 2 are done. The app opens on a dashboard where you create text files, CSV sheets and folders in `Documents/Nexus Office`, open any file with the system's default app, and return to recent items. Theme (system, light or dark) and recents persist in `nexus.db`.

| Milestone | Scope | Status |
|---|---|---|
| 0 | Rattle spike (verified engine, Linux x86-64 only) | Not started; needs a 32 GiB Linux machine |
| 1 | Desktop shell + SQLite persistence | Done |
| 2 | Design system: tokens, themes, components, dashboard | Done |
| 3 | Local database (workspaces, recents, metadata) | Next |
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
    lib/design-system/ tokens.css (colors, type, spacing) and base components
    lib/shell/         sidebar and dashboard parts
    lib/ipc.ts         typed wrappers around the Tauri commands
  src-tauri/src/       Rust backend: lib.rs (commands), db.rs (SQLite + migrations), library.rs (files)
docs/adr/              Architecture decision records
```

The UI is in Spanish. Colors come only from `tokens.css`, where each is written once as `light-dark(light, dark)`. An app is linked from the sidebar only once it works.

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
