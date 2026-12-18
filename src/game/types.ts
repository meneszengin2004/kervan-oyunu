/** Shared domain types for the extracted game systems and their runtime boundary. */
import type { MountainPass, TerrainZone } from "./worldData.ts";
export type Good = readonly [name: string, icon: string, basePrice: number, rare: number];

export interface City {
  n: string;
  st: string;
  m: number[];
  p?: readonly number[];
  lb?: readonly (string | number)[];
  cap?: number;
}

export interface StateInfo { n: string; sn: string; r?: string; c?: string }
export interface TaxInfo { n: string; r: number; lx: number; d?: string }
export interface WorldEconomyEvent {
  id: string;
  kind: "route_close" | "tax_hike" | "privilege" | "blockade" | "siege" | "insecurity" | "revival";
  title: string; desc: string; untilDay: number;
  city?: number; state?: string; taxMod: number; riskMod: number; capMod: number; portMod: number;
}
export interface MarketEvent { c: number; g: number; m: number; until: number }
export interface PriceMemory { p: number; d?: number; b?: number; t?: number; hist?: Array<{ d: number; p: number }> }
export interface TripChronicleEntry {
  t: number;
  txt: string;
  tone?: string;
}
export interface TripState {
  from: number; to: number; path: number[]; legs?: number[]; start: number; end: number;
  passed: number; evDone: number; noRaid: number; hasSea: boolean; boosted?: number;
  morale?: number; fatigue?: number; molaUsed?: number; evCount?: number;
  riskPct?: number; escortUsed?: number; detourUsed?: number; hanDiscountUsed?: number;
  perishRiskPct?: number; chronicle?: TripChronicleEntry[];
}
export interface FleetShip {
  id?: number;
  y: number; a: number; b: number; at: number; to: number; start: number; end: number;
  path?: number[]; paused: number; mode?: string; cargo: [goodIndex: number, quantity: number];
  cost: number; earned: number; runs: number; strat?: number; hull?: number;
  name?: string; h?: number; flagship?: number;
}
export interface WarehouseState { lv: number; inv: Record<number, number>; avg: Record<number, number> }
export interface PropertyState { c: number; k: number; earned: number }
export interface TradeAgentState { c: number; auto: number; bought?: number; earned?: number; since?: number }
export interface WorkshopState { c: number; k: number; s: number; w: number; in?: number; u?: number; at?: number; ia?: number; opexAcc?: number; opex?: number }
export interface TenderState { id: number; city: number; good: number; qty: number; reward: number; rep: number; untilDay: number }
export interface LoanState { a: number; t: "mud" | "faiz"; r: number; d0: number; due: number }
export interface InformalLoanState { a: number; due: number; d0?: number }
export interface OutgoingLoanState { a: number; ret: number; due: number; to: string; done: number; busted: number }
export interface QuestItemState { t: string; x: string; n: number; r: number; b: number; c: number }
export interface QuestListState { k: string | number; l: QuestItemState[]; all: number }
export interface FairState { c: number; until: number }
export interface DealState { c?: number; g?: number; qty?: number; price?: number; done?: number; d: number; [key: string]: string | number | boolean | undefined }
export interface EncounterState { type: number; sea: boolean | number; at?: number; chainStep?: number; chainKey?: string }
export interface CourierState { t: number; c: number; k?: number }
export interface InvestmentUiState { iqtaSel: number; portSel: number; whSel: number }
export interface CaravanState {
  y: number; a: number; b: number; at: number; to: number; start?: number; end: number; path?: number[];
  cargo: [number, number]; cost?: number; paused: number; earned: number; runs: number;
  strat?: number; preset?: string; name?: string; upCap?: number; upEsc?: number;
}
export interface RivalEntityState { w: number; ws: number; cv: number; bankrupt: number; lastGain: number }
export interface NpcUnitState { i: number; a: number; b: number; g: number; path?: number[]; start: number; end: number }
export interface ShipType { id: string; name: string; role?: string; emoji: string; price: number; upkeep: number; cap: number; riskMult: number; maxHull: number; speedMult: number; desc: string }
export interface CaravanType { n: string; e: string; cap: number; sp: number; pr: number }
export interface CityEconomyProfile { primaryGoods: number[]; prodCap: number; popDemandFactor: number }
export interface RuntimeMapEngine { flyTo(...args: number[]): void; sync(): void }
export interface RoutePlan { path: number[]; secs: number; risk: number; hasSea: boolean }

