const isDev = Boolean(import.meta.env?.DEV);

export function logWarn(...args: unknown[]): void {
  if (!isDev) return;
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(...args);
  }
}

export function logError(...args: unknown[]): void {
  if (!isDev) return;
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error(...args);
  }
}
