import { pool, q } from "./db.js";
await q(`create table if not exists favorites (
  user_id integer references users(id) on delete cascade,
  product_id integer references products(id) on delete cascade, primary key (user_id, product_id))`);
await q(`create table if not exists events (id serial primary key, type text not null,
  detail text not null default '', created_at timestamptz not null default now())`);
await q("create index if not exists events_time on events (created_at)");
console.log("Tables ready.");
await pool.end();