export interface ViewportAdapter {
  getDevicePixelRatio: () => number;
  getInitialDprCap: () => number;
  isCoarsePointer: () => boolean;
  hasTouchInput: () => boolean;
  prefersDarkTheme: () => boolean;
  prefersReducedMotion: () => boolean;
  getDocumentThemeAttr: () => string | null;
  isDocumentHidden: () => boolean;
  getBodyDatasetState: () => string;
  isElementOpen: (id: string, className: string) => boolean;
  getElementById: (id: string) => HTMLElement | null;
  detectSoftwareCanvas: () => boolean;
  observeResize: (el: HTMLElement, onResize: () => void) => () => void;
  requestAnimationFrame: (cb: (ts: number) => void) => number;
  cancelAnimationFrame: (id: number) => void;
  setTimeout: (cb: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
  now: () => number;
  epochNow: () => number;
}

let cachedSoftwareCanvas: boolean | null = null;

function detectBrowserSoftwareCanvas(): boolean {
  if (cachedSoftwareCanvas !== null) return cachedSoftwareCanvas;
  try {
    if (typeof document === 'undefined') return (cachedSoftwareCanvas = false);
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') ||
      c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return (cachedSoftwareCanvas = false);
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    cachedSoftwareCanvas = /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(
      renderer,
    );
  } catch {
    cachedSoftwareCanvas = false;
  }
  return cachedSoftwareCanvas;
}

export function createBrowserViewportAdapter(): ViewportAdapter {
  let darkMq: MediaQueryList | null = null;
  let coarseMq: MediaQueryList | null = null;
  let reduceMq: MediaQueryList | null = null;

  const isCoarsePointer = (): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    if (!coarseMq) coarseMq = window.matchMedia('(pointer:coarse)');
    return !!coarseMq.matches;
  };

  const hasTouchInput = (): boolean => {
    if (typeof window === 'undefined') return false;
    return (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0) || isCoarsePointer();
  };

  const prefersDarkTheme = (): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    if (!darkMq) darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    return !!darkMq.matches;
  };

  const prefersReducedMotion = (): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    if (!reduceMq) reduceMq = window.matchMedia('(prefers-reduced-motion:reduce)');
    return !!reduceMq.matches;
  };

  return {
    getDevicePixelRatio: () => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
    getInitialDprCap: () => {
      try {
        const v = typeof localStorage !== 'undefined' ? Number(localStorage.getItem('kervan_dpr')) : 0;
        if (v >= 1.25 && v <= 2) return v;
      } catch {
        // depolama hatalarını yoksay
      }
      if (hasTouchInput()) return 1.5;
      return (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8) <= 4 ? 1.5 : 2;
    },
    isCoarsePointer,
    hasTouchInput,
    prefersDarkTheme,
    prefersReducedMotion,
    getDocumentThemeAttr: () =>
      typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null,
    isDocumentHidden: () => (typeof document !== 'undefined' ? !!document.hidden : false),
    getBodyDatasetState: () =>
      typeof document !== 'undefined' ? document.body?.dataset?.state || '' : '',
    isElementOpen: (id: string, className: string) =>
      typeof document !== 'undefined'
        ? !!document.getElementById(id)?.classList.contains(className)
        : false,
    getElementById: (id: string) =>
      typeof document !== 'undefined' ? document.getElementById(id) : null,
    detectSoftwareCanvas: detectBrowserSoftwareCanvas,
    observeResize: (el: HTMLElement, onResize: () => void) => {
      let ro: ResizeObserver | null = null;
      if (typeof window !== 'undefined' && typeof window.ResizeObserver === 'function') {
        ro = new window.ResizeObserver(() => onResize());
        ro.observe(el);
      }
      const hasWin = typeof window !== 'undefined';
      if (hasWin) {
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);
        window.visualViewport?.addEventListener('resize', onResize);
      }
      return () => {
        if (ro) {
          ro.disconnect();
          ro = null;
        }
        if (hasWin) {
          window.removeEventListener('resize', onResize);
          window.removeEventListener('orientationchange', onResize);
          window.visualViewport?.removeEventListener('resize', onResize);
        }
      };
    },
    requestAnimationFrame: (cb) =>
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : 0,
    cancelAnimationFrame: (id) => {
      if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
    },
    setTimeout: (cb, ms) => (typeof window !== 'undefined' ? window.setTimeout(cb, ms) : setTimeout(cb, ms) as unknown as number),
    clearTimeout: (id) => {
      if (id) clearTimeout(id);
    },
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    epochNow: () => Date.now(),
  };
}
