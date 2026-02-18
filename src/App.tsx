import { TimerProvider } from './context/TimerContext';
import { TimerGrid } from './components/TimerGrid';
import { useWakeLock } from './hooks/useWakeLock';
import { useTimerAlert } from './hooks/useTimerAlert';
import styles from './App.module.css';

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
      <main className={styles.app}>
        <h1 className={styles.title}>Milk Tea Timers</h1>
        <TimerGrid />
      </main>
    </TimerProvider>
  );
}

export default App;
