"use client";

import { useEffect, useState } from "react";

export default function VenueSettings({ venue, password, onSaved }) {
  const [name, setName] = useState(venue.name || "");
  const [address, setAddress] = useState(venue.address || "");
  const [lat, setLat] = useState(String(venue.lat ?? ""));
  const [lng, setLng] = useState(String(venue.lng ?? ""));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setName(venue.name || "");
    setAddress(venue.address || "");
    setLat(String(venue.lat ?? ""));
    setLng(String(venue.lng ?? ""));
  }, [venue.lat, venue.lng, venue.name, venue.address]);

  // Allow pasting "28.6129, 77.2295" directly from Google Maps into the latitude box.
  function handleLatChange(val) {
    const m = val.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      setLat(m[1]);
      setLng(m[2]);
    } else {
      setLat(val);
    }
  }

  function useCurrentLocation() {
    setErr("");
    setMsg("");
    if (!("geolocation" in navigator)) return setErr("Browser doesn't support geolocation.");
    navigator.geolocation.getCurrentPosition(
      (g) => {
        setLat(g.coords.latitude.toFixed(6));
        setLng(g.coords.longitude.toFixed(6));
      },
      () => setErr("Couldn't get your current location."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function save(e) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || Math.abs(latNum) > 90 || Math.abs(lngNum) > 180) {
      return setErr("Enter valid coordinates (latitude -90 to 90, longitude -180 to 180).");
    }
    setSaving(true);
    try {
      const r = await fetch("/api/venue", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-admin-password": password },
        body: JSON.stringify({ name, address, lat: latNum, lng: lngNum }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      setMsg("Venue saved. All guest distances now use these coordinates.");
      await onSaved?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  }

  const latNum = parseFloat(lat);
  const lngNum = parseFloat(lng);
  const validCoords = Number.isFinite(latNum) && Number.isFinite(lngNum) && Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180;

  return (
    <form className="card stack" onSubmit={save} style={{ maxWidth: 640 }}>
      <div>
        <h2 style={{ margin: "0 0 4px", color: "var(--accent)" }}>Venue location</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Right-click the venue in Google Maps, click the coordinates to copy, and paste them into Latitude.
        </p>
      </div>

      <div className="row">
        <div style={{ flex: 1, minWidth: 180 }}>
          <label className="small muted">Latitude</label>
          <input value={lat} onChange={(e) => handleLatChange(e.target.value)} placeholder="28.6129" required />
        </div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <label className="small muted">Longitude</label>
          <input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="77.2295" required />
        </div>
      </div>

      <div>
        <label className="small muted">Venue name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Royal Palace Banquet" />
      </div>

      <div>
        <label className="small muted">Address (optional)</label>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Main Road, City" />
      </div>

      {err && <div className="error">{err}</div>}
      {msg && <div className="notice">{msg}</div>}

      <div className="row">
        <button className="btn" type="submit" disabled={saving}>{saving ? "Saving…" : "Save venue"}</button>
        <button className="btn ghost" type="button" onClick={useCurrentLocation}>📍 Use my location</button>
        {validCoords && (
          <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${latNum},${lngNum}`}>
            Check on Maps
          </a>
        )}
      </div>
    </form>
  );
}
