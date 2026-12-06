// Cornice del sito pubblico 24/7 Coach: nav con lingua e disclaimer, footer.
import Link from "next/link";
import "@/app/site.css";
import { LANGS, LANG_NAME, racesPath, sitePath, type Lang } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n";
import { magPath, ml } from "@/lib/site/magazine-i18n";
import LangSwitch from "./LangSwitch";
import AppLink from "./AppLink";
import GeoLangHint from "./GeoLangHint";
import { COACH_PAGES, FOOT, PAGE_NAME, coachLang, coachPath } from "@/lib/site/coach";
import { ATH, athLang, athletesPath } from "@/lib/site/athletes";
import SiteSearch, { type SearchTxt } from "./SiteSearch";
import "@/app/hubs.css";
import { HUB_LINK, hubLang, hubsPath } from "@/lib/site/hubGeo";
import { footerHubs } from "@/lib/site/hubs";
import { CAR, rankPath } from "@/lib/site/career";
import { editionLabel } from "@/lib/site/athletes";
import { magLang, recapPath, recentEditions } from "@/lib/site/magazineDesk";

export const ALPHA_UNTIL = "2026-12-31";
export function isAlpha(): boolean {
  return new Date() <= new Date(ALPHA_UNTIL + "T23:59:59+01:00");
}

/** Testi della ricerca unica (inglese e italiano; le altre lingue usano l'inglese). */
export function searchTxt(lang: Lang): SearchTxt {
  const x = ATH[athLang(lang)];
  return { open: x.sOpen, ph: x.sPh, races: x.sRaces, athletes: x.sAthletes, none: x.sNone, race1: x.race1, raceN: x.raceN, allAth: x.sAllAth };
}

export function SiteNav({ lang, t, active, altPaths }: { lang: Lang; t: T; active?: "gare" | "advisor" | "calc" | "magazine" | "coach" | "how"; altPaths?: Partial<Record<Lang, string>> }) {
  const alpha = isAlpha();
  // La pagina equivalente in un'altra lingua esiste solo se l'indirizzo passato è davvero in quella
  // lingua (le sezioni solo inglese/italiano passano /en/… anche per le altre): altrimenti il
  // selettore porta alla home di quella lingua e il suggerimento "disponibile in…" non compare.
  const same = (l: Lang) => { const p = altPaths?.[l]; return p && (p === `/${l}` || p.startsWith(`/${l}/`)) ? p : null; };
  const hrefs = Object.fromEntries(LANGS.flatMap((l) => { const p = altPaths ? same(l) : sitePath(l); return p ? [[l, p]] : []; }));
  return (
    <>
    <GeoLangHint lang={lang} hrefs={hrefs} />
    <header className="ld-top">
      <div className="ld-wrap">
        <Link className="brand" href={sitePath(lang)}>
          <span className="dot">24</span>
          <span className="name">24/7 <em>Coach</em></span>
        </Link>
        <nav className="ld-tabs">
          <Link href={racesPath(lang)} className={active === "gare" ? "on" : ""}>{t("nav.races")}</Link>
          <Link href={coachPath(lang)} className={active === "coach" ? "on" : ""}>{t("nav.coach")}</Link>
          <Link href={coachPath(lang, "how")} className={active === "how" ? "on" : ""}>{t("nav.how")}</Link>
          <Link href={magPath(lang)} className={active === "magazine" ? "on" : ""}>{ml(lang, "title")}</Link>
          <SiteSearch lang={lang} txt={searchTxt(lang)} athletesHref={athletesPath(lang)} />
          <AppLink login={t("nav.login")} app={lang === "it" ? "La mia app" : "My app"} />
          <Link href="/registrati" className="btn btn-primary btn-sm">{alpha ? t("nav.startFree") : t("nav.start")}</Link>
          <LangSwitch lang={lang} langs={LANGS.map((l) => ({ code: l, name: LANG_NAME[l], href: same(l) ?? sitePath(l) }))} />
        </nav>
        <p className="ld-disc">
          {alpha ? <span className="ld-alpha">{t("alpha.label")}</span> : null}
          {t("disc.header")}
        </p>
      </div>
    </header>
    </>
  );
}

