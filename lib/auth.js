import crypto from "crypto";

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

export function isAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false; // locked until a password is configured
  const given = req.headers.get("x-admin-password") || "";
  return crypto.timingSafeEqual(sha(given), sha(expected));
}

export function unauthorized() {
  const msg = process.env.ADMIN_PASSWORD
    ? "Wrong password"
    : "ADMIN_PASSWORD is not set on the server";
  return Response.json({ error: msg }, { status: 401 });
}
