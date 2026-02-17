# Plan: Multi-Timer Web App for Milk Tea Business

## Overview

A visually pleasing multi-timer web app with a 3×2 grid of circular countdown timers, designed for daily tea-brewing operations in a milk tea shop. Each timer displays a labeled SVG ring with a digital countdown. Interactions: single click to start/pause, double-click to reset, right-click or long-press to adjust settings.

## Repo Starting State

The repository contains only `README.md` (one line: `# multi-timers`). There is no package.json, no framework, no source code. Everything must be scaffolded from scratch.

## Tech Stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | React 19 + TypeScript | Rich SVG/hook ecosystem, strong typing |
| Build Tool | Vite 6 | Fast HMR, zero-config CSS Modules, PWA plugin |
| Styling | CSS Modules | Scoped styles, zero runtime cost, good for SVG animation |
| Circular Timers | Custom SVG (`stroke-dasharray` / `stroke-dashoffset`) | Lightweight, resolution-independent, full control |
| Timer Engine | Web Worker + absolute timestamps | Accurate even in background tabs on iPad Safari |
| State Management | `useReducer` + React Context | Zero-dependency, fits flat component tree |
| PWA | `vite-plugin-pwa` | Offline-capable, installable to tablet home screen |
| Testing | Vitest + React Testing Library | Vite-native, fast |

**Production dependencies**: `react`, `react-dom` only. All timer logic, SVG rendering, gesture handling, and layout use standard web APIs and React hooks.

## Project Structure

```
/
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
├── public/
│   └── favicon.svg
└── src/
    ├── main.tsx                         # Entry point, PWA registration
    ├── App.tsx                          # Root: provides TimerContext, renders TimerGrid
    ├── App.module.css                   # Global layout, body styles
    ├── types/
    │   └── timer.ts                     # TimerState, TimerConfig, TimerAction
    ├── data/
    │   └── presets.ts                   # Default tea presets (name, duration, color)
    ├── context/
    │   └── TimerContext.tsx             # useReducer + Context provider & consumer hook
    ├── hooks/
    │   ├── useTimer.ts                  # Core timer logic (start/pause/reset, timestamps)
    │   ├── useTimerAnimation.ts         # rAF loop for smooth SVG ring interpolation
    │   └── useLongPress.ts             # Long-press detection for mobile settings trigger
    ├── workers/
    │   └── timer.worker.ts             # Web Worker for background-tab-safe ticking
    ├── components/
    │   ├── TimerGrid/
    │   │   ├── TimerGrid.tsx           # CSS Grid container (3×2, responsive)
    │   │   └── TimerGrid.module.css
    │   ├── TimerCell/
    │   │   ├── TimerCell.tsx           # Single timer: ring + label + countdown + interactions
    │   │   └── TimerCell.module.css
    │   ├── TimerRing/
    │   │   ├── TimerRing.tsx           # Pure SVG circle (background track + progress arc)
    │   │   └── TimerRing.module.css
    │   └── SettingsModal/
    │       ├── SettingsModal.tsx        # Popover for adjusting label, duration, color
    │       └── SettingsModal.module.css
    └── utils/
        └── formatTime.ts               # mm:ss formatting helper
```

## Core Types

```typescript
interface TimerConfig {
  id: string;
  label: string;           // e.g. "Oolong", "Black Tea"
  durationSeconds: number; // total brew time
  color: string;           // ring color, e.g. "#8B4513"
}

interface TimerState extends TimerConfig {
  status: 'idle' | 'running' | 'paused' | 'finished';
  remainingSeconds: number;
  endTimestamp: number | null; // absolute ms (Date.now()-based) when timer will reach 0
}

type TimerAction =
  | { type: 'START'; id: string }
  | { type: 'PAUSE'; id: string }
  | { type: 'RESET'; id: string }
  | { type: 'TICK'; id: string; remaining: number }
  | { type: 'FINISH'; id: string }
  | { type: 'UPDATE_SETTINGS'; id: string; settings: Partial<TimerConfig> };
```

## Default Tea Presets

Six presets populate the default 3×2 grid:

| Label | Duration | Color |
|---|---|---|
| Black Tea | 3:00 | `#1a1a2e` |
| Green Tea | 2:00 | `#2d6a4f` |
| Oolong Tea | 4:00 | `#8B4513` |
| Jasmine Tea | 2:30 | `#f4a261` |
| Earl Grey | 3:30 | `#4a4e69` |
| Matcha | 1:30 | `#588157` |

## Background / Inactive Tab / iPad Behavior Strategy

This is the most critical architectural concern. On iPad Safari, JavaScript execution is throttled or fully suspended in multiple scenarios. The solution is a **multi-layered defense** approach:

