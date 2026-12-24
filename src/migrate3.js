import { pool, q } from "./db.js";
await q("alter table events add column if not exists user_id integer references users(id) on delete set null");
await q("create table if not exists site_content (key text primary key, value jsonb not null)");
console.log("Tables ready.");
await pool.end();
