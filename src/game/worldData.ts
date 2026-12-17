import type { CaravanType, GuildQuest, TaxInfo } from "./types.ts";

export interface WarDef {
  y1: number;
  y2: number;
  a: string;
  b: string;
  n: string;
}

export interface SeasonDef {
  n: string;
  e: string;
  sp: number;
  rk: number;
  port: number;
  tip: string;
}

export type TerrainKind = "mtn" | "des" | "plain" | "plt";
export type TerrainZone = readonly [
  name: string,
  lonMin: number,
  lonMax: number,
  latMin: number,
  latMax: number,
  spdMult: number,
  riskAdd: number,
  kind: TerrainKind,
];

export type MountainPass = readonly [
  name: string,
  lon: number,
  lat: number,
  riskAdd: number,
];

export interface RivalDef {
  n: string;
  e: string;
  c: string;
  tr: string;
  k: "bal" | "sea" | "east" | "short" | "risk";
  m: number;
}

export interface WorkshopDef {
  n: string;
  e: string;
  g: number;
  t: number;
  c: number;
  in?: readonly [inputGood: number, inputQty: number, outputQty: number];
  bn?: string;
}

export interface QuestTemplateDef {
  t: "trips" | "profit" | "sell" | "buy" | "cv" | "gift" | "ws" | "vk" | "enc";
  x: string;
  n: readonly [min: number, max: number];
  r: number;
  sc?: number;
}

export interface TraitDef {
  e: string;
  n: string;
  d: string;
  sp?: number;
  tx?: number;
  xp?: number;
  pm?: readonly number[];
  pb?: number;
  ws?: number;
  dg?: number;
}

export interface TreatyDef {
  n: string;
  c: readonly number[];
}

export const WARS: WarDef[] = [
  { y1: 1230, y2: 1231, a: "seljuk", b: "khwarazm", n: "Yassıçemen Savaşı" },
  { y1: 1243, y2: 1245, a: "seljuk", b: "mongol", n: "Kösedağ Harbi" },
  { y1: 1249, y2: 1251, a: "jerusalem", b: "ayyubid", n: "7. Haçlı Seferi" },
  { y1: 1249, y2: 1251, a: "cyprus", b: "ayyubid", n: "7. Haçlı Seferi" },
  { y1: 1258, y2: 1260, a: "abbasid", b: "ilkhanate", n: "Bağdat Kuşatması" },
  { y1: 1260, y2: 1261, a: "ayyubid", b: "ilkhanate", n: "Ayn Calut Harbi" },
];

export const FAIR_HUBS: number[] = [0, 1, 2, 12, 16, 23, 26, 32, 33, 36, 37, 62, 72, 73, 111, 112, 120];

export const PORTS: number[] = [
  133, 134, 135, 3, 4, 5, 12, 15, 18, 21, 23, 25, 26, 28, 36, 40, 42, 43, 44,
  55, 59, 60, 61, 67, 71, 72, 73, 74, 75, 76, 83, 84, 85, 87, 88, 90, 91, 95,
  97, 99, 100, 110, 114, 120, 121, 131, 137, 140, 141, 144, 145, 147, 148, 151,
  153, 154, 165, 166, 167, 168, 174, 175, 176, 177, 179, 180,
];

export const PORTS_SET: Set<number> = new Set(PORTS);

export const CF = { gold: 500, cap: 30, spread: 0.92, impact: 0.012, speed: 0.09, day: 60000 } as const;
export const KSC: readonly number[] = [500, 1100, 2200];
export const GDC: readonly number[] = [500, 1200, 2500];
export const INSC = 900;

