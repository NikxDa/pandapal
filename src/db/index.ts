import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

const dataDirectory = process.env.DATA_DIR || "data";
mkdirSync(dataDirectory, { recursive: true });
const sqlite = new Database(join(dataDirectory, "panda.sqlite"));
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");
export const database = drizzle(sqlite, { schema });
migrate(database, { migrationsFolder: "drizzle" });
