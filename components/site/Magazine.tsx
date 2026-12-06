// Magazine: prima pagina costruita attorno al weekend di gara (lo strillo è la gara appena
// corsa, sotto le altre delle ultime settimane, poi le anteprime) e racconto di una gara.
import Link from "next/link";
import { LANGS, LOCALE, racesPath, type Lang } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n";
import { SiteFooter, SiteNav } from "@/components/site/SiteShell";
import IgEmbed from "@/components/site/IgEmbed";
import { athletePath, athletesPath, editionLabel, editionPath, flag, hms, type Edition, type RankRow } from "@/lib/site/athletes";
import { equivPath, rankPath } from "@/lib/site/career";
import { MAG, ago, getRecap, isFresh, magFill, magLang, recapDek, recapHeadline, recapPath, recentEditions, type Recap } from "@/lib/site/magazineDesk";
import { listPosts } from "@/lib/site/magazine-read";
import { magPath, ml } from "@/lib/site/magazine-i18n";
import { SITE, breadcrumbLd, finishersLd, magArticleLd, orgLd } from "@/lib/site/jsonld";

const dateStr = (d: string, lang: Lang, long = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" });
const num = (v: number, lang: Lang) => v.toLocaleString(LOCALE[lang]);
const dist = (e: Edition) => (e.cat === "full" ? "IRONMAN" : "70.3");

function Winner({ r, label, lang }: { r: RankRow | undefined; label: string; lang: Lang }) {
  if (!r?.name) return null;
  return (
    <p className="ld-mag-win"><span className="lab">{label}</span>
      <b>{flag(r.country)} {r.slug ? <Link href={athletePath(lang, r.slug)}>{r.name}</Link> : r.name}</b><span className="num">{hms(r.finish)}</span></p>
  );
}

function Tiles({ r, lang }: { r: Recap; lang: Lang }) {
  const x = MAG[magLang(lang)];
  return (
    <div className="ld-mag-tiles">
      <div><b className="num">{num(r.e.fin, lang)}</b><span>{x.finishers}</span></div>
      {r.median ? <div><b className="num">{hms(r.median)}</b><span>{x.median}</span></div> : null}
      {r.diff != null && Math.abs(r.diff) >= 1 ? <div><b className="num">{r.diff > 0 ? "+" : "−"}{Math.abs(r.diff).toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 })}%</b><span>{x.vsAvg}: {r.diff > 0 ? x.slower : x.faster}</span></div> : null}
      {r.dnfPct != null ? <div><b className="num">{r.dnfPct}%</b><span>{x.dnf}</span></div> : null}
    </div>
  );
}

