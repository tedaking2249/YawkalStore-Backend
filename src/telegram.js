// Posts a new listing to the Telegram channel. A failure never blocks saving the product.
export async function postToTelegram(p) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, CLIENT_URL: site } = process.env;
  if (!token || !chat || !p) return;
  const text = [
    "\u{1F4F1} " + p.brand + " " + p.name,
    "Price: ETB " + Number(p.price).toLocaleString("en-US"),
    "Condition: " + p.condition,
    [p.ram, p.storage].filter(Boolean).join(" / "),
    p.description,
    "",
    "\u{1F4DE} 0946366666 | @madot1234"
  ].filter(line => line !== null && line !== undefined).join("\n").slice(0, 1000);
  const markup = site?.startsWith("https://")
    ? JSON.stringify({ inline_keyboard: [[{ text: "View on website", url: site + "/product/" + p.id }]] }) : null;

  const send = async (method, fields) => {
    const form = new FormData();
    form.append("chat_id", chat);
    if (markup) form.append("reply_markup", markup);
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
    if (photo && await send("sendPhoto", [photo, ["caption", text]])) return;
    await send("sendMessage", [["text", text]]);
  } catch (e) {
    console.error("Telegram post failed:", e.name);
  }
}
