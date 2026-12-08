import { EIGHT_HOURS_MS } from "@/lib/config";
import { distanceKm, guestKey } from "@/lib/geo";
import { getGuest, getVenue, saveGuest } from "@/lib/store";

export const dynamic = "force-dynamic";

const isNum = (n) => typeof n === "number" && Number.isFinite(n);

// Guests' browsers and the Android 8-hour app POST their live position here.
export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = String(body?.name || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) return Response.json({ error: "Name required" }, { status: 400 });

  const key = guestKey(name);
  const now = Date.now();

  // Explicit stop signal when guest taps "Stop sharing" in the Android app.
  if (body?.stopped === true) {
    const prev = await getGuest(key);
    if (prev) {
      await saveGuest(key, {
        ...prev,
        shareUntil: null,
        stoppedAt: now,
      });
    }
    return Response.json({ ok: true, stopped: true });
  }

  const { lat, lng, accuracy } = body || {};
  if (!isNum(lat) || !isNum(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  const [prev, venue] = await Promise.all([getGuest(key), getVenue()]);
  const dist = distanceKm(lat, lng, venue.lat, venue.lng);
  const source = body?.source === "android" ? "android" : "web";

  let shareUntil = prev?.shareUntil || null;
  if (isNum(body?.shareUntil)) {
    const maxUntil = now + EIGHT_HOURS_MS + 10 * 60 * 1000;
    shareUntil = Math.min(body.shareUntil, maxUntil);
  } else if (source === "web" && (!shareUntil || shareUntil < now)) {
    shareUntil = null;
  }

  await saveGuest(key, {
    name: prev?.name || name,
    lat,
    lng,
    accuracy: isNum(accuracy) ? Math.round(accuracy) : null,
    distanceKm: dist,
    updatedAt: now,
    firstSeen: prev?.firstSeen || now,
    updates: (prev?.updates || 0) + 1,
    source,
    shareUntil,
    stoppedAt: null,
  });

  return Response.json({
    ok: true,
    distanceKm: dist,
    venue,
  });
}
