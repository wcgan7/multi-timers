import { TimerProvider } from './context/TimerContext';
import { useWakeLock } from './hooks/useWakeLock';
import { useTimerAlert } from './hooks/useTimerAlert';

/** Activates global side-effects that depend on timer context. */
function GlobalEffects() {
  useWakeLock();
  useTimerAlert();
  return null;
}

function App() {
  return (
    <TimerProvider>
      <GlobalEffects />
      <h1>Hello World</h1>
    </TimerProvider>
  );
}

export default App;