export interface InvestmentDependencies {
  ui: InvestmentUiState; getState: () => GameState; C: City[]; G: Good[];
  CAPS: ReadonlySet<string>; PORTS: number[]; PORTS_SET: ReadonlySet<number>; SILK: string[];
  MAJOR_HUBS: ReadonlySet<string>; SHIP_TYPES: ShipType[]; FLEET_MAX: number;
  setLog: SetLog; render: RenderAction; beep: BeepAction; save: SaveAction;
  stateBadgeHtml: (state: string) => string; sp: (city: number, good: number) => number;
  effectiveCap: () => number; L: () => number;
  worldEvFor: (city: number) => WorldEconomyEvent[]; isFair: (city: number) => boolean;
  warAt: (city: number) => unknown; cityProdCap: (city: number) => number; ssnIdx: () => number;
  computeShipEffectiveCap: (shipType: number, hull?: number) => number;
}

export interface DayProgressionDependencies {
  getState: () => GameState; C: City[]; G: Good[]; PORTS: number[]; FAIR_HUBS: number[];
  rumor: () => void; loanDay: () => void; tefDay: () => void; iqtaDayIncome: () => number;
  portDayIncome: () => number; fleetDayUpkeep: () => number;
  propRentInfo: (property: PropertyState) => { rent: number };
  whDayUpkeep: () => number; sp: (city: number, good: number) => number;
  genDeal: () => void; rnd: (max: number) => number; day: () => number; yr: () => number;
  isAlcohol: (good: number) => boolean; isMuslimCity: (city: number) => boolean; setLog: SetLog;
}

export interface MarketSimulationDependencies {
  getState: () => GameState; C: City[]; G: Good[]; PORTS: number[]; PORTS_SET: ReadonlySet<number>;
  ADJ: Array<Array<{ to: number }>>; isAlcohol: (good: number) => boolean;
  isMuslimCity: (city: number) => boolean; ALCOHOL_SET: ReadonlySet<number>;
  cityProdCap: (city: number) => number; cityProfile: (city: number) => CityEconomyProfile;
  pr: (city: number, good: number) => number; sp: (city: number, good: number) => number;
  L: () => number; totalCap: () => number; day: () => number; rnd: (max: number) => number;
  recAt: (city: number) => void; setLog: SetLog; warAt: (city: number) => unknown;
}

export type SfxKind = "coin" | "buy" | "depart" | "arrive" | "alert" | "warn" | "milestone" | "rest";

export interface TradeActionDependencies {
  getState: () => GameState; C: City[]; G: Good[]; PORTS_SET: ReadonlySet<number>;
  CF: { impact: number }; EAST_CITIES: number[]; setLog: SetLog; beep: BeepAction;
  playSfx?: (kind: SfxKind) => void;
  save: SaveAction; render: RenderAction; isAlcohol: (good: number) => boolean;
  isMuslimCity: (city: number) => boolean; ensureStock: () => void;
  effectiveCap: () => number; L: () => number;
  pr: (city: number, good: number) => number; cityMaxStock: (city: number, good: number) => number;
  sp: (city: number, good: number) => number; tax: (city: number, good: number) => number;
  ssnIdx: () => number; ctXp: (city: number) => number; syncTaxYear: () => void;
  smugRisk: (city: number) => number; findPath: (from: number, to: number, allowSea: boolean, mode?: string) => RoutePlan;
  getRouteMode: () => string; setFull: (value: boolean) => void; fpClear: () => void;
  edgeSecs: (from: number, to: number, overland: boolean) => number; totalCap: () => number;
  setSel: (city: number | null) => void; setSelRoad: (road: [number, number] | null) => void;
  getSpoilageRisk?: (toCity: number, tripSecs: number) => { pct: number; level: string; label: string };
}

