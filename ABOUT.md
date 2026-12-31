<p align="center">
  <img src="./public/assets/aistudio/bloxd_studio_logo_9c6320de.png" alt="Bloxd Studio Logo" width="96" />
</p>

<h1 align="center">About Bloxd Studio</h1>

<p align="center">
  <strong>Bloxd Studio - World Builder &amp; Schematic Designer</strong>
</p>

---

## Overview

**Bloxd Studio** is a desktop-style 3D editor crafted specifically for **Bloxd.io** creators. It combines a familiar tabbed ribbon workflow, Explorer and Properties docks, a full Monaco script editor, and an interactive AI pair programmer so you can design worlds, write game logic, and export publish-ready schematics in one place.

## What It Is Built For

- **World & Map Creators** — Quickly block out parkour courses, arenas, hubs, cottages, and sky islands with multi-block sculpting tools and instant prefabs.
- **Scripters & Game Mode Designers** — Author JavaScript and TypeScript powered by Bloxd's `GameApi`, complete with `@bloxd` and `@plugins` typings, `tick` loops, interaction prompts, shop helpers, and monetisation events.
- **Fast Iteration** — Test ideas with Play Solo mode, inspect errors directly from the workspace, and run build scripts straight onto `Place1` with Undo/Redo support.
- **Portable Projects** — Export everything in a single `.bx` project archive or convert to `.bloxdschem` alongside clean `.js`/`.ts` files ready for Bloxd.io.

## Design Philosophy

1. **Dark, Focused Workspace** — Styled with a dark `#121214` / `#18181b` aesthetic inspired by Bloxd.io so voxels, textures, and code stand out clearly.
2. **Snappy & Self-Contained** — Procedural in-memory textures prevent network rate limits and ensure the editor stays fast across desktop browsers and packaged apps.
3. **Creator-First Tooling** — Every panel—from the ribbon tabs to the Monaco preview cards inside Bloxd Studio AI—is built to get ideas into the 3D world with minimal friction.

## Tech Stack

- **Frontend** — React 19, TypeScript, Vite, Tailwind CSS
- **3D Engine** — Three.js
- **Code Editor** — Monaco Editor (`@monaco-editor/react`)
- **Backend & Packaging** — Node.js, Express, JSZip, dotenv
- **Icons & Effects** — Lucide Icons, Font Awesome, canvas-confetti

## Platform Support

| Platform | Status |
| :--- | :--- |
| Web (Browser) | Available |
| Windows 10 / 11 | Available |
| macOS (Apple Silicon & Intel) | Available |
| Linux | Coming Soon |

## More Information

For installation steps, environment configuration, and repository layout, see [README.md](./README.md).
