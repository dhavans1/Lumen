# Glint

Bend the light. Wake every crystal. A neon, mobile-first logic puzzle for the browser.

Tap a mirror to rotate it and steer the beam from the light source into every crystal, while keeping the red shadow nodes dark. Prisms split the beam in two. Pinned mirrors are fixed.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

## Build

```bash
npm run build      # type-checks, verifies every level, outputs dist/
npm run preview
```

Deploys to Vercel as a static Vite site (build command `npm run build`, output `dist`).

## Levels

Levels live in `src/levels.ts` as small ASCII maps (legend in `src/engine.ts`).
`npm run check-levels` brute-forces every level and fails unless each has exactly one solution.
It also computes par (fewest taps), which sets the star rating.
`scripts/gen.ts` is a helper that generates candidate puzzles with a unique solution.