export interface FinanceDependencies {
  getState: () => GameState; C: City[]; G: Good[]; STATES: Record<string, StateInfo>;
  TAXS: Record<string, TaxInfo>; ctDg: (city: number) => number; taxSt: (state: string, luxury?: number) => number;
  rl: () => number; beep: BeepAction; save: SaveAction; render: RenderAction; setLog: SetLog;
  day: () => number; nw: () => number; TY: CaravanType[]; rnd: (max: number) => number;
}

export interface FleetSimulationDependencies {
  ui: { shipA: number; shipB: number; shipRen: number }; getState: () => GameState;
  C: City[]; G: Good[]; PORTS: number[]; PORTS_SET: ReadonlySet<number>;
  ADJ: Array<Array<{ to: number; sea: boolean }>>; CF: { spread: number; impact: number };
  SHIP_TYPES: ShipType[]; FLEET_MAX: number; edgeSecs: (from: number, to: number, overland: boolean) => number;
  edgeRisk: (from: number, to: number) => number; isAlcohol: (good: number) => boolean;
  isMuslimCity: (city: number) => boolean; computeShipEffectiveCap: (type: number, hull?: number) => number;
  computeShipSpeedMult: (type: number, hull: number | undefined, hasShipyard: boolean) => number;
  pr: (city: number, good: number) => number; hasAnyTersane: () => boolean;
  activeFlagship: () => FleetShip | null; worldEvFor: (city: number) => WorldEconomyEvent[];
  sp: (city: number, good: number) => number; setLog: SetLog; render: RenderAction; beep: BeepAction;
  save: SaveAction; fleetDayUpkeep: () => number; MapEng: RuntimeMapEngine;
  XY: (city: number) => [number, number]; setSel: (city: number | null) => void;
  setSelRoad: (road: [number, number] | null) => void; setTab: (tab: string) => void; getMapZoom: () => number;
}

