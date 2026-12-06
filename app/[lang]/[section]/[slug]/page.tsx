import type { Metadata } from "next";
import { DATA_FACET_I18N, FACET_I18N, FACET_UI, dataFacetPath, dataFacetsFor, facetPath, facetsFor } from "@/lib/site/facets";
import { brandTitle, countryIso, countryName, keyFactsFaq, raceKeyFacts, raceMetaDesc, raceMetaTitle, raceName, raceOgImage, racePlace, social } from "@/lib/site/raceSeo";
import { SITE, breadcrumbLd, faqLd, orgLd, raceEventLd, offersLd } from "@/lib/site/jsonld";
import { availableLangs, seoFor } from "@/lib/site/seoLangs";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { fmtDate, getRaceBundleBySeg, getRaceFacts, hasRichContent, listRaces, racePath, raceSeg, weeksUntil } from "@/lib/site/races";
import { isLang, LANGS, LOCALE, RACES_SEG, racesPath, type Lang } from "@/lib/i18n/config";
import { getDict, tr, type DictKey } from "@/lib/i18n";
import { isAlpha, SiteFooter, SiteNav } from "@/components/site/SiteShell";
import { BikeProfile } from "@/components/site/BikeProfile";
import { RaceRelated, ServiceBridge } from "@/components/site/RaceLinks";
import { RaceDifficulty } from "@/components/site/RaceHistory";
import { raceStatsFor } from "@/lib/site/raceStats";
import RaceToc, { type TocItem } from "@/components/site/RaceToc";
import KonaTable from "@/components/site/KonaTable";
import { KONA } from "@/lib/site/kona";
import GearSection from "@/components/site/GearSection";
import RaceTools from "@/components/site/RaceTools";
import { kitRace } from "@/lib/site/racekit";
import { ArticlesList, MediaFull, MediaHighlights, PlacesSections, RaceFaq, RaceKeyFacts, pickMedia, SourcesList } from "@/components/site/RaceContent";

export const revalidate = 3600;
type Props = { params: Promise<{ lang: string; section: string; slug: string }> };

