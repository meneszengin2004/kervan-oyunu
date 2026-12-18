import { C, G, G_CATS } from "./geoData.ts";
import type { City, Good } from "./types.ts";

type GoodCategory = { id: string; g: ReadonlySet<number> | null };
export interface GoodMeta {
  w: number;
  perish: 0 | 1;
  rar: string;
  orig: string;
  dem: string;
}

const goods: readonly Good[] = G;
const categories: readonly GoodCategory[] = G_CATS;

// Medieval trade data used by inventory, market, and cargo UI.
const weightByGood: Record<number, number> = {
  0:1.2,1:0.5,2:0.4,3:1.8,4:1.2,5:1.0,6:0.9,7:1.0,8:1.4,9:1.0,
  10:1.1,11:0.2,12:0.3,13:0.6,14:1.1,15:1.3,16:0.8,17:0.9,18:0.3,19:0.9,
  20:1.2,21:1.1,22:0.4,23:0.5,24:1.8,25:1.4,26:0.7,27:0.2,28:2.2,29:0.2,
  30:0.9,31:0.8,32:0.5,33:1.0,34:0.9,35:0.8,36:0.8,37:2.4,38:2.8,39:1.6,
  40:1.5,41:1.0,42:0.9,43:1.0,44:0.8,45:0.7,46:0.6,47:1.3,48:2.2,
  49:1.0,50:1.0,51:1.0,52:1.0,53:1.0,54:0.9,55:0.8,56:1.2,57:1.0,
  58:2.5,59:0.9,60:1.0,61:0.8,62:1.1,
  63:0.9,64:0.8,65:1.1,66:1.2,67:0.8,68:0.6,
  69:2.2,70:1.6,71:1.4,
  72:0.4,73:0.4,74:0.3,75:0.5,76:0.4,77:0.5,78:0.4,
  79:1.5,80:0.2,81:0.5,
  82:1.6,83:0.7,84:1.5,85:0.5,86:0.5,87:1.0,88:0.9,89:1.1,90:1.0,91:1.0,
};
const perishableGoods = new Set([6,9,17,37,38,39,40,43,53,57,62,86,88]);
const originByCategory: Record<string, string> = {
  food:"Anadolu, Mısır ve Mezopotamya ovaları",
  liv:"Türkmen yaylaları, Bozkır ve Gürcistan",
  tex:"Konya, Kayseri, Çukurova, Şam ve Gucerat",
  raw:"Erzincan, Toroslar, Karadeniz ve Bakü",
  sp:"Hindistan, Yemen, Suriye ve Baharat Yolu",
  lux:"Semerkant, Bağdat, Şam, Hint ve İpek Yolu",
};
const demandByCategory: Record<string, string> = {
  food:"Büyük şehirler, çöl vahaları ve kuşatma bölgeleri",
  liv:"Liman şehirleri, saray merkezleri ve adalar",
  tex:"Venedik, Balkanlar, İstanbul ve kuzey pazarları",
  raw:"Zanaat atölyeleri, tersaneler ve kaleler",
  sp:"Anadolu, Bizans, Macaristan ve Akdeniz limanları",
  lux:"Saray başkentleri, Venedik ve zengin ticaret merkezleri",
};
const alcoholOrigins: Record<number, string> = {
  20:"Kıbrıs (Nikosia) bağları",
  87:"İznik, Trabzon, Epir ve Akdeniz bağları",
  88:"Deşt-i Kıpçak bozkırları",
  89:"Macaristan, Bulgaristan, Gürcistan ve Kilikya",
  90:"Macaristan, Bulgaristan, Gürcistan ve Habeşistan",
  91:"Gucerat ve Yadava (Hindu) kıyıları",
};
const alcoholDemand: Record<number, string> = {
  20:"Venedik, Konstantinopolis ve saray ziyafetleri (Müslüman ülkelerde yasak)",
  87:"Bizans, Venedik ve Hristiyan limanları (Müslüman ülkelerde yasak)",
  88:"Kıpçak obaları ve kuzey pazarları (Müslüman ülkelerde yasak)",
  89:"Hristiyan hanları ve Balkan şehirleri (Müslüman ülkelerde yasak)",
  90:"Avrupa sarayları ve manastırlar (Müslüman ülkelerde yasak)",
  91:"Hint limanları ve Hristiyan merkezleri (Müslüman ülkelerde yasak)",
};

