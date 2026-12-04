import { app } from "./app.js";
import { config } from "./config.js";
import { flush } from "./db.js";

if (config.jwtSecret === "dev-only-secret-change-me") {
  console.warn("⚠  JWT_SECRET is not set — using an insecure default. Set it in backend/.env.");
}
const server = app.listen(config.port, () => {
  console.log(`TurfMatch API running at http://localhost:${config.port}/api  (try /api/health)`);
});

// Hosts send SIGTERM before restarting or putting the service to sleep: save first.
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, async () => {
    console.log(`${sig} received, saving data…`);
    server.close();
    await flush();
    process.exit(0);
  });
}
