"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Enter guest names (one per line) -> printable / downloadable QR codes.
export default function QrGenerator() {
  const [text, setText] = useState("");
  const [base, setBase] = useState("");
  const [cards, setCards] = useState([]);

  useEffect(() => {
    setBase(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
  }, []);

  async function generate() {
    const names = [...new Set(text.split("\n").map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean))];
    const root = base.replace(/\/+$/, "");
    const out = await Promise.all(
      names.map(async (name) => {
        const url = `${root}/?name=${encodeURIComponent(name)}`;
        const img = await QRCode.toDataURL(url, { width: 600, margin: 2, color: { dark: "#3a2a2d", light: "#ffffff" } });
        return { name, url, img };
      })
    );
    setCards(out);
  }

  return (
    <div className="stack">
      <div className="card stack no-print">
        <div>
          <label className="small muted">Site URL (QR codes point here)</label>
          <input value={base} onChange={(e) => setBase(e.target.value)} placeholder="https://your-site.vercel.app" />
        </div>
        <div>
          <label className="small muted">Guest names, one per line</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"Priya Sharma\nRahul Verma\nThe Kapoor Family"} />
        </div>
        <div className="row">
          <button className="btn" onClick={generate} disabled={!text.trim()}>Generate QR codes</button>
          {cards.length > 0 && <button className="btn ghost" onClick={() => window.print()}>🖨 Print all</button>}
          <span className="muted small">Names are matched case-insensitively, so keep each guest&apos;s name unique.</span>
        </div>
      </div>

      {cards.length > 0 && (
        <div className="qr-grid">
          {cards.map((c) => (
            <div key={c.url} className="qr-card">
              <img src={c.img} alt={`QR for ${c.name}`} />
              <div className="name">{c.name}</div>
              <div className="link">{c.url}</div>
              <div className="row no-print" style={{ justifyContent: "center", marginTop: 10 }}>
                <a className="btn sm" href={c.img} download={`qr-${c.name.replace(/[^\w-]+/g, "_")}.png`}>Download</a>
                <button className="btn sm ghost" onClick={() => navigator.clipboard?.writeText(c.url)}>Copy link</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
