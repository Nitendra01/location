import { distanceKm, guestKey } from "@/lib/geo";
import { getGuest, getVenue, saveGuest } from "@/lib/store";

export const dynamic = "force-dynamic";

const isNum = (n) => typeof n === "number" && Number.isFinite(n);

// Guests' browsers POST their live position here.
export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = String(body?.name || "").trim().replace(/\s+/g, " ").slice(0, 60);
  const { lat, lng, accuracy } = body || {};

  if (!name) return Response.json({ error: "Name required" }, { status: 400 });
  if (!isNum(lat) || !isNum(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  const key = guestKey(name);
  const now = Date.now();
  const [prev, venue] = await Promise.all([getGuest(key), getVenue()]);
  const dist = distanceKm(lat, lng, venue.lat, venue.lng);

  await saveGuest(key, {
    name: prev?.name || name,
    lat,
    lng,
    accuracy: isNum(accuracy) ? Math.round(accuracy) : null,
    distanceKm: dist,
    updatedAt: now,
    firstSeen: prev?.firstSeen || now,
    updates: (prev?.updates || 0) + 1,
  });

  return Response.json({ ok: true, distanceKm: dist });
}
