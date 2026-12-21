import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { trackAICrawlerRequest } from "@datafast/ai-crawl";
import { updateSession } from "@/lib/supabase/middleware";
import { DEFAULT_LANG, RACES_SEG, countryLang, isLang, pickLang, sitePath } from "@/lib/i18n/config";

// Separazione dei due prodotti che condividono il codice: le rotte di 24/7 Coach
// (cron AI, bot Telegram, MCP, calendario, area coach /pro, inviti) esistono SOLO
// nell'istanza 24/7 Coach. Nell'istanza di Irene rispondono 404: niente cron
// doppi, niente email agli atleti 247 col mittente di Irene.
const ONLY_247 = /^\/(api\/ai\/(evening|watch|digest|weekly|adaptive|sync|push|perf)(\/|$)|api\/telegram(\/|$)|api\/mcp(\/|$)|api\/cal(\/|$)|pro(\/|$)|invito(\/|$)|diventa-coach(\/|$))/;

function is247(): boolean {
  return process.env.APP_MODE === "ai_coach" || process.env.NEXT_PUBLIC_APP_MODE === "ai_coach";
}

// ---------------------------------------------------------------------------
// Indirizzi del sito pubblico 24/7 Coach. Un indirizzo che non esiste deve rispondere 404, non
// finire sull'elenco gare o sulla pagina di accesso: per Google un redirect da una pagina
// inesistente è un "soft 404" e spreca scansione.
//
// ATTENZIONE, due elenchi da tenere allineati con le cartelle:
//  - SITE_SECTIONS: le cartelle sotto app/[lang]/ (più i nomi tradotti della sezione gare).
//    Una nuova sezione /{lingua}/qualcosa va aggiunta qui, altrimenti risponde 404.
//  - ROOT_ROUTES: le cartelle sotto app/ e public/ raggiungibili dalla radice (senza punto nel
//    nome: i file come /robots.txt o /icona.png non passano da questo controllo).
// ---------------------------------------------------------------------------
// Gli ultimi cinque sono gli hub del catalogo (HUB_SEG in lib/site/hubGeo.ts).
const SITE_SECTIONS = new Set<string>(["athletes", "atleti", "calc", "calendar", "coach", "magazine", "map", ...Object.values(RACES_SEG), "ironman-races", "gare-ironman", "ironman-rennen", "courses-ironman", "carreras-ironman"]);
const ROOT_ROUTES = new Set<string>([
  "admin", "api", "athletes-sitemap", "atleta", "auth", "benvenuto", "coach", "diventa-coach", "gare", "ig-media", "invito", "li-media",
  "login", "no-access", "onboarding", "privacy", "pro", "registrati", "terms", "workout", "sitemaps",
  "icon", "apple-icon", "opengraph-image", // immagini generate (app/icon.tsx …)
  "ig", "athletes", // cartelle in /public
]);
// Come in lib/site/athletes.ts (qui in copia: quel file porta con sé l'archivio delle edizioni,
// troppo pesante per il middleware).
const ATH_SEG = { en: "athletes", it: "atleti" } as const;
const ATH_RESULTS = { en: "results", it: "risultati" } as const;