### Problem Matrix

| Scenario | Impact | Solution |
|---|---|---|
| Background tab (Safari in foreground) | Main-thread `setInterval` throttled to 1s minimum, eventually 30-60s | **Web Worker ticks** (Worker timers are NOT throttled in background tabs while Safari remains in foreground) |
| App backgrounded (user switches apps) | ALL JS suspended after ~5 seconds (main thread AND Web Workers) | **Absolute timestamps + recalculate on resume**. `Date.now()` is correct when execution resumes |
| Screen locked | ALL JS suspended (identical to app backgrounded) | Same as above — timestamps correct on wake |
| PWA killed by iOS memory pressure | Process terminated entirely | **localStorage persistence** of `endTimestamp` — restore on cold start |
| bfcache restore | Page frozen, restored from cache | **`pageshow` event handler** recalculates from timestamps |

### Implementation: Three-Tier Architecture

**Tier 1: Web Worker for Background-Tab Accuracy**
- A dedicated Web Worker runs `setInterval` at 250ms
- Worker posts `{ type: 'tick', now: Date.now() }` messages to the main thread
- Main thread computes `remaining = max(0, endTimestamp - now)` — never counts ticks
- Worker timers are immune to main-thread throttling in background tabs (while the browser app itself remains in foreground)
- Worker is shared across all 6 timers (single Worker, one interval)
- **Important iOS nuance**: When the entire Safari/PWA app is backgrounded (user switches to another app), iOS suspends both the main thread AND Web Workers. This is an OS-level constraint with no workaround. The absolute-timestamp architecture handles this gracefully.

**Tier 2: Visibility/Focus Event Handlers for App Resume**
- Listen to `visibilitychange`, `pageshow`, and `focus` events
- On any resume event, immediately recalculate all timer displays from `Date.now()`
- This handles the "JS was fully suspended" scenarios (app backgrounded, screen locked)
- Using all three events provides belt-and-suspenders coverage for Safari/PWA quirks

**Tier 3: localStorage Persistence for Cold Start Recovery**
- When a timer starts, persist `{ id, endTimestamp, status }` to localStorage
- On app load, check localStorage for any active timers with `endTimestamp > Date.now()`
- Restore those timers to their correct remaining time
- If `endTimestamp < Date.now()`, the timer has already expired — show finished state and trigger alert

### Screen Wake Lock API

- When any timer is running and the page is visible, request a screen wake lock via `navigator.wakeLock.request('screen')` to prevent iPad auto-lock
- Re-acquire the wake lock on `visibilitychange` → visible (it auto-releases when page is hidden)
- Gracefully degrade if the API is unavailable (older iOS versions)
- **Status**: Fully supported in Safari 16.4+. As of Safari 18.4 (iOS/iPadOS 18.4), also works in Home Screen Web Apps (standalone PWAs). This is the primary mitigation strategy — keeping the screen awake means the app stays in the foreground and timers run uninterrupted.

### Why NOT `performance.now()`

`performance.now()` uses a monotonic clock that does **not advance during process suspension**. If the iPad suspends the app for 5 minutes, `performance.now()` will be 5 minutes behind reality. All timestamp math must use `Date.now()` (wall-clock time).

## Implementation Steps

### Step 1: Project Scaffolding
- Initialize Vite + React + TypeScript project via `npm create vite@latest`
- Configure `tsconfig.json` with strict mode
- Install dev dependencies: `vite-plugin-pwa`, `vitest`, `@testing-library/react`, `jsdom`
- Configure `vite.config.ts` with React plugin and PWA plugin
- Create directory structure (`src/types/`, `src/hooks/`, `src/components/`, `src/workers/`, etc.)
- Verify `npm run dev` starts successfully

### Step 2: TypeScript Types & Default Preset Data
- Define `TimerConfig`, `TimerState`, `TimerAction` types in `src/types/timer.ts`
- Create `src/data/presets.ts` with 6 default tea presets (name, duration, color)
- Create `src/utils/formatTime.ts` (converts seconds to `mm:ss` string)

### Step 3: Timer State Management (Context + Reducer)
- Implement `timerReducer` handling all `TimerAction` cases in `src/context/TimerContext.tsx`
- Create `TimerProvider` component wrapping `useReducer` — initializes state from the 6 presets
- Export `useTimerContext()` custom hook for consuming components
- Persist timer configurations to `localStorage` so customized labels/durations survive page reloads
- On load, restore any running/paused timers from localStorage using absolute timestamps

