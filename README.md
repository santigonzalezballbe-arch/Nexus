# Nexus Office

An offline-first desktop office suite: Writer, Sheets, Slides, Files, Calendar and Sites, in one lightweight app.

- **No accounts, no cloud, no Nexus servers.** Documents live in your folders; app data lives in a local SQLite database.
- **Lightweight:** Rust core, Tauri 2 shell (uses the system webview instead of bundling Chromium), Svelte 5 UI.
- **AI (planned):** circle what you don't like and a commercial AI provider you connect edits only that part, as tracked changes.

## Status

Milestones 1 to 9 are done. The app opens on a dashboard with quick create and recent items. Files manages `Documents/Nexus Office` and any folder you add. Settings has the theme and backup and restore of `nexus.db`. Writer edits `.nxdoc` files (JSON) with autosave, imports `.docx`, `.html`, `.txt` and `.md`, and exports PDF and HTML. Sheets edits `.nxsheet` files (JSON) with formulas (Spanish or English names), charts, filters and several sheets, imports `.xlsx`, `.ods` and `.csv`, and exports `.xlsx`. Slides edits `.nxslides` files (JSON) with layouts, themes, shapes, images and speaker notes, presents full screen, and exports PDF and `.pptx`. Calendar keeps events, repetitions, reminders and tasks in `nexus.db`, with month, week and day views; reminders need the app to be open. Sites edits folders with `.html` and `.css` files, by clicking on the page or in the code, and never runs the scripts of a page.

| Milestone | Scope | Status |
|---|---|---|
| 0 | Rattle spike (verified engine, Linux x86-64 only) | Not started; needs a 32 GiB Linux machine |
| 1 | Desktop shell + SQLite persistence | Done |
| 2 | Design system: tokens, themes, components, dashboard | Done |
| 3 | Local database (workspaces, recents, metadata) | Done |
| 4 | Nexus Files | Done |
| 5 | Nexus Writer | Done |
| 6 | Nexus Sheets (formula engine in Rust) | Done |
| 7 | Nexus Slides | Done |
| 8 | Nexus Calendar | Done |
| 9 | Nexus Sites | Done |
| 10 | Circle-to-edit with AI | Next |

## Layout

```
crates/nexus-core/     spreadsheet model and formula engine, no dependency on Tauri
apps/desktop/          Tauri app
  src/                 Svelte 5 + TypeScript UI (SvelteKit, static SPA)
    lib/design-system/ tokens.css (colors, type, spacing) and base components
    lib/shell/         sidebar and dashboard parts
    lib/ipc.ts         typed wrappers around the Tauri commands
  src-tauri/src/       Rust backend: lib.rs (commands), db.rs (SQLite + migrations),
                       library.rs (file operations), files.rs (their commands),
                       sheets.rs (spreadsheet commands), excel.rs (.xlsx, .ods, .csv),
                       calendar.rs (events, tasks and reminders),
                       sites.rs (web pages and the nxsite: scheme for their images and styles)
  e2e/                 tests that drive the real app window (Linux)
docs/adr/              Architecture decision records
```

The UI is in Spanish. Colors come only from `tokens.css`, where each is written once as `light-dark(light, dark)`. An app is linked from the sidebar only once it works.

Folders for later milestones (`rattle/`, `protocol/`) are added when their milestone starts.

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
(cd src-tauri && cargo test --workspace) # Rust tests
xvfb-run npm run e2e              # end-to-end tests (Linux; needs webkit2gtk-driver and xvfb)
npm run tauri dev                 # run the app with hot reload
npm run tauri build               # release build + installers
```

The database is created at the OS app-data folder for `app.nexus.office` (on Linux, `~/.local/share/app.nexus.office/nexus.db`).
