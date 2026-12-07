"use client";

import { useEffect, useRef } from "react";
import { LIVE_WINDOW_MS } from "@/lib/config";
import { formatDistance, timeAgo } from "@/lib/geo";

// Leaflet map showing the venue and every guest's latest position.
export default function AdminMap({ guests, venue, focusKey }) {
  const el = useRef(null);
  const map = useRef(null);
  const L = useRef(null);
  const layer = useRef(null);
  const venueMarker = useRef(null);
  const markers = useRef({});
  const fitted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const leaflet = (await import("leaflet")).default;
      if (cancelled || map.current) return;
      L.current = leaflet;
      map.current = leaflet.map(el.current).setView([venue.lat, venue.lng], 13);
      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "© OpenStreetMap",
        })
        .addTo(map.current);
      venueMarker.current = leaflet
        .marker([venue.lat, venue.lng], {
          icon: leaflet.divIcon({ html: "💒", className: "", iconSize: [30, 30], iconAnchor: [15, 15] }),
        })
        .bindPopup(`<b>${escape(venue.name)}</b><br/>Venue`)
        .addTo(map.current);
      layer.current = leaflet.layerGroup().addTo(map.current);
      draw();
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const leaflet = L.current;
    if (!leaflet || !layer.current) return;
    if (venueMarker.current) {
      venueMarker.current.setLatLng([venue.lat, venue.lng]);
      venueMarker.current.setPopupContent(`<b>${escape(venue.name)}</b><br/>Venue`);
    }
    layer.current.clearLayers();
    markers.current = {};
    const pts = [[venue.lat, venue.lng]];
    for (const g of guests) {
      if (g.lat == null) continue;
      const live = Date.now() - g.updatedAt < LIVE_WINDOW_MS;
      const m = leaflet
        .circleMarker([g.lat, g.lng], {
          radius: 9,
          color: "#fff",
          weight: 2,
          fillColor: live ? "#2f7d4f" : "#7a3e48",
          fillOpacity: live ? 0.95 : 0.6,
        })
        .bindTooltip(escape(g.name), { permanent: true, direction: "top", offset: [0, -8], className: "guest-label" })
        .bindPopup(
          `<b>${escape(g.name)}</b><br/>${formatDistance(g.distanceKm)} from venue<br/>` +
            `${live ? "🟢 Live" : "Last seen " + timeAgo(g.updatedAt)}` +
            (g.accuracy ? `<br/>±${g.accuracy} m` : "")
        )
        .addTo(layer.current);
      markers.current[g.key] = m;
      pts.push([g.lat, g.lng]);
    }
    if (!fitted.current && pts.length > 1) {
      map.current.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
      fitted.current = true;
    }
  }

  useEffect(draw, [guests, venue]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = markers.current[focusKey?.key];
    if (m && map.current) {
      map.current.setView(m.getLatLng(), 15);
      m.openPopup();
    }
  }, [focusKey]);

  return <div ref={el} className="map" />;
}

function escape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
