// Venue configuration. Override these with environment variables on Vercel
// (NEXT_PUBLIC_* values are baked in at build time, so redeploy after changing).
export const VENUE = {
  name: process.env.NEXT_PUBLIC_VENUE_NAME || "The Wedding Venue",
  address: process.env.NEXT_PUBLIC_VENUE_ADDRESS || "",
  lat: parseFloat(process.env.NEXT_PUBLIC_VENUE_LAT || "28.6129"),
  lng: parseFloat(process.env.NEXT_PUBLIC_VENUE_LNG || "77.2295"),
};

export const COUPLE = process.env.NEXT_PUBLIC_COUPLE_NAMES || "The Happy Couple";

// A guest is shown as "Live" if we heard from them within this window.
export const LIVE_WINDOW_MS = 75 * 1000;

// 8-hour sharing duration (in milliseconds).
export const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

// Default APK download URL (built & published automatically by GitHub Actions).
export const APK_URL =
  process.env.NEXT_PUBLIC_APK_URL ||
  "https://github.com/Nitendra01/location/releases/latest/download/wedding-locator.apk";
