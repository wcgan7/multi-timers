# multi-timers

A multi-timer web app for tracking tea steeping times, built with React and TypeScript.

## Layout

The app displays six tea timers in a responsive CSS Grid layout:

| Breakpoint | Columns | Layout |
|---|---|---|
| Default (>768px) | 3 | 3×2 grid |
| Tablet (≤768px) | 2 | 2×3 grid |
| Mobile (≤480px) | 1 | 1×6 stacked |

Each timer cell maintains a square aspect ratio. The grid is horizontally centered with a maximum width of 960px.

## Components

- **TimerGrid** — Responsive CSS Grid container that reads timers from context and renders a `TimerCell` for each.
- **TimerCell** — Individual timer display (placeholder; to be expanded with ring, controls, and labels).
- **TimerRing** — SVG ring component that visualises countdown progress.

## Development

```bash
npm install
npm run dev       # Start dev server
npm run build     # Type-check and build
npm run lint      # Run ESLint
npm test          # Run tests
```
