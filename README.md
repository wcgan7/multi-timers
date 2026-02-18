# multi-timers

A PWA for managing multiple tea brewing timers with accurate countdowns,
visual progress rings, and audio/visual alerts on completion.

## Features

- **Multiple concurrent timers** — six preset tea types, each with an
  independent countdown.
- **Web Worker timing** — accurate wall-clock countdowns that survive tab
  switches and device sleep, with a main-thread fallback.
- **SVG progress ring** — smooth 60 fps animation via `requestAnimationFrame`
  interpolation between Worker ticks.
- **Screen Wake Lock** — keeps the display on while any timer is running
  (browsers supporting the Wake Lock API).
- **Completion alerts**
  - *Audio*: A short three-tone ascending beep generated via the Web Audio
    API (no external audio files). Plays automatically when a timer reaches
    zero — autoplay is permitted because the user has already interacted
    with the page (tapping Start).
  - *Visual*: The finished timer's ring pulses (scale) and glows (drop-shadow)
    in a repeating CSS animation to attract attention.
  - *Background resume*: If a timer expired while the app was
    suspended/backgrounded, the alert sound plays immediately when the app
    returns to the foreground and the finished state is detected. This also
    covers full page reloads — timers reconciled to `finished` on load
    trigger the alert on first render.
- **localStorage persistence** — timer state is saved on every change and
  reconciled on reload so timers survive page refreshes.
- **Long-press gesture** — detected via pointer events for future settings
  access.
- **PWA support** — installable as a standalone app with offline caching via
  `vite-plugin-pwa`. Uses Workbox `generateSW` to precache all static assets
  (JS, CSS, HTML, images). The service worker auto-updates in the background.
  Includes a web app manifest with PNG icons (192px, 512px) and an SVG icon,
  plus Apple touch icon for iOS. The viewport disables user scaling for tablet
  kiosk use.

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
npm run dev          # Start Vite dev server
npm run build        # Type-check (tsc) + production build
npm run lint         # ESLint
npm test             # Run tests once (Vitest)
npm run test:watch   # Watch mode
```

## Architecture

| Layer | File(s) | Purpose |
|---|---|---|
| App Shell | `src/App.tsx`, `src/App.module.css`, `src/main.tsx` | Root layout, global styles (warm/dark theme), service worker registration |
| PWA | `vite.config.ts`, `index.html`, `public/pwa-*.png` | Manifest, Workbox precaching, icons, Apple meta tags |
| State | `src/context/TimerContext.tsx`, `src/types/timer.ts` | React Context + useReducer, localStorage persistence |
| Timing | `src/hooks/useTimer.ts`, `src/workers/timer.worker.ts` | Singleton Web Worker (250 ms tick), visibility recovery |
| Animation | `src/hooks/useTimerAnimation.ts` | 60 fps rAF interpolation for smooth ring drain |
| Ring | `src/components/TimerRing/` | Pure SVG ring with progress + finished animation |
| Alerts | `src/hooks/useTimerAlert.ts`, `src/utils/alertSound.ts` | Audio (Web Audio API) + visual alerts on timer finish |
| Wake Lock | `src/hooks/useWakeLock.ts` | Screen Wake Lock management |
| Gestures | `src/hooks/useLongPress.ts` | Long-press detection via pointer events |
