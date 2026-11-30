// Feed dei risultati: verifica dell'accesso e confronto del catalogo (solo con il token ops).
//   GET ?token=…&action=check                  manifest: conteggi, copertura, ultimo aggiornamento riuscito
//   GET ?token=…&action=catalog[&year=2026]    catalogo confrontato con quanto già sincronizzato
//   GET ?token=…&action=sample&id=…            campi e prime righe di un'edizione (per controllare il formato)
// La chiave del feed non compare mai nelle risposte.
import { NextResponse } from "next/server";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";
import { FeedError, feedCatalog, feedConfigured, feedGet } from "@/lib/site/feed";

export const maxDuration = 300;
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
    if (action === "sync") {
      // Confronta (dry=1) o allinea un'edizione UNPACE con la vista della fonte del feed v2.
      // Scrive solo dopo aver scaricato tutte le pagine e verificato il conteggio; non cancella mai righe.
      const id = u.searchParams.get("id") ?? "", dry = u.searchParams.get("dry") === "1";
      if (!/^unpace:[a-z0-9-]+$/.test(id)) return NextResponse.json({ ok: false, error: "id non valido" }, { status: 400 });
      const ed = id.slice(7), q = `edition_id=${encodeURIComponent(id)}`;
      type SR = { source_row_index: number; cid: string | null; bib: string | null; age_group: string | null; status: string | null; rank_overall: number | null; rank_sex: number | null; rank_age_group: number | null; effective_times_seconds: Record<string, number | null>; time_origin?: Record<string, string | null> };
      type Page = { edition: Record<string, unknown>; results: SR[]; total: number };
      const first = await feedGet<Page>(`/api/source-results?${q}&limit=500&offset=0`, 100000);
      const sha = String(first.edition?.source_content_sha256 ?? ""), expected = Number(first.edition?.raw_result_count ?? first.total);
      if (first.edition?.preferred_update_allowed === false) return NextResponse.json({ ok: false, error: `edizione da riconciliare a mano: ${String(first.edition?.preferred_review_reason ?? "")}` });
      const src: SR[] = [...(first.results ?? [])];
      while (src.length < first.total) {
        const pg = await feedGet<Page>(`/api/source-results?${q}&limit=500&offset=${src.length}&source_content_sha256=${sha}`, 100000);
        if (!pg.results?.length) break;
        src.push(...pg.results);
      }
      if (src.length !== expected || src.length !== first.total) return NextResponse.json({ ok: false, error: `righe scaricate ${src.length}, dichiarate ${expected}: nessuna modifica fatta` });
      const admin = createAdminClient();
      type Row = { source_row: number; cid: string | null; race_key: string | null; race_slug: string | null; race_name: string | null; cat: string; year: number; race_date: string; bib: string | null; age_group: string | null; status: string | null; swim: number | null; t1: number | null; bike: number | null; t2: number | null; run: number | null; finish: number | null; rank_overall: number | null; rank_sex: number | null; rank_ag: number | null };
      const db: Row[] = [];
      for (let i = 0; ; i += 1000) {
        const { data, error } = await admin.from("ath_results" as never).select("source_row,cid,race_key,race_slug,race_name,cat,year,race_date,bib,age_group,status,swim,t1,bike,t2,run,finish,rank_overall,rank_sex,rank_ag").eq("edition_id", ed).order("source_row").range(i, i + 999);
        if (error) return NextResponse.json({ ok: false, error: error.message });
        db.push(...((data ?? []) as unknown as Row[]));
        if (!data || data.length < 1000) break;
      }
      if (!db.length) return NextResponse.json({ ok: false, error: "edizione non presente nel database: va prima mappata sulla gara" });
      const byRow = new Map(db.map((r) => [r.source_row, r])), tpl = db[0];
      const cids = [...new Set(src.map((r) => r.cid).filter((c): c is string => Boolean(c)))], knownCid = new Set<string>();
      for (let i = 0; i < cids.length; i += 300) {
        const { data } = await admin.from("ath_athletes" as never).select("cid").in("cid", cids.slice(i, i + 300));
        for (const a of (data ?? []) as unknown as { cid: string }[]) knownCid.add(a.cid);
      }
      const sec = (v: number | null | undefined) => (v == null || !(v > 0) ? null : Math.round(v));
      const int = (v: number | null | undefined) => (v == null || !Number.isFinite(Number(v)) ? null : Math.trunc(Number(v)));
      const F = ["cid", "bib", "age_group", "status", "swim", "t1", "bike", "t2", "run", "finish", "rank_overall", "rank_sex", "rank_ag"] as const;
      const fieldDiff: Record<string, number> = {}, changed: Row[] = [], samples: unknown[] = [], touched = new Set<string>();
      let added = 0, finTime = 0, derived = 0, unknownCid = 0, nonFinWithFinish = 0;
      const seen = new Set<number>();
      for (const r of src) {
        const e = r.effective_times_seconds ?? {}, fin = r.status === "FIN";
        if (!fin && sec(e.finish) != null) nonFinWithFinish++;
        if (r.cid && !knownCid.has(r.cid)) unknownCid++;
        // un tempo finale ricavato dai passaggi si registra solo per chi ha stato FIN: un passaggio al traguardo non trasforma un DNF in arrivato.
        // I tempi finali dichiarati dalla fonte restano com'erano, qualunque sia lo stato.
        const n: Row = { source_row: r.source_row_index, cid: r.cid && knownCid.has(r.cid) ? r.cid : null, race_key: tpl.race_key, race_slug: tpl.race_slug, race_name: tpl.race_name, cat: tpl.cat, year: tpl.year, race_date: tpl.race_date, bib: r.bib ?? null, age_group: r.age_group ?? null, status: r.status ?? null, swim: sec(e.swim), t1: sec(e.t1), bike: sec(e.bike), t2: sec(e.t2), run: sec(e.run), finish: fin || r.time_origin?.finish !== "checkpoint_derived" ? sec(e.finish) : null, rank_overall: int(r.rank_overall), rank_sex: int(r.rank_sex), rank_ag: int(r.rank_age_group) };
        if (fin && n.finish != null) { finTime++; if (r.time_origin?.finish === "checkpoint_derived") derived++; }
        seen.add(n.source_row);
        const o = byRow.get(n.source_row);
        if (!o) { added++; changed.push(n); if (n.cid) touched.add(n.cid); continue; }
        const d = F.filter((f) => (o[f] ?? null) !== (n[f] ?? null));
        if (d.length) {
          for (const f of d) fieldDiff[f] = (fieldDiff[f] ?? 0) + 1;
          changed.push(n); if (n.cid) touched.add(n.cid); if (o.cid) touched.add(o.cid);
          if (samples.length < 6) samples.push({ row: n.source_row, diff: Object.fromEntries(d.map((f) => [f, [o[f], n[f]]])) });
        }
      }
      const removed = db.filter((r) => !seen.has(r.source_row)).length;
      const report = { ok: true, id, dry, source_content_sha256: sha, projection_sha256: first.edition?.projection_sha256, feedRows: src.length, dbRows: db.length, changedRows: changed.length - added, added, removedInFeed: removed, fieldDiff, finWithTime: finTime, finTimeFromCheckpoints: derived, nonFinWithFinishPassage: nonFinWithFinish, unknownAthleteIds: unknownCid, samples };
      if (dry) return NextResponse.json(report);
      if (removed) return NextResponse.json({ ...report, ok: false, error: "il feed ha meno righe del database: allineamento fermato, nessuna modifica" });
      for (let i = 0; i < changed.length; i += 500) {
        const { error } = await admin.from("ath_results" as never).upsert(changed.slice(i, i + 500).map((r) => ({ edition_id: ed, ...r })) as never, { onConflict: "edition_id,source_row" });
        if (error) return NextResponse.json({ ...report, ok: false, error: `scrittura interrotta dopo ${i} righe: ${error.message}` });
      }
      const tc = [...touched]; let recounted = 0;
      for (let i = 0; i < tc.length; i += 25) {
        await Promise.all(tc.slice(i, i + 25).map((c) => admin.rpc("ath_recount" as never, { p_cid: c } as never)));
        recounted += Math.min(25, tc.length - i);
      }
      await admin.from("feed_editions").upsert({ id, edition_id: ed, source_sha: sha, projection_sha: String(first.edition?.projection_sha256 ?? ""), rows: src.length, fin_time: finTime, changed_rows: changed.length, status: "ok", error: null, synced_at: new Date().toISOString(), seen_at: new Date().toISOString() } as never);
      return NextResponse.json({ ...report, written: changed.length, athletesRecounted: recounted });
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
