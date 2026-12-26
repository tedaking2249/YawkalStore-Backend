import { q } from "./db.js";

// Runs before every route: trims text and rejects bad values
export function validate(req, res, next) {
  const b = req.body;
  if (!b || typeof b !== "object") return next();
  const bad = message => res.status(400).json({ error: message });
  for (const [key, value] of Object.entries(b)) {
    if (typeof value !== "string") continue;
    if (key !== "password") b[key] = value.trim();
    const max = ["image", "photo"].includes(key) ? 900000 : 2000;
    if (value.length > max) return bad(key + " is too long");
  }
  if (req.path === "/api/auth/register") {
    if (!/^[\p{L}\p{M} .'-]{2,60}$/u.test(b.name || "")) return bad("Enter your real name (2-60 letters)");
    const pass = String(b.password || "");
    if (pass.length < 8 || pass.length > 72 || !/\p{L}/u.test(pass) || !/\d/.test(pass))
      return bad("Password needs 8+ characters with a letter and a number");
  }
  if (/^\/api\/products(\/\d+)?$/.test(req.path) && ["POST", "PUT"].includes(req.method)) {
    if (!Number.isInteger(b.price) || b.price < 1 || b.price > 10000000) return bad("Price must be 1 to 10,000,000");
    if (String(b.brand || "").length > 80 || String(b.name || "").length > 80) return bad("Brand or model is too long");
  }
  if (req.path === "/api/exchanges" && b.battery && !(Number(b.battery) >= 1 && Number(b.battery) <= 100))
    return bad("Battery health must be 1 to 100");
  next();
}

export function qualityRoutes(app, allow, fail) {
  const admin = allow("admin"), any = allow("customer", "admin"), customer = allow("customer");
  const num = v => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 2147483647 ? Number(v) : 0;

  app.put("/api/products/:id/inspection", admin, async (req, res) => {
    const { grade, battery, screen, repairs, imei } = req.body || {};
    let report = null;
    if (grade === "New") {
      const text = (v, max) => String(v || "").slice(0, max);
      report = { grade, warranty: text(req.body.warranty, 30), sealed: text(req.body.sealed, 30), box: text(req.body.box, 200) };
    } else if (grade) {
      if (!["A", "B", "C"].includes(grade)) return fail(res, 400, "Grade must be A, B or C");
      if (battery && !(Number(battery) >= 1 && Number(battery) <= 100)) return fail(res, 400, "Battery health must be 1 to 100");
      report = { grade, battery: Number(battery) || null, screen: String(screen || "").slice(0, 60),
        repairs: String(repairs || "").slice(0, 300), imei: imei === "yes" ? "yes" : "no" };
    }
    const [p] = await q("update products set inspection=$1 where id=$2 returning inspection", [report, num(req.params.id)]);
    p ? res.json(p) : fail(res, 404, "Not found");
  });

  app.put("/api/products/:id/details", admin, async (req, res) => {
    const names = { display: "Display", processor: "Processor", rear: "Rear camera", front: "Front camera",
      battery: "Battery", os: "Operating system" };
    const details = {};
    for (const [field, label] of Object.entries(names)) {
      const value = String(req.body?.[field] || "").trim().slice(0, 60);
      if (value) details[label] = value;
    }
    const [p] = await q("update products set details=$1 where id=$2 returning details", [details, num(req.params.id)]);
    p ? res.json(p) : fail(res, 404, "Not found");
  });

  app.get("/api/repairs", any, async (req, res) => res.json(await q(`
    select r.*, to_char(r.visit_date,'YYYY-MM-DD') as visit_date, u.name from repairs r join users u on u.id=r.user_id
    where $1::boolean or r.user_id=$2 order by r.id desc`, [req.user.role === "admin", req.user.id])));
  app.post("/api/repairs", customer, async (req, res) => {
    const { device, problem, details, phone, date } = req.body || {};
    const number = String(phone || "").replace(/[\s-]/g, "");
    if (!device || device.length > 80 || !problem) return fail(res, 400, "Device and problem are required");
    if (!/^(\+251|0)[79]\d{8}$/.test(number)) return fail(res, 400, "Enter a valid phone number, e.g. 0912345678");
    const today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || isNaN(Date.parse(date)) || date < today)
      return fail(res, 400, "Choose today or a later date");
    const [open] = await q("select count(*)::int as n from repairs where user_id=$1 and status='Requested'", [req.user.id]);
    if (open.n >= 3) return fail(res, 429, "You already have 3 waiting requests");
    const [r] = await q(`insert into repairs (user_id,device,problem,details,phone,visit_date)
      values ($1,$2,$3,$4,$5,$6) returning id`, [req.user.id, device, problem, details || "", number, date]);
    res.status(201).json(r);
  });
  app.patch("/api/repairs/:id", any, async (req, res) => {
    const { status, quote, note } = req.body || {}, id = num(req.params.id);
    if (req.user.role === "customer") {
      const [r] = await q("update repairs set status='Cancelled' where id=$1 and user_id=$2 and status='Requested' returning id", [id, req.user.id]);
      return r ? res.json(r) : fail(res, 409, "This booking can no longer be cancelled");
    }
    if (!["Requested", "Confirmed", "In progress", "Ready", "Done", "Rejected"].includes(status)) return fail(res, 400, "Invalid status");
    const price = quote === "" || quote == null ? null : Number(quote);
    if (price !== null && !(Number.isInteger(price) && price >= 0 && price <= 1000000)) return fail(res, 400, "Invalid quote");
    const [r] = await q("update repairs set status=$1, quote=$2, note=$3 where id=$4 returning id", [status, price, note || "", id]);
    r ? res.json(r) : fail(res, 404, "Not found");
  });
}