### Step 4: Web Worker Timer Engine
- Create `src/workers/timer.worker.ts` — a single shared Worker that ticks at 250ms
- Worker receives `start`/`stop` commands via `postMessage`
- Worker posts `{ type: 'tick', now: Date.now() }` on each tick
- Implement `useTimer(timerId)` hook in `src/hooks/useTimer.ts`:
  - On START: compute `endTimestamp = Date.now() + remainingMs`, persist to localStorage
  - On PAUSE: compute `remaining = endTimestamp - Date.now()`, clear `endTimestamp`, update localStorage
  - On TICK (from Worker): compute `remaining = max(0, endTimestamp - Date.now())`
  - Dispatch `FINISH` when remaining hits 0
- Add `visibilitychange`, `pageshow`, and `focus` listeners — on any resume, recalculate all timers immediately from `Date.now()`
- Fallback: if Web Worker fails to initialize, fall back to main-thread `setInterval` at 250ms (still using absolute timestamps, just less accurate in background tabs)

### Step 5: Screen Wake Lock Integration
- When any timer transitions to `running`, request `navigator.wakeLock.request('screen')`
- Release when all timers are idle/finished
- Re-acquire on `visibilitychange` → visible (auto-released when hidden)
- Wrap in try/catch — no-op if API unavailable

### Step 6: Ring Animation Hook (`useTimerAnimation`)
- Implement `useTimerAnimation(remaining, duration)` in `src/hooks/useTimerAnimation.ts`
- Use `requestAnimationFrame` loop to interpolate progress between ticks for smooth ring drain
- Return a `progress` float (0.0–1.0) that updates at display refresh rate
- When page is not visible, rAF stops naturally — no wasted cycles
- On resume, progress snaps to correct value instantly

### Step 7: SVG Timer Ring Component
- Build `TimerRing` in `src/components/TimerRing/TimerRing.tsx`
- Render an SVG `<circle>` background track and a progress `<circle>` arc
- Progress arc uses `stroke-dasharray={circumference}` and `stroke-dashoffset={circumference * (1 - progress)}`
- Accept props: `progress`, `color`, `size`, `strokeWidth`
- Apply `strokeLinecap="round"` and `transform="rotate(-90)"` for top-start rendering

### Step 8: Timer Cell Component (Single Timer)
- Build `TimerCell` in `src/components/TimerCell/TimerCell.tsx`
- Compose `TimerRing` + centered label text + digital `mm:ss` countdown
- Wire interaction handlers:
  - **Single click** → dispatch `START` (if idle/paused) or `PAUSE` (if running)
  - **Double click** → dispatch `RESET` (restore to full duration)
  - **Right-click** (desktop) → `preventDefault`, open `SettingsModal`
  - **Long-press** (mobile) → open `SettingsModal` via `useLongPress` hook
- Visual states: idle (dimmed ring), running (animated ring draining), paused (pulsing ring), finished (ring empty + flash/glow animation)
- Click vs double-click disambiguation: use a 250ms delay before executing single-click, canceled if a second click arrives

### Step 9: Long-Press Hook (`useLongPress`)
- Implement in `src/hooks/useLongPress.ts`
- Track `pointerdown` / `pointerup` with a 500ms threshold
- Cancel on `pointermove` beyond a small tolerance (prevents accidental triggers during scroll)
- Return `onPointerDown`, `onPointerUp`, `onPointerMove` handlers

### Step 10: Settings Modal (Popover)
- Build `SettingsModal` in `src/components/SettingsModal/`
- Anchored popover near the timer that triggered it (not a full-screen modal)
- Fields: label (text input), duration (minutes:seconds as two number inputs), color (small palette of preset colors)
- "Apply" saves to context and localStorage, "Cancel" dismisses
- Dismiss on click-outside or Escape key

### Step 11: Timer Grid Layout
- Build `TimerGrid` in `src/components/TimerGrid/TimerGrid.tsx`
- CSS Grid: `grid-template-columns: repeat(3, 1fr)` with `gap`
- Responsive: collapse to 2×3 on narrow screens (`@media (max-width: 768px)` → 2 columns), 1×6 on very narrow (`max-width: 480px`)
- Each cell is a square using `aspect-ratio: 1`

### Step 12: App Shell & Entry Point
- `App.tsx`: wrap `TimerProvider` around `TimerGrid`
- `main.tsx`: render `App`, register PWA service worker
- `index.html`: set viewport meta, theme-color meta, app title "Milk Tea Timers"
- Global styles in `App.module.css`: dark/warm background, system font stack, centered layout

### Step 13: PWA Configuration
- Configure `vite-plugin-pwa` in `vite.config.ts` with:
  - `registerType: 'autoUpdate'`
  - Manifest: name, short_name, theme_color, background_color, display: standalone
  - SVG-based icon placeholders
- Precache all static assets automatically (Workbox `generateSW` strategy)

