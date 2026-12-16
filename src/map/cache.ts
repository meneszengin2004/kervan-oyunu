import type { BmpCacheEntry, RouteMode } from './state.ts';

const TAU = Math.PI * 2;

export interface BitmapCacheRenderOpts {
  ratio: number;
  enableCache?: boolean;
  /** Yalnızca mevcut bmp boyutları veya anahtarı tutmazsa yeniden çiz. */
  forceRender?: boolean;
  /** Yazılım rasterizasyonunun (ör. SwiftShader) hızlı olduğu ortamlarda ilk denemeden itibaren { willReadFrequently: true } kullan. */
  preferSoftware?: boolean;
  /** Test veya özel ortamlar için canvas üretici enjeksiyonu. */
  createCanvas?: (pxW: number, pxH: number) => HTMLCanvasElement;
  onDisableCache?: (reason: string) => void;
  onError?: (err: unknown) => void;
}

/**
 * baseBmp ve miniBmp için ortak offscreen bitmap önbelleği.
 * Donanım hızlandırmalı offscreen canvas şeffaf piksel üretirse bir kez
 * `{ willReadFrequently: true }` (yazılım raster) ile yeniden dener; yine başarısız
 * olursa önbelleği devre dışı bırakıp doğrudan çizime (direct paint) geçer.
 */
export class BitmapCache implements BmpCacheEntry {
  key = '';
  bmp: HTMLCanvasElement | null = null;
  dpr = 1;
  verified = false;
  software = false;
  disabled = false;

  invalidate(): void {
    this.key = '';
  }

  reset(): void {
    this.key = '';
    this.bmp = null;
    this.dpr = 1;
  }

  getOrRender(
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number, ratio: number) => void,
    opts: BitmapCacheRenderOpts,
  ): HTMLCanvasElement | null {
    if (this.disabled || opts.enableCache === false) return null;
    const ratio = opts.ratio;
    const bw = Math.round(w * ratio);
    const bh = Math.round(h * ratio);
    if (!(bw > 0 && bh > 0 && w > 0 && h > 0 && ratio > 0)) return null;

    if (
      !opts.forceRender &&
      this.bmp &&
      this.key === key &&
      this.dpr === ratio &&
      this.bmp.width === bw &&
      this.bmp.height === bh
    ) {
      return this.bmp;
    }

    const makeCanvas =
      opts.createCanvas ??
      ((pxW: number, pxH: number) => {
        const c = document.createElement('canvas');
        c.width = pxW;
        c.height = pxH;
        return c;
      });

    if (!this.verified && !this.bmp && opts.preferSoftware) {
      this.software = true;
    }

    try {
      let target = this.bmp;
      if (!target) {
        target = makeCanvas(bw, bh);
      } else if (target.width !== bw || target.height !== bh) {
        target.width = bw;
        target.height = bh;
      }

      let ctx = target.getContext('2d', this.software ? { willReadFrequently: true } : undefined);
      if (!ctx || target.width !== bw || target.height !== bh) return null;

      draw(ctx, w, h, ratio);

      // Oturumda ilk offscreen çiziminde GPU yüzeyinin şeffaf kalıp kalmadığını doğrula
      if (!this.verified) {
        let pxCheck = ctx.getImageData(0, 0, 1, 1).data;
        if (pxCheck[3] === 0 && !this.software) {
          this.software = true;
          const swCanvas = makeCanvas(bw, bh);
          const swCtx = swCanvas.getContext('2d', { willReadFrequently: true });
          if (swCtx && swCanvas.width === bw && swCanvas.height === bh) {
            draw(swCtx, w, h, ratio);
            pxCheck = swCtx.getImageData(0, 0, 1, 1).data;
            if (pxCheck[3] > 0) {
              target = swCanvas;
              ctx = swCtx;
            }
          }
        }
        if (pxCheck[3] === 0) {
          this.disabled = true;
          this.key = '';
          this.bmp = null;
          this.dpr = 1;
          opts.onDisableCache?.('Offscreen canvas rendered transparent; using direct paint');
          return null;
        }
        this.verified = true;
      }

      this.bmp = target;
      this.key = key;
      this.dpr = ratio;
      return this.bmp;
    } catch (err) {
      this.key = '';
      this.bmp = null;
      this.dpr = 1;
      opts.onError?.(err);
      return null;
    }
  }
}

