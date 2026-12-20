// Google Search Console via service account: nessuna libreria, il JWT si firma con node:crypto.
// Variabili: GSC_SERVICE_ACCOUNT_JSON (il file JSON della chiave, così com'è o in base64) e
// GSC_SITE_URL (la proprietà: "sc-domain:247coachai.com" o "https://247coachai.com/").
// L'indirizzo email del service account va aggiunto come utente della proprietà in Search Console.
import { createSign } from "node:crypto";

type Sa = { client_email: string; private_key: string; token_uri?: string };
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const b64u = (s: string | Buffer) => Buffer.from(s).toString("base64url");

export const gscSite = () => process.env.GSC_SITE_URL || "sc-domain:247coachai.com";

export function gscConfigured(): boolean { return !!process.env.GSC_SERVICE_ACCOUNT_JSON; }

// Il valore incollato su Vercel può arrivare sporco (virgolette attorno, testo prima o dopo, base64):
// si prende ciò che sta tra la prima { e l'ultima }. Se non è una chiave valida, l'errore dice com'è
// fatto il valore (mai il contenuto) così si capisce cosa è stato incollato.
function serviceAccount(): Sa {
  const raw = (process.env.GSC_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (!raw) throw new Error("GSC_SERVICE_ACCOUNT_JSON mancante");
  const shape = (t: string) => `lunghezza ${t.length}, inizia con ${/^[{]/.test(t) ? "{" : /^["']/.test(t) ? "virgolette" : /^-----BEGIN/.test(t) ? "BEGIN (solo la chiave privata)" : /^[{]?\\rtf/.test(t) ? "rtf" : /@/.test(t.slice(0, 80)) ? "un'email" : "altro"}, rtf ${t.includes("\\rtf")}, private_key ${t.includes("private_key")}, client_email ${t.includes("client_email")}`;
  let text = raw;
  if (!text.includes("{") && /^[A-Za-z0-9+/=_\-\s]+$/.test(text)) text = Buffer.from(text, "base64").toString("utf8");
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  let sa: Sa | null = null;
  if (i >= 0 && j > i) {
    const body = text.slice(i, j + 1);
    try { sa = JSON.parse(body) as Sa; } catch {
      // JSON rovinato dall'incolla (a capo veri dentro la chiave): si leggono i due campi che servono.
      const email = body.match(/"client_email"\s*:\s*"([^"]+)"/)?.[1], key = body.match(/"private_key"\s*:\s*"([^"]+)"/)?.[1];
      if (email && key) sa = { client_email: email, private_key: key, token_uri: body.match(/"token_uri"\s*:\s*"([^"]+)"/)?.[1] };
    }
  }
  if (!sa || !sa.client_email || !sa.private_key) throw new Error(`GSC_SERVICE_ACCOUNT_JSON non è il JSON della chiave di un service account (${shape(raw)})`);
  return { ...sa, private_key: sa.private_key.replace(/\\n/g, "\n") };
}

let cached: { token: string; exp: number } | null = null;

export async function gscToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const sa = serviceAccount();
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const unsigned = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud, iat: now, exp: now + 3600 }))}`;
  const jwt = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url")}`;
  const r = await fetch(aud, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`token Google: ${r.status} ${j.error_description ?? j.error ?? ""}`.trim());
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return cached.token;
}

async function gscFetch<T>(url: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { method: body === undefined ? "GET" : "POST", headers: { Authorization: `Bearer ${await gscToken()}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.ok) return (await r.json()) as T;
    const text = (await r.text()).slice(0, 300);
    if ((r.status === 429 || r.status >= 500) && attempt < 3) { await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1))); continue; }
    throw new Error(`Search Console ${r.status}: ${text}`);
  }
}

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type GscDim = "date" | "page" | "query" | "country" | "device";

// Tutte le righe di un intervallo, a pagine di 25.000, fino a maxRows. truncated dice se ce n'erano altre.
export async function gscAnalytics(startDate: string, endDate: string, dimensions: GscDim[], maxRows = 200000): Promise<{ rows: GscRow[]; truncated: boolean }> {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(gscSite())}/searchAnalytics/query`;
  const rows: GscRow[] = [];
  for (let startRow = 0; ; startRow += 25000) {
    const j = await gscFetch<{ rows?: GscRow[] }>(url, { startDate, endDate, dimensions, rowLimit: 25000, startRow, dataState: "final" });
    const got = j.rows ?? [];
    rows.push(...got);
    if (got.length < 25000) return { rows, truncated: false };
    if (rows.length >= maxRows) return { rows, truncated: true };
  }
}

export type GscInspection = {
  verdict?: string; coverageState?: string; indexingState?: string; robotsTxtState?: string; pageFetchState?: string;
  lastCrawlTime?: string; crawledAs?: string; googleCanonical?: string; userCanonical?: string; sitemap?: string[]; referringUrls?: string[];
};

export async function gscInspect(inspectionUrl: string): Promise<GscInspection> {
  const j = await gscFetch<{ inspectionResult?: { indexStatusResult?: GscInspection } }>("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { inspectionUrl, siteUrl: gscSite(), languageCode: "it-IT" });
  return j.inspectionResult?.indexStatusResult ?? {};
}

export type GscSitemap = {
  path: string; type?: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string; warnings?: string;
  contents?: { type?: string; submitted?: string; indexed?: string }[];
};

export async function gscSitemaps(): Promise<GscSitemap[]> {
  const j = await gscFetch<{ sitemap?: GscSitemap[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(gscSite())}/sitemaps`);
  return j.sitemap ?? [];
}
