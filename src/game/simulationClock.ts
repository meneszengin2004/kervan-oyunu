export interface FixedStepBatch {
  cursorMs: number;
  steps: number;
  hasBacklog: boolean;
}

/** Advance a fixed-step simulation without dropping elapsed time after a frame stall. */
export function advanceFixedSteps(
  cursorMs: number,
  nowMs: number,
  stepMs: number,
  maxSteps: number,
  advance: () => void,
): FixedStepBatch {
  if (!Number.isFinite(cursorMs) || !Number.isFinite(nowMs) || stepMs <= 0 || maxSteps <= 0) {
    return { cursorMs, steps: 0, hasBacklog: false };
  }

  let next = cursorMs;
  let steps = 0;
  while (nowMs - next >= stepMs && steps < maxSteps) {
    advance();
    next += stepMs;
    steps++;
  }

  return { cursorMs: next, steps, hasBacklog: nowMs - next >= stepMs };
}
