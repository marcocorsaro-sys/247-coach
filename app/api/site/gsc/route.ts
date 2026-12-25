// Copia in Supabase i dati di Google Search Console. Accesso: CRON_SECRET (cron Vercel) oppure il token ops.
//   GET                          giro giornaliero: ultimi 10 giorni di rendimento (i dati definitivi arrivano
//                                con 2-3 giorni di ritardo, quindi i giorni recenti vengono riscritti),
//                                sitemap, e lo stato di indicizzazione di 150 indirizzi
//   GET ?token=…&days=480        recupero dello storico (Google tiene 16 mesi); il primo giro, a tabella
//                                vuota, lo fa da solo
//   &inspect=300                 quanti indirizzi ispezionare (0 = nessuno; il limite di Google è 2.000 al giorno)
//   &only=perf|sitemaps|inspect  una sola parte
//   &url=/it/…                   ispeziona solo questi indirizzi (ripetibile)
//   &dry=1                       non scrive nulla: mostra cosa farebbe
// La sitemap principale viene reinviata a Google quando l'ultimo invio ha più di 6 giorni.
// Tabelle: gsc_site_daily, gsc_page_daily, gsc_query_daily, gsc_url_inspection, gsc_sitemaps, gsc_runs.
// Ispezione (atleti esclusi): prima le pagine chiave, ricontrollate a ogni giro; poi gli indirizzi
// mai controllati, in ordine di importanza; poi i più vecchi. Ordine in inspectionOrder (sitemaps/_lib/build).
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";
import { absUrl, inspectionOrder, SITE_BASE } from "@/app/sitemaps/_lib/build";
import { gscAnalytics, gscConfigured, gscInspect, gscSite, gscSitemaps, gscSubmitSitemap } from "@/lib/server/gsc";

export const maxDuration = 300;
const BUDGET_MS = 240_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const int = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : null; };

async function upsert(db: SupabaseClient, table: string, rows: Record<string, unknown>[], onConflict: string) {
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 1000), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function perf(db: SupabaseClient, days: number, dry: boolean) {
  const end = new Date(Date.now() - 86400e3), start = new Date(end.getTime() - (days - 1) * 86400e3);
  const [a, b] = [ymd(start), ymd(end)], now = new Date().toISOString();
  const site = await gscAnalytics(a, b, ["date"]);
  const pages = await gscAnalytics(a, b, ["date", "page"]);
  const queries = await gscAnalytics(a, b, ["date", "query", "page", "country", "device"], days > 30 ? 1_000_000 : 200_000);
  const m = (r: { clicks: number; impressions: number; ctr: number; position: number }) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position, updated_at: now });
  if (!dry) {
    await upsert(db, "gsc_site_daily", site.rows.map((r) => ({ day: r.keys[0], ...m(r) })), "day");
    await upsert(db, "gsc_page_daily", pages.rows.map((r) => ({ day: r.keys[0], page: r.keys[1], ...m(r) })), "day,page");
    await upsert(db, "gsc_query_daily", queries.rows.map((r) => ({ id: createHash("sha1").update(r.keys.join("\u0001")).digest("hex"), day: r.keys[0], query: r.keys[1], page: r.keys[2], country: r.keys[3], device: r.keys[4], ...m(r) })), "id");
  }
  return { from: a, to: b, days: site.rows.length, pageRows: pages.rows.length, queryRows: queries.rows.length, truncated: pages.truncated || queries.truncated };
}

async function sitemaps(db: SupabaseClient, dry: boolean) {
  const list = await gscSitemaps(), now = new Date().toISOString();
  const sum = (s: (typeof list)[number], k: "submitted" | "indexed") => (s.contents ?? []).reduce((t, c) => t + (int(c[k]) ?? 0), 0);
  const rows = list.map((s) => ({ path: s.path, type: s.type ?? null, last_submitted: s.lastSubmitted ?? null, last_downloaded: s.lastDownloaded ?? null, is_pending: s.isPending ?? null, errors: int(s.errors), warnings: int(s.warnings), submitted: sum(s, "submitted"), indexed: sum(s, "indexed"), contents: s.contents ?? null, fetched_at: now }));
  if (!dry) await upsert(db, "gsc_sitemaps", rows, "path");
  // La sitemap principale si reinvia quando l'ultimo invio ha più di 6 giorni (o non c'è mai stato):
  // è l'invito a Google a rileggerla, visto che da solo passa di rado.
  const main = `${SITE_BASE}/sitemap.xml`, cur = rows.find((r) => r.path === main);
  let resubmitted: string | undefined;
  if (!dry && (!cur?.last_submitted || Date.now() - Date.parse(cur.last_submitted) > 6 * 86400e3)) {
    try { await gscSubmitSitemap(main); resubmitted = "ok"; } catch (e) { resubmitted = (e instanceof Error ? e.message : String(e)).slice(0, 200); }
  }
  return { sitemaps: rows.length, withErrors: rows.filter((r) => (r.errors ?? 0) > 0).length, resubmitted };
}

