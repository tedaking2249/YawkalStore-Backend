import { pool, q } from "./db.js";
await q(`create table if not exists messages (id serial primary key,
  customer_id integer not null references users(id) on delete cascade,
  sender text not null check (sender in ('customer','admin')), body text not null default '', image text,
  seen boolean not null default false, created_at timestamptz not null default now())`);
await q(`create table if not exists contests (id serial primary key, title text not null, prize text not null,
  draw_date date not null, winner_name text not null default '', photo text)`);
await q(`create table if not exists exchanges (id serial primary key,
  user_id integer not null references users(id) on delete cascade,
  product_id integer references products(id) on delete set null, wanted text not null, price integer not null,
  brand text not null, model text not null, ram text, storage text, condition text not null, battery integer,
  notes text, photo text, value integer, type text, amount integer, reply text,
  status text not null default 'Pending', created_at timestamptz not null default now())`);
console.log("Tables ready.");
await pool.end();