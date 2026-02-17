import { TimerProvider } from './context/TimerContext';
import { TimerGrid } from './components/TimerGrid';
import { useWakeLock } from './hooks/useWakeLock';
import { useTimerAlert } from './hooks/useTimerAlert';

/** Activates global side-effects that depend on timer context. */
function GlobalEffects() {
  useWakeLock();
  useTimerAlert();
  return null;
}

/** Root application component that provides timer state and renders the grid. */
function App() {
  return (
    <TimerProvider>
      <GlobalEffects />
      <TimerGrid />
    </TimerProvider>
  );
}

export default App;
