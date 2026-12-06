// Pagine hub del catalogo gare (per paese, continente, mese, distanza, nuoto e
// classifiche dei percorsi). Dati e testi in lib/site/hubs; le rotte sono in
// app/[lang]/ironman-races e app/[lang]/gare-ironman.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, OG_LOCALE, racesPath, type Lang } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { SITE, breadcrumbLd, orgLd } from "@/lib/site/jsonld";
import { coachPath } from "@/lib/site/coach";
import { calendarPath, mapPath, seasonLang } from "@/lib/site/season";
import { HUB_LANGS, HUB_SEG, hubLang, hubsPath, type HubLang } from "@/lib/site/hubGeo";
import {
  HUB_TXT, findHub, fmtC, fmtDayShort, fmtIdx, fmtKmh, fmtM, hubCopy, hubHref, hubLabel, hubSlug, hubYear, loadHubs, metricOf,
  type Hub, type HubKind, type HubRace,
} from "@/lib/site/hubs";
import { SiteFooter, SiteNav } from "./SiteShell";
import "@/app/hubs.css";

const KINDS: HubKind[] = ["country", "continent", "month", "distance", "rank", "swim"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")).replace(/\s{2,}/g, " ").trim();
const ld = (o: unknown) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(o).replace(/</g, "\\u003c") }} />;

/** Lingua e segmento giusti; altrimenti redirect permanente alla pagina equivalente (inglese per le lingue senza hub). */
function gate(lang: string, seg: string): { l: HubLang; ok: boolean } {
  if (!isAiCoachMode() || !isLang(lang)) notFound();
  const l = hubLang(lang);
  return { l, ok: lang === l && seg === HUB_SEG[l] };
}
const alternates = (path: (l: HubLang) => string, l: HubLang): Metadata["alternates"] => ({
  canonical: path(l), languages: { ...Object.fromEntries(HUB_LANGS.map((k) => [k, path(k)])), "x-default": path("en") },
});
const altPaths = (path: (l: HubLang) => string): Partial<Record<Lang, string>> => Object.fromEntries(HUB_LANGS.map((k) => [k, path(k)]));

