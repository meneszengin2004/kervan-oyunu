type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumberArray(value: unknown, maxLength: number, minValue = 0, maxValue = Number.MAX_SAFE_INTEGER): value is number[] {
  return Array.isArray(value) &&
    value.length > 0 &&
    value.length <= maxLength &&
    value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= minValue && item <= maxValue);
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
  return true;
}
