import bcrypt from "bcryptjs";
import { pool, q } from "./db.js";
await q(`create table if not exists users (id serial primary key, name text not null, email text unique not null,
  password_hash text not null, role text not null default 'customer' check (role in ('customer','admin')),
  blocked boolean not null default false, created_at timestamptz not null default now())`);
await q(`create table if not exists products (id serial primary key, brand text not null, name text not null,
  category text not null check (category in ('phone','accessory')), condition text not null,
  price integer not null check (price > 0), was integer not null default 0, ram text, storage text,
  description text not null default '', image text, exchange text not null default 'no',
  created_at timestamptz not null default now())`);
await q(`insert into users (name,email,password_hash,role) values ('Store Admin',$1,$2,'admin')
  on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin'`,
  [process.env.ADMIN_EMAIL, await bcrypt.hash(process.env.ADMIN_PASSWORD, 12)]);
console.log("Database ready.");
await pool.end();