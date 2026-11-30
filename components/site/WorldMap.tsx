"use client";
// Mappa del mondo delle gare. Leaflet si carica solo quando la pagina è aperta
// (nessun peso sul resto del sito). Vista mappa: OpenStreetMap. Vista satellite:
// Esri World Imagery. Le attribuzioni restano sempre visibili.
import { useEffect, useMemo, useRef, useState } from "react";

export type MapRace = { slug: string; title: string; href: string; date: string | null; cat: "full" | "half"; country: string | null; idx: number | null; color: string; lat: number; lon: number; swim: string; bike: string; run: string };
type Txt = Record<string, string>;
/* eslint-disable @typescript-eslint/no-explicit-any */
const LV = "1.9.4", CDN = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LV}`;
function loadLeaflet(): Promise<any> {
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (w.__leafletP) return w.__leafletP;
  w.__leafletP = new Promise((res, rej) => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = `${CDN}/leaflet.min.css`; document.head.appendChild(css);
    const js = document.createElement("script"); js.src = `${CDN}/leaflet.min.js`; js.async = true;
    js.onload = () => res(w.L); js.onerror = () => rej(new Error("leaflet")); document.head.appendChild(js);
  });
  return w.__leafletP;
}

export default function WorldMap({ races, x, locale }: { races: MapRace[]; x: Txt; locale: string }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<any>(null), layers = useRef<{ street: any; sat: any } | null>(null), marks = useRef<Map<string, any>>(new Map());
  const [q, setQ] = useState(""), [sel, setSel] = useState<MapRace | null>(null), [sat, setSat] = useState(false), [state, setState] = useState<"loading" | "ok" | "err">("loading");
  const list = useMemo(() => { const k = q.trim().toLowerCase(); return races.filter((r) => !k || `${r.title} ${r.country ?? ""}`.toLowerCase().includes(k)); }, [q, races]);
  const pick = useRef<(r: MapRace) => void>(() => {});
  pick.current = (r) => { setSel(r); setSat(true); map.current?.flyTo([r.lat, r.lon], 13, { duration: 1.6 }); };

  useEffect(() => {
    let dead = false;
    loadLeaflet().then((L) => {
      if (dead || !box.current || map.current) return;
      const m = L.map(box.current, { worldCopyJump: true, minZoom: 2, zoomControl: true, scrollWheelZoom: false }).setView([25, 10], 2);
      m.on("click", () => m.scrollWheelZoom.enable());
      const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
      const satl = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" });
      street.addTo(m); layers.current = { street, sat: satl };
      for (const r of races) {
        const c = L.circleMarker([r.lat, r.lon], { radius: r.cat === "full" ? 7 : 5.5, color: "#0d0b09", weight: 1.2, fillColor: r.color, fillOpacity: 0.95 }).addTo(m);
        c.bindTooltip(r.title, { direction: "top" }); c.on("click", (e: any) => { L.DomEvent.stopPropagation(e); pick.current(r); });
        marks.current.set(r.slug, c);
      }
      map.current = m; setState("ok");
    }).catch(() => { if (!dead) setState("err"); });
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, [races]);

  useEffect(() => {
    const m = map.current, l = layers.current; if (!m || !l) return;
    if (sat) { m.removeLayer(l.street); l.sat.addTo(m); } else { m.removeLayer(l.sat); l.street.addTo(m); }
    marks.current.forEach((c) => c.bringToFront?.());
  }, [sat, state]);
  useEffect(() => { marks.current.forEach((c, slug) => c.setStyle({ weight: sel?.slug === slug ? 3 : 1.2, color: sel?.slug === slug ? "#ffffff" : "#0d0b09" })); }, [sel]);

  const world = () => { setSel(null); setSat(false); map.current?.flyTo([25, 10], 2, { duration: 1.2 }); };
  const ds = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  return (
    <div className="ld-map">
      <div className="ld-map-side">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} aria-label={x.search} />
        <ul className="ld-map-list">
          {list.map((r) => (<li key={r.slug}><button type="button" className={sel?.slug === r.slug ? "on" : ""} onClick={() => pick.current(r)}><i style={{ background: r.color }} />{r.title}<span>{r.idx != null ? r.idx.toFixed(1) : "–"}</span></button></li>))}
        </ul>
      </div>
      <div className="ld-map-box">
        <div ref={box} className="ld-map-canvas" />
        {state !== "ok" ? <p className="ld-map-msg">{state === "err" ? x.mapErr : x.loading}</p> : null}
        <div className="ld-map-tools">
          <button type="button" className={!sat ? "on" : ""} onClick={() => setSat(false)}>{x.street}</button>
          <button type="button" className={sat ? "on" : ""} onClick={() => setSat(true)}>{x.satellite}</button>
          <button type="button" onClick={world}>{x.world}</button>
        </div>
        {sel ? (
          <div className="ld-map-card">
            <p className="mono">{sel.cat === "full" ? "IRONMAN" : "IRONMAN 70.3"} · {ds(sel.date)}</p>
            <h3>{sel.title}</h3>
            <p>247 Speed Index: <b>{sel.idx != null ? sel.idx.toFixed(1) : "–"}</b></p>
            <p style={{ marginTop: 8 }}><a href={sel.swim}>{x.swim}</a> · <a href={sel.bike}>{x.bike}</a> · <a href={sel.run}>{x.run}</a> · <a href={sel.href}>{x.guide}</a></p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
