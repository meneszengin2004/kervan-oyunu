import { rmSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
for (const relativePath of ["dist", "server.js"]) {
  rmSync(resolve(root, relativePath), { recursive: true, force: true });
}
