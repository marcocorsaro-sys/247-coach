// File di verifica della proprietà per Google (/google….html, riscritto qui dal middleware).
// Risponde solo per i nomi che il cron di Search Console ha chiesto a Google e salvato in gsc_verify.
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  const file = new URL(req.url).searchParams.get("file") ?? "";
  if (!/^google[0-9a-z]{8,40}\.html$/.test(file)) return new Response("Not found", { status: 404 });
  const { data } = await createAdminClient().from("gsc_verify").select("file").eq("file", file).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(`google-site-verification: ${file}`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
