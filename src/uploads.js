import { createHash } from "node:crypto";
import rateLimit from "express-rate-limit";

const formats = "jpg,jpeg,png,webp,heic,pdf,doc,docx,xlsx,txt,webm,ogg,mp4,m4a,mp3,wav";

export function uploadRoutes(app, allow) {
  const limit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 40 });
  // The browser gets a short-lived signature, never the API secret
  app.post("/api/uploads/sign", limit, allow("customer", "admin"), (req, res) => {
    const params = { allowed_formats: formats, folder: "yawkal/user-" + req.user.id, timestamp: Math.floor(Date.now() / 1000) };
    const text = Object.entries(params).map(([k, v]) => k + "=" + v).join("&");
    res.json({ ...params, signature: createHash("sha1").update(text + process.env.CLOUDINARY_API_SECRET).digest("hex"),
      api_key: process.env.CLOUDINARY_API_KEY, cloud: process.env.CLOUDINARY_CLOUD_NAME });
  });
}