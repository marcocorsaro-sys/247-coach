// Google Search Console via service account: nessuna libreria, il JWT si firma con node:crypto.
// Variabili: GSC_SERVICE_ACCOUNT_JSON (il file JSON della chiave, così com'è o in base64) e
// GSC_SITE_URL (la proprietà: "sc-domain:247coachai.com" o "https://247coachai.com/").
// L'indirizzo email del service account va aggiunto come utente della proprietà in Search Console.
import { createSign } from "node:crypto";

type Sa = { client_email: string; private_key: string; token_uri?: string };
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const b64u = (s: string | Buffer) => Buffer.from(s).toString("base64url");

const HOST = "247coachai.com";
let site: string | null = null;
// La proprietà: GSC_SITE_URL se c'è, altrimenti quella di 247coachai.com tra le proprietà che il service
// account vede (dominio prima, poi prefisso URL). Se non ne vede nessuna, l'email non è stata aggiunta
// come utente in Search Console: l'errore la riporta.
export async function gscSite(): Promise<string> {
  if (site) return site;
  if (process.env.GSC_SITE_URL) return (site = process.env.GSC_SITE_URL);
  const j = await gscFetch<{ siteEntry?: { siteUrl: string; permissionLevel?: string }[] }>("https://www.googleapis.com/webmasters/v3/sites");
  const mine = (j.siteEntry ?? []).filter((e) => e.permissionLevel !== "siteUnverifiedUser" && (e.siteUrl === `sc-domain:${HOST}` || new RegExp(`^https?://(www\\.)?${HOST.replace(".", "\\.")}/$`).test(e.siteUrl)));
  const pick = mine.find((e) => e.siteUrl.startsWith("sc-domain:")) ?? mine.find((e) => e.siteUrl.startsWith("https://") && !e.siteUrl.includes("www.")) ?? mine[0];
  if (!pick) throw new Error(`il service account ${serviceAccount().client_email} non vede la proprietà ${HOST} in Search Console (proprietà visibili: ${(j.siteEntry ?? []).map((e) => `${e.siteUrl} [${e.permissionLevel}]`).join(", ") || "nessuna"}): va aggiunto come utente della proprietà`);
  return (site = pick.siteUrl);
}

export function gscConfigured(): boolean { return !!process.env.GSC_SERVICE_ACCOUNT_JSON; }

// Il valore incollato su Vercel può arrivare sporco: virgolette attorno, testo prima o dopo, base64,
// incollato due volte, copiato da un visualizzatore JSON (chiave e valore senza graffe né due punti), oppure passato da un editor che cambia le virgolette in “tipografiche” e i
// trattini doppi in lineette. Si leggono i due campi che servono e la chiave privata si ricompone dal
// solo contenuto base64. Se non basta, l'errore dice com'è fatto il valore (mai il contenuto).
function pem(key: string): string | null {
  const flat = key.replace(/\\[nr]/g, "").replace(/\s+/g, "");
  const m = flat.match(/BEGIN(RSA)?PRIVATEKEY(.+?)END(RSA)?PRIVATEKEY/);
  const body = (m ? m[2] : "").replace(/[^A-Za-z0-9+/=]/g, "");
  if (body.length < 400) return null;
  const tag = m && m[1] ? "RSA PRIVATE KEY" : "PRIVATE KEY";
  return `-----BEGIN ${tag}-----\n${body.match(/.{1,64}/g)!.join("\n")}\n-----END ${tag}-----\n`;
}

function serviceAccount(): Sa {
  const raw = (process.env.GSC_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (!raw) throw new Error("GSC_SERVICE_ACCOUNT_JSON mancante");
  let text = raw;
  if (!text.includes("{") && /^[A-Za-z0-9+/=_\-\s]+$/.test(text)) text = Buffer.from(text, "base64").toString("utf8");
  const n = (re: RegExp) => (text.match(re) ?? []).length;
  const shape = `lunghezza ${raw.length}, primo carattere ${/^[A-Za-z]/.test(raw) ? "lettera" : /^[0-9]/.test(raw) ? "cifra" : `U+${raw.codePointAt(0)!.toString(16)}`}, graffe aperte ${n(/\{/g)}, client_email ${n(/client_email/g)}, private_key ${n(/private_key/g)}, virgolette dritte ${n(/"/g)}, tipografiche ${n(/[“”„‟«»]/g)}, barre rovesciate ${n(/\\/g)}, BEGIN ${n(/BEGIN/g)}`;
  const t = text.replace(/[“”„‟«»]/g, '"').replace(/\\"/g, '"');
  const field = (k: string) => t.match(new RegExp(`"?${k}"?\\s*[:=]?\\s*"([^"]+)"`))?.[1];
  const email = field("client_email"), key = pem(field("private_key") ?? ""), uri = field("token_uri");
  if (!email || !key) throw new Error(`GSC_SERVICE_ACCOUNT_JSON non è il JSON della chiave di un service account (${shape}; email ${email ? "letta" : "non letta"}, chiave ${key ? "letta" : "non letta"})`);
  return { client_email: email.trim(), private_key: key, token_uri: uri && /^https:\/\/[a-z0-9.]*googleapis\.com\//.test(uri) ? uri : undefined };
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
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(await gscSite())}/searchAnalytics/query`;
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
  const j = await gscFetch<{ inspectionResult?: { indexStatusResult?: GscInspection } }>("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { inspectionUrl, siteUrl: await gscSite(), languageCode: "it-IT" });
  return j.inspectionResult?.indexStatusResult ?? {};
}

export type GscSitemap = {
  path: string; type?: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string; warnings?: string;
  contents?: { type?: string; submitted?: string; indexed?: string }[];
};

export async function gscSitemaps(): Promise<GscSitemap[]> {
  const j = await gscFetch<{ sitemap?: GscSitemap[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(await gscSite())}/sitemaps`);
  return j.sitemap ?? [];
}
