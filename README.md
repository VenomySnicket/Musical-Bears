# Musical Bears — Puzzle Tundra & Battle Bear Flag

A 3D web game for **Musical Bears: A Let Me Out! CryptoBears Musical** built with **Three.js + React Three Fiber + Tone.js + TypeScript + Vite**.

## Features
- **Live OpenSea Catalog (`src/data/liveCatalog.json`):** Seeded with real bears (`lmo-cryptobears` & `-lmo-cryptobears`), comedic **Shirley, Though?** enemies (`shirley-`), and **Let Me Out Productions** ownership tokens (`-letmeout-productions-ownership`).
- **4-Sided Portrait Block-Head Bears:** Full bear artwork UV-mapped on all 4 vertical sides of the head, with live canvas color sampling so each bear's body responds to its portrait palette.
- **Body Archetypes & Proportions:** Normal bear, **Koala** (joke), Gummy, Teddy, Anime Villain — plus Yogi-and-little-one width & height scaling.
- **3D Pop-Out Traits & Animated Glow:** Hat, Glasses, and Goatee pop out in 3D on static bears; Animated bears emit a special pulsing glow instead.
- **Legacy-Only Materials:** **Gold, Silver, Gemstone, Nebula, and Watercolor** bodies are strictly reserved for Legacy bears (co-published from a regular bear).
- **Level 1 — *The Puzzle Tundra*:** Hibernation cavern wake-up → painterly tundra snowfield, color-bleeding footprints, 3 spatial multi-song zones, collectible Song Shards, Shirley enemies, LMO size-morph finds, and an Echo-Lock musical puzzle gate.
- **3D *Battle Bear Flag* (PFBBF):** Fixed regulation field size with a subtle gradual hill crowned by the **Union Zone Gazebo**, Flag Belts, **Ranked (clean field)** vs **Custom (user obstacles)**, and a tactical **Wheelchair Mode** (slower speed, tighter pivot defense, downhill surge).
- **Jukebox & Bear Market Merch Atelier:** Replay unlocked song motifs, link to the official pilot musical, and preview your active bear across official wiki merch with live `X / 1,000` edition counts.

## Quick Start
```bash
npm install
npm run dev
```

## Build
```bash
npm run typecheck
npm run build
```
