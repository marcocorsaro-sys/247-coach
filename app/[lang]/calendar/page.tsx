import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, LANGS, LOCALE, racesPath, type Lang } from "@/lib/i18n/config";
import { breadcrumbLd, collectionLd, orgLd, raceListLd } from "@/lib/site/jsonld";
import { brandTitle, social } from "@/lib/site/raceSeo";
import { getDict, tr } from "@/lib/i18n";
import { SiteFooter, SiteNav } from "@/components/site/SiteShell";
import { SEASON, calendarPath, idxColor, mapPath, sFill, seasonLang, seasonRaces, type SeasonRace } from "@/lib/site/season";
import { equivPath } from "@/lib/site/career";

export const revalidate = 3600;
type Props = { params: Promise<{ lang: string }> };
// alla build solo italiano e inglese: le altre lingue si generano alla prima visita
export function generateStaticParams() { return isAiCoachMode() ? [{ lang: "it" }, { lang: "en" }] : []; }

function seasonYear(races: SeasonRace[]): number {
  const today = new Date().toISOString().slice(0, 10), n = new Map<number, number>();
  for (const r of races) if (r.date && r.date >= today) { const y = Number(r.date.slice(0, 4)); n.set(y, (n.get(y) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? new Date().getFullYear() + 1;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: l } = await params;
  if (!isLang(l)) return {};
  const x = SEASON[seasonLang(l)], y = seasonYear(await seasonRaces(l));
  const title = sFill(x.calTitle, { y }), description = sFill(x.calLead, { y });
  return { title: brandTitle(title), description, robots: l === "it" || l === "en" ? undefined : { index: false, follow: true }, alternates: { canonical: calendarPath(l === "it" ? "it" : "en"), languages: { it: calendarPath("it"), en: calendarPath("en"), "x-default": calendarPath("en") } }, ...social({ title, description, url: calendarPath(l === "it" ? "it" : "en"), lang: l }) };
}

type Dot = { r: SeasonRace; x: number; y: number; rad: number };
type Panel = { dots: Dot[]; top: number; h: number; lo: number; hi: number; yOf: (v: number) => number; none: number };
/** Un riquadro per distanza: x dalla data, y dall'indice (in alto i percorsi veloci). Le gare senza indice stanno sulla riga in basso. */
function panel(list: SeasonRace[], year: number, x0: number, x1: number, top: number, h: number): Panel {
  const start = Date.UTC(year, 0, 1), span = Date.UTC(year + 1, 0, 1) - start, rad = 7.5;
  const vals = list.map((r) => r.idx).filter((v): v is number => v != null);
  const lo = Math.floor(Math.min(95, ...vals) - 1), hi = Math.ceil(Math.max(105, ...vals) + 1);
  const plotH = h - 44, none = top + h - 12;
  const yOf = (v: number) => top + 8 + ((hi - v) / (hi - lo)) * (plotH - 16);
  const out: Dot[] = [];
  for (const r of list.slice().sort((a, b) => (a.date as string).localeCompare(b.date as string))) {
    const bx = x0 + ((Date.parse(`${r.date}T12:00:00Z`) - start) / span) * (x1 - x0), y = r.idx == null ? none : yOf(r.idx);
    let x = bx;
    for (let k = 0; k < 24; k++) { x = bx + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 5; if (!out.some((o) => Math.hypot(o.x - x, o.y - y) < rad * 2 + 1)) break; }
    out.push({ r, x, y, rad });
  }
  return { dots: out, top, h, lo, hi, yOf, none };
}

export default async function CalendarPage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l } = await params;
  if (!isLang(l)) notFound();
  const lang: Lang = l, sl = seasonLang(lang), x = SEASON[sl];
  const t = tr(await getDict(lang));
  const all = await seasonRaces(lang);
  const year = seasonYear(all);
  const races = all.filter((r) => r.date && r.date.startsWith(String(year)));
  const W = 1240, X0 = 58, X1 = W - 24, H = 800, PH = 300;
  const full = panel(races.filter((r) => r.cat === "full"), year, X0, X1, 76, PH), half = panel(races.filter((r) => r.cat === "half"), year, X0, X1, 430, PH);
  const months = Array.from({ length: 12 }, (_, i) => ({ i, name: new Date(Date.UTC(year, i, 15)).toLocaleDateString(LOCALE[lang], { month: "short", timeZone: "UTC" }), x: X0 + ((Date.UTC(year, i, 1) - Date.UTC(year, 0, 1)) / (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1))) * (X1 - X0), n: races.filter((r) => Number((r.date as string).slice(5, 7)) === i + 1).length }));
  const mw = (X1 - X0) / 12, maxN = Math.max(1, ...months.map((m) => m.n));
  const label = (dots: Dot[]) => { const withIdx = dots.filter((d) => d.r.idx != null).sort((a, b) => (b.r.idx as number) - (a.r.idx as number)); return new Map<string, "up" | "down">([...withIdx.slice(0, 3).map((d) => [d.r.slug, "up"] as const), ...withIdx.slice(-3).map((d) => [d.r.slug, "down"] as const)]); };
  const lab = new Map([...label(full.dots), ...label(half.dots)]);
  const short = (s: string) => s.replace(/^IRONMAN\s+/i, "").replace(/(70\.3\s+)+/gi, "").replace(/\s+70\.3$/, "").trim();
  const dateStr = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", timeZone: "UTC" });
  const fmt = (v: number | null) => (v == null ? "–" : v.toLocaleString(LOCALE[lang], { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const ranked = (cat: "full" | "half") => races.filter((r) => r.cat === cat && r.idx != null).sort((a, b) => (b.idx as number) - (a.idx as number));
  const alt = Object.fromEntries(LANGS.map((k) => [k, calendarPath(k)]));
  // Dati strutturati: la stagione in ordine di data (lo stesso elenco del grafico), più briciole di pane.
  const calTitle = sFill(x.calTitle, { y: year });
  const ld = [
    orgLd(),
    collectionLd({ url: calendarPath(lang), name: calTitle, description: sFill(x.calLead, { y: year }), lang }),
    raceListLd({ url: calendarPath(lang), name: calTitle, items: races.slice().sort((a, b) => (a.date as string).localeCompare(b.date as string)).map((r) => ({ name: `${r.title} · ${dateStr(r.date as string)} ${year}`, url: r.href })) }),
    breadcrumbLd([{ name: "24/7 Coach", url: `/${lang}` }, { name: t("nav.races"), url: racesPath(lang) }, { name: calTitle, url: calendarPath(lang) }]),
  ].filter(Boolean);
  const placed: { x: number; y: number }[] = [];
  const dots = (p: Panel) => p.dots.map((d) => {
    let dir = lab.get(d.r.slug);
    const ly = (k: "up" | "down") => (k === "up" ? d.y - d.rad - 6 : d.y + d.rad + 15);
    if (dir) { if (placed.some((o) => Math.abs(o.x - d.x) < 130 && Math.abs(o.y - ly(dir as "up" | "down")) < 14)) dir = dir === "up" ? "down" : "up"; placed.push({ x: d.x, y: ly(dir) }); }
    return (
    <a key={d.r.slug} href={d.r.href}>
      <circle cx={d.x} cy={d.y} r={d.rad} fill={d.r.idx == null ? "none" : idxColor(d.r.idx)} stroke={d.r.idx == null ? "#8a8175" : "#0d0b09"} strokeWidth={d.r.idx == null ? 1.5 : 1}>
        <title>{`${d.r.title} · ${dateStr(d.r.date as string)}${d.r.idx != null ? ` · 247 Speed Index ${fmt(d.r.idx)}` : ""}`}</title>
      </circle>
      {dir ? <text x={d.x} y={ly(dir)} textAnchor={d.x > X1 - 90 ? "end" : d.x < X0 + 90 ? "start" : "middle"} className="lb">{short(d.r.title)} {fmt(d.r.idx)}</text> : null}
    </a>
  ); });
  const frame = (p: Panel, title: string) => (<g>
    <text x={X0} y={p.top - 14} className="ln">{title} · {sFill(x.n, { n: p.dots.length })}</text>
    {Array.from({ length: Math.floor((p.hi - p.lo) / 5) + 1 }, (_, i) => Math.ceil(p.lo / 5) * 5 + i * 5).filter((v) => v <= p.hi).map((v) => (<g key={v}>
      <line x1={X0} x2={X1} y1={p.yOf(v)} y2={p.yOf(v)} className={v === 100 ? "axis mid" : "axis"} /><text x={X0 - 8} y={p.yOf(v) + 4} textAnchor="end" className="cnt">{v}</text>
    </g>))}
    <text x={X1} y={p.yOf(p.hi) + 12} textAnchor="end" className="cnt">▲ {x.fast}</text>
    <text x={X1} y={p.yOf(p.lo) - 4} textAnchor="end" className="cnt">▼ {x.slow}</text>
    <line x1={X0} x2={X1} y1={p.none} y2={p.none} className="axis dash" /><text x={X0 - 8} y={p.none + 4} textAnchor="end" className="cnt">–</text>
  </g>);
  return (
    <div className="ld">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <SiteNav lang={lang} t={t} altPaths={alt} />
      <main>
        <div className="ld-rhead ld-chead"><div className="ld-wrap">
          <p className="mono">24/7 COACH · 247 SPEED INDEX</p>
          <h1 style={{ marginTop: 8 }}>{sFill(x.calH1a, { y: year })} <em>{x.calH1b}</em></h1>
          <p className="ld-lead">{sFill(x.calLead, { y: year })}</p>
        </div></div>

        <section className="ld-sec"><div className="ld-wrap">
          <div className="ld-sea-legend">
            <span><i style={{ background: idxColor(109) }} />{x.fast}</span><span><i style={{ background: idxColor(100) }} />{x.avg}</span><span><i style={{ background: idxColor(91) }} />{x.slow}</span>
            <span><i className="hollow" />{x.noIdx}</span>
          </div>
          <div className="ld-scroll">
            <svg viewBox={`0 0 ${W} ${H}`} className="ld-sea-svg" role="img" aria-label={sFill(x.calTitle, { y: year })}>
              {months.map((m) => (<g key={m.i}>
                {m.i % 2 ? <rect x={m.x} y={36} width={mw} height={H - 110} className="band" /> : null}
                <text x={m.x + mw / 2} y={26} textAnchor="middle" className="mo">{m.name}</text>
                <rect x={m.x + mw * 0.2} y={H - 14 - (m.n / maxN) * 34} width={mw * 0.6} height={(m.n / maxN) * 34} className="bar" />
                <text x={m.x + mw / 2} y={H - 18 - (m.n / maxN) * 34} textAnchor="middle" className="cnt">{m.n || ""}</text>
              </g>))}
              {frame(full, x.full)}{frame(half, x.half)}
              <text x={X0} y={H - 56} className="cnt">{x.perMonth}</text>
              {dots(full)}{dots(half)}
            </svg>
          </div>
          <div className="ld-cta" style={{ marginTop: 18 }}>
            <Link className="btn btn-primary" href={mapPath(lang)}>{x.toMap}</Link>
            <Link className="btn btn-ghost" href={equivPath(lang)}>{x.toConv}</Link>
          </div>
        </div></section>

        <section className="ld-sec"><div className="ld-wrap">
          <div className="ld-sechead"><h2>{x.rankH}</h2><p>{x.rankLead}</p></div>
          <div className="ld-sea-rank">
            {(["full", "half"] as const).map((cat) => (
              <div key={cat}>
                <h3>{cat === "full" ? x.full : x.half}</h3>
                <div className="ld-scroll"><table className="ld-sea-table">
                  <thead><tr><th>#</th><th>{x.race}</th><th>{x.date}</th><th>{x.index}</th><th aria-hidden="true" /></tr></thead>
                  <tbody>{ranked(cat).map((r, i) => (
                    <tr key={r.slug}><td className="num">{i + 1}</td><td><Link href={r.href}>{short(r.title)}</Link></td><td className="mono">{dateStr(r.date as string)}</td><td className="num"><b>{fmt(r.idx)}</b></td>
                      <td className="ld-sea-barc"><span className="ld-sea-bar"><span>{(r.idx as number) < 100 ? <i style={{ width: `${Math.min(100, (100 - (r.idx as number)) * 9)}%`, background: idxColor(r.idx) }} /> : null}</span><span>{(r.idx as number) >= 100 ? <i style={{ width: `${Math.min(100, ((r.idx as number) - 100) * 9)}%`, background: idxColor(r.idx) }} /> : null}</span></span></td></tr>
                  ))}</tbody>
                </table></div>
              </div>
            ))}
          </div>
          <p className="note" style={{ marginTop: 18 }}>{x.method}</p>
        </div></section>
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}