/** Blocco "sfoglia" del footer: link agli hub (paesi, mesi, distanze, classifiche) e agli ultimi risultati. */
async function FooterBrowse({ lang }: { lang: Lang }) {
  const l = hubLang(lang), x = HUB_LINK[l];
  const hubs = await footerHubs(l).catch(() => []);
  const recaps = recentEditions(75, 4);
  if (!hubs.length && !recaps.length) return null;
  const of = (k: string) => hubs.filter((h) => h.kind === k);
  const countries = of("country").sort((a, b) => b.n - a.n).slice(0, 10);
  const months = of("month");
  const ranks = of("rank").filter((h) => h.rank === "fastest" || h.rank === "flattest" || h.rank === "hardest");
  return (
    <div className="ld-wrap ld-fbrowse">
      <nav className="ld-browse" aria-label={x.browse} lang={l}>
        {countries.length ? <p><b>{x.byCountry}</b>{countries.map((h) => <Link key={h.href} href={h.href}>{h.label}</Link>)}<Link href={hubsPath(l)}>{x.all} →</Link></p> : null}
        {months.length ? <p><b>{x.byMonth}</b>{months.map((h) => <Link key={h.href} href={h.href} title={h.label}>{h.short}</Link>)}</p> : null}
        {of("distance").length || ranks.length ? <p><b>{x.lists}</b>{[...of("distance"), ...ranks].map((h) => <Link key={h.href} href={h.href}>{h.label}</Link>)}</p> : null}
        {recaps.length ? <p><b>{x.results}</b>{recaps.map((e) => <Link key={e.id} href={recapPath(magLang(lang), e.id)}>{editionLabel(e)}</Link>)}<Link href={rankPath(lang)}>{CAR[athLang(lang)].rkLink}</Link></p> : null}
      </nav>
    </div>
  );
}

export function SiteFooter({ t, lang = "en" }: { t: T; lang?: Lang }) {
  const l = coachLang(lang), f = FOOT[l];
  return (
    <footer className="ld-foot">
      <FooterBrowse lang={lang} />
      <div className="ld-wrap ld-fcols">
        <div>
          <b>{f.races}</b>
          <Link href={racesPath(lang)}>{f.all}</Link>
          <Link href={hubsPath(lang)}>{HUB_LINK[hubLang(lang)].all}</Link>
          <Link href={`${sitePath(lang)}#advisor`}>{f.find}</Link>
          <Link href={athletesPath(lang)}>{ATH[l].nav}</Link>
          <Link href={magPath(lang)}>{f.mag}</Link>
        </div>
        <div>
          <b>{f.coach}</b>
          {COACH_PAGES.map((k) => <Link key={k} href={coachPath(lang, k)}>{PAGE_NAME[l][k]}</Link>)}
        </div>
        <div>
          <b>{f.tools}</b>
          <Link href={`/${lang}/calc`}>{f.calc}</Link>
          <Link href={`/${lang}/calendar`}>{lang === "it" ? "Calendario e 247 Speed Index" : "Calendar and 247 Speed Index"}</Link>
          <Link href={`/${lang}/map`}>{lang === "it" ? "Mappa delle gare" : "Race map"}</Link>
        </div>
        <div>
          <b>{f.company}</b>
          <Link href="/diventa-coach">{f.forCoaches}</Link>
          <a href="https://www.instagram.com/247coachai/" target="_blank" rel="noopener">Instagram</a>
          <a href="https://www.linkedin.com/company/247coach/" target="_blank" rel="noopener">LinkedIn</a>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </div>
      <div className="ld-wrap">
        <span>{t("footer.tag")} · {new Date().getFullYear()}</span>
        <span>{t("disc.footer")}</span>
        <span>{f.legal} <a href="https://77os.it/it" target="_blank" rel="noopener">77OS</a> · 77OS S.R.L. · {l === "it" ? "P.IVA" : "VAT"} 11689230966</span>
      </div>
    </footer>
  );
}

export const DEVICE_CHIPS: { n: string; on?: boolean }[] = [
  { n: "Garmin", on: true }, { n: "Suunto", on: true }, { n: "COROS", on: true }, { n: "Polar", on: true }, { n: "Wahoo", on: true }, { n: "Zwift", on: true },
  { n: "Strava", on: true }, { n: "Intervals.icu", on: true },
];