/** Mevsimsel döngü (Her yıl 8 gün -> her mevsim 2 gün) */
export const SSN: SeasonDef[] = [
  { n: "Bahar", e: "🌸", sp: 1, rk: 1, port: 0, tip: "Bal, Gülsuyu, Safran ve Zeytinyağı bol (%15 ucuz)" },
  { n: "Yaz", e: "☀️", sp: 0.9, rk: 1, port: 0.08, tip: "Liman satışları +%8, seferler %10 hızlı; Tuz, Üzüm & Kuru İncir bol" },
  { n: "Güz", e: "🍂", sp: 1, rk: 1.15, port: 0, tip: "Hasat mevsimi (Buğday, Üzüm, Deri, Halı, Şeker Kamışı bol), baskın +%15" },
  { n: "Kış", e: "❄️", sp: 1.25, rk: 0.8, port: 0, tip: "Kereste, Halı, Deri, Baharat ve Sof Kumaşı +%22 pahalı; yollar %25 yavaş" },
];

export interface GuildQuestWithStat extends GuildQuest {
  stat: "silk" | "rare" | "winter" | "sea" | "east" | "hans";
}

export const GUILD_Q: GuildQuestWithStat[] = [
  { id: "q1", t: "İpek Yolu Çırağı", d: "Toplam 10 adet İpek sat.", stat: "silk", goal: 10, rGold: 450, rRep: 12, perk: "+2 Yük Kapasitesi" },
  { id: "q2", t: "Nadir Taş & Esans", d: "Çini, Safran, Lapis, Gülsuyu veya Kehribar'dan 8 adet sat.", stat: "rare", goal: 8, rGold: 900, rRep: 20, perk: "Gümrük Vergisi -%1" },
  { id: "q3", t: "Kış Tedarikçisi", d: "Kış mevsiminde Kereste, Halı, Deri, Baharat veya Sof Kumaşından 15 adet sat.", stat: "winter", goal: 15, rGold: 1200, rRep: 25, perk: "Kış hız cezası yarıya iner" },
  { id: "q4", t: "Akdeniz & Karadeniz Kaptanı", d: "Deniz yoluyla (Kıbrıs, İzmir, Antalya, Alanya, Sinop, Samsun, Trabzon) 4 sefer tamamla.", stat: "sea", goal: 4, rGold: 1600, rRep: 30, perk: "+4 Yük Kapasitesi" },
  { id: "q5", t: "Doğu İpek Kervanı", d: "Erzurum, Diyarbakır, Malatya, Meyyafarikin, Ahlat veya doğu şehirlerinde 20 adet mal sat.", stat: "east", goal: 20, rGold: 2100, rRep: 35, perk: "Doğu şehirlerinde satış +%4" },
  { id: "q6", t: "Nadir Eserler Üstadı", d: "Nadir mallardan toplam 25 adet sat.", stat: "rare", goal: 25, rGold: 2800, rRep: 45, perk: "Tüm satışlara +%3" },
  { id: "q7", t: "Büyük Lonca Kervanı", d: "Toplam 35 adet İpek sat.", stat: "silk", goal: 35, rGold: 3600, rRep: 60, perk: "+6 Yük Kapasitesi" },
  { id: "q8", t: "Kervansaraylar Hamisi", d: "Anadolu ve Kıbrıs genelinde toplam 15 han seviyesi inşa et.", stat: "hans", goal: 15, rGold: 5000, rRep: 90, perk: "Gümrük Vergisi -%2 & Tüm satışlara +%4" },
];

export const EAST_CITIES: number[] = [
  10, 16, 17, 19, 20, 30, 31, 32, 33, 34, 35, 37, 38, 39, 45, 46, 47, 48, 49, 51,
  52, 53, 54, 55, 56, 57, 58, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 79, 80, 81,
  82, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 100, 101, 102,
  103, 104, 105, 106, 107, 108, 109, 110, 126,
];

