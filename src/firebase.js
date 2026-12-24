import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || readFileSync("serviceAccount.json", "utf8"))) });

export function firebaseRoutes(app, allow) {
  app.get("/api/firebase-token", allow("customer", "admin"), async (req, res) =>
    res.json({ token: await getAuth().createCustomToken(String(req.user.id), { mail: req.user.email, role: req.user.role }) }));
}