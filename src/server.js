import { postToTelegram, updateTelegram } from "./telegram.js";
import { validate, qualityRoutes } from "./quality.js";
import { finalRoutes } from "./final.js";
import { moreRoutes } from "./more.js";
import { uploadRoutes } from "./uploads.js";
import { firebaseRoutes } from "./firebase.js";
import { features } from "./features.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { q } from "./db.js";

const app = express();
app.set("trust proxy", 1); // real visitor addresses behind the host
app.use(helmet(), cors({ origin: [process.env.CLIENT_URL, "https://localhost", "capacitor://localhost"] }), express.json({ limit: "1mb" }), validate);
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });
const fail = (res, code, error) => res.status(code).json({ error });
const session = u => ({ token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: "7d" }),
  user: { id: u.id, name: u.name, email: u.email, role: u.role } });

const allow = (...roles) => async (req, res, next) => {
  let id;
  try { id = jwt.verify(req.headers.authorization?.split(" ")[1], process.env.JWT_SECRET).id; }
  catch { return fail(res, 401, "Please sign in"); }
  const [user] = await q("select id,name,email,role,blocked from users where id=$1", [id]);
  if (!user || user.blocked) return fail(res, 401, "Account unavailable");
  if (!roles.includes(user.role)) return fail(res, 403, "Not allowed");
  req.user = user;
  next();
};

app.get("/api/health", async (req, res) => { await q("select 1"); res.json({ ok: true }); });

app.post("/api/auth/register", limit, async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || "") || (password || "").length < 8)
    return fail(res, 400, "Name, valid email and 8+ character password required");
  const [u] = await q("insert into users (name,email,password_hash) values ($1,$2,$3) on conflict (email) do nothing returning *",
    [name.trim(), email.toLowerCase(), await bcrypt.hash(password, 12)]);
  if (!u) return fail(res, 409, "That email is already registered");
  res.status(201).json(session(u));
});
app.post("/api/auth/login", limit, async (req, res) => {
  const { email, password } = req.body || {};
  const [u] = await q("select * from users where email=$1", [String(email || "").toLowerCase()]);
  if (!u || u.blocked || !(await bcrypt.compare(String(password || ""), u.password_hash)))
    return fail(res, 401, "Wrong email or password");
  res.json(session(u));
});
app.get("/api/me", allow("customer", "admin"), (req, res) => res.json(req.user));

const fields = ["brand", "name", "category", "condition", "price", "was", "ram", "storage", "description", "image", "exchange"];
const values = b => fields.map(f => b[f] ?? ({ was: 0, description: "", exchange: "no" })[f] ?? null);
const valid = b => b?.brand && b.name && ["phone", "accessory"].includes(b.category) && b.condition && Number.isInteger(b.price) && b.price > 0;
const marks = fields.map((_, i) => "$" + (i + 1)).join(",");

app.get("/api/products", async (req, res) => res.json(await q("select * from products order by id desc")));
app.post("/api/products", allow("admin"), async (req, res) => {
  if (!valid(req.body)) return fail(res, 400, "Missing or invalid product fields");
  const [p] = await q(`insert into products (${fields}) values (${marks}) returning *`, values(req.body));
  res.status(201).json(p);
});
app.post("/api/products/:id/announce", allow("admin"), async (req, res) => {
  const [p] = await q("select * from products where id=$1", [Number(req.params.id) || 0]);
  if (!p) return fail(res, 404, "Not found");
  const sent = await postToTelegram(p);
  if (sent) await q("update products set tg_id=$1, tg_kind=$2 where id=$3", [sent.id, sent.kind, p.id]);
  res.json({ ok: true });
});
app.put("/api/products/:id/sold", allow("admin"), async (req, res) => {
  const [p] = await q("update products set sold=$1 where id=$2 returning *", [req.body?.sold === true, Number(req.params.id) || 0]);
  if (!p) return fail(res, 404, "Not found");
  await updateTelegram(p);
  res.json({ sold: p.sold });
});
app.put("/api/products/:id", allow("admin"), async (req, res) => {
  if (!valid(req.body)) return fail(res, 400, "Missing or invalid product fields");
  const [p] = await q(`update products set (${fields}) = (${marks}) where id=$12 returning *`,
    [...values(req.body), Number(req.params.id) || 0]);
  p ? res.json(p) : fail(res, 404, "Not found");
});
app.delete("/api/products/:id", allow("admin"), async (req, res) => {
  await q("delete from products where id=$1", [Number(req.params.id) || 0]);
  res.status(204).end();
});

app.get("/api/users", allow("admin"), async (req, res) =>
  res.json(await q("select id,name,email,blocked,created_at from users where role='customer' order by id desc")));
app.patch("/api/users/:id/block", allow("admin"), async (req, res) => {
  const [u] = await q("update users set blocked=$1 where id=$2 and role='customer' returning id,blocked",
    [req.body?.blocked === true, Number(req.params.id) || 0]);
  u ? res.json(u) : fail(res, 404, "Not found");
});

features(app, allow, fail);

firebaseRoutes(app, allow);
uploadRoutes(app, allow);
moreRoutes(app, allow, fail);
finalRoutes(app, allow, fail);
qualityRoutes(app, allow, fail);
app.use((err, req, res, next) => { console.error(err); fail(res, err.status || 500, "Request failed"); });
app.listen(process.env.PORT, () => console.log("API on http://localhost:" + process.env.PORT));