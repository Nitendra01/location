"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { VENUE, COUPLE, LIVE_WINDOW_MS } from "@/lib/config";
import { formatDistance, timeAgo, timeRemaining } from "@/lib/geo";
import QrGenerator from "./QrGenerator";
import VenueSettings from "./VenueSettings";

const AdminMap = dynamic(() => import("./AdminMap"), { ssr: false });

const REFRESH_MS = 10_000;
const PW_KEY = "wedding-admin-pw";

export default function AdminPage() {
  const [pw, setPw] = useState(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("guests");
  const [focus, setFocus] = useState(null);
  const [, tick] = useState(0);

  const load = useCallback(async (password) => {
    const r = await fetch("/api/admin/guests", { headers: { "x-admin-password": password }, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(PW_KEY);
    if (saved) load(saved).then((j) => { setPw(saved); setData(j); }).catch(() => sessionStorage.removeItem(PW_KEY));
  }, [load]);

  useEffect(() => {
    if (!pw) return;
    const id = setInterval(() => load(pw).then(setData).catch(() => {}), REFRESH_MS);
    const t = setInterval(() => tick((n) => n + 1), 5000); // refresh "x s ago" labels
    return () => { clearInterval(id); clearInterval(t); };
  }, [pw, load]);

  async function login(e) {
    e.preventDefault();
    setError("");
    try {
      const j = await load(input);
      sessionStorage.setItem(PW_KEY, input);
      setPw(input);
      setData(j);
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(key, all) {
    if (!confirm(all ? "Delete ALL guest locations?" : `Remove ${key}?`)) return;
    await fetch(`/api/admin/guests?${all ? "all=1" : "key=" + encodeURIComponent(key)}`, {
      method: "DELETE",
      headers: { "x-admin-password": pw },
    });
    setData(await load(pw));
  }

  if (!pw) {
    return (
      <main className="wrap">
        <form className="card stack" onSubmit={login}>
          <h1 className="center" style={{ margin: 0, color: "var(--accent)" }}>Admin</h1>
          <input type="password" autoFocus placeholder="Admin password" value={input} onChange={(e) => setInput(e.target.value)} />
          {error && <div className="error">{error}</div>}
          <button className="btn" type="submit">Sign in</button>
        </form>
      </main>
    );
  }

  const guests = data?.guests || [];
  const venue = data?.venue || VENUE;
  const live = guests.filter((g) => Date.now() - g.updatedAt < LIVE_WINDOW_MS);
  const arrived = guests.filter((g) => g.distanceKm <= 0.15);

  return (
    <main className="wrap wide">
      <div className="row no-print" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, color: "var(--accent)" }}>{COUPLE}</h1>
          <div className="muted small">Guest tracker · {venue.name} ({venue.lat.toFixed(4)}, {venue.lng.toFixed(4)})</div>
        </div>
        <div className="spacer" />
        <button className="btn ghost sm" onClick={() => { sessionStorage.removeItem(PW_KEY); setPw(null); }}>Sign out</button>
      </div>

      {data && !data.usingRedis && (
        <div className="error no-print" style={{ marginBottom: 16 }}>
          Redis isn&apos;t connected, so data is kept in memory only and will be lost. Connect Upstash Redis in Vercel (see README).
        </div>
      )}

      <div className="tabs no-print">
        <button className={`tab ${tab === "guests" ? "active" : ""}`} onClick={() => setTab("guests")}>Guests ({guests.length})</button>
        <button className={`tab ${tab === "venue" ? "active" : ""}`} onClick={() => setTab("venue")}>Venue</button>
        <button className={`tab ${tab === "qr" ? "active" : ""}`} onClick={() => setTab("qr")}>QR codes</button>
      </div>

      {tab === "guests" && (
        <div className="stack">
          <div className="stats">
            <div className="stat"><b>{guests.length}</b><span className="muted small">Guests seen</span></div>
            <div className="stat"><b>{live.length}</b><span className="muted small">Live now</span></div>
            <div className="stat"><b>{arrived.length}</b><span className="muted small">At venue</span></div>
          </div>

          <AdminMap guests={guests} venue={venue} focusKey={focus} />

          <div className="card table-wrap">
            {guests.length === 0 ? (
              <p className="muted center">No guest locations yet. Share the QR codes and they&apos;ll appear here.</p>
            ) : (
              <table>
                <thead>
                  <tr><th>Guest</th><th>Status</th><th>Distance</th><th>Accuracy</th><th>Last update</th><th /></tr>
                </thead>
                <tbody>
                  {guests.map((g) => {
                    const isLive = !g.stoppedAt && Date.now() - g.updatedAt < LIVE_WINDOW_MS;
                    const rem = !g.stoppedAt ? timeRemaining(g.shareUntil) : null;
                    return (
                      <tr key={g.key}>
                        <td>
                          <b>{g.name}</b>
                          {g.source === "android" && (
                            <span className="muted small" style={{ marginLeft: 6 }}>
                              📱 {rem || "App"}
                            </span>
                          )}
                        </td>
                        <td>
                          {g.distanceKm <= 0.15 ? <span className="pill live">Arrived 🎉</span>
                            : isLive ? <span className="pill live"><span className="dot" /> Live</span>
                            : g.stoppedAt ? <span className="pill">Stopped</span>
                            : <span className="pill"><span className="dot" /> Offline</span>}
                        </td>
                        <td>{formatDistance(g.distanceKm)}</td>
                        <td className="muted">{g.accuracy ? `±${g.accuracy} m` : "-"}</td>
                        <td className="muted">{timeAgo(g.updatedAt)}</td>
                        <td>
                          <div className="row" style={{ justifyContent: "flex-end" }}>
                            <button className="btn sm ghost" onClick={() => setFocus({ key: g.key, t: Date.now() })}>Show</button>
                            <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${g.lat},${g.lng}`}>Maps</a>
                            <button className="btn sm danger" onClick={() => remove(g.key)}>✕</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {guests.length > 0 && (
            <div className="row"><div className="spacer" /><button className="btn sm danger" onClick={() => remove(null, true)}>Clear all</button></div>
          )}
        </div>
      )}

      {tab === "venue" && <VenueSettings venue={venue} password={pw} onSaved={async () => setData(await load(pw))} />}

      {tab === "qr" && <QrGenerator />}
    </main>
  );
}
