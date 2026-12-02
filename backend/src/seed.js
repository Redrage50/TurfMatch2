import bcrypt from "bcryptjs";
import { db, uid } from "./db.js";
import { config } from "./config.js";
import { mumbaiTurfs } from "./seedTurfs.js";
import { seedPlayers, seedTeams } from "./seedPeople.js";

// Fills empty tables with the sample turfs, players and teams, and makes sure an admin
// exists. Safe to run on every start: it never overwrites existing data.
export function seedIfEmpty() {
  const count = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
  db.transaction(() => {
    if (count("turfs") === 0) {
      const ins = db.prepare("INSERT INTO turfs (id,data) VALUES (?,?)");
      mumbaiTurfs.forEach((t) => ins.run(t.id, JSON.stringify(t)));
    }
    if (count("players") === 0) {
      const ins = db.prepare("INSERT INTO players (id,user_id,data) VALUES (?,NULL,?)");
      seedPlayers.forEach((p) => ins.run(p.id, JSON.stringify(p)));
    }
    if (count("teams") === 0) {
      const ins = db.prepare("INSERT INTO teams (id,owner_id,data) VALUES (?,NULL,?)");
      seedTeams.forEach((t) => ins.run(t.id, JSON.stringify({ roster: [], ...t })));
    }
    if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
      db.prepare("INSERT INTO users (id,name,email,password_hash,role,profile_id,created_at) VALUES (?,?,?,?,?,NULL,?)")
        .run(uid("user"), "Turf Admin", config.seedAdminEmail, bcrypt.hashSync(config.seedAdminPassword, 10), "admin", new Date().toISOString());
      console.log(`Created admin account: ${config.seedAdminEmail} / ${config.seedAdminPassword}`);
    }
  })();
}