export const TZ: TerrainZone[] = [
  ["Toros Dağları", 29.5, 37.0, 36.6, 38.4, 1.25, 0.04, "mtn"],
  ["Kuzey Anadolu Dağları", 31.5, 42.0, 40.3, 41.6, 1.20, 0.03, "mtn"],
  ["Doğu Anadolu Yaylası", 38.5, 44.5, 38.3, 40.2, 1.22, 0.03, "mtn"],
  ["Zagros Dağları", 44.5, 51.5, 32.0, 37.5, 1.30, 0.05, "mtn"],
  ["Kafkasya", 42.0, 48.0, 41.2, 43.2, 1.30, 0.05, "mtn"],
  ["Elburz Dağları", 50.0, 57.0, 35.6, 37.0, 1.20, 0.03, "mtn"],
  ["Suriye Çölü", 37.0, 43.0, 31.5, 35.2, 1.15, 0.04, "des"],
  ["Arap Çölü", 36.0, 50.0, 22.0, 31.5, 1.30, 0.06, "des"],
  ["İran Çölleri", 52.0, 62.0, 29.5, 36.0, 1.15, 0.04, "des"],
  ["Thar Çölü", 69.5, 73.8, 25.5, 29.5, 1.25, 0.05, "des"],
  ["Aravalli Dağları", 72.8, 75.0, 23.8, 26.0, 1.2, 0.03, "mtn"],
  ["Batı Gatlar", 72.8, 76.5, 12.5, 19.5, 1.25, 0.03, "mtn"],
  ["Hindukuş", 66.5, 72.0, 34.0, 37.0, 1.30, 0.05, "mtn"],
  ["Mezopotamya Ovası", 40.0, 47.5, 31.0, 36.8, 0.90, 0.01, "plain"],
  ["İç Anadolu Platosu", 30.8, 36.0, 38.2, 40.0, 1.05, 0, "plt"],
];

export const PASSES: MountainPass[] = [
  ["Kilikya Kapıları", 34.7, 37.3, 0.05],
  ["Zagros Geçidi", 48.5, 34.8, 0.05],
  ["Daryal Geçidi", 44.7, 42.7, 0.06],
  ["Hazar Kapısı", 51.4, 35.7, 0.05],
  ["Hayber Geçidi", 71.1, 34.1, 0.06],
];

export const RN: readonly string[] = ["Çırak", "Kalfa", "Usta", "Ahi", "Ahi Baba"];

export const SK: ReadonlyArray<readonly [string, string]> = [
  ["Ticaret", "Alış satış farkı %1 azalır"],
  ["Yol bulma", "Yolculuk %4 kısalır"],
  ["Envanter yönetimi", "Yük kapasitesi +3"],
];

export const RIV: RivalDef[] = [
  { n: "Hacı Bedreddin", e: "🧔", c: "#2e7d32", tr: "Ahi esnafı: dengeli, her yöne gider", k: "bal", m: 1 },
  { n: "Lanfranco da Genova", e: "⚓", c: "#c0392b", tr: "Cenevizli: liman şehirleri ve lüks mallar", k: "sea", m: 1.2 },
  { n: "Yusuf el-Dımaşki", e: "🐫", c: "#8e5a2b", tr: "Şamlı kervancı: uzun doğu rotaları", k: "east", m: 1.1 },
  { n: "Sembat Orbelyan", e: "🕯️", c: "#6a3d9a", tr: "Ermeni tüccar: ihtiyatlı, kısa ve güvenli rotalar", k: "short", m: 0.95 },
  { n: "Bartolomeo Zeno", e: "🦁", c: "#1f77b4", tr: "Venedikli: gözü pek, riskli ama kârlı seferler", k: "risk", m: 1.25 },
];

