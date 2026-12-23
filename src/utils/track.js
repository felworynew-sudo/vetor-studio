export function track(event) {
  try {
    if (typeof window.ym === 'function') window.ym(108660099, 'reachGoal', event);
  } catch { /* Analytics must never interrupt a checkout or navigation. */ }
}
