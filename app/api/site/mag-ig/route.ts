// Post Instagram incorporati nel racconto di una gara (solo con il token ops).
//   GET ?token=…&edition=florida-2026                    elenco
//   GET ?token=…&edition=florida-2026&url=https://www.instagram.com/p/…/    aggiunge
//   GET ?token=…&edition=florida-2026&url=…&remove=1     toglie
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";
import { recapEdition } from "@/lib/site/magazineDesk";

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const u = new URL(req.url), admin = createAdminClient();
  const edition = u.searchParams.get("edition") ?? "";
  if (!recapEdition(edition)) return NextResponse.json({ ok: false, error: "edizione sconosciuta" }, { status: 400 });
  const raw = u.searchParams.get("url");
  if (raw) {
    const m = raw.match(/^https:\/\/(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]+)/);
    if (!m) return NextResponse.json({ ok: false, error: "serve l'indirizzo di un post o reel Instagram" }, { status: 400 });
    const url = `https://www.instagram.com/${m[1]}/${m[2]}/`;
    if (u.searchParams.get("remove")) await admin.from("mag_ig").delete().eq("edition_id", edition).eq("url", url);
    else { const { count } = await admin.from("mag_ig").select("url", { count: "exact", head: true }).eq("edition_id", edition); await admin.from("mag_ig").upsert({ edition_id: edition, url, pos: count ?? 0 }); }
    for (const l of ["it", "en"]) { revalidatePath(`/${l}/magazine`); revalidatePath(`/${l}/magazine/recap-${edition}`); }
  }
  const { data } = await admin.from("mag_ig").select("url,pos").eq("edition_id", edition).order("pos");
  return NextResponse.json({ ok: true, edition, posts: data ?? [] });
}
