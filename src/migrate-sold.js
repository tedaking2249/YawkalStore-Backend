import { q } from "./db.js";
await q("alter table products add column if not exists sold boolean not null default false");
console.log("Sold status ready");
process.exit(0);