# Lost Supermarket

A weirdcore, PS1-styled first-person walking sim set in an empty 3 AM supermarket — that turns into a chase. Built with [Three.js](https://threejs.org/), no game engine.

**▶ Play: https://ggoshaku.github.io/lost-supermarket/**

## The vibe

You wake up at the entrance of a deserted store. Fridges hum, muzak plays, a PA system mutters announcements you can't quite make out. Then you notice you're not alone.

The look is deliberately late-90s / early-2000s: low internal render resolution, vertex snapping, crunchy textures, heavy fog — with a gentle bloom on the lights.

## Gameplay

- Explore the aisles. Each is a real department (dairy, canned, frozen, drinks, meds, pet, toys, sauces, electronics…) stocked with 3D products and dollar price tags.
- A **figure** hunts you. It crawls while you look at it and rushes when you look away — keep it in view.
- **Survive 90 seconds → Victory.** Get caught → Game Over.

## Controls

| Action | Keys |
| --- | --- |
| Move | `W` `A` `S` `D` or arrow keys |
| Look | Mouse (click to capture) |
| Run | `Shift` |
| Mouse sensitivity | `Ctrl + [` / `Ctrl + ]` |
| Release mouse | `Esc` |

> Tip: if a browser extension like Vimium swallows keys, this game focuses a hidden input on start so the extension drops into insert-mode and lets keys through.

## Tech

- **Three.js** + `PointerLockControls`, no engine.
- **InstancedMesh** for the thousands of shelf products (a handful of draw calls → stays at 60fps).
- Procedural + photo (CC0) textures; per-instance UV offsets pick each product's label.
- **Web Audio API** for all ambience — fridge hum, muzak, footsteps, distant clatter and garbled PA — plus a looping soundtrack.
- Post-processing bloom via `EffectComposer` / `UnrealBloomPass`.
- **Vite** build, deployed to GitHub Pages (`base: './'`).

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
```

Deploys automatically to GitHub Pages on push to `main` (`.github/workflows/deploy.yml`).
