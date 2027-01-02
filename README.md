<p align="center">
  <img src="./public/assets/aistudio/bloxd_studio_logo_9c6320de.png" alt="Bloxd Studio Logo" width="96" />
</p>

<h1 align="center">Bloxd Studio</h1>

<p align="center">
  A 3D world builder, schematic designer, and script editor for <strong>Bloxd.io</strong>.
</p>
<h2>Preview: https://fictional-sniffle-4j5vgq9v5r54hv75-3000.app.github.dev/</h2>
---

## Features

- **3D Voxel Editor** — Build with Pencil, Box Fill, Hollow Box, Wall, Eraser, Fill Replace, Color/Block Picker, Sphere, Cylinder, and Staircase tools with Undo/Redo history and customizable sky presets (Day, Sunset, Night, Cyber Void, Autumn, Dreamy).
- **Explorer & Properties Panels** — Organize `Workspace`, `Baseplate`, `SpawnLocation`, folders, scripts (JS/TS), shop items, and monetisation callbacks with quick filtering and property editing.
- **Play Solo Mode** — Test your world and run scripts directly in the viewport with runtime error tracking.
- **Monaco Script Editor** — Dark-themed code editor with `@bloxd` and `@plugins` TypeScript declarations, formatting, find/replace, comment toggling, and ready-to-use templates (checkpoints, launch pads, chat commands, parkour timer, interactions, monetisation).
- **Bloxd Studio AI** — Built-in side dock assistant that plans step by step, generates and edits Bloxd GameApi scripts, builds voxel structures directly onto `Place1`, and helps debug errors.
- **Prefabs & Community Gallery** — Stamp pre-built structures or load starter community worlds (Parkour/Obby, Creative, Arenas, Nature).
- **Offline Block Textures** — Procedural in-memory block textures eliminate external rate-limiting bursts and keep the palette fast and responsive.
- **Export & Converter** — Save complete projects as `.bx` or convert them into a single `.bloxdschem` schematic plus `.js`/`.ts` scripts and downloadable ZIP bundles.
- **Desktop Downloads** — Packaging tools for Windows (10/11) and macOS (Apple Silicon & Intel), with Linux coming next.

## Getting Started

### Prerequisites

- **Node.js** 18+

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

### Development

```bash
npm run dev
```

The server starts on `http://localhost:3000`.

### Build & Production

```bash
npm run build
npm run start
```

### Type Check

```bash
npm run lint
```

## Project Structure

```text
├── public/
│   ├── assets/aistudio/         # Bloxd Studio logo and media assets
│   └── bloxd-node-modules/      # @bloxd & @plugins TypeScript declarations
├── src/
│   ├── components/studio/       # TopRibbon, Viewport3D, Explorer, Properties,
│   │                            # PaletteBar, ScriptEditorPane, AIAssistantPanel, modals
│   ├── data/                    # Block definitions, prefabs, starter scripts, API catalog
│   ├── types/                   # Shared Bloxd Studio TypeScript types
│   ├── utils/                   # .bx format, schematic tools, runtime, offline textures,
│   │                            # Monaco setup, Windows/macOS packaging helpers
│   ├── App.tsx                  # Main studio workspace shell
│   └── main.tsx                 # React entry point
├── server.ts                    # Express server with API routes & Vite dev middleware
└── package.json
```

## Desktop App Packages

Use the **DOWNLOAD** tab in the studio ribbon to grab desktop bundles:

- **Windows** — `.zip` installer for Windows 10/11 (x64) plus an Electron `.exe` builder.
- **macOS** — `.zip` bundle creating `/Applications/Bloxd Studio.app` plus a universal `.dmg` builder.
- **Linux** — Coming soon.

## License

This project is intended for creating custom worlds, schematics, and scripts for Bloxd.io.
