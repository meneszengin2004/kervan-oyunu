import assert from "node:assert/strict";
import { createSaveScheduler } from "./saveScheduler.ts";

let writes = 0;
const scheduler = createSaveScheduler(() => writes++, 5);
scheduler.schedule();
scheduler.schedule();
await new Promise((resolve) => setTimeout(resolve, 12));
assert.equal(writes, 1);

scheduler.schedule();
scheduler.flush();
assert.equal(writes, 2);
await new Promise((resolve) => setTimeout(resolve, 12));
assert.equal(writes, 2);

console.log("Save scheduler checks passed");
