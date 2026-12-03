// Anything that counts as someone still being there
export const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];

// pointermove fires constantly, so the timer is restarted at most this often
const RESTART_EVERY_MS = 1000;

// Calls onIdle once nothing has happened on target for timeoutMs, then onActive at the next sign
// of life, and starts counting again. Returns a function that stops watching.
export function watchIdle({ target, timeoutMs, onIdle, onActive, events = ACTIVITY_EVENTS }) {
  let idle = false;
  let timer = null;
  let armedAt = 0;

  const arm = () => {
    clearTimeout(timer);
    armedAt = Date.now();
    timer = setTimeout(() => {
      idle = true;
      onIdle();
    }, timeoutMs);
  };

  const onActivity = () => {
    if (idle) {
      idle = false;
      onActive();
      arm();
      return;
    }
    if (Date.now() - armedAt >= RESTART_EVERY_MS) arm();
  };

  // Captured, so something that stops an event spreading (a game's keys, say) still counts
  events.forEach((name) => target.addEventListener(name, onActivity, { capture: true, passive: true }));
  arm();

  return () => {
    clearTimeout(timer);
    events.forEach((name) => target.removeEventListener(name, onActivity, { capture: true }));
  };
}
