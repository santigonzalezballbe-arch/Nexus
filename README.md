# Nexus Office

An offline-first desktop office suite: Writer, Sheets, Slides, Files, Calendar and Sites, in one lightweight app.

- **No accounts, no cloud, no Nexus servers.** Documents live in your folders; app data lives in a local SQLite database.
- **Lightweight:** Rust core, Tauri 2 shell (uses the system webview instead of bundling Chromium), Svelte 5 UI.
- **AI only if you connect it:** circle what you don't like, and Claude, OpenAI or Gemini, with your own API key, proposes a change to that part. You accept or discard it, and it learns from that.

## Status

Milestones 1 to 12 are done. The app opens on a dashboard with quick create and recent items. Files manages `Documents/Nexus Office` and any folder you add. Settings has the theme and backup and restore of `nexus.db`. Writer edits `.nxdoc` files (JSON) with autosave, templates, text styles, bundled and installed fonts, an index and an offline spell checker (Spanish, Catalan, English, French and Portuguese), imports `.docx`, `.html`, `.txt` and `.md`, and exports PDF, Word and HTML. Sheets edits `.nxsheet` files (JSON) with formulas (Spanish or English names), charts, filters, table styles, joined cells, frozen panes and several sheets, imports `.xlsx`, `.ods` and `.csv`, and exports `.xlsx`. Slides edits `.nxslides` files (JSON) with layouts, themes, shapes, tables, images and speaker notes, presents full screen, and exports PDF and `.pptx`. Diagrams edits `.nxdiagram` files (JSON) with shapes for flowcharts, UML classes, database tables, use cases and sequences, links that find their way and follow the shapes, and automatic layout, and exports PNG, PDF and SVG. Every app offers templates when a file is created. PDF reads files, adds notes, drawings, images and a signature, and arranges, joins and extracts pages. Calendar keeps events, repetitions, reminders and tasks in `nexus.db`, with month, week and day views; reminders need the app to be open. Sites edits folders with `.html` and `.css` files, by clicking on the page or in the code, and never runs the scripts of a page. It starts from whole websites, adds ready-made sections, changes the colors and fonts of every page at once, and lists what is left to do before publishing. F1 lists the shortcuts of every app, and Ctrl+K finds files and actions.

Ctrl+J in Writer, Slides and Sites circles a part of the document, to change it by hand or ask the AI. A proposal is shown in place, and saved only when it is accepted. The API key lives in the keychain of the system. As an experiment that is off until the user accepts it in Settings, it can use the Claude Code of the computer instead: the app only starts that program, without tools, and never reads its sign-in. The terms of Anthropic ask other apps for an API key, so it is only for personal use, at the user's own risk. A request sends the circled part, some text around it (in Sites, the style sheets too) and the last answers of the user to earlier proposals.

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
| 10 | Circle-to-edit with AI | Done |
| 11 | Nexus Diagrams | Done |
| 12 | PDF viewer and tools | Done |

## Layout

```
crates/nexus-core/     spreadsheet model and formula engine, no dependency on Tauri
apps/desktop/          Tauri app
  src/                 Svelte 5 + TypeScript UI (SvelteKit, static SPA)
    lib/design-system/ tokens.css (colors, type, spacing) and base components
    lib/shell/         sidebar, dashboard parts, shortcuts and command palette
    lib/ai/            circle and edit: the drawing, the panel and the connection; each app has a circle.ts
    lib/ipc.ts         typed wrappers around the Tauri commands
  src-tauri/src/       Rust backend: lib.rs (commands), db.rs (SQLite + migrations),
                       library.rs (file operations), files.rs (their commands),
                       sheets.rs (spreadsheet commands), excel.rs (.xlsx, .ods, .csv),
                       calendar.rs (events, tasks and reminders),
                       sites.rs (web pages and the nxsite: scheme for their images and styles),
                       pdf.rs (reads and saves PDF files, whose contents the UI prepares),
                       spelling.rs and fonts.rs (dictionaries and the fonts of the computer),
                       ai.rs (requests to Claude, OpenAI and Gemini),
                       claude_code.rs (the experimental option)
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
npm run e2e                       # end-to-end tests (Linux; needs webkit2gtk-driver and xvfb)
npm run tauri dev                 # run the app with hot reload
npm run tauri build               # release build + installers
```

The database is created at the OS app-data folder for `app.nexus.office` (on Linux, `~/.local/share/app.nexus.office/nexus.db`).

## PDF

[pdf.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) draws the pages and [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (MIT) writes the changes, both inside the app. Notes are saved as standard annotations, so other readers show them and Nexus can still edit them. A file is written only when the user saves. Files with a password, or that pdf-lib cannot write, open to read only. Deleting pages makes a new file, which leaves out the index and the forms of the old one. The signature tool places an image, not a digital signature with a certificate.

## Fonts and dictionaries

The fonts come from [Fontsource](https://fontsource.org), under the SIL Open Font License or Apache 2.0. The spelling dictionaries come from the [`dictionary-*` packages](https://github.com/wooorm/dictionaries), each with its own license: Spanish (GPL, LGPL or MPL), Catalan (GPL or LGPL), English (MIT and BSD), French (MPL) and Portuguese (GPL, LGPL or MPL). They are used unchanged.
