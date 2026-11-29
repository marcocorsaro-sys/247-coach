// ============================================================================
// Lettura del feed dei risultati (solo dal server). La chiave sta in
// IRONMAN_FEED_API_KEY e viaggia solo nell'intestazione Authorization: mai
// nell'indirizzo, nei log o nelle risposte.
// ============================================================================
export class FeedError extends Error {
  constructor(public kind: "config" | "auth" | "http" | "network" | "format", message: string, public status?: number) { super(message); }
}
const base = () => (process.env.IRONMAN_FEED_BASE_URL ?? "").replace(/\/+$/, "");
export const feedConfigured = () => ({ base: Boolean(base()), key: Boolean(process.env.IRONMAN_FEED_API_KEY) });

/** GET di un percorso del feed (o di un indirizzo assoluto dello stesso host). Restituisce il JSON. */
export async function feedGet<T = unknown>(path: string, timeoutMs = 45000): Promise<T> {
  const b = base(), key = process.env.IRONMAN_FEED_API_KEY;
  if (!b || !key) throw new FeedError("config", "IRONMAN_FEED_BASE_URL o IRONMAN_FEED_API_KEY mancano nelle variabili d'ambiente");
  const url = path.startsWith("http") ? path : `${b}${path.startsWith("/") ? "" : "/"}${path}`;
  // la chiave va solo all'host del feed: un indirizzo assoluto verso un altro host viene rifiutato
  if (new URL(url).host !== new URL(b).host) throw new FeedError("config", "indirizzo fuori dal feed");
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) { throw new FeedError("network", `errore di rete: ${(e as Error).name}`); }
  if (res.status === 401 || res.status === 403) throw new FeedError("auth", `accesso rifiutato dal feed (HTTP ${res.status})`, res.status);
  if (res.status >= 300 && res.status < 400) throw new FeedError("auth", `il feed rimanda a un'altra pagina (HTTP ${res.status}): probabile pagina di accesso`, res.status);
  if (!res.ok) throw new FeedError("http", `HTTP ${res.status}`, res.status);
  const text = await res.text();
  if (/^\s*</.test(text)) throw new FeedError("auth", "il feed ha risposto con una pagina HTML invece dei dati: probabile pagina di accesso", res.status);
  try { return JSON.parse(text) as T; } catch { throw new FeedError("format", "risposta non JSON"); }
}

export type FeedEdition = Record<string, unknown> & { id: string };
/** Tutto il catalogo, pagina per pagina, fino a `total`. */
export async function feedCatalog(filter = ""): Promise<{ editions: FeedEdition[]; total: number }> {
  const out: FeedEdition[] = []; let total = Infinity, offset = 0;
  while (offset < total && offset < 5000) {
    const j = await feedGet<{ editions: FeedEdition[]; total: number }>(`/api/races?offset=${offset}&limit=100${filter ? `&${filter}` : ""}`);
    total = Number(j.total ?? 0);
    if (!Array.isArray(j.editions) || !j.editions.length) break;
    out.push(...j.editions); offset += j.editions.length;
  }
  return { editions: out, total: Number.isFinite(total) ? total : out.length };
}