export const WS: WorkshopDef[] = [
  { n: "Halı atölyesi", e: "🧶", g: 0, t: 25, c: 1500, in: [59, 3, 2], bn: "Halı (Yün→Halı)" },
  { n: "İpek dokuma", e: "🧵", g: 1, t: 36, c: 2500, in: [68, 2, 2], bn: "İpek (İplik→İpek)" },
  { n: "Tuzla", e: "🧂", g: 4, t: 12, c: 700 },
  { n: "Çini atölyesi", e: "🏺", g: 10, t: 46, c: 3200, in: [84, 2, 1], bn: "Çini (Çömlek→Çini)" },
  { n: "Zeytinyağı işliği", e: "🌿", g: 14, t: 22, c: 1200, in: [53, 3, 2], bn: "Yağ (Zeytin→Zeytinyağı)" },
  { n: "Sof tezgahı", e: "🧣", g: 16, t: 28, c: 1800, in: [59, 3, 2], bn: "Sof (Yün→Sof)" },
  { n: "Şaraphane", e: "🍷", g: 20, t: 30, c: 2200, in: [9, 3, 2], bn: "Şaraphane (Üzüm→Şarap)" },
  { n: "Çini fırını (odunla)", e: "🔥", g: 10, t: 42, c: 3000, in: [3, 3, 1], bn: "Çini fırını (Kereste→Çini)" },
  { n: "Demirci ocağı", e: "⚒️", g: 70, t: 24, c: 1400, in: [24, 2, 2], bn: "Demirci (Demir→Alet)" },
  { n: "Gümüş madeni", e: "🥈", g: 23, t: 55, c: 3600 },
  { n: "Altın ocağı", e: "💰", g: 22, t: 75, c: 5500 },
  { n: "Kraliyet darphanesi", e: "👑", g: 22, t: 48, c: 4200, in: [23, 2, 1], bn: "Darphane (Gümüş→Altın)" },
  { n: "Tunç dökümhanesi", e: "⚱️", g: 8, t: 28, c: 2600, in: [25, 2, 3], bn: "Tunç (Kalay→Bakır)" },
  { n: "Yünlü dokuma", e: "👘", g: 63, t: 22, c: 1300, in: [59, 2, 2], bn: "Dokuma (Yün→Kumaş)" },
  { n: "Katran & ahşap işliği", e: "🛢️", g: 82, t: 20, c: 1050, in: [3, 2, 2], bn: "Ahşap (Kereste→Katran)" },
  { n: "Pekmez imalathanesi", e: "🍮", g: 56, t: 20, c: 1150, in: [9, 2, 3], bn: "Pekmez (Üzüm→Pekmez)" },
  { n: "Bakırcı atölyesi", e: "🍳", g: 71, t: 26, c: 1600, in: [8, 2, 2], bn: "Bakırcı (Bakır→Kaplar)" },
  { n: "İplik eğirme", e: "🪡", g: 68, t: 18, c: 950, in: [59, 2, 3], bn: "İplik (Yün→İplik)" },
  { n: "Pamuklu dokuma", e: "👕", g: 64, t: 21, c: 1250, in: [44, 2, 2], bn: "Pamuklu (Pamuk→Kumaş)" },
  { n: "Debbağhane", e: "🥾", g: 60, t: 24, c: 1350, in: [7, 2, 2], bn: "Debbağ (Deri→İşlenmiş)" },
];

export const TY: CaravanType[] = [
  { n: "Katır", e: "🐴", cap: 8, sp: 1, pr: 600 },
  { n: "Deve", e: "🐪", cap: 20, sp: 1.2, pr: 1800 },
  { n: "Büyük Kervan", e: "🐫", cap: 35, sp: 1.35, pr: 3200 },
];

export const WARG: readonly string[] = ["Buğday", "Tuz", "Demir", "Deri", "Koyun"];

