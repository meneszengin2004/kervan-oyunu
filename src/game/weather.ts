export type WeatherTone = 'good' | 'warn' | 'bad' | 'info';

export interface RouteWeatherSegment {
  sea: boolean;
  terrainKind?: string | null;
  passName?: string | null;
}

export interface RouteWeatherHint {
  icon: string;
  title: string;
  detail: string;
  fullText: string;
  tone: WeatherTone;
}

/**
 * Computes the active seasonal weather speed/risk hint for a path or single road edge,
 * aligned directly with `terrSpd`, `terrRisk`, and `SSN` gameplay mechanics.
 */
export function describePathWeather(
  seasonIdx: number,
  segments: readonly RouteWeatherSegment[],
): RouteWeatherHint {
  let hasMtn = false;
  let hasPass = false;
  let hasDes = false;
  let hasSea = false;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.sea) hasSea = true;
    if (seg.terrainKind === 'mtn') hasMtn = true;
    if (seg.terrainKind === 'des') hasDes = true;
    if (seg.passName) hasPass = true;
  }

  if (seasonIdx === 3) {
    if (hasMtn || hasPass) {
      return {
        icon: '❄️',
        title: 'Kış Tipisi',
        detail: 'hız düşük, risk yüksek',
        fullText: 'Kış Tipisi: hız düşük, risk yüksek',
        tone: 'bad',
      };
    }
    if (hasSea) {
      return {
        icon: '🌊',
        title: 'Kış Fırtınası',
        detail: 'deniz seferi yavaş, risk yüksek',
        fullText: 'Kış Fırtınası: deniz seferi yavaş, risk yüksek',
        tone: 'bad',
      };
    }
    return {
      icon: '❄️',
      title: 'Kış Ayazı',
      detail: 'yollar %25 yavaş, savunma sakin',
      fullText: 'Kış Ayazı: yollar %25 yavaş, savunma sakin',
      tone: 'warn',
    };
  }

  if (seasonIdx === 1) {
    if (hasDes) {
      return {
        icon: '🏜️',
        title: 'Yaz Kum Fırtınası',
        detail: 'çöl geçişi yavaş, risk yüksek',
        fullText: 'Yaz Kum Fırtınası: çöl geçişi yavaş, risk yüksek',
        tone: 'warn',
      };
    }
    if (hasSea) {
      return {
        icon: '☀️',
        title: 'Yaz Meltemi',
        detail: 'deniz seferi hızlı ve verimli',
        fullText: 'Yaz Meltemi: deniz seferi hızlı ve verimli',
        tone: 'good',
      };
    }
    return {
      icon: '☀️',
      title: 'Yaz Sıcağı',
      detail: 'sefer %10 hızlı, ticaret canlı',
      fullText: 'Yaz Sıcağı: sefer %10 hızlı, ticaret canlı',
      tone: 'good',
    };
  }

  if (seasonIdx === 2) {
    if (hasSea) {
      return {
        icon: '⛈️',
        title: 'Sonbahar Fırtınası',
        detail: 'deniz seferi yavaş, risk yüksek',
        fullText: 'Sonbahar Fırtınası: deniz seferi yavaş, risk yüksek',
        tone: 'warn',
      };
    }
    if (hasMtn || hasPass) {
      return {
        icon: '🍂',
        title: 'Güz Geçit Rüzgarı',
        detail: 'geçitlerde baskın riski arttı',
        fullText: 'Güz Geçit Rüzgarı: geçitlerde baskın riski arttı',
        tone: 'warn',
      };
    }
    return {
      icon: '🍂',
      title: 'Güz Rüzgarları',
      detail: 'hasat bol, baskın riski +%15',
      fullText: 'Güz Rüzgarları: hasat bol, baskın riski +%15',
      tone: 'warn',
    };
  }

  // Bahar (0)
  if (hasMtn || hasPass) {
    return {
      icon: '🌧️',
      title: 'Bahar Yağışı',
      detail: 'dağ geçitleri serin ve dengeli',
      fullText: 'Bahar Yağışı: dağ geçitleri serin ve dengeli',
      tone: 'info',
    };
  }
  if (hasSea) {
    return {
      icon: '🌬️',
      title: 'Bahar Rüzgarı',
      detail: 'deniz yolu açık ve dengeli',
      fullText: 'Bahar Rüzgarı: deniz yolu açık ve dengeli',
      tone: 'info',
    };
  }
  return {
    icon: '🌸',
    title: 'Bahar Havası',
    detail: 'ılıman iklim, dengeli sefer',
    fullText: 'Bahar Havası: ılıman iklim, dengeli sefer',
    tone: 'good',
  };
}