### Step 14: Completion Sound/Alert
- Play a short audio alert when a timer finishes (using `Audio` API with a bundled or generated sound)
- Visual flash on the finished timer ring (CSS animation: scale pulse + glow)
- Note: Audio autoplay is allowed after first user interaction (tapping "Start" counts)

### Step 15: Testing
- Unit tests for `timerReducer` (all action types)
- Unit tests for `formatTime` utility
- Component tests for `TimerCell` (click → start, click → pause, double-click → reset)
- Hook tests for `useTimer` (timing accuracy with fake timers)

## Interaction Design Summary

| Gesture | Desktop | Mobile/Tablet | Action |
|---|---|---|---|
| Single tap/click | Left click | Tap | Start (if idle/paused) or Pause (if running) |
| Double tap/click | Double left-click | Double tap | Reset to full duration |
| Adjust settings | Right-click | Long-press (500ms) | Open settings popover |

## Visual Design Direction

- **Warm, inviting palette** — earthy tones (browns, greens, ambers) matching tea aesthetics
- **Circular timers** — large SVG rings with thick strokes, each tea type having a distinct color
- **Clean typography** — large digital countdown centered inside the ring, tea label above or below
- **Subtle animations** — smooth ring drain, gentle pulse on pause, attention-grabbing flash on completion
- **Dark or warm-toned background** — makes the colored rings pop, reduces eye strain in a shop environment

## Key Architectural Decisions

1. **Absolute timestamps (`Date.now()`) over interval counting**: Prevents drift; survives iOS process suspension. When the app resumes, `Date.now()` reflects real wall-clock time and displays correct immediately.
2. **Web Worker for tick intervals**: Worker timers are NOT throttled in background tabs (main-thread timers get throttled to 1s minimum, eventually 30-60s on Safari). Worker ticks maintain accuracy even when the tab is hidden, as long as Safari itself is in the foreground.
3. **Triple-event resume detection**: Listening to `visibilitychange` + `pageshow` + `focus` covers all Safari/PWA resume scenarios including bfcache restore and standalone PWA quirks.
4. **localStorage persistence of `endTimestamp`**: Survives page reloads AND iOS killing the PWA process due to memory pressure. On cold start, compute `remaining = endTimestamp - Date.now()` to restore exact state.
5. **Screen Wake Lock API**: Prevents iPad auto-lock while timers are actively running, avoiding unnecessary user interruption. Supported in Safari 16.4+ and in standalone PWAs on iOS/iPadOS 18.4+.
6. **Custom SVG over library**: Own implementation gives full control over ring aesthetics with minimal code.
7. **CSS Modules over Tailwind**: The app is primarily custom SVG/animation work where utility classes provide little value. CSS Modules keep styles colocated and scoped with zero overhead.
8. **No external state library**: `useReducer` + Context is sufficient for an array of 6 timer objects with simple CRUD-like actions.
9. **PWA from day one**: The app will run on a tablet in a tea shop — offline support and "install to home screen" are essential.

## Risks & Assumptions

- **Assumption**: The app runs on a modern browser (Chrome/Safari on tablet). No IE11 or legacy browser support needed.
- **Assumption**: Audio autoplay is allowed after first user interaction (browsers block autoplay before interaction). The first tap to start a timer counts as user interaction, enabling audio for subsequent completions.
- **Risk**: `requestAnimationFrame` is throttled to ~1fps (or paused entirely) when the page is in background. Mitigated: rAF is used only for visual smoothing; the actual timer state is driven by the Worker + absolute timestamps.
- **Risk**: Right-click on mobile doesn't exist natively. Mitigated by the long-press alternative using Pointer Events API.
- **Assumption**: Six timers is the default. The architecture supports adding/removing timers in the future but that is not in scope for v1.
- **Risk**: Double-click conflicts with single-click — mitigated by a short delay (~250ms) before executing single-click action, only if no second click arrives.
- **Risk**: Screen Wake Lock API may not be available on older iOS versions (requires Safari 16.4+, iOS 18.4+ for standalone PWAs). Mitigated by try/catch — functionality degrades gracefully.
- **Risk**: When iPad fully suspends the app (backgrounded or screen locked), there is NO way to run JS in the background — this affects both main thread AND Web Workers. This is an iOS platform-level constraint with no workaround. Accept this limitation — the display will be stale but corrects instantly on resume via absolute timestamps. If a timer expires while suspended, the finished state is shown immediately when the user returns.
- **Assumption**: The primary use case is the app running in the foreground on a dedicated tablet. The Screen Wake Lock API keeps the screen on, so the "backgrounded" scenario is an edge case, not the norm.
- **Assumption**: Server-side push notifications for background timer expiry are out of scope for v1. The app is designed to be used with the screen actively visible during brewing.
