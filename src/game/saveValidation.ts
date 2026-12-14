type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isFiniteNumberArray(value: unknown, maxLength: number, minValue = 0, maxValue = Number.MAX_SAFE_INTEGER): value is number[] {
  return Array.isArray(value) &&
    value.length > 0 &&
    value.length <= maxLength &&
    value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= minValue && item <= maxValue);
}

export interface SeenPrice {
  p: number;
  b: number;
  t: number;
  hist: Array<{ d: number; p: number }>;
}

export const SAVE_SCHEMA_VERSION = 1;

/** Upgrade legacy unversioned saves; reject unknown future formats without mutating input. */
export function migrateSaveSchema(value: unknown): UnknownRecord | null {
  if (!isRecord(value)) return null;
  const version = value.schemaVersion === undefined ? 0 : value.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0 || version > SAVE_SCHEMA_VERSION) return null;
  const migrated: UnknownRecord = { ...value };
  if (version === 0) migrated.schemaVersion = 1;
  return migrated;
}

/** Keep only bounded, numeric price records from imported/persisted market history. */
export function sanitizeSeenPrices(value: unknown, cityCount: number, goodCount: number): Record<string, SeenPrice | 1> {
  if (!isRecord(value)) return {};

  const clean: Record<string, SeenPrice | 1> = {};
  for (const [key, entry] of Object.entries(value)) {
    const match = /^(\d+)-(\d+)$/.exec(key);
    if (!match) continue;
    const city = Number(match[1]);
    const good = Number(match[2]);
    if (city >= cityCount || good >= goodCount) continue;
    if (entry === 1) {
      clean[key] = 1;
      continue;
    }
    if (!isRecord(entry) || !isFiniteNumber(entry.p) || !isFiniteNumber(entry.b) || !isFiniteNumber(entry.t)) continue;

    const hist = Array.isArray(entry.hist)
      ? entry.hist
          .filter((point): point is { d: number; p: number } =>
            isRecord(point) && isFiniteNumber(point.d) && isFiniteNumber(point.p),
          )
          .slice(-10)
          .map(({ d, p }) => ({ d, p }))
      : [];
    clean[key] = { p: entry.p, b: entry.b, t: entry.t, hist };
  }
  return clean;
}

/**
 * Minimal compatibility gate shared by local load and file import.
 * Detailed legacy migration and optional-field defaults stay in runtime.ts.
 */
export function isSaveEnvelope(value: unknown, cityCount: number, goodCount: number): value is UnknownRecord & { inv: number[]; dr: number[][] } {
  if (!isRecord(value)) return false;
  if (!isFiniteNumberArray(value.inv, goodCount) || value.inv.some((qty) => qty < 0)) return false;
  if (!Array.isArray(value.dr) || value.dr.length === 0 || value.dr.length > cityCount) return false;
  if (!value.dr.every((row) => isFiniteNumberArray(row, goodCount, 0, 5))) return false;
  if (value.playerName !== undefined && typeof value.playerName !== "string") return false;

  // These optional values are traversed before the legacy-save defaults run.
  // Reject malformed shapes here so they cannot throw halfway through migration.
  for (const key of ["ws", "cv", "ev"] as const) {
    if (value[key] !== undefined && (!Array.isArray(value[key]) || !value[key].every(isRecord))) return false;
  }
  for (const key of ["sofra", "wk", "rm", "trip"] as const) {
    if (value[key] !== undefined && value[key] !== null && !isRecord(value[key])) return false;
  }
  if (isRecord(value.trip) && value.trip.path !== undefined && !Array.isArray(value.trip.path)) return false;

  return true;
}