export async function MagazineFront({ lang, t }: { lang: Lang; t: T }) {
  const l = magLang(lang), x = MAG[l];
  const eds = recentEditions();
  const recaps = await Promise.all(eds.map((e, i) => getRecap(e, i === 0 ? 3 : 1, i === 0)));
  // lo strillo: tra le gare dell'ultimo weekend, quella con più arrivati
  const lastDay = eds[0]?.date;
  const weekend = recaps.filter((r) => lastDay && Date.parse(lastDay) - Date.parse(r.e.date) <= 2 * 86400000);
  const lead = weekend.slice().sort((p, q) => q.e.fin - p.e.fin)[0] ?? null;
  const rest = recaps.filter((r) => r !== lead);
  const today = new Date().toISOString().slice(0, 10);
  const posts = await listPosts(lang);
  const upcoming = posts.filter((p) => p.kind === "preview" && (p.data.race_date ?? "") >= today).sort((p, q) => (p.data.race_date ?? "").localeCompare(q.data.race_date ?? ""));
  const older = posts.filter((p) => !upcoming.includes(p));
  const alt = Object.fromEntries(LANGS.map((k) => [k, magPath(k)]));
  const ld = [orgLd(), breadcrumbLd([{ name: "24/7 Coach", url: `/${lang}` }, { name: ml(lang, "title"), url: magPath(lang) }]),
    { "@context": "https://schema.org", "@type": "ItemList", "@id": `${SITE}${magPath(lang)}#recaps`, name: x.weekend, numberOfItems: recaps.length,
      itemListElement: recaps.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: recapHeadline(r, l), url: `${SITE}${recapPath(lang === "it" ? "it" : "en", r.e.id)}` })) }];
  return (
    <div className="ld">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <SiteNav lang={lang} t={t} active="magazine" altPaths={alt} />
      <main>
        <div className="ld-rhead ld-mag-mast"><div className="ld-wrap">
          <p className="mono">24/7 COACH · {dateStr(today, lang, true)}</p>
          <h1 style={{ marginTop: 8 }}>{ml(lang, "title")}</h1>
          <p className="ld-lead">{x.lead}</p>
        </div></div>

        {lead ? (
          <section className="ld-sec ld-mag-lead"><div className="ld-wrap">
            <div className="ld-mag-leadgrid">
              <div>
                <p className="mono"><span className="ld-mag-tag">{isFresh(lead.e.date) ? x.justRaced : x.latest}</span> {dist(lead.e)} · {dateStr(lead.e.date, lang, true)} · {ago(lead.e.date, l)}</p>
                <h2 className="ld-mag-h"><Link href={recapPath(lang, lead.e.id)}>{recapHeadline(lead, l)}</Link></h2>
                <p className="ld-lead">{recapDek(lead, l, LOCALE[lang])}</p>
                <Tiles r={lead} lang={lang} />
                <div className="ld-cta">
                  <Link className="btn btn-primary btn-lg" href={recapPath(lang, lead.e.id)}>{x.readRecap}</Link>
                  <Link className="btn btn-ghost btn-lg" href={editionPath(lang, lead.e.id)}>{x.fullResults}</Link>
                </div>
              </div>
              <div className="ld-mag-side">
                {lead.ig.length ? <IgEmbed urls={lead.ig.slice(0, 1)} /> : (
                  <div className="ld-mag-pod">
                    <p className="lab">{x.podium} · {x.men}</p>
                    <ol>{lead.men.map((r, i) => <li key={i}><span>{flag(r.country)} {r.slug ? <Link href={athletePath(lang, r.slug)}>{r.name}</Link> : r.name ?? "–"}</span><b className="num">{hms(r.finish)}</b></li>)}</ol>
                    <p className="lab" style={{ marginTop: 18 }}>{x.podium} · {x.women}</p>
                    <ol>{lead.women.map((r, i) => <li key={i}><span>{flag(r.country)} {r.slug ? <Link href={athletePath(lang, r.slug)}>{r.name}</Link> : r.name ?? "–"}</span><b className="num">{hms(r.finish)}</b></li>)}</ol>
                  </div>
                )}
              </div>
            </div>
          </div></section>
        ) : null}

        {rest.length ? (
          <section className="ld-sec"><div className="ld-wrap">
            <div className="ld-sechead"><h2>{x.weekend}</h2><Link className="btn btn-ghost" href={athletesPath(lang)}>{x.fullResults}</Link></div>
            <div className="ld-mag-grid">
              {rest.map((r) => (
                <Link key={r.e.id} href={recapPath(lang, r.e.id)} className="ld-card ld-mag-card">
                  <span className="mono">{dist(r.e)} · {dateStr(r.e.date, lang)} · {ago(r.e.date, l)}</span>
                  <h3>{editionLabel(r.e)}</h3>
                  {r.men[0]?.name ? <p><span className="lab">{x.men}</span> {flag(r.men[0].country)} {r.men[0].name} <b className="num">{hms(r.men[0].finish)}</b></p> : null}
                  {r.women[0]?.name ? <p><span className="lab">{x.women}</span> {flag(r.women[0].country)} {r.women[0].name} <b className="num">{hms(r.women[0].finish)}</b></p> : null}
                  <span className="ld-mag-foot">{num(r.e.fin, lang)} {x.finishers.toLowerCase()}{r.median ? ` · ${x.median.toLowerCase()} ${hms(r.median)}` : ""}</span>
                </Link>
              ))}
            </div>
          </div></section>
        ) : null}

        {upcoming.length ? (
          <section className="ld-sec ld-band"><div className="ld-wrap">
            <div className="ld-sechead"><h2>{x.upcoming}</h2><Link className="btn btn-ghost" href={racesPath(lang)}>{t("cal.all")}</Link></div>
            <div className="ld-arts">
              {upcoming.slice(0, 6).map((p) => { const n = Math.round((Date.parse(p.data.race_date as string) - Date.parse(today)) / 86400000); return (
                <Link key={p.id} href={magPath(lang, p.slug)} className="ld-card ld-art">
                  <span className="mono">{ml(lang, "preview")} · {dateStr(p.data.race_date as string, lang)} · {n <= 0 ? x.todayW : magFill(x.inDays, { n })}</span>
                  <h3>{p.title}</h3>{p.dek ? <p>{p.dek}</p> : null}
                </Link>
              ); })}
            </div>
          </div></section>
        ) : null}

        <section className="ld-sec"><div className="ld-wrap">
          <h2>{x.stories}</h2>
          <div className="ld-grid ld-g2" style={{ marginTop: 16 }}>
            <Link className="ld-card ld-clink" href={equivPath(lang)}><b>{x.storyConvT} →</b><span>{x.storyConvP}</span></Link>
            <Link className="ld-card ld-clink" href={rankPath(lang)}><b>{x.storyRankT} →</b><span>{x.storyRankP}</span></Link>
          </div>
        </div></section>

        {older.length || upcoming.length > 6 ? (
          <section className="ld-sec"><div className="ld-wrap">
            <h2>{x.archive}</h2>
            <ul className="ld-mag-list">
              {[...upcoming.slice(6), ...older].map((p) => <li key={p.id}><Link href={magPath(lang, p.slug)}>{p.title}</Link><span className="mono">{p.data.race_date ? dateStr(p.data.race_date, lang) : ""}</span></li>)}
            </ul>
          </div></section>
        ) : null}
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}