export const TAXS: Record<string, TaxInfo> = {
  seljuk: { n: "Bac-ı Pazar", r: 0.08, lx: 0, d: "Ahi esnafı himayesinde adil resim" },
  nicaea: { n: "Kommerkion", r: 0.10, lx: 0.02, d: "Bizans geleneği %10 ticaret resmi" },
  trebizond: { n: "Kommerkion", r: 0.09, lx: 0.02, d: "Liman ve geçiş resmi" },
  cilicia: { n: "İmtiyazlı Gümrük", r: 0.07, lx: 0, d: "Venedik ve Ceneviz'e ayrıcalık" },
  artuqid: { n: "Maks", r: 0.06, lx: 0, d: "Küçük beylik, düşük pazar harcı" },
  ayyubid: { n: "Maks-ı Sultani", r: 0.09, lx: 0.02, d: "Şam–Mısır pazar harçları" },
  cyprus: { n: "Commerciarium", r: 0.06, lx: 0, d: "Lüzinyan serbest ticaret politikası" },
  latin: { n: "Venedik Rüsumu", r: 0.09, lx: 0.03, d: "Lüks mallara ağır, Venedik imtiyazlı" },
  georgia: { n: "Gürcü Gümrüğü", r: 0.07, lx: 0.02, d: "Kervan yolu geçiş harcı" },
  abbasid: { n: "Uşr", r: 0.06, lx: 0.01, d: "Halifelik pazar öşrü" },
  jerusalem: { n: "Fondaco Rüsumu", r: 0.08, lx: 0, d: "İtalyan kolonilerine muafiyet" },
  antioch: { n: "Haçlı Gümrüğü", r: 0.08, lx: 0.02, d: "Liman ve İtalyan kolonilerine imtiyazlı resim" },
  khwarazm: { n: "Harac ve Bac", r: 0.07, lx: 0.01, d: "Savaş hâlindeki ordu devleti, geçişten harac alır" },
  venice: { n: "Dazio", r: 0.07, lx: 0.02, d: "Serbest liman; lüks mallardan dazio" },
  athens: { n: "Frank Resmi", r: 0.09, lx: 0.02, d: "Frank derebeylerinin pazar harcı" },
  hospitaller: { n: "Hospitaller Resmi", r: 0.07, lx: 0, d: "Şövalye tarikatı geçiş harcı" },
  kipchak: { n: "Kıpçak Tamgası", r: 0.07, lx: 0.01, d: "Kuzey bozkır kervan geçiş harcı" },
  rasulid: { n: "Aden Gümrüğü", r: 0.07, lx: 0.01, d: "Hint Okyanusu baharat ve buhur resmi" },
  uyunid: { n: "Ahsa Öşrü", r: 0.06, lx: 0, d: "Basra Körfezi inci ve hurma resmi" },
  oman: { n: "Umman İmamlığı Resmi", r: 0.06, lx: 0.01, d: "Umman Denizi baharat ve inci resmi" },
  arab: { n: "Necd Kervan Bacı", r: 0.05, lx: 0, d: "Çöl vaha ve kervan muhafaza resmi" },
  chagatai: { n: "Tamga", r: 0.10, lx: 0.03, d: "Mâverâünnehir ve İpek Yolu Moğol tamga vergisi" },
  gujarat: { n: "Mandapika", r: 0.08, lx: 0.02, d: "Gucerat limanlarının gümrük ve geçiş resmi" },
  yadava: { n: "Şulka", r: 0.07, lx: 0.01, d: "Devagiri ve Konkan kıyısı ticaret resmi" },
  rajput: { n: "Şulka", r: 0.07, lx: 0.01, d: "Yerel raca resimleri" },
  delhi: { n: "Hindistan Uşr & Cizyesi", r: 0.08, lx: 0.02, d: "Sind ve Pencap baharat-şeker ticaret resmi" },
  bulgar: { n: "Bulgar Gümrüğü", r: 0.08, lx: 0.01, d: "II. İvan Asen dönemi kervan ve Tuna geçiş resmi" },
  epirus: { n: "Kommerkion", r: 0.09, lx: 0.02, d: "Epir–Adriyatik kıyı ve geçit resmi" },
  serbia: { n: "Sırp Gümüş Resmi", r: 0.09, lx: 0.02, d: "Nemanjić krallığı maden ve geçit gümrüğü" },
  bosnia: { n: "Banlık Gümrüğü", r: 0.08, lx: 0.02, d: "Bosna yaylası ve nehir geçit harcı" },
  achaea: { n: "Mora Baronluğu Resmi", r: 0.09, lx: 0.02, d: "Ahaya Frank prensliği liman ve şarap vergisi" },
  ragusa: { n: "Ragusa Liman Resmi", r: 0.07, lx: 0.03, d: "Dubrovnik cumhuriyeti deniz ticareti harcı" },
  hungary: { n: "Tuz ve Geçit Resmi", r: 0.08, lx: 0.02, d: "Macar Krallığı Tuna ve Erdel kervan harcı" },
  makuria: { n: "Baqt & Nil Resmi", r: 0.07, lx: 0.01, d: "Nubya Nil geçidi ve fildişi-altın harcı" },
  alodia: { n: "Soba Pazar Harcı", r: 0.07, lx: 0.01, d: "Mavi ve Beyaz Nil kavşağı kervan resmi" },
  ethiopia: { n: "Aksum & Kızıldeniz Resmi", r: 0.08, lx: 0.02, d: "Habeş yaylası altın, misk ve buhur gümrüğü" },
  kilwa: { n: "Sevahil Öşrü", r: 0.06, lx: 0.01, d: "Swahili kıyısı altın, fildişi ve Hint Okyanusu ticaret resmi" },
  almohad: { n: "Uşr ve Mağrib Gümrüğü", r: 0.07, lx: 0.01, d: "Mağrib ve Endülüs kervanları ile Cebelitarık ve İfrikiye liman resmi" },
  hafsid: { n: "İfrîkıye Liman Resmi", r: 0.08, lx: 0.02, d: "Hafsîlerin Tunus ve Trablus deniz gümrüğü" },
  song: { n: "Shibosi Gümrüğü", r: 0.09, lx: 0.02, d: "Güney Song deniz ticareti ve porselen-ipek ihraç resmi" },
  jin: { n: "Kuzey Gümrük Resmi", r: 0.10, lx: 0.02, d: "Sarı Irmak havzası ve İç Asya sınır ticareti vergisi" },
  eastern_xia: { n: "Doğu Xia Resmi", r: 0.09, lx: 0.02, d: "Liaodong sınır ve maden ticaret harcı" },
  kakatiya: { n: "Dekkan Pazar Resmi", r: 0.09, lx: 0.01, d: "Varangal maden, pamuk ve baharat kervanı vergisi" },
  chola: { n: "Nagaram Liman Resmi", r: 0.08, lx: 0.01, d: "Malabar ve Koromandel kıyısı baharat ve inci gümrüğü" },
  tibet: { n: "Yayla Kervan Resmi", r: 0.07, lx: 0.01, d: "Himalaya ve Tibet platosu misk, yün ve tuz kervanı resmi" },
  castile: { n: "Portazgo Resmi", r: 0.08, lx: 0.01, d: "Kastilya ve León yol ve pazar geçiş vergisi" },
  portugal: { n: "Lizbon Liman Resmi", r: 0.08, lx: 0.01, d: "Atlas Okyanusu ve Tagus ağzı deniz ticareti vergisi" },
  aragon: { n: "Lezda Gümrüğü", r: 0.08, lx: 0.01, d: "Barselona ve Balear deniz ticareti vergisi" },
  sicily: { n: "Doana Gümrüğü", r: 0.09, lx: 0.02, d: "II. Friedrich dönemi Sicilya ve Güney İtalya krallık resmi" },
  papal: { n: "Roma Yol Resmi", r: 0.09, lx: 0.01, d: "Papalık toprakları kervan ve hacı geçiş vergisi" },
  genoa: { n: "Compera Gümrüğü", r: 0.07, lx: 0.01, d: "Ceneviz Cumhuriyeti Akdeniz ve Karadeniz ticaret resmi" },
  florence: { n: "Gabella Gümrüğü", r: 0.08, lx: 0.01, d: "Toskana ve Arno vadisi yün, ipek ve bankacılık resmi" },
};

