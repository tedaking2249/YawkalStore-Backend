import { pool, q } from "./db.js";
await q("alter table products add column if not exists inspection jsonb");
await q(`create table if not exists repairs (id serial primary key,
  user_id integer not null references users(id) on delete cascade, device text not null, problem text not null,
  details text not null default '', phone text not null, visit_date date not null,
  status text not null default 'Requested', quote integer, note text not null default '',
  created_at timestamptz not null default now())`);
console.log("Tables ready.");
await pool.end();
