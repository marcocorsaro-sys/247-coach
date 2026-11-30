"use client";
// Bottone "Passaggi": apre i tempi ai punti di cronometraggio della gara (ogni tratto
// con tempo, distanza e passo). I dati si caricano solo quando si apre.
import { useEffect, useState } from "react";

type P = { n: string; l: string; g: string; t: number | null; dt: number | null; dk: number | null };
type Txt = { open: string; title: string; point: string; time: string; leg: string; pace: string; loading: string; none: string; err: string; close: string; note: string };
const T: Record<"it" | "en", Txt> = {
  it: { open: "Passaggi", title: "Passaggi di gara", point: "Punto", time: "Tempo di gara", leg: "Tratto", pace: "Passo", loading: "Carico i passaggi…", none: "Per questo risultato la fonte non ha pubblicato i passaggi.", err: "I passaggi non sono raggiungibili in questo momento. Riprova più tardi.", close: "Chiudi", note: "Tempi ai punti di cronometraggio della gara. Un tratto senza tempo vuol dire che manca il rilevamento a uno dei due estremi: non lo stimiamo." },
  en: { open: "Splits", title: "Race splits", point: "Checkpoint", time: "Race time", leg: "Leg", pace: "Pace", loading: "Loading splits…", none: "The source did not publish splits for this result.", err: "Splits cannot be reached right now. Please try again later.", close: "Close", note: "Times at the race timing points. A leg without a time means one of its two ends was not recorded: we do not estimate it." },
};
const hms = (s: number | null) => { if (s == null || !(s > 0)) return "–"; const v = Math.round(s), h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), x = v % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
const ms = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
function pace(p: P): string {
  if (!p.dt || !p.dk || p.dt <= 0 || p.dk <= 0.05) return "–";
  if (p.g === "bike") return `${(p.dk / (p.dt / 3600)).toFixed(1)} km/h`;
  if (p.g === "run") return `${ms(p.dt / p.dk)} /km`;
  if (p.g === "swim") return `${ms(p.dt / (p.dk * 10))} /100m`;
  return "–";
}
const IT: Record<string, string> = { "Swim Finish": "Fine nuoto", "Bike Start": "Inizio bici", "Bike Finish": "Fine bici", "Run Start": "Inizio corsa", Finish: "Arrivo", Swim: "Nuoto", Bike: "Bici", Run: "Corsa" };
const label = (l: string, it: boolean) => { const m = l.match(/^(\w+)\s+[\d.]+mi\|([\d.]+km)$/); if (m) return `${it ? IT[m[1]] ?? m[1] : m[1]} ${m[2].replace("km", " km")}`; return it ? IT[l] ?? l : l; };

export default function Splits({ e, r, b, name, lang }: { e: string; r: number; b: string | null; name: string; lang: string }) {
  const x = T[lang === "it" ? "it" : "en"];
  const [open, setOpen] = useState(false), [st, setSt] = useState<"idle" | "loading" | "ok" | "none" | "err">("idle"), [pts, setPts] = useState<P[]>([]);
  useEffect(() => {
    if (!open || st !== "idle") return;
    setSt("loading");
    fetch(`/api/site/splits?e=${encodeURIComponent(e)}&r=${r}${b ? `&b=${encodeURIComponent(b)}` : ""}`)
      .then(async (res) => { const j = await res.json().catch(() => null); if (j?.ok) { setPts(j.points as P[]); setSt("ok"); } else setSt(res.status === 502 ? "err" : "none"); })
      .catch(() => setSt("err"));
  }, [open, st, e, r, b]);
  useEffect(() => { if (!open) return; const k = (ev: KeyboardEvent) => { if (ev.key === "Escape") setOpen(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open]);
  return (
    <>
      <button type="button" className="ld-split-btn" onClick={() => setOpen(true)}>{x.open}</button>
      {open ? (
        <div className="ld-split-back" onClick={() => setOpen(false)} role="presentation">
          <div className="ld-split-sheet" role="dialog" aria-modal="true" aria-label={x.title} onClick={(ev) => ev.stopPropagation()}>
            <div className="ld-split-head"><div><p className="mono">{x.title}</p><h3>{name}</h3></div><button type="button" className="ld-split-btn" onClick={() => setOpen(false)}>{x.close}</button></div>
            {st === "loading" || st === "idle" ? <p className="note">{x.loading}</p> : null}
            {st === "none" ? <p className="note">{x.none}</p> : null}
            {st === "err" ? <p className="note">{x.err}</p> : null}
            {st === "ok" ? (
              <>
                <div className="ld-split-scroll"><table className="ld-split-table">
                  <thead><tr><th>{x.point}</th><th>{x.leg}</th><th>{x.pace}</th><th>{x.time}</th></tr></thead>
                  <tbody>{pts.filter((p) => p.n !== "START").map((p, i) => (
                    <tr key={i} className={`g-${p.g}`}><td><i />{label(p.l, lang === "it")}</td><td className="num">{hms(p.dt)}</td><td className="num">{pace(p)}</td><td className="num"><b>{hms(p.t)}</b></td></tr>
                  ))}</tbody>
                </table></div>
                <p className="note" style={{ marginTop: 10 }}>{x.note}</p>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
