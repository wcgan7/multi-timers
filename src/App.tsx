import { TimerProvider } from './context/TimerContext';
import { useWakeLock } from './hooks/useWakeLock';

/** Activates global side-effects that depend on timer context. */
function GlobalEffects() {
  useWakeLock();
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
