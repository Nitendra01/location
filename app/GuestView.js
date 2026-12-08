"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { VENUE, COUPLE, APK_URL } from "@/lib/config";
import { distanceKm, formatDistance } from "@/lib/geo";

const SEND_EVERY_MS = 10_000;   // at most one update every 10s while moving
const HEARTBEAT_MS = 30_000;    // re-send even when stationary so admin sees "Live"
const MIN_MOVE_KM = 0.02;       // or immediately after moving 20 m
const ARRIVED_KM = 0.15;

export default function GuestView() {
  const params = useSearchParams();
  const name = (params.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 60);

  const [venue, setVenue] = useState(VENUE);
  const [origin, setOrigin] = useState("");
  const [status, setStatus] = useState("asking"); // asking | tracking | denied | unavailable | unsupported
  const [pos, setPos] = useState(null);
  const [synced, setSynced] = useState(null);
  const watchId = useRef(null);
  const lastSent = useRef({ t: 0, lat: null, lng: null });
  const latest = useRef(null);

  const send = useCallback(
    async (p, force = false) => {
      if (!name || !p) return;
      const now = Date.now();
      const ls = lastSent.current;
      const moved = ls.lat == null ? Infinity : distanceKm(ls.lat, ls.lng, p.lat, p.lng);
      if (!force && now - ls.t < SEND_EVERY_MS && moved < MIN_MOVE_KM) return;
      lastSent.current = { t: now, lat: p.lat, lng: p.lng };
      try {
        const r = await fetch("/api/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, ...p }),
          keepalive: true,
        });
        if (r.ok) setSynced(Date.now());
      } catch {
        /* offline: next update will retry */
      }
    },
    [name]
  );

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) return setStatus("unsupported");
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    setStatus("asking");
    watchId.current = navigator.geolocation.watchPosition(
      (g) => {
        const p = { lat: g.coords.latitude, lng: g.coords.longitude, accuracy: g.coords.accuracy };
        latest.current = p;
        setPos(p);
        setStatus("tracking");
        send(p);
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );
  }, [send]);

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch("/api/venue", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.venue && setVenue(j.venue))
      .catch(() => {});
  }, []);

  useEffect(() => {
    start();
    const hb = setInterval(() => {
      if (document.visibilityState === "visible" && latest.current) send(latest.current, true);
    }, HEARTBEAT_MS);
    const onVis = () => document.visibilityState === "visible" && latest.current && send(latest.current, true);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(hb);
      document.removeEventListener("visibilitychange", onVis);
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, [start, send]);

  const km = pos ? distanceKm(pos.lat, pos.lng, venue.lat, venue.lng) : null;
  const arrived = km != null && km <= ARRIVED_KM;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}`;
  const deepLink = origin
    ? `weddinglocator://share?server=${encodeURIComponent(origin)}&name=${encodeURIComponent(name)}&autostart=1`
    : "#";

  return (
    <main className="wrap stack">
      <header className="hero center">
        <div className="ornament">✦ ✦ ✦</div>
        <h1>{COUPLE}</h1>
        <p className="muted">
          {name ? <>Dear <b>{name}</b>, we can&apos;t wait to celebrate with you!</> : "We can't wait to celebrate with you!"}
        </p>
      </header>

      <section className="card center stack">
        <div>
          <div className="muted small">Venue</div>
          <h2 style={{ margin: "4px 0 0" }}>{venue.name}</h2>
          {venue.address && <div className="muted small">{venue.address}</div>}
        </div>

        {status === "asking" && (
          <p className="muted">📍 Please allow location access to see how far you are from the venue…</p>
        )}

        {status === "tracking" && km != null && (
          <div>
            {arrived ? (
              <>
                <div className="distance">You&apos;re here! 🎉</div>
                <p className="muted">Welcome to the celebration.</p>
              </>
            ) : (
              <>
                <div className="muted small">You are</div>
                <div className="distance">{formatDistance(km)}</div>
                <div className="muted small">away (straight-line distance)</div>
              </>
            )}
            {pos?.accuracy > 200 && (
              <p className="muted small">Location accuracy is low (±{Math.round(pos.accuracy)} m).</p>
            )}
          </div>
        )}

        {status === "denied" && (
          <div className="error">
            Location permission was blocked. Allow location for this site in your browser settings and tap retry.
          </div>
        )}
        {status === "unavailable" && <div className="error">Couldn&apos;t get your location. Make sure GPS is on and try again.</div>}
        {status === "unsupported" && <div className="error">Your browser doesn&apos;t support location.</div>}

        <div className="row" style={{ justifyContent: "center" }}>
          <a className="btn" href={directions} target="_blank" rel="noreferrer">🧭 Get directions</a>
          {(status === "denied" || status === "unavailable") && (
            <button className="btn ghost" onClick={start}>Retry</button>
          )}
        </div>
      </section>

      {name && (
        <section className="card stack">
          <div>
            <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", color: "var(--accent)" }}>
              📱 Share Live Location for 8 Hours (Android)
            </h2>
            <p className="muted small" style={{ margin: 0 }}>
              Browsers pause location when your screen locks. Use our lightweight Android app to grant permission once
              and share your live arrival for 8 hours in the background (with a Stop button in your notification bar).
            </p>
          </div>
          <div className="row">
            <a className="btn" href={deepLink}>🚀 Start 8-Hour Sharing in App</a>
            <a className="btn ghost" href={APK_URL} target="_blank" rel="noreferrer">⬇ Download Android APK</a>
          </div>
          <div className="muted small">
            First time? Tap <b>Download Android APK</b> and install it, then come back to this page and tap{" "}
            <b>Start 8-Hour Sharing in App</b>.
          </div>
        </section>
      )}

      {name && (
        <p className="notice">
          While this browser tab is open, your live location is also shared with the hosts.
          {synced && <span className="pill live" style={{ marginLeft: 8 }}><span className="dot" /> Browser sharing</span>}
        </p>
      )}
    </main>
  );
}