function Groups({ hubs, l, skip, first }: { hubs: Hub[]; l: HubLang; skip?: string; first?: HubKind }) {
  const x = HUB_TXT[l];
  const order = first ? [first, ...KINDS.filter((k) => k !== first)] : KINDS;
  return (
    <div className="ld-hub-groups">
      {order.map((k) => {
        const list = hubs.filter((h) => h.kind === k && h.id !== skip);
        if (k === "country") list.sort((a, b) => b.races.length - a.races.length);
        if (!list.length) return null;
        return (
          <div key={k}>
            <h3>{x.grp[k]}</h3>
            <ul className="ld-hub-links">
              {list.map((h) => <li key={h.id}><Link href={hubHref(h, l)}>{hubLabel(h, l)}</Link><span className="num">{h.races.length}</span></li>)}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function Tools({ l }: { l: HubLang }) {
  const x = HUB_TXT[l];
  return (
    <div className="ld-cta" style={{ marginTop: 22 }}>
      <Link className="btn btn-ghost" href={racesPath(l)}>{x.allRaces}</Link>
      <Link className="btn btn-ghost" href={calendarPath(seasonLang(l))}>{x.cal}</Link>
      <Link className="btn btn-ghost" href={mapPath(seasonLang(l))}>{x.map}</Link>
      <Link className="btn btn-ghost" href={`/${l}/calc`}>{x.calc}</Link>
    </div>
  );
}

// ------------------------------------------------------------------ indice degli hub
export async function hubIndexMetadata(lang: string): Promise<Metadata> {
  if (!isLang(lang)) return {};
  const l = hubLang(lang), x = HUB_TXT[l];
  const { races } = await loadHubs(l);
  const v = { n: races.length, nc: new Set(races.map((r) => r.c?.cc ?? r.r.country).filter(Boolean)).size, year: hubYear(races) };
  const title = fill(x.idxTitle, v), description = fill(x.idxDesc, v);
  return { title: `${title} · 24/7 Coach`, description, alternates: alternates(hubsPath, l), openGraph: { locale: OG_LOCALE[l], title, description } };
}

export async function HubIndexPage({ lang, seg }: { lang: string; seg: string }) {
  const { l, ok } = gate(lang, seg);
  if (!ok) permanentRedirect(hubsPath(l));
  const x = HUB_TXT[l], t = tr(await getDict(l));
  const { races, hubs } = await loadHubs(l);
  if (!hubs.length) notFound();
  const v = { n: races.length, nc: new Set(races.map((r) => r.c?.cc ?? r.r.country).filter(Boolean)).size };
  const crumbs = [{ name: x.brand, url: `/${l}` }, { name: t("nav.races"), url: racesPath(l) }, { name: x.browse, url: hubsPath(l) }];
  return (
    <div className="ld">
      {ld([orgLd(), breadcrumbLd(crumbs), {
        "@context": "https://schema.org", "@type": "CollectionPage", "@id": `${SITE}${hubsPath(l)}#page`, url: `${SITE}${hubsPath(l)}`, name: `${x.idxH1a} ${x.idxH1b}`, inLanguage: l,
        hasPart: hubs.map((h) => ({ "@type": "CollectionPage", name: hubLabel(h, l), url: `${SITE}${hubHref(h, l)}` })),
      }])}
      <SiteNav lang={l} t={t} active="gare" altPaths={altPaths(hubsPath)} />
      <main>
        <div className="ld-rhead">
          <div className="ld-wrap">
            <nav className="ld-crumbs mono" aria-label="breadcrumb"><Link href={`/${l}`}>{x.home}</Link><span>›</span><Link href={racesPath(l)}>{t("nav.races")}</Link><span>›</span><span>{crumbs[2].name}</span></nav>
            <p className="mono">{x.kicker}</p>
            <h1 style={{ marginTop: 8 }}>{x.idxH1a} <em>{x.idxH1b}</em></h1>
            <p className="ld-lead">{fill(x.idxLead, v)}</p>
          </div>
        </div>
        <section className="ld-sec">
          <div className="ld-wrap">
            <Groups hubs={hubs} l={l} />
            <Tools l={l} />
          </div>
        </section>
      </main>
      <SiteFooter t={t} lang={l} />
    </div>
  );
}

// ------------------------------------------------------------------ pagina di un hub
export async function hubMetadata(lang: string, slug: string): Promise<Metadata> {
  if (!isLang(lang)) return {};
  const l = hubLang(lang);
  const { hubs } = await loadHubs(l);
  const h = findHub(hubs, slug);
  if (!h) return {};
  const c = hubCopy(h, l);
  return { title: `${c.title} · 24/7 Coach`, description: c.desc, alternates: alternates((k) => hubHref(h, k), l), openGraph: { locale: OG_LOCALE[l], title: c.title, description: c.desc } };
}

export async function HubPage({ lang, seg, slug }: { lang: string; seg: string; slug: string }) {
  const { l, ok } = gate(lang, seg);
  const x = HUB_TXT[l], t = tr(await getDict(l));
  const { hubs } = await loadHubs(l);
  const h = findHub(hubs, slug);
  if (!h) { if (!ok) permanentRedirect(hubsPath(l)); notFound(); }
  if (!ok || slug !== hubSlug(h, l)) permanentRedirect(hubHref(h, l));
  const c = hubCopy(h, l), rs = h.races, rank = h.kind === "rank", m = h.metric;
  const browse = x.browse;
  const crumbs = [{ name: x.brand, url: `/${l}` }, { name: t("nav.races"), url: racesPath(l) }, { name: browse, url: hubsPath(l) }, { name: c.label, url: hubHref(h, l) }];
  const countryHub = new Map(hubs.filter((k) => k.kind === "country" && k.id !== h.id).map((k) => [k.country?.cc as string, k]));
  const oneDist = rs.every((r) => r.r.distance === rs[0].r.distance);
  const hasSea = rs.some((r) => r.waterC != null), hasAir = rs.some((r) => r.tmax != null);
  const next = rs.filter((r) => r.upcoming).sort((a, b) => (a.r.race_date as string).localeCompare(b.r.race_date as string))[0];
  const nFull = rs.filter((r) => r.r.distance === "full").length, nc = new Set(rs.map((r) => r.c?.cc ?? r.r.country).filter(Boolean)).size;
  const hi = (k: string) => (m === k ? "hl" : undefined);
  const where = (r: HubRace) => {
    const ch = r.c ? countryHub.get(r.c.cc) : null, name = r.c?.[l].name ?? r.r.country ?? "";
    // la città in catalogo è scritta in italiano (Amburgo, Copenaghen): si mostra solo nella pagina italiana
    const city = l === "it" && r.r.city && !r.title.toLowerCase().includes(r.r.city.toLowerCase()) ? r.r.city : null;
    return <>{city ? `${city}, ` : ""}{ch ? <Link href={hubHref(ch, l)} title={hubLabel(ch, l)}>{name}</Link> : name}</>;
  };
  return (
    <div className="ld">
      {ld([orgLd(), breadcrumbLd(crumbs), {
        "@context": "https://schema.org", "@type": "ItemList", "@id": `${SITE}${hubHref(h, l)}#races`, name: c.title, description: c.desc, numberOfItems: rs.length,
        itemListOrder: rank ? "https://schema.org/ItemListOrderAscending" : undefined,
        itemListElement: rs.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}${r.href}`, name: `${r.title}${r.r.race_date ? ` ${r.r.race_date.slice(0, 4)}` : ""}` })),
      }])}
      <SiteNav lang={l} t={t} active="gare" altPaths={altPaths((k) => hubHref(h, k))} />
      <main>
        <div className="ld-rhead">
          <div className="ld-wrap">
            <nav className="ld-crumbs mono" aria-label="breadcrumb">
              <Link href={`/${l}`}>{x.home}</Link><span>›</span><Link href={racesPath(l)}>{t("nav.races")}</Link><span>›</span><Link href={hubsPath(l)}>{browse}</Link><span>›</span><span>{c.label}</span>
            </nav>
            <p className="mono">{x.kicker}</p>
            <h1 style={{ marginTop: 8 }}>{c.h1a} <em>{c.h1b}</em></h1>
            <p className="ld-lead ld-hub-lead">{c.intro[0]}</p>
            {c.intro[1] ? <p className="ld-hub-p">{c.intro[1]}</p> : null}
            <div className="ld-kpis">
              <div className="ld-kpi"><b className="num">{rs.length}</b><span>{x.kpiRaces}</span></div>
              {!oneDist ? <><div className="ld-kpi"><b className="num">{nFull}</b><span>{x.kpiFull}</span></div><div className="ld-kpi"><b className="num">{rs.length - nFull}</b><span>{x.kpiHalf}</span></div></> : null}
              {nc > 1 ? <div className="ld-kpi"><b className="num">{nc}</b><span>{x.kpiCountries}</span></div> : null}
              {next && !rank ? <div className="ld-kpi"><b className="num">{fmtDayShort(next.r.race_date, l)}</b><span>{x.kpiNext}: <Link href={next.href}>{next.title}</Link></span></div> : null}
            </div>
          </div>
        </div>
        <section className="ld-sec" id="races">
          <div className="ld-wrap">
            <h2>{x.tableH}</h2>
            <div className="ld-scroll" style={{ marginTop: 16 }}>
              <table className="ld-hub-table">
                <thead><tr>
                  {rank ? <th>{x.col.n}</th> : null}<th>{x.col.race}</th><th>{x.col.date}</th><th>{x.col.where}</th>{oneDist ? null : <th>{x.col.dist}</th>}
                  <th>{x.col.swim}</th><th className={hi("dplus")}>{x.col.bike}</th><th>{x.col.run}</th><th className={hi("idx")}>{x.col.idx}</th>
                  {hasAir ? <th className={hi("tmax")}>{x.col.air}</th> : null}{hasSea ? <th className={hi("water")}>{x.col.water}</th> : null}{m === "wind" ? <th className="hl">{x.col.wind}</th> : null}
                </tr></thead>
                <tbody>
                  {rs.map((r, i) => (
                    <tr key={r.r.id}>
                      {rank ? <td className="num">{i + 1}</td> : null}
                      <td><Link href={r.href}><b>{r.title}</b></Link></td>
                      <td className="nw">{fmtDayShort(r.r.race_date, l)}{r.r.race_date && !r.upcoming ? <small> · {x.raced}</small> : null}</td>
                      <td>{where(r)}</td>
                      {oneDist ? null : <td>{r.r.distance === "full" ? x.full : x.half}</td>}
                      <td>{r.r.water_type ? x.water[r.r.water_type] : "–"}</td>
                      <td className={`num nw ${hi("dplus") ?? ""}`}>{fmtM(r.r.bike_dplus_m, l)}</td>
                      <td>{r.r.run_flat == null ? "–" : r.r.run_flat ? x.runFlat : x.runHilly}</td>
                      <td className={`num ${hi("idx") ?? ""}`}>{fmtIdx(r.idx, l)}</td>
                      {hasAir ? <td className={`num nw ${hi("tmax") ?? ""}`}>{fmtC(r.tmax, l)}</td> : null}
                      {hasSea ? <td className={`num nw ${hi("water") ?? ""}`}>{fmtC(r.waterC, l)}</td> : null}
                      {m === "wind" ? <td className="num nw hl">{fmtKmh(metricOf(r, "wind"), l)}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">{x.tableNote}{c.note ? ` ${c.note}` : ""}</p>
          </div>
        </section>
        <section className="ld-sec">
          <div className="ld-wrap">
            <h2>{x.moreH}</h2>
            <Groups hubs={hubs} l={l} skip={h.id} first={h.kind} />
            <Tools l={l} />
          </div>
        </section>
        <section className="ld-sec ld-bridge compact">
          <div className="ld-wrap">
            <div className="ld-bridge-in">
              <div><p className="mono">24/7 Coach</p><h2>{x.coachH}</h2><p>{x.coachP}</p></div>
              <div className="ld-bridge-cta"><Link className="btn btn-primary btn-lg" href={coachPath(l)}>{x.coachCta}</Link></div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter t={t} lang={l} />
    </div>
  );
}
