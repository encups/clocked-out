// Deletes the local-mode database. Stop the dev server first.
import { rmSync } from "node:fs";
rmSync(new URL("../.local-data", import.meta.url), { recursive: true, force: true });
console.log("Local database removed. It is recreated on the next start.");
