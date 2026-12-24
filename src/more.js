import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { q } from "./db.js";

export function moreRoutes(app, allow, fail) {
  const any = allow("customer", "admin"), admin = allow("admin");
  const num = v => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 2147483647 ? Number(v) : 0;

  const types = ["view", "signin", "signup", "contact", "load", "error"];
  app.post("/api/events", rateLimit({ windowMs: 60000, limit: 120 }), async (req, res) => {
    const { type, detail } = req.body || {};
    if (!types.includes(type)) return fail(res, 400, "Unknown event");
    let who = null;
    try { who = jwt.verify(req.headers.authorization.split(" ")[1], process.env.JWT_SECRET); } catch {}
    const [user] = who ? await q("select id,role from users where id=$1", [who.id]) : [];
    if (user?.role !== "admin")
      await q("insert into events (user_id,type,detail) values ($1,$2,$3)", [user?.id ?? null, type, String(detail ?? "").slice(0, 200)]);
    res.status(204).end();
  });
  app.get("/api/analytics", admin, async (req, res) => {
    const days = Math.min(num(req.query.days) || 7, 365);
    const since = "created_at > now() - make_interval(days => $1)";
    res.json({
      totals: await q(`select type, count(*)::int as count from events where ${since} group by type`, [days]),
      daily: await q(`select to_char(created_at,'YYYY-MM-DD') as day, type, count(*)::int as count from events
        where ${since} group by 1,2 order by 1`, [days]),
      pages: await q(`select detail, count(*)::int as count from events where type='view' and ${since}
        group by 1 order by 2 desc limit 10`, [days])
    });
  });

  app.get("/api/favorites", any, async (req, res) =>
    res.json((await q("select product_id from favorites where user_id=$1", [req.user.id])).map(r => r.product_id)));
  app.put("/api/favorites/:id", any, async (req, res) => {
    await q(`insert into favorites (user_id,product_id) select $1,id from products where id=$2
      on conflict do nothing`, [req.user.id, num(req.params.id)]);
    res.status(204).end();
  });
  app.delete("/api/favorites/:id", any, async (req, res) => {
    await q("delete from favorites where user_id=$1 and product_id=$2", [req.user.id, num(req.params.id)]);
    res.status(204).end();
  });

  app.delete("/api/users/:id", admin, async (req, res) => {
    const [u] = await q("delete from users where id=$1 and role='customer' returning id", [num(req.params.id)]);
    u ? res.status(204).end() : fail(res, 404, "Not found");
  });
}