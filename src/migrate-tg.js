import { q } from "./db.js";
await q("alter table products add column if not exists tg_id bigint, add column if not exists tg_kind text");
console.log("Telegram message columns ready");
process.exit(0);