export const QD: readonly QuestTemplateDef[] = [
  { t: "trips", x: "{n} sefer tamamla", n: [2, 4], r: 150 },
  { t: "profit", x: "{n} altın kâr et", n: [500, 900], r: 200, sc: 1 },
  { t: "sell", x: "{n} satış yap", n: [4, 7], r: 120 },
  { t: "buy", x: "{n} alım yap", n: [4, 7], r: 120 },
  { t: "cv", x: "Kervanların {n} sefer bitirsin", n: [2, 3], r: 180 },
  { t: "gift", x: "Bir devlete hediye gönder", n: [1, 1], r: 150 },
  { t: "ws", x: "Atölyeden stok al", n: [1, 2], r: 130 },
];

export const QW: readonly QuestTemplateDef[] = [
  { t: "trips", x: "{n} sefer tamamla", n: [15, 22], r: 700 },
  { t: "profit", x: "{n} altın kâr et", n: [4000, 6500], r: 1000, sc: 1 },
  { t: "cv", x: "Kervanların {n} sefer bitirsin", n: [8, 12], r: 800 },
  { t: "gift", x: "Devletlere {n} hediye gönder", n: [3, 5], r: 600 },
  { t: "sell", x: "{n} satış yap", n: [20, 30], r: 600 },
  { t: "enc", x: "Ansiklopedide {n} yeni madde aç", n: [2, 4], r: 700 },
  { t: "vk", x: "Bir hayır eseri yaptır", n: [1, 1], r: 900 },
];

