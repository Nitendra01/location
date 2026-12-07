import { isAdmin, unauthorized } from "@/lib/auth";
import { listGuests, deleteGuest, clearGuests, usingRedis } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!isAdmin(req)) return unauthorized();
  const guests = await listGuests();
  guests.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return Response.json({ guests, usingRedis, serverTime: Date.now() });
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
