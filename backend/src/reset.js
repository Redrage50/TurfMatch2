import fs from "node:fs";
import { config } from "./config.js";
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(config.dbFile + suffix, { force: true });
console.log("Database deleted. It will be recreated with sample data on the next start.");