export const TRAITS: Record<string, TraitDef> = {
  pazar: { e: "🏛️", n: "Büyük Pazar", d: "Satışlarda +%3 fiyat", sp: 0.03 },
  liman: { e: "⚓", n: "Liman", d: "Gümrük −%1", tx: -0.01 },
  serbest: { e: "🕊️", n: "Serbest Liman", d: "Gümrük −%2", tx: -0.02 },
  medrese: { e: "📚", n: "İlim Merkezi", d: "Satışlardan +%25 tecrübe", xp: 0.25 },
  hac: { e: "🧭", n: "Hac Yolu", d: "Gülsuyu, Kehribar ve Baharat satışında +%8", pm: [13, 18, 2], pb: 0.08 },
  zanaat: { e: "🔨", n: "Zanaat Merkezi", d: "Buradaki atölyeler %15 hızlı üretir", ws: 0.15 },
  elci: { e: "🎖️", n: "Elçilik Merkezi", d: "Devlet hediyeleri %25 ucuz", dg: 0.25 },
};

export const CTR: Record<string, string[]> = {
  Konya: ["pazar", "medrese", "elci"],
  Kayseri: ["pazar", "medrese"],
  Sivas: ["pazar", "medrese"],
  Trabzon: ["pazar", "elci"],
  Diyarbekir: ["pazar", "elci"],
  Tiflis: ["pazar", "medrese", "elci"],
  Selanik: ["pazar", "serbest"],
  Konstantinopolis: ["pazar", "medrese", "elci"],
  Halep: ["pazar", "zanaat"],
  Şam: ["pazar", "medrese", "hac", "elci"],
  Bağdat: ["pazar", "medrese", "elci"],
  Musul: ["pazar"],
  Tebriz: ["pazar", "medrese", "zanaat", "elci"],
  İsfahan: ["pazar", "zanaat"],
  Gence: ["pazar"],
  Basra: ["pazar"],
  Kandiye: ["pazar", "serbest", "elci"],
  Hemedan: ["pazar", "medrese", "elci"],
  Antakya: ["pazar", "elci"],
  Nikosia: ["serbest", "elci"],
  Hanya: ["serbest"],
  Akka: ["serbest", "elci"],
  Trablus: ["serbest"],
  Rodos: ["serbest"],
  Tırnova: ["pazar", "elci"],
  Filibe: ["pazar", "zanaat"],
  Sofya: ["pazar", "zanaat"],
  Varna: ["serbest"],
  Silistre: ["pazar"],
  Vidin: ["pazar"],
  Niş: ["zanaat"],
  Üsküp: ["pazar"],
  Ohri: ["zanaat"],
  Draç: ["serbest", "elci"],
  Arta: ["pazar", "elci"],
  Mistra: ["zanaat"],
  Belgrad: ["pazar", "elci"],
  Braşov: ["pazar", "zanaat"],
  Yaş: ["pazar"],
  Harezm: ["pazar", "medrese", "zanaat"],
  Asvan: ["pazar"],
  Dongola: ["pazar", "elci"],
  Soba: ["pazar"],
  Aksum: ["pazar", "elci"],
  Masavva: ["serbest"],
  Antalya: ["serbest"],
  Nikaia: ["medrese", "zanaat", "elci"],
  Kûfe: ["medrese", "hac"],
  Kerbela: ["medrese", "hac"],
  Erbil: ["medrese"],
  Hille: ["medrese", "zanaat"],
  Kudüs: ["hac", "elci"],
  Busra: ["hac"],
  Kerek: ["hac"],
  Gazze: ["hac"],
  Vâsıt: ["hac"],
  Yafa: ["hac"],
  Ankara: ["zanaat"],
  Karahisar: ["zanaat"],
  Rey: ["zanaat"],
  Prusa: ["zanaat"],
  Ayıntab: ["zanaat"],
  Ruha: ["zanaat"],
  Tokat: ["zanaat"],
  Amasya: ["zanaat"],
  Hama: ["zanaat"],
  Maraş: ["zanaat"],
  Meraga: ["zanaat"],
  Sis: ["elci"],
  Atina: ["elci"],
  Kahire: ["pazar", "medrese", "hac", "elci"],
  İskenderiye: ["pazar", "serbest"],
  Dimyat: ["pazar"],
  Anhilvâra: ["pazar"],
  Kanbâyat: ["pazar"],
  Somnât: ["pazar"],
  Tâna: ["pazar"],
  Devagiri: ["pazar"],
  Mekke: ["pazar", "hac"],
  Medine: ["pazar", "hac"],
  Taiz: ["pazar"],
  Aden: ["pazar", "serbest"],
  Gürgan: ["pazar"],
  Nişabur: ["pazar", "medrese"],
  Merv: ["pazar", "medrese"],
  Herât: ["pazar"],
  Buhara: ["pazar", "medrese"],
  Semerkant: ["pazar", "medrese"],
  Belh: ["pazar", "medrese"],
  Gazne: ["pazar", "medrese"],
  Multan: ["pazar"],
  Lahor: ["pazar", "medrese"],
  Delhi: ["pazar", "medrese"],
  Deybül: ["pazar", "serbest"],
  Cend: ["pazar"],
  Kaşgar: ["pazar", "serbest"],
  Zerenç: ["pazar", "medrese"],
  Tiz: ["pazar", "serbest"],
  Kirman: ["pazar"],
  "El-Yemâme": ["pazar"],
  "El-Ahsâ": ["pazar"],
  Umman: ["pazar", "serbest"],
  Kefe: ["pazar", "serbest"],
  Azak: ["pazar"],
  Akkerman: ["pazar", "serbest"],
  İtil: ["pazar"],
  Menteşe: ["pazar"],
  Amasra: ["pazar", "serbest"],
  Lâdik: ["pazar"],
  Kütahya: ["pazar", "medrese"],
  Erzincan: ["pazar"],
  Harput: ["pazar", "medrese"],
};

