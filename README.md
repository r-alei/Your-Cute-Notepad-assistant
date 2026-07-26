# Your Cute Notepad Assistant — Ralle

Ralle is a cozy Windows desktop companion that lives just above the taskbar and keeps daily routines, tiny ideas, and notes close at hand.

<p align="center">
  <img src="public/pets/masters/roli-master.png" alt="Roli" width="130">
  <img src="public/pets/masters/rufi-master.png" alt="Rufi" width="130">
  <img src="public/pets/masters/reli-master.png" alt="Reli" width="130">
  <img src="public/pets/masters/rumi-master.png" alt="Rumi" width="130">
</p>

## Features

- Four selectable animated companions: **Roli, Rufi, Reli, and Rumi**
- Compact, transparent, borderless, always-on-top Windows widget
- Taskbar-hugging pet mode
- Slide-up quick card and expanded notebook views
- **Today** view with:
  - Optional times
  - Daily checklist
  - Progress indicator
  - Completion state scoped to each calendar day
- **Tiny Ideas** view for free-form thoughts
- Colored tags, editing, and deletion
- Local SQLite storage
- System tray show/hide and quit actions
- Optional Windows startup integration
- Reduced-motion accessibility support

## Preview

The pet opens in a compact widget near the bottom-right corner. Clicking it reveals the quick notebook card; the expand button opens the full notebook and character selector.

## Technology

- [Tauri 2](https://tauri.app/)
- Rust + `rusqlite`
- React 19 + TypeScript
- Tailwind CSS 4
- Vite
- Lottie + CSS character animations

## Requirements

Development currently targets Windows.

- Node.js 20 or newer
- Rust stable with the MSVC toolchain
- Microsoft C++ Build Tools
- WebView2 Runtime

## Development

Install dependencies:

```powershell
npm install
```

Run the real desktop application:

```powershell
npm run tauri dev
```

Run only the browser preview:

```powershell
npm run dev
```

The browser preview uses `localStorage`. The Tauri application uses SQLite and enables the real transparent window, tray, positioning, and autostart behavior.

## Verification

Frontend type-check and build:

```powershell
npm run build
```

Rust tests:

```powershell
cd src-tauri
cargo test
```

The backend tests cover:

- Legacy database migration
- Daily completion isolation between calendar days
- Date and time validation

## Windows Build

Create release installers:

```powershell
npm run tauri build
```

Generated installers are written under:

```text
src-tauri/target/release/bundle/nsis/
src-tauri/target/release/bundle/msi/
```

Close any running Ralle development process before building; Windows may otherwise lock the executable.

## Data and Privacy

Ralle is local-first. Notes, routines, ideas, tags, and completion history are stored in `ralle.db` inside the Tauri application data directory. No cloud account or remote database is required.

## Project Guide

See [codebase.md](codebase.md) for:

- Directory and file responsibilities
- React ↔ Rust data flow
- SQLite schema and migrations
- Tauri command reference
- Pet asset and animation structure
- Common modification paths

## Repository Structure

```text
src/                       React and TypeScript frontend
public/pets/masters/       Final character assets
src-tauri/src/lib.rs       SQLite, commands, tray, and window behavior
src-tauri/tauri.conf.json  Desktop and installer configuration
codebase.md                Detailed codebase map
```