/** Persisted game state fields consumed by extracted modules; optional fields reflect legacy saves. */
export interface GameState {
  gold: number;
  at: number;
  inv: number[];
  avg: number[];
  dr: number[][];
  stock: number[][];
  trip?: TripState | null;
  ports?: Record<number, number>;
  fleet?: FleetShip[];
  wh?: Record<number, WarehouseState | undefined>;
  props?: PropertyState[];
  tenders?: TenderState[];
  iqta: Record<number, number>;
  agents?: TradeAgentState[];
  ws: WorkshopState[];
  ev: MarketEvent[];
  worldEv?: WorldEconomyEvent[];
  seen?: Record<string, PriceMemory | 1 | undefined>;
  vol: Record<number, number>;
  ks: number[];
  vk: CourierState[];
  cv: CaravanState[];
  loan?: LoanState | null;
  tef?: InformalLoanState | null;
  tefOut: OutgoingLoanState[];
  fair?: FairState | null;
  deal?: DealState | null;
  dq?: QuestListState;
  wq?: QuestListState;
  od?: { d: number; l: Array<{ g: number; n: number; r: number; done: number; crisisMult?: number }> };
  wk?: { d: number; c: number; g: number; n: number; r: number; done: number; crisisMult?: number } | null;
  dumpMem?: Record<string, number>;
  rivFeed?: Array<{ t: number; txt: string; tone?: string }>;
  dip: Record<string, number>;
  stTaxYr: Record<string, number>;
  stTaxTot?: Record<string, number>;
  propYr?: number;
  zakatYr?: number;
  zakatTot?: number;
  tg?: Record<number, number>;
  src?: Record<number, number>;
  gq: Record<string, number>;
  gqClaimed?: string[];
  vs?: Record<string, number>;
  enc?: EncounterState | null;
  ency: string[];
  ach: string[];
  log?: string;
  playerName?: string;
  theme?: string;
  fullUI?: number;
  gen?: number;
  leg?: number;
  trips?: number;
  xp?: number;
  rep?: number;
  profit: number;
  best?: number;
  nBuy?: number;
  nSell?: number;
  nGift?: number;
  nCv?: number;
  nWs?: number;
  qDone?: number;
  stepCur?: number;
  netCur?: number;
  econDay?: number;
  noLoan: number;
  loanPaid?: number;
  gd: number;
  ins?: number;
  smug?: number;
  smugNet?: number;
  cvRes?: number;
  rested?: number;
  defZoom?: number;
  fx?: number;
  mus?: number;
  snd?: number;
  hap?: number;
  wx?: { m: number; until: number };
  mg?: number;
  sk: number[];
  npc?: NpcUnitState[];
  haggleAt?: number;
  haggleDay?: number;
  haggleWin?: number;
  day1Done?: number;
  v?: number;
  schemaVersion?: number;
  gz?: number;
  cap?: number;
  t0: number;
  ld: number;
  mt?: number;
  y0?: number;
  tut?: number;
  sv?: number;
  mv?: number;
  fm?: number;
  tr: number[];
  lodgeKey?: string;
  sofra?: { c: number; until: number } | null;
  rm?: { c: number; g: number; up: boolean; d: number } | null;
  lg?: string;
  stk?: number;
  riv?: RivalEntityState[];
  rkY?: number;
  chief?: number;
  chainN?: number;
  hist: string[];
  taxYrKey?: number;
  stTaxPrev?: Record<string, number>;
  goal?: number;
}

export type SetLog = (message: string, tone?: string) => void;
export type SaveAction = () => void;
export type RenderAction = () => void;
export type BeepAction = (frequency: number, duration: number) => void;

export interface CaravanViewDependencies {
  cvSub: string; S: GameState; FLEET_MAX: number; fleetTab: () => string; TY: CaravanType[];
  ren: number; escapeHtml: (value: unknown) => string; C: City[]; G: Good[];
  render: RenderAction; opts: (city: number) => string; hA: number; hB: number;
  lastPreset?: string;
}
export interface GuildQuest { id: string; goal: number; stat?: string; t: string; d: string; rGold: number; rRep: number; perk: string }
export interface GuildViewDependencies {
  S: GameState; qHtml: () => string; GUILD_Q: GuildQuest[]; hasPerk: (id: string) => boolean;
  gqVal: (quest: GuildQuest) => number; C: City[]; G: Good[]; day: () => number;
  qCheck: () => void; qProg: (quest: QuestItemState) => number;
}
export interface ScreenViewDependencies {
  tab: string; S: GameState; C: City[]; G: Good[]; ic: (name: string) => string;
  boostTrip: () => void; restOnTrip?: () => void; hireTripEscort?: () => void; detourTripPass?: () => void;
  nearHanSpot?: (trip: TripState) => boolean;
  ssn?: () => { e: string; n: string };
  ssnIdx: () => number;
  isSeaEdge: (a: number, b: number) => boolean;
  terrainOf: (a: number, b: number) => { z: TerrainZone | null; pass: MountainPass | null };
  render: RenderAction; logHtml: () => string; cvTab: () => string;
  hanTab: () => string; loncaTab: () => string; stats: () => string; settingsTab: () => string;
  bkList: () => Array<{ t: number; y: number; g: number }>;
  bkRestore: (index: number) => void; errLogHtml: () => string;
  tripPanelHtml: () => string; marketHtml: () => string;
}
