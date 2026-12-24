export function track(event, params) {
  try {
    if (typeof window.ym === 'function') window.ym(108660099, 'reachGoal', event, params);
  } catch { /* Analytics must never interrupt a checkout or navigation. */ }
}