// Le schede si preparano tutte alla pubblicazione (159 gare × 12 lingue): è un carico pesante sul
// database, quindi mai più pubblicazioni ravvicinate (il 26/11/2026 sei di fila lo hanno bloccato).
// Prepararle alla prima visita oggi non funziona: la pagina usa un'API dinamica e va in errore
// (DYNAMIC_SERVER_USAGE). Da sistemare prima di riprovarci.
export async function generateStaticParams() {
  if (!isAiCoachMode()) return [];
  const races = await listRaces();
  return LANGS.flatMap((lang) => races.map((r) => ({ lang, section: RACES_SEG[lang], slug: raceSeg(r) })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, section, slug } = await params;
  if (!isLang(lang) || section !== RACES_SEG[lang]) return {};
  const b = await getRaceBundleBySeg(slug, lang);
  if (!b) return {};
  const r = b.race;
  const [dict, facts, avail] = await Promise.all([getDict(lang), getRaceFacts(r.id), availableLangs("event_race_translations", r.id)]);
  const t = tr(dict);
  const dfs = dataFacetsFor(facts as Record<string, unknown> | null, b.reviews.length, { slotTable: !!KONA[r.slug] });
  const title = raceMetaTitle(r, lang, t, dfs, facts?.geo_label);
  const description = raceMetaDesc(r, lang, t, facts?.geo_label);
  return {
    title: brandTitle(title),
    description,
    ...seoFor(lang, avail, (l) => racePath(r, l)),
    ...social({ title, description, url: racePath(r, lang), lang, type: "article", image: raceOgImage(r, lang) }),
  };
}

const LEGS = ["swim", "bike", "run"] as const;
const SCORE: Record<string, DictKey> = { swim: "score.swim", bike: "score.bike", run: "score.run", org: "score.org", logistics: "score.logistics" };

export default async function RacePage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l, section, slug } = await params;
  if (!isLang(l)) notFound();
  const lang: Lang = l;
  const b = await getRaceBundleBySeg(slug, lang);
  if (!b) notFound();
  const { race: r, segments, reviews, sources, articles, media, places } = b;
  if (section !== RACES_SEG[lang] || slug !== raceSeg(r)) permanentRedirect(racePath(r, lang));
  const dict = await getDict(lang);
  const t = tr(dict);
  const loc = LOCALE[lang];
  const rich = hasRichContent(r);
  const weeks = weeksUntil(r.race_date);
  const year = r.race_date?.slice(0, 4) ?? "";
  const title = raceName(r);
  const fmtKm = (n: number | null) => (n == null ? "" : n.toLocaleString(loc, { maximumFractionDigits: 1 }));
  const bikeSegs = segments.filter((s) => s.leg === "bike");
  const alt = Object.fromEntries(LANGS.map((x) => [x, racePath(r, x)]));
  const facets = facetsFor(b);
  const facts = await getRaceFacts(r.id);
  const dfs = dataFacetsFor(facts as Record<string, unknown> | null, b.reviews.length, { slotTable: !!KONA[r.slug] });
  const place = racePlace(r, lang, facts?.geo_label);
  const keyFacts = raceKeyFacts(r, lang, t, facts, dfs);
  const faq = r.faq ?? [];
  const guides = [
    ...facets.map((f) => ({ name: FACET_I18N[lang][f].label, url: facetPath(racePath(r, lang), lang, f) })),
    ...dfs.map((f) => ({ name: DATA_FACET_I18N[lang][f].label, url: dataFacetPath(racePath(r, lang), lang, f) })),
  ];
  const jsonLd = [
    orgLd(),
    raceEventLd(r, lang, { offers: offersLd(facts?.official, `${SITE}${racePath(r, lang)}`, facts?.official_at), geo: facts?.lat != null ? { lat: facts.lat, lon: facts.lon! } : null, locality: place.locality, countryCode: countryIso(r.country), countryName: countryName(r.country, lang), waterLabel: r.water_type ? t(`water.${r.water_type}` as DictKey) : null }),
    // domande e risposte mostrate in pagina: fatti chiave + domande frequenti
    faqLd([...keyFactsFaq(keyFacts), ...faq]),
    breadcrumbLd([{ name: "24/7 Coach", url: `/${lang}` }, { name: t("nav.races"), url: racesPath(lang) }, { name: `${title} ${year}`.trim(), url: racePath(r, lang) }]),
    guides.length ? { "@context": "https://schema.org", "@type": "ItemList", "@id": `${SITE}${racePath(r, lang)}#guides`, name: `${title} – guides`, itemListElement: guides.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${SITE}${g.url}` })) } : null,
  ].filter(Boolean);

  const pm = pickMedia(media);
  const hasPlace = (kinds: string[]) => places.some((p) => kinds.includes(p.kind));
  const toc: TocItem[] = ([
    keyFacts.length ? { id: "in-sintesi", label: FACET_UI[lang].facts } : null,
    rich ? { id: "percorso", label: t("toc.course") } : null,
    media.length ? { id: "racconti", label: t("toc.best"), n: pm.hlVideos.length + pm.hlPhotos.length } : null,
    KONA[r.slug] ? { id: "kona", label: t("toc.kona") } : null,
    { id: "recensioni", label: t("toc.reviews") },
    hasPlace(["arrival", "hotel", "spectator"]) ? { id: "viaggio", label: t("toc.travel") } : null,
    hasPlace(["training", "segment"]) ? { id: "allenarsi", label: t("toc.train") } : null,
    r.tips?.length || r.logistics?.length ? { id: "consigli", label: t("toc.tips") } : null,
    faq.length ? { id: "faq", label: t("rev.faq"), n: faq.length } : null,
    articles.length ? { id: "articoli", label: t("toc.articles"), n: articles.length } : null,
    { id: "attrezzatura", label: t("toc.gear") },
    { id: "kit", label: t("toc.kit") },
    pm.restVideos.length + pm.restPhotos.length + pm.voices.length ? { id: "galleria", label: t("toc.gallery"), n: pm.restVideos.length + pm.restPhotos.length } : null,
    sources.length ? { id: "fonti", label: t("toc.sources") } : null,
  ] as (TocItem | null)[]).filter((x): x is TocItem => x !== null);

  return (
    <div className="ld">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteNav lang={lang} t={t} active="gare" altPaths={alt} />
      <main>
        <div className="ld-rhead">
          <div className="ld-wrap">
            <div className="ld-crumbs mono"><Link href={racesPath(lang)}>{t("nav.races")}</Link><span>›</span><span>{place.country}</span><span>›</span><span>{title}</span></div>
            <p className="mono">{r.distance === "full" ? t("race.full") : t("race.half")} · {fmtDate(r.race_date, { day: "numeric", month: "long", year: "numeric" }, loc)}{r.date_confirmed ? "" : ` ${t("race.tbc")}`} · {place.label}</p>
            <h1 style={{ marginTop: 8 }}>{title} <em>{year}</em></h1>
            <p className="ld-lead" style={{ maxWidth: "62ch" }}>{r.intro ?? r.tagline}</p>
            {r.kpis?.length ? (
              <div className="ld-kpis">{r.kpis.map((k) => <div className="ld-kpi" key={k.v + k.l}><b className="num">{k.v}</b><span>{k.l}</span></div>)}</div>
            ) : (
              <div className="ld-kpis">
                <div className="ld-kpi"><b className="num">{fmtKm(r.swim_km)} km</b><span>{t("leg.swim")} · {r.water_type ? t(`water.${r.water_type}` as DictKey) : "—"}</span></div>
                <div className="ld-kpi"><b className="num">{fmtKm(r.bike_km)} km</b><span>{t("leg.bike")} · {r.bike_dplus_m == null ? "—" : r.bike_dplus_m.toLocaleString(loc)} m D+</span></div>
                <div className="ld-kpi"><b className="num">{fmtKm(r.run_km)} km</b><span>{t("leg.run")} · {r.run_flat == null ? "—" : r.run_flat ? t("card.flatRun") : t("card.hillyRun")}</span></div>
                {weeks !== null ? <div className="ld-kpi"><b className="num">{weeks}</b><span>{t("race.weeks")}</span></div> : null}
              </div>
            )}
            {guides.length ? (
              <nav className="ld-cta" aria-label="guides" style={{ flexWrap: "wrap", marginTop: 14 }}>
                {guides.map((g) => <Link key={g.url} className="btn btn-ghost btn-sm" href={g.url}>{g.name}</Link>)}
              </nav>
            ) : null}
            <div className="ld-cta">
              <a className="btn btn-primary btn-lg" href={`/registrati?race=${encodeURIComponent(r.slug)}&lang=${lang}`}>{t("race.ctaPlan", { name: r.name })}</a>
              <a className="btn btn-ghost btn-lg" href="#recensioni">{t("race.ctaReviews")}</a>
            </div>
          </div>
        </div>

        <RaceToc title={t("toc.h")} items={toc} />

        <RaceKeyFacts id="in-sintesi" title={`${title} ${year}: ${FACET_UI[lang].facts}`.replace(/\s+/g, " ")} facts={keyFacts} />

        {rich ? (
          <section id="percorso" className="ld-sec">
            <div className="ld-wrap">
              <div className="ld-sechead">
                <div><p className="mono">{t("race.courseKicker")}</p><h2>{t("race.courseH2a")} <em>{t("race.courseH2b")}</em></h2></div>
                <p>{r.course_version ? `${t("race.courseVersion", { v: r.course_version })} ` : ""}{t("race.courseNote")}</p>
              </div>
              <div className="ld-legs">
                {LEGS.map((leg) => {
                  const bullets = r.legs?.[leg]?.bullets ?? [];
                  const meta = leg === "swim" ? `${fmtKm(r.swim_km)} km` : leg === "bike" ? `${fmtKm(r.bike_km)} km · ${r.bike_dplus_m == null ? "—" : r.bike_dplus_m.toLocaleString(loc)} m D+` : `${fmtKm(r.run_km)} km`;
                  return (
                    <div className={`ld-leg ${leg[0]}`} key={leg}>
                      <h3><span>{t(`leg.${leg}` as DictKey)}</span><span className="mono">{meta}</span></h3>
                      {leg === "bike" && r.profile ? <BikeProfile profile={r.profile} bikeKm={r.bike_km ?? 180} /> : null}
                      <ul>{bullets.map((x) => <li key={x}>{x}</li>)}</ul>
                    </div>
                  );
                })}
              </div>
              {bikeSegs.length ? (
                <div className="ld-card" style={{ marginTop: 20 }}>
                  <p className="lab">{t("race.segments")}</p>
                  <div className="ld-segs" style={{ marginTop: 12 }}>
                    {bikeSegs.map((s) => (
                      <div className={`ld-segrow ${s.kind ?? ""}`} key={s.id}>
                        <span className="km">km {s.km_from}-{s.km_to}</span>
                        <span className="t">{s.title}{s.note ? <small>{s.note}</small> : null}</span>
                        <span className="g">{s.grade_pct != null && s.grade_pct !== 0 ? `${s.grade_pct > 0 ? "+" : ""}${s.grade_pct} %` : t("race.flat")}{s.dplus_m ? ` · ${s.dplus_m} m D+` : ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="ld-grid ld-g2" style={{ marginTop: 20 }}>
                {r.splits?.length ? (
                  <div className="ld-card">
                    <p className="lab">{t("race.athlete")}</p>
                    <div className="ld-tw" style={{ marginTop: 10 }}>
                      <table>
                        <thead><tr><th>{t("race.goal")}</th><th>{t("leg.swim")}</th><th>{t("leg.bike")}</th><th>{t("leg.run")}</th><th>{t("race.total")}</th></tr></thead>
                        <tbody>{r.splits.map((s) => <tr key={s.goal}><td>{s.goal}</td><td className="n">{s.swim}</td><td className="n">{s.bike}</td><td className="n">{s.run}</td><td className="n"><b>{s.total}</b></td></tr>)}</tbody>
                      </table>
                    </div>
                    <p className="note">{t("race.splitsNote")}</p>
                  </div>
                ) : null}
                {r.demands?.length ? (
                  <div className="ld-card">
                    <p className="lab">{t("race.demands")}</p>
                    <div className="ld-gap">{r.demands.map((d) => <div key={d.t}><span>{d.t}</span><b>{d.b}</b></div>)}</div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : (
          <section className="ld-sec">
            <div className="ld-wrap">
              <div className="ld-empty">
                <b>{t("race.prepB")}</b>
                {t("race.prepText", { name: r.name, swim: fmtKm(r.swim_km), water: t(r.water_type ? (`water.${r.water_type}` as DictKey) : "water.none"), bike: fmtKm(r.bike_km), dplus: r.bike_dplus_m == null ? "—" : r.bike_dplus_m.toLocaleString(loc), run: r.run_flat == null ? "—" : r.run_flat ? t("card.flatRun") : t("card.hillyRun") })}
              </div>
            </div>
          </section>
        )}

        {raceStatsFor(r.slug)?.diff.finish != null ? (
          <section className="ld-sec" id="velocita">
            <div className="ld-wrap">
              <h2>{t("rs.diffH")}</h2>
              <RaceDifficulty slug={r.slug} lang={lang} t={t} />
            </div>
          </section>
        ) : null}
        <ServiceBridge race={r} lang={lang} t={t} kind="race" facts={facts} />

        <MediaHighlights race={r} media={media} t={t} raceName={title} />

        {KONA[r.slug] ? <KonaTable data={KONA[r.slug]} t={dict} /> : null}

        <section id="recensioni" className="ld-sec">
          <div className="ld-wrap">
            <div className="ld-sechead">
              <div><p className="mono">{t("rev.kicker")}</p><h2>{t("rev.h2a")} <em>{t("rev.h2b")}</em></h2></div>
              <p>{t("rev.intro")}</p>
            </div>
            <div className="ld-rev">
              {reviews.map((rv) => (
                <div className="ld-card ld-rv" key={rv.id}>
                  <div className="who"><b>{rv.title ?? (rv.source === "verified" ? t("rev.verified") : t("rev.review"))}</b><span className="src">{rv.source === "synthesis" ? rv.sources_note : rv.edition_year ? t("rev.edition", { y: rv.edition_year }) : ""}</span></div>
                  {rv.scores ? <div className="ld-score">{Object.entries(rv.scores).slice(0, 4).map(([k, v]) => <div key={k}><span>{SCORE[k] ? t(SCORE[k]) : k}</span><b>{String(v).replace(".", lang === "en" ? "." : ",")}</b></div>)}</div> : null}
                  {rv.body ? <p>{rv.body}</p> : null}
                  {rv.times ? <p className="src">{t("rev.times")}: {Object.entries(rv.times).map(([k, v]) => `${k} ${v}`).join(" · ")}{rv.wetsuit != null ? ` · ${t("rev.wetsuit")} ${rv.wetsuit ? t("rev.yes") : t("rev.no")}` : ""}{rv.gear ? ` · ${rv.gear}` : ""}</p> : null}
                </div>
              ))}
              <div className="ld-card ld-rv">
                <div className="who"><b>{t("rev.yours")}</b><span className="src">{t("rev.afterRace")}</span></div>
                <p>{t("rev.yoursText")}</p>
                <p className="src">{t("rev.yoursNote")}</p>
              </div>
            </div>
          </div>
        </section>

        <PlacesSections places={places} t={t} />

        {r.tips?.length || r.logistics?.length ? (
          <section id="consigli" className="ld-sec">
            <div className="ld-wrap">
              <div className="ld-sechead"><div><p className="mono">{t("tips.kicker")}</p><h2>{t("tips.h2a")} <em>{t("tips.h2b")}</em></h2></div></div>
              {r.tips?.length ? <div className="ld-tips">{r.tips.map((x) => <div className="ld-tip" key={x.t}><span className="lab">{x.t}</span><p>{x.p}</p></div>)}</div> : null}
              {r.logistics?.length ? <div className="ld-grid ld-g3" style={{ marginTop: 22 }}>{r.logistics.map((x) => <div className="ld-card" key={x.t}><p className="lab">{x.t}</p><p style={{ color: "var(--text-2)", marginTop: 8 }}>{x.p}</p></div>)}</div> : null}
            </div>
          </section>
        ) : null}

        <RaceFaq id="faq" title={`${title}: ${t("rev.faq")}`} note={t("rev.faqNote")} faq={faq} />

        <ArticlesList race={r} articles={articles} lang={lang} t={t} />

        <GearSection race={r} t={dict} />

        <section id="kit" className="ld-sec"><div className="ld-wrap">
          <div className="ld-sechead"><div><p className="mono">{t("kit.kicker")}</p><h2>{t("kit.h1a")} <em>{t("kit.h1b")}</em></h2><p style={{ color: "var(--text-2)", marginTop: 8, maxWidth: "62ch" }}>{t("kit.lead")}</p></div></div>
          <RaceTools race={kitRace(r)} t={dict} />
        </div></section>

        <MediaFull media={media} t={t} raceName={title} />

        <SourcesList race={r} sources={sources} t={t} />
        <section className="ld-sec"><div className="ld-wrap ld-calcteaser">
          <div><h2>{t("calc.calcH")}</h2><p>{t("calc.calcT")}</p></div>
          <Link className="btn btn-ghost btn-lg" href={`/${lang}/calc?race=${r.slug}`}>{t("calc.openCalc")}</Link>
        </div></section>
        <RaceRelated race={r} lang={lang} t={t} />
        <ServiceBridge race={r} lang={lang} t={t} kind="race" facts={facts} compact />
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}
