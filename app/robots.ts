import type { MetadataRoute } from "next";
import { IS_AI_APP } from "@/lib/branding";

// Solo il sito pubblico 24/7 Coach è indicizzabile; l'app (coach/atleta) no.
//
// Fuori dalla scansione: l'app degli atleti, le aree riservate (pannello, area coach /pro, inviti
// personali), accesso e registrazione, le API. Sono percorsi dalla radice: "/coach" è l'area
// riservata, mentre le pagine pubbliche del coach AI stanno sotto la lingua (/en/coach, /it/coach)
// e restano aperte.
// Restano aperti di proposito: /api/site/athlete-card (è l'immagine og:image delle schede atleta:
// chi mostra le anteprime dei link rispetta robots.txt), /ig-media e /li-media (le immagini che
// Instagram e LinkedIn scaricano alla pubblicazione), /_next (CSS e JS servono a Google per
// vedere la pagina come un visitatore).
const PRIVATE = ["/atleta", "/coach", "/admin", "/pro", "/invito/", "/onboarding", "/benvenuto", "/workout", "/login", "/registrati", "/diventa-coach", "/no-access", "/auth", "/api/"];
// /api/mcp/results è il server MCP pubblico dei risultati (sola lettura, senza accesso), citato in
// llms.txt: gli assistenti che rispettano robots.txt devono poterlo raggiungere. Il connettore
// personale degli atleti (/api/mcp/<token>) resta sotto il divieto di /api/.
const OPEN = ["/", "/api/site/athlete-card", "/api/mcp/results"];

// Crawler delle AI (ricerca, risposte in tempo reale, addestramento): benvenuti sulle stesse pagine
// aperte ai motori di ricerca. Un crawler che trova un gruppo col proprio nome ignora il gruppo "*":
// per questo le regole sono ripetute per intero. Le loro visite si vedono in DataFast
// (@datafast/ai-crawl nel middleware).
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User",
  "ClaudeBot", "Claude-SearchBot", "Claude-User",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "CCBot",
  "Amazonbot", "meta-externalagent", "MistralAI-User", "DuckAssistBot",
];

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "https://247coachai.com").replace(/\/$/, "");
  if (!IS_AI_APP) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: OPEN, disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: OPEN, disallow: PRIVATE },
    ],
    // Un solo indirizzo: l'indice elenca i file per tipo di contenuto e quelli degli atleti.
    sitemap: `${base}/sitemap.xml`,
  };
}
