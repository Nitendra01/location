import "leaflet/dist/leaflet.css";
import "./globals.css";
import { COUPLE } from "@/lib/config";

export const metadata = {
  title: `${COUPLE} – Wedding`,
  description: "Find your way to the celebration",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#7a3e48" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
