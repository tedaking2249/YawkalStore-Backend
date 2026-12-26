// Posts a new listing to the Telegram channel. A failure never blocks saving the product.
export async function postToTelegram(p) {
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
  const text = [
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
    return out.ok;
  };

  try {
    const data = /^data:(image\/\w+);base64,(.+)$/.exec(p.image || "");
    const photo = data ? ["photo", new Blob([Buffer.from(data[2], "base64")], { type: data[1] }), "listing.jpg"]
      : p.image?.startsWith("https://") ? ["photo", p.image] : null;
    // Photo captions are limited to 1024 characters, so long posts go in a second message
    const length = text.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt);/g, "x").length;
    if (photo && length <= 1024) { if (await send("sendPhoto", [photo, ["caption", text]])) return; }
    else if (photo) await send("sendPhoto", [photo]);
    await send("sendMessage", [["text", text]]);
  } catch (e) {
    console.error("Telegram post failed:", e.name);
  }
}