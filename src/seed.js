import { products } from "./sample/data.mjs";
import { pool, q } from "./db.js";
const [{ count }] = await q("select count(*)::int as count from products");
if (!count) for (const p of products)
  await q("insert into products (brand,name,category,condition,price,was,description) values ($1,$2,$3,$4,$5,$6,$7)",
    [p.brand, p.name, p.category, p.condition, p.price, p.was, p.description]);
console.log(count ? "Database already has products." : "Sample products added.");
await pool.end();