export const G_META: GoodMeta[] = goods.map((good, index) => {
  const category = categories.find((entry) => entry.g?.has(index))?.id ?? "raw";
  return {
    w: weightByGood[index] || 1,
    perish: perishableGoods.has(index) ? 1 : 0,
    rar: index === 20 ? "Aşırı Nadir" : good[3] ? (good[2] >= 400 ? "Çok Nadir" : "Nadir") : (good[2] >= 120 ? "Bölgesel" : "Yaygın"),
    orig: alcoholOrigins[index] || originByCategory[category] || "Bölgesel üretim",
    dem: alcoholDemand[index] || demandByCategory[category] || "Genel pazar talebi",
  };
});

export const ALCOHOL_SET: ReadonlySet<number> = new Set([20, 87, 88, 89, 90, 91]);
export const MUSLIM_ST: ReadonlySet<string> = new Set(["seljuk", "artuqid", "ayyubid", "abbasid", "khwarazm", "rasulid", "uyunid", "oman", "arab", "delhi", "kilwa", "almohad", "hafsid"]);

export function isAlcohol(index: number): boolean {
  return ALCOHOL_SET.has(index);
}

export function isMuslimCity(cityIndex: number): boolean {
  const city: City | undefined = C[cityIndex];
  return !!city && MUSLIM_ST.has(city.st ?? "");
}

export function goodWeight(index: number): number {
  return G_META[index]?.w || 1;
}

export function isPerishable(index: number): boolean {
  return !!G_META[index]?.perish;
}

export interface PerishableSpoilageInput {
  tripSecs: number;
  seasonIdx: number; // 0: Bahar, 1: Yaz, 2: Güz, 3: Kış
  hasSalt: boolean;
  destWarehouseLv?: number;
  ownedWarehouseMaxLv?: number;
}

export interface PerishableSpoilageRisk {
  chance: number;
  pct: number;
  level: "none" | "low" | "mid" | "high";
  label: string;
  seasonNote: string;
  warehouseProtected: boolean;
}

/**
 * Scales perishable cargo spoilage risk by trip duration, season heat,
 * salt preservation, and warehouse level (destination preferred, owned network bonus).
 */
export function computePerishableSpoilageRisk(input: PerishableSpoilageInput): PerishableSpoilageRisk {
  const secs = Math.max(0, Number.isFinite(input.tripSecs) ? input.tripSecs : 0);
  if (secs < 18) {
    return {
      chance: 0,
      pct: 0,
      level: "none",
      label: "Bozulma yok",
      seasonNote: "Kısa rota",
      warehouseProtected: false,
    };
  }

  // Base risk rises smoothly from ~0.14 at 18s up to 0.52 on very long voyages
  const durNorm = Math.min(1, (secs - 18) / 72);
  const base = 0.14 + durNorm * 0.38;

  const sIdx = Math.max(0, Math.min(3, Math.floor(input.seasonIdx || 0)));
  const seasonMult = sIdx === 1 ? 1.45 : sIdx === 3 ? 0.55 : 1.0;
  const seasonNote =
    sIdx === 1 ? "Yaz sıcağı riski artırır" : sIdx === 3 ? "Kış soğuğu malları korur" : "Ilıman mevsim";

  const saltMult = input.hasSalt ? 0.4 : 1.0;

  const destLv = Math.max(0, Math.min(3, Math.floor(input.destWarehouseLv || 0)));
  const ownedMax = Math.max(0, Math.min(3, Math.floor(input.ownedWarehouseMaxLv || 0)));
  const whMult =
    destLv >= 3 ? 0.3 :
    destLv === 2 ? 0.5 :
    destLv === 1 ? 0.72 :
    Math.max(0.85, 1 - ownedMax * 0.05);

  const chance = Math.max(0.01, Math.min(0.65, Number((base * seasonMult * saltMult * whMult).toFixed(4))));
  const pct = Math.round(chance * 100);
  const level: PerishableSpoilageRisk["level"] = pct >= 28 ? "high" : pct >= 14 ? "mid" : "low";
  const label =
    level === "high"
      ? `Yüksek bozulma (%${pct})`
      : level === "mid"
        ? `Bozulma riski (%${pct})`
        : `Düşük risk (%${pct})`;

  return {
    chance,
    pct,
    level,
    label,
    seasonNote,
    warehouseProtected: destLv > 0,
  };
}