function notFound(lang: string): NextResponse {
  const it = lang === "it";
  const html = `<!doctype html><html lang="${it ? "it" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>404 · 24/7 Coach</title><style>body{font-family:system-ui,sans-serif;background:#0b0b0c;color:#f4f4f5;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center}a{color:inherit}</style></head><body><main><h1>404</h1><p>${it ? "Questa pagina non esiste." : "This page does not exist."}</p><p><a href="/${it ? "it" : "en"}">24/7 Coach</a> · <a href="${it ? "/it/gare" : "/en/races"}">${it ? "Tutte le gare" : "All races"}</a></p></main></body></html>`;
  return new NextResponse(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
}

/** Redirect permanente allo stesso indirizzo con un altro percorso (la query resta). */
function permanent(request: NextRequest, pathname: string): NextResponse {
  const to = request.nextUrl.clone();
  to.pathname = pathname;
  return NextResponse.redirect(to, 308);
}

/** Regole del sito pubblico: risposta pronta (redirect o 404) oppure null se la richiesta prosegue. */
function siteRouting(request: NextRequest): NextResponse | null {
  const path = request.nextUrl.pathname;
  // Radice del dominio: non ha contenuto proprio, porta alla home nella lingua giusta
  // (scelta salvata dal selettore > paese dell'IP > lingua del browser). Chi non ha una scelta
  // salvata e ricade sulla lingua predefinita (i crawler: Googlebot arriva dagli Stati Uniti
  // senza Accept-Language) riceve un redirect permanente a /en, che è anche l'x-default della
  // home: così "/" non resta un doppione di /en. Gli altri un redirect temporaneo, perché la
  // destinazione dipende da chi chiede. no-store: il browser non deve ricordarsi la risposta,
  // la scelta di lingua può cambiare. Le URL con la lingua (/en/…, /it/…) non fanno mai
  // redirect in base a paese o lingua del browser.
  if (path === "/") {
    const saved = request.cookies.get("site_lang")?.value;
    const accept = request.headers.get("accept-language");
    const lang = isLang(saved) ? saved : (countryLang(request.headers.get("x-vercel-ip-country"), accept) ?? pickLang(accept));
    const to = request.nextUrl.clone();
    to.pathname = sitePath(lang);
    const r = NextResponse.redirect(to, !isLang(saved) && lang === DEFAULT_LANG ? 308 : 307);
    r.headers.set("Cache-Control", "private, no-store");
    r.headers.set("Vary", "Accept-Language, Cookie");
    return r;
  }
  const segs = path.split("/").filter(Boolean);
  const first = segs[0] ?? "";
  // /EN/races → /en/races
  if (first !== first.toLowerCase() && isLang(first.toLowerCase())) return permanent(request, `/${[first.toLowerCase(), ...segs.slice(1)].join("/")}`);
  if (!isLang(first)) {
    // /zz, /xx/races, /qualcosa: non esistono (prima finivano sulla pagina di accesso)
    if (!first.includes(".") && !first.startsWith("_") && !ROOT_ROUTES.has(first)) return notFound(DEFAULT_LANG);
    return null;
  }
  const sec = segs[1];
  if (!sec) return null;
  // /en/pagina-inventata, /it/login: non esistono (prima finivano sull'elenco gare)
  if (!SITE_SECTIONS.has(sec)) return notFound(first);
  // Pagine del coach: esistono in inglese e italiano; dalle altre lingue si va all'inglese.
  if (sec === "coach" && first !== "en" && first !== "it" && segs.length <= 3) return permanent(request, `/${["en", ...segs.slice(1)].join("/")}`);
  // Risultati e atleti: inglese (/en/athletes/…/results/…) e italiano (/it/atleti/…/risultati/…).
  // Lingua o nome della sezione dell'altra lingua → l'indirizzo giusto, una volta per tutte.
  if (sec === ATH_SEG.en || sec === ATH_SEG.it) {
    const l = first === "it" ? "it" : "en", o = l === "it" ? "en" : "it";
    const rest = segs.slice(2);
    if (rest.length === 2 && rest[0] === ATH_RESULTS[o]) rest[0] = ATH_RESULTS[l];
    const right = `/${[l, ATH_SEG[l], ...rest].join("/")}`;
    if (right !== `/${segs.join("/")}`) return permanent(request, right);
  }
  return null;
}

export async function middleware(request: NextRequest, event: NextFetchEvent) {
  const path = request.nextUrl.pathname;
  if (!is247() && ONLY_247.test(path)) {
    return new NextResponse("Not found", { status: 404 });
  }
  // File di verifica di Google per il service account di Search Console: /google….html
  if (is247() && /^\/google[0-9a-z]{8,40}\.html$/.test(path)) {
    const to = request.nextUrl.clone();
    to.pathname = "/api/site/gsc-verify";
    to.search = `?file=${path.slice(1)}`;
    return NextResponse.rewrite(to);
  }
  // DataFast: traccia lato server le visite dei crawler AI (ChatGPT, Claude, Perplexity…)
  // su 247coachai.com. Non traccia le persone né rallenta la risposta (waitUntil); un
  // errore del tracciamento non deve mai fermare una pagina.
  try {
    trackAICrawlerRequest(request, event, { websiteId: "dfid_Eu8S4LdzoHuFWuGIwxsru" });
  } catch {
    /* il tracciamento è accessorio */
  }
  // Lingua della pagina per <html lang> (app/layout.tsx): la dice l'indirizzo, non il visitatore.
  // L'intestazione vale solo se la mette il middleware: quella in arrivo dal client si scarta.
  request.headers.delete("x-site-lang");
  if (is247()) {
    const ready = siteRouting(request);
    if (ready) return ready;
    // File della sitemap (/sitemaps/*.xml): pubblici e senza sessione, come /sitemap.xml.
    if (path.startsWith("/sitemaps/")) return NextResponse.next();
    const first = path.split("/")[1] ?? "";
    if (isLang(first)) request.headers.set("x-site-lang", first);
  }
  const res = await updateSession(request);
  // Lingua del paese del visitatore (dall'IP), per il suggerimento "questa pagina
  // esiste nella tua lingua" sulle pagine del sito: le pagine restano statiche e
  // indicizzabili, nessun redirect sulle URL con lingua.
  if (is247() && !request.cookies.get("geo_lang")) {
    const gl = countryLang(request.headers.get("x-vercel-ip-country"), request.headers.get("accept-language"));
    if (gl) res.cookies.set("geo_lang", gl, { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
  }
  return res;
}

export const config = {
  matcher: [
    /*
     * Tutte le rotte tranne gli asset statici e le immagini.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
