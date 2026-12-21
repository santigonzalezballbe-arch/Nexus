# 0001: Rust + Tauri 2 + Svelte + SQLite

Date: 2026-12-21. Status: accepted.

## Decision

- **Shell:** Tauri 2. Uses the OS webview (WebView2, WKWebView, WebKitGTK), so the release binary is about 8 MB instead of bundling Chromium.
- **Core:** Rust. Document models, formula engine, file access and the database live in Rust and are exposed to the UI as typed Tauri commands.
- **UI:** Svelte 5 + TypeScript (SvelteKit in static SPA mode). Compiles to small, framework-light JavaScript; chosen over React for size and speed.
- **Persistence:** SQLite via `rusqlite` with the `bundled` feature (no system SQLite needed). Migrations are numbered SQL tracked by `PRAGMA user_version`. The UI never touches SQL directly.
- **Rattle:** Anthropic's Rattle (github.com/anthropics/rattle) is an unmaintained research preview that only targets x86-64 Linux and has no UI layer. It is limited to an optional, verified engine run as a sidecar process on Linux, with a Rust twin shipping on every OS. See the feasibility study.

## Consequences

- Webview rendering differs per OS; editors must be tested on all three.
- A fully native Rust UI (as in Zed) would be faster still, but rich-text and grid editing would cost far more to build. Hot paths move into Rust as needed.
