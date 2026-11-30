// Feed dei risultati: verifica dell'accesso e confronto del catalogo (solo con il token ops).
//   GET ?token=…&action=check                  manifest: conteggi, copertura, ultimo aggiornamento riuscito
//   GET ?token=…&action=catalog[&year=2026]    catalogo confrontato con quanto già sincronizzato
//   GET ?token=…&action=sample&id=…            campi e prime righe di un'edizione (per controllare il formato)
// La chiave del feed non compare mai nelle risposte.
import { NextResponse } from "next/server";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";
import { FeedError, feedCatalog, feedConfigured, feedGet } from "@/lib/site/feed";

export const maxDuration = 120;
const fail = (e: unknown) => NextResponse.json({ ok: false, kind: e instanceof FeedError ? e.kind : "error", error: (e as Error).message, status: e instanceof FeedError ? e.status : undefined, configured: feedConfigured() });

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const u = new URL(req.url), action = u.searchParams.get("action") ?? "check";
  try {
    if (action === "check") {
      const manifest = await feedGet<Record<string, unknown>>("/manifest.json");
      return NextResponse.json({ ok: true, configured: feedConfigured(), manifest });
    }
    if (action === "get") {
      // lettura libera (sola lettura) di un percorso del feed, per esplorare lo schema: risposta tagliata a `max` caratteri
      const path = u.searchParams.get("path") ?? "/api/status", max = Math.min(Number(u.searchParams.get("max") ?? 20000) || 20000, 400000);
      if (!path.startsWith("/")) return NextResponse.json({ ok: false, error: "path deve iniziare con /" }, { status: 400 });
      const j = await feedGet<unknown>(path, 100000);
      const text = JSON.stringify(j);
      return NextResponse.json({ ok: true, path, size: text.length, truncated: text.length > max, keys: j && typeof j === "object" && !Array.isArray(j) ? Object.keys(j as object) : undefined, body: text.length > max ? text.slice(0, max) : j });
    }
    if (action === "sample") {
      const id = u.searchParams.get("id") ?? "";
      const j = await feedGet<{ results: Record<string, unknown>[]; total: number }>(`/api/results?edition_id=${encodeURIComponent(id)}&offset=0&limit=3`);
      return NextResponse.json({ ok: true, total: j.total, fields: j.results?.[0] ? Object.keys(j.results[0]) : [], rows: j.results ?? [] });
    }
    if (action === "catalog") {
      const y = u.searchParams.get("year"), c = u.searchParams.get("category");
      const { editions, total } = await feedCatalog([y ? `year=${encodeURIComponent(y)}` : "", c ? `category=${encodeURIComponent(c)}` : ""].filter(Boolean).join("&"));
      const admin = createAdminClient();
      const known = new Map<string, string | null>();
      for (let i = 0; ; i += 1000) {
        const { data } = await admin.from("feed_editions").select("id,sha256").eq("status", "ok").range(i, i + 999);
        for (const r of (data ?? []) as { id: string; sha256: string | null }[]) known.set(r.id, r.sha256);
        if (!data || data.length < 1000) break;
      }
      const fresh = editions.filter((e) => !known.has(e.id)), changed = editions.filter((e) => known.has(e.id) && known.get(e.id) !== (e.sha256 ?? null));
      return NextResponse.json({ ok: true, total, fetched: editions.length, synced: known.size, new: fresh.length, changed: changed.length, fields: editions[0] ? Object.keys(editions[0]) : [], first: editions.slice(0, 3), newIds: fresh.slice(0, 800).map((e) => e.id), changedIds: changed.slice(0, 200).map((e) => e.id) });
    }
    if (action === "baseline" || action === "pending") {
      // Il database è stato caricato dallo ZIP del 27/11/2026: le edizioni che il feed non ha più riscaricato
      // da allora sono già allineate (baseline); le altre restano da confrontare (pending).
      const before = u.searchParams.get("before") ?? "2026-11-28";
      const { editions } = await feedCatalog();
      const old = editions.filter((e) => String(e.fetched_at ?? "") < before), rest = editions.filter((e) => String(e.fetched_at ?? "") >= before);
      if (action === "pending") return NextResponse.json({ ok: true, pending: rest.map((e) => ({ id: e.id, date: e.date, rows: e.record_count, fetched_at: e.fetched_at, sha256: String(e.sha256 ?? "").slice(0, 12), meta: e.upstream_metadata, alias_of: e.alias_of })) });
      const admin = createAdminClient(); let n = 0;
      for (let i = 0; i < old.length; i += 200) {
        const { error } = await admin.from("feed_editions").upsert(old.slice(i, i + 200).map((e) => ({ id: e.id, edition_id: String(e.source_edition_id ?? ""), sha256: String(e.sha256 ?? ""), rows: Number(e.record_count ?? 0), status: "ok", synced_at: new Date().toISOString(), seen_at: new Date().toISOString() })));
        if (error) return NextResponse.json({ ok: false, error: error.message, done: n });
        n += Math.min(200, old.length - i);
      }
      return NextResponse.json({ ok: true, baseline: n, pending: rest.length });
    }
    return NextResponse.json({ ok: false, error: "azione sconosciuta" }, { status: 400 });
  } catch (e) { return fail(e); }
}
