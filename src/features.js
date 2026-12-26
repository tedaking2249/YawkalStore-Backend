import { q } from "./db.js";

export function features(app, allow, fail) {
  const any = allow("customer", "admin"), admin = allow("admin"), customer = allow("customer");
  const num = v => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 2147483647 ? Number(v) : 0;
  const threadId = req => req.user.role === "admin" ? num(req.params.who) : req.user.id;

  // Chat: customers always get their own thread
  app.get("/api/chats", admin, async (req, res) => res.json(await q(`
    select u.id, u.name, u.email, m.body as last, m.created_at,
      (select count(*)::int from messages x where x.customer_id=u.id and x.sender='customer' and not x.seen) as unread
    from users u join lateral (select * from messages where customer_id=u.id order by id desc limit 1) m on true
    order by m.id desc`)));
  app.get("/api/chats/:who/messages", any, async (req, res) => {
    const id = threadId(req);
    await q("update messages set seen=true where customer_id=$1 and sender<>$2", [id, req.user.role]);
    res.json(await q("select * from messages where customer_id=$1 order by id", [id]));
  });
  app.post("/api/chats/:who/messages", any, async (req, res) => {
    const body = String(req.body?.body || "").trim().slice(0, 2000), image = req.body?.image || null;
    if (!body && !image) return fail(res, 400, "Empty message");
    const [m] = await q(`insert into messages (customer_id,sender,body,image)
      select id,$2,$3,$4 from users where id=$1 and role='customer' returning *`, [threadId(req), req.user.role, body, image]);
    m ? res.status(201).json(m) : fail(res, 404, "Customer not found");
  });

  // Prize draws
  const contest = "id,title,prize,to_char(draw_date,'YYYY-MM-DD') as date,winner_name as winner,photo";
  app.get("/api/contests", async (req, res) => res.json(await q(`select ${contest} from contests order by draw_date desc`)));
  app.post("/api/contests", admin, async (req, res) => {
    const { title, prize, date } = req.body || {};
    if (!title || !prize || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return fail(res, 400, "Title, prize and date required");
    const [c] = await q(`insert into contests (title,prize,draw_date) values ($1,$2,$3) returning ${contest}`, [title, prize, date]);
    res.status(201).json(c);
  });
  app.patch("/api/contests/:id", admin, async (req, res) => {
    const [c] = await q(`update contests set winner_name=coalesce($1,winner_name), photo=coalesce($2,photo)
      where id=$3 returning ${contest}`, [req.body?.winner ?? null, req.body?.photo ?? null, num(req.params.id)]);
    c ? res.json(c) : fail(res, 404, "Not found");
  });
  app.post("/api/contests/:id/draw", admin, async (req, res) => {
    const [c] = await q(`update contests set winner_name=w.name
      from (select name from users where role='customer' and not blocked order by random() limit 1) w
      where contests.id=$1 and winner_name='' returning ${contest}`, [num(req.params.id)]);
    c ? res.json(c) : fail(res, 409, "Already drawn, or nobody to draw");
  });
  app.delete("/api/contests/:id", admin, async (req, res) => {
    await q("delete from contests where id=$1", [num(req.params.id)]);
    res.status(204).end();
  });

  // Device exchange
  app.get("/api/exchanges", any, async (req, res) => res.json(await q(`
    select x.*, u.name as customer_name, u.email from exchanges x join users u on u.id=x.user_id
    where $1::boolean or x.user_id=$2 order by x.id desc`, [req.user.role === "admin", req.user.id])));
  app.post("/api/exchanges", customer, async (req, res) => {
    const b = req.body || {};
    if (!b.brand || !b.model || !b.condition) return fail(res, 400, "Phone details required");
    const [x] = await q(`insert into exchanges (user_id,product_id,wanted,price,brand,model,ram,storage,condition,battery,notes,photo)
      select $1,id,brand||' '||name,price,$3,$4,$5,$6,$7,$8,$9,$10 from products where id=$2 and exchange='yes' and not sold returning *`,
      [req.user.id, num(b.productId), b.brand, b.model, b.ram || null, b.storage || null, b.condition,
        num(b.battery) || null, b.notes || null, b.photo || null]);
    x ? res.status(201).json(x) : fail(res, 400, "This product cannot be exchanged");
  });
  app.patch("/api/exchanges/:id/offer", admin, async (req, res) => {
    const value = Number(req.body?.value), id = num(req.params.id);
    const [old] = await q("select price from exchanges where id=$1", [id]);
    if (!old) return fail(res, 404, "Not found");
    if (!Number.isInteger(value) || value < 0 || value > 100000000) return fail(res, 400, "Invalid value");
    const type = old.price > value ? "Upgrade" : old.price < value ? "Downgrade" : "Even swap";
    const custom = Number(req.body?.amount);
    const amount = type === "Even swap" ? 0 : Number.isInteger(custom) && custom >= 0 && custom <= 100000000
      && req.body.amount != null ? custom : Math.abs(old.price - value);
    const [x] = await q(`update exchanges set value=$1,type=$2,amount=$3,reply=$4,status='Offer sent'
      where id=$5 and status in ('Pending','Offer sent') returning *`, [value, type, amount, req.body.reply || null, id]);
    x ? res.json(x) : fail(res, 409, "This request is already closed");
  });
  const moves = {
    customer: { Accepted: ["Offer sent"], Declined: ["Offer sent"], Cancelled: ["Pending"] },
    admin: { Rejected: ["Pending", "Offer sent"], Completed: ["Accepted"] }
  };
  app.patch("/api/exchanges/:id/status", any, async (req, res) => {
    const status = req.body?.status, from = moves[req.user.role][status];
    if (!from) return fail(res, 403, "Not allowed");
    const [x] = await q(`update exchanges set status=$1, reply=coalesce($6,reply) where id=$2 and status = any($3)
      and ($4::boolean or user_id=$5) returning *`, [status, num(req.params.id), from, req.user.role === "admin", req.user.id, req.body.reply || null]);
    x ? res.json(x) : fail(res, 409, "Cannot change this request");
  });
}