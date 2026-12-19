// File di attività rifiutati da Intervals (bucket privato rejected-activities): elenco e
// scarico per la diagnosi. Solo con il token ops, solo atleti 24/7 Coach.
//   GET ?token=<ops>              → elenco
//   GET ?token=<ops>&path=<nome>  → il file
import { NextResponse } from "next/server";
import { aiAthleteIds } from "@/lib/server/appScope";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const path = new URL(req.url).searchParams.get("path") ?? "";
  const ai = await aiAthleteIds();
  const store = createAdminClient().storage.from("rejected-activities");
  if (!path) {
    const out: { path: string; size: number | null; created_at: string | null }[] = [];
    for (const id of ai) {
      const { data } = await store.list(id, { limit: 50, sortBy: { column: "created_at", order: "desc" } });
      for (const f of data ?? []) out.push({ path: `${id}/${f.name}`, size: (f.metadata as { size?: number } | null)?.size ?? null, created_at: f.created_at ?? null });
    }
    return NextResponse.json({ files: out });
  }
  if (path.includes("..") || !ai.has(path.split("/")[0])) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data, error } = await store.download(path);
  if (error || !data) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
}
