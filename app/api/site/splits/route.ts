// Passaggi intermedi (checkpoint) di un atleta in una gara, letti dal feed al momento
// e tenuti in cache un giorno. Un risultato per richiesta: l'archivio non si scarica da qui.
import { NextResponse } from "next/server";
import { feedGet, FeedError } from "@/lib/site/feed";
import { hasSplits } from "@/lib/site/athletes";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
type S = { bib: string | null; status: string | null; checkpoint_index: number; checkpoint_name: string; checkpoint_label: string; segment: string; cumulative_distance_km: number | null; cumulative_seconds: number | null; interval_seconds: number | null; interval_distance_km: number | null };
const H = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800", "X-Robots-Tag": "noindex" };

export async function GET(req: Request) {
  const u = new URL(req.url), e = u.searchParams.get("e") ?? "", r = Number(u.searchParams.get("r")), bib = u.searchParams.get("b") ?? "";
  if (!/^[a-z0-9-]{3,60}$/.test(e) || !Number.isInteger(r) || r < 0 || r > 20000 || !hasSplits(e)) return NextResponse.json({ ok: false, reason: "none" }, { status: 404 });
  try {
    const j = await feedGet<{ splits: S[] }>(`/api/splits?edition_id=${encodeURIComponent(`unpace:${e}`)}&source_row_index=${r}&limit=200`, 20000);
    const rows = (j.splits ?? []).slice().sort((a, b) => a.checkpoint_index - b.checkpoint_index);
    // la posizione della riga vale per una versione della fonte: se il pettorale non coincide non mostro niente
    if (!rows.length || (bib && rows[0].bib != null && String(rows[0].bib) !== bib)) return NextResponse.json({ ok: false, reason: rows.length ? "mismatch" : "none" }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
    const pts = rows.map((s) => ({ n: s.checkpoint_name, l: s.checkpoint_label, g: s.segment, t: s.cumulative_seconds, dt: s.interval_seconds, dk: s.interval_distance_km }));
    if (!pts.some((p) => p.t != null && p.t > 0)) return NextResponse.json({ ok: false, reason: "none" }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
    return NextResponse.json({ ok: true, points: pts }, { headers: H });
  } catch (err) {
    // un problema di accesso al feed non è "nessun passaggio": lo dico per quello che è, senza cache
    return NextResponse.json({ ok: false, reason: err instanceof FeedError ? err.kind : "error" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
