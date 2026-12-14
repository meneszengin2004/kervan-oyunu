export interface TradeAnalysisCity {
  m: number[];
}

export interface SeenGoodPrice {
  p: number;
}

export interface GoodRouteOpportunity {
  city: number;
  estimatedSellPrice: number;
  unitNet: number;
  score: number;
  knownPrice: boolean;
  distanceKm: number;
}

export interface GoodRouteAnalysisInput {
  goodIndex: number;
  originCity: number;
  buyPrice: number;
  originStock: number;
  goods: ReadonlyArray<readonly [name: string, icon: string, basePrice: number, rare?: number]>;
  cities: ReadonlyArray<TradeAnalysisCity>;
  seenPrices: Record<string, SeenGoodPrice | 1 | undefined>;
  distanceKm: (from: number, to: number) => number;
  isForbidden: (city: number, good: number) => boolean;
}

/** Rank reachable markets by expected unit margin discounted by distance. */
export function analyzeGoodRoute(input: GoodRouteAnalysisInput): GoodRouteOpportunity | null {
  const { goodIndex, originCity, buyPrice, originStock, goods, cities, seenPrices, distanceKm, isForbidden } = input;
  const good = goods[goodIndex];
  if (!good || !buyPrice || originStock <= 0) return null;

  let best: GoodRouteOpportunity | null = null;
  for (let city = 0; city < cities.length; city++) {
    if (city === originCity || isForbidden(city, goodIndex)) continue;
    const seen = seenPrices[`${city}-${goodIndex}`];
    const knownPrice = typeof seen === "object" && seen !== null;
    const estimatedSellPrice = knownPrice
      ? seen.p
      : Math.floor(good[2] * (cities[city].m[goodIndex] || 1) * 0.9);
    const unitNet = estimatedSellPrice - buyPrice;
    if (unitNet <= 0) continue;

    const distance = distanceKm(originCity, city);
    const score = unitNet / Math.max(1, distance * 0.02);
    if (!best || score > best.score) {
      best = {
        city,
        estimatedSellPrice,
        unitNet,
        score,
        knownPrice,
        distanceKm: Math.round(distance),
      };
    }
  }
  return best;
}