function Podium({ rows, title, lang }: { rows: RankRow[]; title: string; lang: Lang }) {
  const l = magLang(lang);
  return (
    <div>
      <h3>{title}</h3>
      {rows.length ? (
        <div className="ld-scroll"><table className="ld-mag-ptable">
          <thead><tr><th>#</th><th /><th>{l === "it" ? "Nuoto" : "Swim"}</th><th>{l === "it" ? "Bici" : "Bike"}</th><th>{l === "it" ? "Corsa" : "Run"}</th><th>{l === "it" ? "Finale" : "Finish"}</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}><td className="num">{i + 1}</td><td>{flag(r.country)} {r.slug ? <Link href={athletePath(lang, r.slug)}>{r.name}</Link> : r.name ?? "–"}</td>
              <td className="num">{hms(r.swim)}</td><td className="num">{hms(r.bike)}</td><td className="num">{hms(r.run)}</td><td className="num"><b>{hms(r.finish)}</b></td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="note">{MAG[l].noNames}</p>}
    </div>
  );
}

export async function RecapPage({ lang, t, e }: { lang: Lang; t: T; e: Edition }) {
  const l = magLang(lang), x = MAG[l];
  const r = await getRecap(e, 5, true);
  const title = recapHeadline(r, l), dek = recapDek(r, l, LOCALE[lang]);
  const here = recapPath(lang, e.id), url = `${SITE}${here}`;
  const race = editionLabel(e), resultsHref = editionPath(lang, e.id), raceHref = e.slug ? `${racesPath(lang)}/${e.slug}` : null;
  // il vincitore si dichiara solo se il primo arrivato ha ancora il nome (chi ha chiesto la rimozione resta anonimo)
  const m = r.men[0]?.name ? r.men[0] : null, w = r.women[0]?.name ? r.women[0] : null, first = m ?? w;
  const named = (a: RankRow) => (a.slug ? <Link href={athletePath(lang, a.slug)}>{a.name}</Link> : a.name);
  const pct = (v: number) => Math.abs(v).toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 });
  const dnfTxt = e.st && r.dnfPct != null ? magFill(x.aDnf, { st: num(e.st, lang), p: r.dnfPct }) : "";
  const diffTxt = r.diff == null || Math.abs(r.diff) < 1 ? "" : magFill(r.diff > 0 ? x.dekDiffSlow : x.dekDiffFast, { p: pct(r.diff) });
  const top = [...r.men.slice(0, 3), ...r.women.slice(0, 3)].filter((a) => a.name && a.slug).map((a, i) => ({ name: a.name as string, url: athletePath(lang, a.slug as string), position: i + 1 }));
  const ld = [
    orgLd(),
    breadcrumbLd([{ name: "24/7 Coach", url: `/${lang}` }, { name: ml(lang, "title"), url: magPath(lang) }, { name: race, url: here }]),
    // senza datePublished: il racconto si compone dai risultati ufficiali e non ha un momento di pubblicazione registrato (la data della gara è nell'evento)
    magArticleLd({ url: here, headline: title, description: dek, lang, about: `${url}#event`, section: x.recap, type: "Article" }),
    { "@context": "https://schema.org", "@type": "SportsEvent", "@id": `${url}#event`, name: race, sport: "Triathlon", startDate: e.date, endDate: e.date, eventStatus: "https://schema.org/EventScheduled", url: `${SITE}${resultsHref}` },
    finishersLd(here, `${race}: ${x.podium}`, top, `${url}#event`),
  ].filter(Boolean);
  const alt = Object.fromEntries(LANGS.map((k) => [k, recapPath(k, e.id)]));
  return (
    <div className="ld">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <SiteNav lang={lang} t={t} active="magazine" altPaths={alt} />
      <main>
        <div className="ld-rhead"><div className="ld-wrap">
          <div className="ld-crumbs mono"><Link href={magPath(lang)}>{ml(lang, "title")}</Link><span>›</span><span>{x.recap}</span></div>
          <p className="mono">{dist(e)} · {dateStr(e.date, lang, true)}</p>
          <h1 style={{ marginTop: 8, fontSize: "clamp(2rem,5vw,3.6rem)" }}>{title}</h1>
          <p className="ld-lead">{dek}</p>
          <Tiles r={r} lang={lang} />
        </div></div>

        <section className="ld-sec"><div className="ld-wrap">
          <h2>{x.podium}</h2>
          <div className="ld-mag-pgrid">
            <Podium rows={r.men} title={x.men} lang={lang} />
            <Podium rows={r.women} title={x.women} lang={lang} />
          </div>
          <div className="ld-cta">
            <Link className="btn btn-primary" href={resultsHref}>{x.fullResults}</Link>
            {raceHref ? <Link className="btn btn-ghost" href={raceHref}>{x.racePage}</Link> : null}
          </div>
        </div></section>

        <section className="ld-sec"><div className="ld-wrap">
          {first ? (
            <>
              <h2>{magFill(x.qWho, { race })}</h2>
              <p className="ld-lead">
                {named(first)}{m && w ? <>{magFill(x.aWho2, { tm: hms(m.finish) })}{named(w)}{magFill(x.aWho2b, { tw: hms(w.finish) })}</> : magFill(x.aWho1, { tm: hms(first.finish) })}{" "}
                {magFill(x.aFin, { fin: num(e.fin, lang), dnf: dnfTxt })}{r.median ? magFill(x.aMed, { med: hms(r.median), diff: diffTxt }) : null}
              </p>
            </>
          ) : null}
          <h2 style={first ? { marginTop: 34 } : undefined}>{magFill(x.qMore, { race })}</h2>
          <p className="ld-lead">
            {x.aMore1}<Link href={resultsHref}>{magFill(x.aMoreRes, { race })}</Link>
            {raceHref ? <>{x.aMore2}<Link href={raceHref}>{magFill(x.aMoreRace, { name: e.name })}</Link></> : null}{x.aMore3}
          </p>
        </div></section>

        <section className="ld-sec"><div className="ld-wrap">
          <h2>{x.day}</h2>
          <div className="ld-scroll" style={{ marginTop: 14 }}><table>
            <thead><tr><th>{x.year}</th><th>{x.starters}</th><th>{x.finishers}</th><th>{x.median}</th></tr></thead>
            <tbody>
              <tr><td><b>{e.y}</b></td><td className="num">{e.st ? num(e.st, lang) : "–"}</td><td className="num"><b>{num(e.fin, lang)}</b></td><td className="num"><b>{r.median ? hms(r.median) : "–"}</b></td></tr>
              {r.prev.map((p) => <tr key={p.y}><td>{p.y}</td><td className="num">{p.st ? num(p.st, lang) : "–"}</td><td className="num">{num(p.fin, lang)}</td><td className="num">{p.median ? hms(p.median) : "–"}</td></tr>)}
            </tbody>
          </table></div>
          {r.prev.length ? <p className="note">{x.prev}</p> : null}
          <p style={{ marginTop: 14 }}><Link href={e.slug ? `${equivPath(lang)}?from=${e.slug}` : equivPath(lang)}>{x.convert} →</Link></p>
        </div></section>

        {r.ig.length ? (
          <section className="ld-sec"><div className="ld-wrap">
            <h2>{x.social}</h2>
            <IgEmbed urls={r.ig} />
            <p className="note">{x.socialNote}</p>
          </div></section>
        ) : null}

        <section className="ld-sec"><div className="ld-wrap"><Link className="btn btn-ghost" href={magPath(lang)}>{ml(lang, "back")}</Link></div></section>
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}
