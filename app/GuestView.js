"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { VENUE, COUPLE } from "@/lib/config";
import { distanceKm, formatDistance } from "@/lib/geo";

const SEND_EVERY_MS = 10_000;   // at most one update every 10s while moving
const HEARTBEAT_MS = 30_000;    // re-send even when stationary so admin sees "Live"
const MIN_MOVE_KM = 0.02;       // or immediately after moving 20 m
const ARRIVED_KM = 0.15;

export default function GuestView() {
  const params = useSearchParams();
  const name = (params.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 60);

  const [venue, setVenue] = useState(VENUE);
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
        <p className="notice">
          While this page is open, your live location is shared with the hosts so they can help coordinate your
          arrival. Close the page to stop sharing.
          {synced && <span className="pill live" style={{ marginLeft: 8 }}><span className="dot" /> Sharing</span>}
        </p>
      )}
    </main>
  );
}
