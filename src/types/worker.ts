/** Message sent from the main thread to control the timer worker. */
export interface WorkerCommand {
  command: 'start' | 'stop';
}

/** Message posted by the timer worker to the main thread on each tick. */
export interface WorkerTick {
  type: 'tick';
  /** Wall-clock timestamp (ms) at the moment the tick was emitted. */
  now: number;
}