async function pickUrls(db: SupabaseClient, n: number): Promise<string[]> {
  const seen = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("gsc_url_inspection").select("url,inspected_at").order("url").range(from, from + 999);
    if (error) throw new Error(`gsc_url_inspection: ${error.message}`);
    for (const r of (data ?? []) as { url: string; inspected_at: string }[]) seen.set(r.url, r.inspected_at);
    if (!data || data.length < 1000) break;
  }
  // Piano SEO 1.4: le pagine chiave (home per lingua, pagine fisse, coach) si ricontrollano a ogni giro,
  // per vedere quando Google le scansiona; poi gli indirizzi mai controllati, in ordine di importanza
  // (hub, schede gara inglesi, il resto); poi i più vecchi.
  const order = await inspectionOrder();
  const ok = (x: string) => x.startsWith(`${SITE_BASE}/`) || x === SITE_BASE;
  const all = order.paths.map((p) => absUrl(p)).filter(ok);
  const cut = Date.now() - 20 * 3600e3;
  const key = order.paths.slice(0, order.key).map((p) => absUrl(p)).filter(ok).filter((x) => !seen.has(x) || Date.parse(seen.get(x)!) < cut);
  const taken = new Set(key);
  const fresh = all.filter((x) => !seen.has(x) && !taken.has(x));
  const inSitemap = new Set(all);
  const old = [...seen.entries()].filter(([x]) => inSitemap.has(x) && !taken.has(x)).sort((p, q) => p[1].localeCompare(q[1])).map(([x]) => x);
  return [...key, ...fresh, ...old].slice(0, n);
}

async function inspect(db: SupabaseClient, urls: string[], dry: boolean, deadline: number) {
  if (dry) return { planned: urls.length, sample: urls.slice(0, 50) };
  const rows: Record<string, unknown>[] = [];
  let next = 0, failed = 0, quota = false, lastError = "";
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < urls.length && Date.now() < deadline && !quota) {
      const url = urls[next++];
      try {
        const r = await gscInspect(url);
        rows.push({ url, inspected_at: new Date().toISOString(), verdict: r.verdict ?? null, coverage_state: r.coverageState ?? null, indexing_state: r.indexingState ?? null, robots_txt_state: r.robotsTxtState ?? null, page_fetch_state: r.pageFetchState ?? null, last_crawl_time: r.lastCrawlTime ?? null, crawled_as: r.crawledAs ?? null, google_canonical: r.googleCanonical ?? null, user_canonical: r.userCanonical ?? null, in_sitemap: (r.sitemap?.length ?? 0) > 0, referring_urls: r.referringUrls?.length ?? 0, error: null, raw: r });
      } catch (e) {
        failed++; lastError = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        if (String(e).includes(" 429")) quota = true;
      }
    }
  }));
  await upsert(db, "gsc_url_inspection", rows, "url");
  const by: Record<string, number> = {};
  for (const r of rows) { const k = String(r.coverage_state ?? "sconosciuto"); by[k] = (by[k] ?? 0) + 1; }
  return { planned: urls.length, inspected: rows.length, failed, lastError: lastError || undefined, quotaReached: quota, coverage: by };
}

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!gscConfigured()) return NextResponse.json({ ok: false, error: "GSC_SERVICE_ACCOUNT_JSON mancante" }, { status: 503 });
  const u = new URL(req.url), t0 = Date.now(), deadline = t0 + BUDGET_MS;
  const dry = u.searchParams.get("dry") === "1", only = u.searchParams.get("only");
  const db = createAdminClient();
  // Primo giro (tabella vuota): si recupera da solo tutto lo storico che Google tiene, 16 mesi.
  let days = Math.min(500, Math.max(1, Number(u.searchParams.get("days") ?? 10) || 10));
  if (!u.searchParams.get("days")) {
    const { count } = await db.from("gsc_site_daily").select("day", { count: "exact", head: true });
    if (!count) days = 480;
  }
  const nInspect = Math.min(1500, Math.max(0, Number(u.searchParams.get("inspect") ?? 150) || 0));
  const one = u.searchParams.getAll("url").map((p) => (p.startsWith("http") ? p : `${SITE_BASE}${p.startsWith("/") ? p : `/${p}`}`)).filter((x) => x.startsWith(SITE_BASE));
  const out: Record<string, unknown> = { dry, days };
  const errors: string[] = [];
  try { out.site = await gscSite(); } catch (e) {
    out.error = e instanceof Error ? e.message : String(e);
    if (!dry) await db.from("gsc_runs").insert({ ok: false, summary: out });
    return NextResponse.json({ ok: false, ...out }, { status: 500 });
  }
  const step = async (name: string, on: boolean, fn: () => Promise<unknown>) => {
    if (!on) return;
    try { out[name] = await fn(); } catch (e) { errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`); }
  };
  await step("perf", !one.length && (!only || only === "perf"), () => perf(db, days, dry));
  await step("sitemaps", !one.length && (!only || only === "sitemaps"), () => sitemaps(db, dry));
  await step("inspect", one.length > 0 || ((!only || only === "inspect") && nInspect > 0), async () => inspect(db, one.length ? one : await pickUrls(db, nInspect), dry, deadline));
  out.ms = Date.now() - t0;
  if (errors.length) out.errors = errors;
  if (!dry) await db.from("gsc_runs").insert({ ok: !errors.length, summary: out });
  return NextResponse.json({ ok: !errors.length, ...out }, { status: errors.length ? 500 : 200 });
}
