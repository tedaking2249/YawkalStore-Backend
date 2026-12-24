import { q } from "./db.js";

export function finalRoutes(app, allow, fail) {
  const admin = allow("admin");
  app.get("/api/events", admin, async (req, res) => res.json(await q(`
    select e.type, e.detail, u.email as user, (extract(epoch from e.created_at) * 1000)::bigint as at
    from events e left join users u on u.id = e.user_id
    where e.created_at > now() - interval '90 days' order by e.id desc limit 5000`)));
  app.get("/api/content/deals", async (req, res) => {
    const [row] = await q("select value from site_content where key='deals'");
    res.json(row ? row.value : null);
  });
  app.put("/api/content/deals", admin, async (req, res) => {
    if (!Array.isArray(req.body?.deals)) return fail(res, 400, "Invalid deals");
    await q(`insert into site_content (key,value) values ('deals',$1)
      on conflict (key) do update set value = excluded.value`, [JSON.stringify(req.body.deals)]);
    res.status(204).end();
  });
}
