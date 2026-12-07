import { isAdmin, unauthorized } from "@/lib/auth";
import { distanceKm } from "@/lib/geo";
import { listGuests, deleteGuest, clearGuests, getVenue, usingRedis } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!isAdmin(req)) return unauthorized();
  const [guests, venue] = await Promise.all([listGuests(), getVenue()]);
  for (const g of guests) {
    if (g.lat != null && g.lng != null) {
      g.distanceKm = distanceKm(g.lat, g.lng, venue.lat, venue.lng);
    }
  }
  guests.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return Response.json({ guests, venue, usingRedis, serverTime: Date.now() });
}

// DELETE /api/admin/guests?key=<guest key>   or   ?all=1
export async function DELETE(req) {
  if (!isAdmin(req)) return unauthorized();
  const { searchParams } = new URL(req.url);
  if (searchParams.get("all") === "1") await clearGuests();
  else if (searchParams.get("key")) await deleteGuest(searchParams.get("key"));
  else return Response.json({ error: "key or all required" }, { status: 400 });
  return Response.json({ ok: true });
}
