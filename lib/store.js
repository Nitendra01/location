import { Redis } from "@upstash/redis";
import { VENUE as DEFAULT_VENUE } from "@/lib/config";

// Works with both env var styles the Vercel Upstash integration may create.
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const redis = url && token ? new Redis({ url, token }) : null;

// Local-dev fallback so the app runs without Redis (NOT persistent; don't rely on it in production).
const mem = globalThis.__guestMem || (globalThis.__guestMem = new Map());
if (!redis && process.env.NODE_ENV === "production") {
  console.warn("[store] No Upstash Redis env vars found. Using in-memory store; data WILL be lost.");
}

const HASH = "guests";
const VENUE_KEY = "venue";

const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v);

export async function getVenue() {
  if (!redis) return globalThis.__venueMem || DEFAULT_VENUE;
  const v = await redis.get(VENUE_KEY);
  return v ? { ...DEFAULT_VENUE, ...parse(v) } : DEFAULT_VENUE;
}

export async function saveVenue(venue) {
  if (!redis) {
    globalThis.__venueMem = venue;
    return;
  }
  await redis.set(VENUE_KEY, JSON.stringify(venue));
}

export async function getGuest(key) {
  if (!redis) return mem.get(key) || null;
  const v = await redis.hget(HASH, key);
  return v ? parse(v) : null;
}

export async function saveGuest(key, data) {
  if (!redis) return void mem.set(key, data);
  await redis.hset(HASH, { [key]: JSON.stringify(data) });
}

export async function listGuests() {
  if (!redis) return [...mem.entries()].map(([key, v]) => ({ key, ...v }));
  const all = (await redis.hgetall(HASH)) || {};
  return Object.entries(all).map(([key, v]) => ({ key, ...parse(v) }));
}

export async function deleteGuest(key) {
  if (!redis) return void mem.delete(key);
  await redis.hdel(HASH, key);
}

export async function clearGuests() {
  if (!redis) return void mem.clear();
  await redis.del(HASH);
}

export const usingRedis = !!redis;
