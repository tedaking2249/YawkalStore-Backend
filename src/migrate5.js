import { pool, q } from "./db.js";
await q("alter table products add column if not exists details jsonb");
console.log("Tables ready.");
await pool.end();