// ---------- Desen (wave / noise) önbelleği ----------

function createOffscreenTile(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class PatternCache {
  private waveCanvas: HTMLCanvasElement | null = null;
  private noiseCanvas: HTMLCanvasElement | null = null;
  private perCtx = new WeakMap<
    CanvasRenderingContext2D,
    { wave: CanvasPattern | null; noise: CanvasPattern | null }
  >();

  waveTile(): HTMLCanvasElement {
    if (this.waveCanvas) return this.waveCanvas;
    const base = createOffscreenTile(112, 48);
    const x = base.getContext('2d')!;
    x.strokeStyle = '#fff';
    x.lineWidth = 1.05;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(6, 13);
    x.quadraticCurveTo(16, 7, 26, 13);
    x.quadraticCurveTo(36, 19, 46, 13);
    x.moveTo(60, 35);
    x.quadraticCurveTo(70, 29, 80, 35);
    x.quadraticCurveTo(90, 41, 100, 35);
    x.stroke();
    x.lineWidth = 0.7;
    x.globalAlpha = 0.55;
    x.beginPath();
    x.moveTo(66, 11);
    x.quadraticCurveTo(76, 8, 86, 11);
    x.moveTo(14, 36);
    x.quadraticCurveTo(24, 33, 34, 36);
    x.stroke();

    // Büyük desen parçası Skia tekrarlama yükünü 4 kat azaltır
    const tiled = createOffscreenTile(224, 96);
    const tx = tiled.getContext('2d')!;
    tx.drawImage(base, 0, 0);
    tx.drawImage(base, 112, 0);
    tx.drawImage(base, 0, 48);
    tx.drawImage(base, 112, 48);
    this.waveCanvas = tiled;
    return tiled;
  }

  noiseTile(): HTMLCanvasElement {
    if (this.noiseCanvas) return this.noiseCanvas;
    const base = createOffscreenTile(128, 128);
    const x = base.getContext('2d')!;
    const d = x.createImageData(128, 128);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < d.data.length; i += 4) {
      const n = rnd();
      const v = (116 + n * 138) | 0;
      d.data[i] = Math.min(255, v + 6);
      d.data[i + 1] = v;
      d.data[i + 2] = Math.max(0, v - 10);
      d.data[i + 3] = Math.round(n * 24);
    }
    x.putImageData(d, 0, 0);
    // İnce parşömen lif dokusu
    x.strokeStyle = 'rgba(138,104,54,0.06)';
    x.lineWidth = 0.8;
    for (let f = 0; f < 28; f++) {
      const fx = rnd() * 128;
      const fy = rnd() * 128;
      const ang = rnd() * TAU;
      const len = 6 + rnd() * 12;
      x.beginPath();
      x.moveTo(fx, fy);
      x.quadraticCurveTo(
        fx + Math.cos(ang + 0.3) * len * 0.5,
        fy + Math.sin(ang + 0.3) * len * 0.5,
        fx + Math.cos(ang) * len,
        fy + Math.sin(ang) * len,
      );
      x.stroke();
    }

    const tiled = createOffscreenTile(256, 256);
    const tx = tiled.getContext('2d')!;
    tx.drawImage(base, 0, 0);
    tx.drawImage(base, 128, 0);
    tx.drawImage(base, 0, 128);
    tx.drawImage(base, 128, 128);
    this.noiseCanvas = tiled;
    return tiled;
  }

  getCtxPatterns(x: CanvasRenderingContext2D): {
    wave: CanvasPattern | null;
    noise: CanvasPattern | null;
  } {
    let entry = this.perCtx.get(x);
    if (!entry) {
      let wave: CanvasPattern | null = null;
      let noise: CanvasPattern | null = null;
      try {
        wave = x.createPattern(this.waveTile(), 'repeat');
      } catch {
        wave = null;
      }
      try {
        noise = x.createPattern(this.noiseTile(), 'repeat');
      } catch {
        noise = null;
      }
      entry = { wave, noise };
      this.perCtx.set(x, entry);
    }
    return entry;
  }
}

