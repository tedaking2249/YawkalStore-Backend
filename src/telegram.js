import sharp from "sharp";
// Posts listings to the Telegram channel and updates them. A failure never blocks saving.
export const postToTelegram = p => publish(p);
export const updateTelegram = p => p?.tg_id ? publish(p, { id: p.tg_id, kind: p.tg_kind }) : null;

// SOLD OUT is drawn as lines, so no font is needed on the server
const letters = {
  S: ["6,1 5,0 1,0 0,1 0,4 1,5 5,5 6,6 6,9 5,10 1,10 0,9"], O: ["1,0 5,0 6,1 6,9 5,10 1,10 0,9 0,1 1,0"],
  L: ["0,0 0,10 6,10"], D: ["0,0 4,0 6,2 6,8 4,10 0,10 0,0"], U: ["0,0 0,9 1,10 5,10 6,9 6,0"], T: ["0,0 6,0", "3,0 3,10"]
};
export async function stamp(input) {
  const { data, info } = await sharp(input).rotate().resize({ width: 1080 }).jpeg().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, diagonal = Math.hypot(w, h);
  const scale = Math.min(w, h) * 1.05 / 59, angle = -Math.atan2(h, w) * 180 / Math.PI;
  let x = 0, word = "";
  for (const c of "SOLD OUT") {
    if (c === " ") { x += 5; continue; }
    word += letters[c].map(points => `<polyline transform="translate(${x} 0)" points="${points}"/>`).join("");
    x += 8;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <g transform="translate(${w / 2} ${h / 2}) rotate(${angle})">
      <rect x="${-diagonal}" y="${-8.5 * scale}" width="${2 * diagonal}" height="${17 * scale}" fill="#dc2626" opacity="0.88"/>
      <g transform="scale(${scale}) translate(-29.5 -5)" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${word}</g>
    </g></svg>`;
  return sharp(data).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 85 }).toBuffer();
}

async function photoBytes(image) {
  const data = /^data:image\/\w+;base64,(.+)$/.exec(image || "");
  if (data) return Buffer.from(data[1], "base64");
  if (!image?.startsWith("https://")) return null;
  const res = await fetch(image, { signal: AbortSignal.timeout(8000) });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

async function publish(p, old) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, CLIENT_URL: site } = process.env;
  if (!token || !chat || !p) return;
  // Telegram HTML needs these three characters escaped
  const esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const etb = n => "ETB " + Number(n).toLocaleString("en-US");
  const price = Number(p.price), was = Number(p.was);
  const row = (icon, label, value) => value ? `${icon} <b>${label}:</b> ${esc(value)}` : "";
  const about = String(p.description || "").trim();
  const specs = [
    row("\u{1F3F7}\uFE0F", "Brand", p.brand),
    row("\u{1F4C2}", "Category", p.category === "phone" ? "Smartphone" : "Accessory"),
    row("\u2728", "Condition", p.condition),
    row("\u26A1", "RAM", p.ram),
    row("\u{1F4BE}", "Storage", p.storage),
    row("\u{1F501}", "Exchange", p.exchange === "yes" ? "Accepted" : "Not available")
  ].filter(Boolean);
  const d = p.details || {}, i = p.inspection || {};
  const section = (title, rows) => rows.some(Boolean) ? ["", title, ...rows.filter(Boolean)] : [];
  const phone = p.category === "phone";
  const extra = !phone ? [] : [
    ...section("\u2699\uFE0F <b>Specifications</b>", [
      row("\u{1F4FA}", "Screen", d["Display"]), row("\u{1F9E0}", "Processor", d["Processor"]),
      row("\u{1F4F7}", "Rear camera", d["Rear camera"]), row("\u{1F933}", "Front camera", d["Front camera"]),
      row("\u{1F50B}", "Battery", d["Battery"]), row("\u{1F4BB}", "System", d["Operating system"])]),
    ...(i.grade === "New" ? section("\u{1F4E6} <b>New phone</b>", [
      row("\u{1F6E1}\uFE0F", "Warranty", i.warranty), row("\u{1F4E6}", "Box", i.sealed), row("\u{1F381}", "In the box", i.box)]) : []),
    ...(i.grade && i.grade !== "New" ? section("\u{1F50D} <b>Inspection report</b>", [
      row("\u2B50", "Grade", ({ A: "A - Like new", B: "B - Good", C: "C - Visible wear" })[i.grade]),
      row("\u{1F50B}", "Battery health", i.battery ? i.battery + "%" : ""), row("\u{1F4F1}", "Screen condition", i.screen),
      row("\u{1F527}", "Repairs", i.repairs || "None"), row("\u{1F510}", "IMEI checked", i.imei === "yes" ? "Yes" : "No")]) : [])
  ];
  let text = [
    "\u{1F195} <b>NEW ARRIVAL</b>",
    `\u{1F4F1} <b>${esc(p.brand + " " + p.name)}</b>`,
    "",
    `\u{1F4B0} <b>${etb(price)}</b>` + (was > price ? `  <s>${etb(was)}</s>  (-${Math.round((1 - price / was) * 100)}%)` : ""),
    "\u2501".repeat(14),
    ...specs,
    ...extra,
    ...(about ? ["", "\u{1F4DD} <b>Details</b>", esc(about.length > 550 ? about.slice(0, 550) + "..." : about)] : []),
    "\u2501".repeat(14),
    "\u{1F4DE} <b>Call:</b> +251946366666",
    "\u2708\uFE0F <b>Telegram:</b> @madot1234",
    "\u{1F3EA} <b>Yawkal Mobile</b>"
  ].join("\n");

  if (p.sold) text = "\u274C <b>SOLD OUT</b> \u274C\n\n" + text.replace("\u{1F195} <b>NEW ARRIVAL</b>\n", "");
  const visible = v => v.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt);/g, "x").length;

  const buttons = [[{ text: "\u{1F4AC} Telegram", url: "https://t.me/madot1234" },
    { text: "\u{1F7E2} WhatsApp", url: "https://wa.me/251946366666" }]];
  if (site?.startsWith("https://"))
    buttons.unshift([{ text: "\u{1F6CD}\uFE0F View on website", url: site + "/product/" + p.id }]);
  const markup = JSON.stringify({ inline_keyboard: buttons });

  const send = async (method, fields) => {
    const form = new FormData();
    form.append("chat_id", chat);
    form.append("parse_mode", "HTML");
    form.append("reply_markup", markup);
    for (const [key, value, name] of fields) name ? form.append(key, value, name) : form.append(key, value);
    const res = await fetch("https://api.telegram.org/bot" + token + "/" + method,
      { method: "POST", body: form, signal: AbortSignal.timeout(8000) });
    const out = await res.json();
    if (!out.ok) console.error("Telegram:", out.description);
    return out.ok ? out.result.message_id : null;
  };

  // A photo caption holds 1024 characters, so drop the description if it does not fit
  const fit = value => {
    if (visible(value) <= 1024) return value;
    const shorter = value.replace(/\n\n\u{1F4DD} <b>Details<\/b>\n[\s\S]*?(?=\n\u2501)/u, "");
    return visible(shorter) <= 1024 ? shorter
      : (p.sold ? "\u274C <b>SOLD OUT</b>\n\n" : "") + `<b>${esc(p.brand + " " + p.name)}</b>\n${etb(price)}`;
  };

  try {
    let bytes = null;
    try {
      bytes = await photoBytes(p.image);
      if (bytes && p.sold) bytes = await stamp(bytes);
    } catch (e) {
      console.error("Telegram photo:", e.message);
    }
    const file = bytes && new Blob([bytes], { type: "image/jpeg" });
    if (old) {
      if (old.kind !== "caption")
        await send("editMessageText", [["message_id", String(old.id)], ["text", text]]);
      else if (file)
        await send("editMessageMedia", [["message_id", String(old.id)],
          ["media", JSON.stringify({ type: "photo", media: "attach://file", caption: fit(text), parse_mode: "HTML" })],
          ["file", file, "listing.jpg"]]);
      else await send("editMessageCaption", [["message_id", String(old.id)], ["caption", fit(text)]]);
      return;
    }
    if (file) {
      const id = await send("sendPhoto", [["photo", file, "listing.jpg"], ["caption", fit(text)]]);
      if (id) return { id, kind: "caption" };
    }
    const id = await send("sendMessage", [["text", text]]);
    if (id) return { id, kind: "text" };
  } catch (e) {
    console.error("Telegram post failed:", e.name);
  }
}