// A tiny event bus shared by every module.
export function createEvents() {
  const m = new Map();
  return {
    on(name, fn) { if (!m.has(name)) m.set(name, new Set()); m.get(name).add(fn); return () => m.get(name).delete(fn); },
    emit(name, data) { const s = m.get(name); if (s) for (const f of [...s]) f(data); },
  };
}
