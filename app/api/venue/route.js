import { isAdmin, unauthorized } from "@/lib/auth";
import { getVenue, saveVenue } from "@/lib/store";

export const dynamic = "force-dynamic";

const isNum = (n) => typeof n === "number" && Number.isFinite(n);

export async function GET() {
  const venue = await getVenue();
  return Response.json({ venue });
}

export async function PUT(req) {
  if (!isAdmin(req)) return unauthorized();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  if (!isNum(lat) || !isNum(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  const current = await getVenue();
  const venue = {
    name: body?.name != null ? String(body.name).trim().slice(0, 100) || current.name : current.name,
    address: body?.address != null ? String(body.address).trim().slice(0, 200) : current.address,
    lat,
    lng,
  };

  await saveVenue(venue);
  return Response.json({ ok: true, venue });
}