export const CAPS: Set<string> = new Set([
  "Konya", "Tûnus", "Visoko", "Dubrovnik", "Ras", "Mistra", "Kahire", "Konstantinopolis",
  "Nikaia", "Trabzon", "Sis", "Mardin", "Şam", "Nikosia", "Tiflis", "Bağdat", "Akka",
  "Atina", "Antakya", "Candia", "Tebriz", "Tırnova", "Arta", "Dongola", "Soba",
  "Aksum", "Taiz", "El-Ahsâ", "Umman", "El-Yemâme", "Semerkant", "Anhilvâra",
  "Devagiri", "Delhi", "İtil", "Kilwa Kisiwani", "Marrâkeş", "İşbîliye",
]);

export const TR: readonly TreatyDef[] = [
  { n: "Venedik", c: [3, 5, 12, 23, 62, 63, 44, 75] },
  { n: "Ceneviz", c: [4, 5, 15, 21, 25, 43, 36, 76] },
  { n: "Kıbrıs Krallığı", c: [4, 18, 28] },
  { n: "İznik (Laskaris)", c: [11, 12, 22, 61] },
  { n: "Hospitalier", c: [38] },
];

export const LUX_GOODS: readonly number[] = [0, 1, 2, 10, 11, 12, 13, 18, 20, 22, 23, 26, 27, 29, 30, 32, 33];

export const ERA_ST: readonly string[] = [
  "seljuk", "trebizond", "georgia", "artuqid", "abbasid", "ayyubid", "cilicia",
  "ilkhanate", "mongol", "kipchak", "rasulid", "uyunid", "oman", "arab", "chagatai", "delhi",
];