// ---------- Metin ve karakter genişlik önbelleği ----------

export interface CharMeasureContext {
  font: string;
  measureText: (text: string) => { width: number };
}

/**
 * Şehir etiketleri ve kavisli deniz/devlet yazıları (drawSpacedArcText) için
 * her karede measureText çağrısı tekrarlanmasın diye string + karakter genişliklerini önbellekler.
 */
export class TextWidthCache {
  private stringWidths = new Map<string, number>();
  private charWidths = new Map<string, number>();
  private arcEntries = new Map<string, { chars: string[]; widths: number[]; sumW: number }>();

  clear(): void {
    this.stringWidths.clear();
    this.charWidths.clear();
    this.arcEntries.clear();
  }

  measure(ctx: CharMeasureContext, font: string, text: string): number {
    const k = font + '|' + text;
    let w = this.stringWidths.get(k);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(text).width;
      if (this.stringWidths.size >= 3000) this.stringWidths.clear();
      this.stringWidths.set(k, w);
    }
    return w;
  }

  getArcLayout(
    ctx: CharMeasureContext,
    font: string,
    text: string,
  ): { chars: string[]; widths: number[]; sumW: number } {
    const k = font + '|' + text;
    let cached = this.arcEntries.get(k);
    if (cached) return cached;

    const chars = Array.from(text);
    const widths: number[] = new Array(chars.length);
    let sumW = 0;
    let fontAssigned = false;

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const ck = font + '|' + ch;
      let cw = this.charWidths.get(ck);
      if (cw === undefined) {
        if (!fontAssigned) {
          ctx.font = font;
          fontAssigned = true;
        }
        cw = ctx.measureText(ch).width;
        if (this.charWidths.size >= 4000) this.charWidths.clear();
        this.charWidths.set(ck, cw);
      }
      widths[i] = cw;
      sumW += cw;
    }

    cached = { chars, widths, sumW };
    if (this.arcEntries.size >= 1500) this.arcEntries.clear();
    this.arcEntries.set(k, cached);
    return cached;
  }

  measureSpacedWidth(
    ctx: CharMeasureContext,
    font: string,
    text: string,
    spacePx: number,
  ): number {
    const entry = this.getArcLayout(ctx, font, text);
    return entry.sumW + Math.max(0, entry.chars.length - 1) * spacePx;
  }
}

// ---------- Rota (findPath) LRU önbelleği ----------

export class PathCache {
  private map = new Map<string, number[]>();
  private epoch = '';
  private readonly maxEntries: number;

  constructor(maxEntries = 64) {
    this.maxEntries = maxEntries;
  }

  syncEpoch(epoch: string): void {
    if (epoch !== this.epoch) {
      this.map.clear();
      this.epoch = epoch;
    }
  }

  clear(): void {
    this.map.clear();
    this.epoch = '';
  }

  getOrCompute(
    a: number,
    dest: number,
    mode: RouteMode,
    compute: () => number[],
  ): number[] {
    const key = `${a}|${dest}|${mode}`;
    const hit = this.map.get(key);
    if (hit !== undefined) {
      // LRU tazeleme: sona taşı
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const path = compute();
    if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, path);
    return path;
  }
}

// ---------- Renk yumuşatma önbelleği ----------

const _muteColorCache = new Map<string, string>();

function parseHex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [120, 120, 120];
}

export function muteColor(c: string, dark: boolean): string {
  const k = c + (dark ? 'd' : 'l');
  let v = _muteColorCache.get(k);
  if (!v) {
    const [r, g, b] = parseHex(c);
    const m = dark ? [150, 140, 115] : [176, 142, 92];
    const t = 0.42;
    v = `rgb(${(r * (1 - t) + m[0] * t) | 0},${(g * (1 - t) + m[1] * t) | 0},${(b * (1 - t) + m[2] * t) | 0})`;
    _muteColorCache.set(k, v);
  }
  return v;
}
