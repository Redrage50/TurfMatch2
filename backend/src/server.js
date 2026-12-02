import { app } from "./app.js";
import { config } from "./config.js";

if (config.jwtSecret === "dev-only-secret-change-me") {
  console.warn("⚠  JWT_SECRET is not set — using an insecure default. Set it in backend/.env.");
}
app.listen(config.port, () => {
  console.log(`TurfMatch API running at http://localhost:${config.port}/api  (try /api/health)`);
});
