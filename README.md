# Wedding Guest Locator

- **Guest page** `/?name=Priya%20Sharma`: asks for location permission, shows the live distance to the venue and a "Get directions" button. If the URL has a `name`, the guest's live location is sent to the server every 10 s while moving (or every 30 s when still) for as long as the page is open.
- **Admin page** `/admin` (password protected):
  - A live map plus a table of every guest, showing distance, Live/Offline/Arrived status and last-update time. It refreshes every 10 s.
  - **QR codes** tab: paste guest names (one per line) to get QR codes you can print or download, each pointing to `/?name=<guest>`.

Built with Next.js, Upstash Redis for storage, Leaflet + OpenStreetMap for the map, and `qrcode`.

## Deploy on Vercel

1. Push this folder to a GitHub repo, then go to **vercel.com → Add New → Project** and import the repo. Vercel detects Next.js on its own.
2. In **Project → Settings → Environment Variables**, add:

   | Name | Example |
   |---|---|
   | `NEXT_PUBLIC_VENUE_NAME` | `Royal Palace Banquet` |
   | `NEXT_PUBLIC_VENUE_ADDRESS` | `123 Main Road, City` |
   | `NEXT_PUBLIC_VENUE_LAT` | `28.6129` |
   | `NEXT_PUBLIC_VENUE_LNG` | `77.2295` |
   | `NEXT_PUBLIC_COUPLE_NAMES` | `Aisha & Rohan` |
   | `ADMIN_PASSWORD` | a strong password |

   To get the venue coordinates, right-click the venue in Google Maps and click the coordinates to copy them.
3. **Storage:** go to **Project → Storage → Create Database → Upstash (Redis)** (free tier) and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
4. **Redeploy** (Deployments → ⋯ → Redeploy). `NEXT_PUBLIC_*` values are built into the app, so you need to redeploy every time you change them.
5. Open `https://<your-app>.vercel.app/admin`, sign in, open the **QR codes** tab, paste the guest names and print.

You can deploy from the command line instead: `npm i -g vercel`, then `vercel`, then `vercel --prod`.

## Local development

```bash
npm install
cp .env.example .env.local   # edit values
npm run dev                  # http://localhost:3000
```

Without Redis credentials the app uses an in-memory store that is lost on restart. Run `vercel env pull .env.local` to use the real Redis database.

## Notes

- Browsers only allow location access on **HTTPS** or localhost. Vercel serves HTTPS by default.
- **8-Hour Background Sharing (Android App):** Because mobile browsers pause GPS when the phone screen locks, this repo includes a companion Android app in [`android-app/`](./android-app) built automatically via GitHub Actions (`.github/workflows/build-apk.yml`) and published to [Releases](https://github.com/Nitendra01/location/releases/latest/download/wedding-locator.apk).
  - Guests scan their personal QR code (`/?name=Priya%20Sharma`), install the lightweight APK once, and tap **Start 8-Hour Sharing in App**.
  - They grant Android location permission **once**, and a Foreground Service with a visible countdown notification shares their live arrival for **8 hours** (even with the screen off), then stops automatically. Guests can tap **Stop Sharing** anytime from the app or the Android notification.
- Guests are matched by name, ignoring case and extra spaces, so give each guest a unique name.
- The distance shown is the straight-line distance. "Get directions" opens Google Maps for the road route.
