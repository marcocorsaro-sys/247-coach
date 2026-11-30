// Guardiano delle tabelle 24/7 Coach.
// Ogni mattina (e la domenica sera dopo la revisione) controlla che ogni atleta attivo abbia
// la tabella pubblicata per la settimana in corso, e la domenica sera anche per la prossima.
// Chi è scoperto viene rilanciato subito (una chiamata per atleta) e Marco riceve su Telegram
// l'elenco di chi era scoperto e l'esito. Se è tutto a posto non scrive niente.
//   GET con Authorization: Bearer CRON_SECRET (cron) oppure ?token=<ops>[&dry=1]
import { NextResponse } from "next/server";
import { isAiCoachMode } from "@/lib/ai/mode";
import { listAiAthletes } from "@/lib/ai/plan";
import { tgSend } from "@/lib/notify/athlete";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;
export const dynamic = "force-dynamic";
const origin = (u: URL) => (u.hostname.endsWith(".vercel.app") ? process.env.SITE_ORIGIN ?? "https://247coachai.com" : u.origin);
const iso = (d: Date) => d.toISOString().slice(0, 10);
function monday(d: Date): Date { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; }

export async function GET(req: Request) {
  if (!isAiCoachMode()) return NextResponse.json({ error: "not available" }, { status: 404 });
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url), dry = url.searchParams.get("dry") === "1";
  const admin = createAdminClient();
  // il giorno si legge in ora italiana: alle 05:30 di lunedì è già lunedì
  const now = new Date(Date.now() + 60 * 60 * 1000);
  const cur = monday(now), next = new Date(cur.getTime() + 7 * 86400000);
  const sundayEvening = now.getUTCDay() === 0 && now.getUTCHours() >= 20;
  const ids = await listAiAthletes();
  if (!ids.length) return NextResponse.json({ ok: true, athletes: 0 });
  const [{ data: weeks }, { data: profs }, { data: users }] = await Promise.all([
    admin.from("training_weeks").select("athlete_id, week_start").in("athlete_id", ids).eq("status", "published").in("week_start", [iso(cur), iso(next)]),
    admin.from("ai_athlete_profiles").select("athlete_id, plan_generated_at, ai_generation_started_at, ai_last_error").in("athlete_id", ids),
    admin.from("profiles").select("id, full_name").in("id", ids),
  ]);
  const has = new Set(((weeks ?? []) as { athlete_id: string; week_start: string }[]).map((w) => `${w.athlete_id}|${w.week_start}`));
  const name = new Map(((users ?? []) as { id: string; full_name: string | null }[]).map((u) => [u.id, u.full_name ?? u.id.slice(0, 8)]));
  const prof = new Map(((profs ?? []) as { athlete_id: string; plan_generated_at: string | null; ai_generation_started_at: string | null; ai_last_error: string | null }[]).map((p) => [p.athlete_id, p]));
  const missing: { id: string; why: string }[] = [];
  for (const id of ids) {
    const p = prof.get(id);
    if (!p?.plan_generated_at) continue; // mai avuto una tabella: non è un buco, è un atleta che non ha ancora iniziato
    // una generazione partita da meno di 10 minuti è in corso: non la doppio
    if (p.ai_generation_started_at && Date.now() - Date.parse(p.ai_generation_started_at) < 10 * 60 * 1000) continue;
    if (!has.has(`${id}|${iso(cur)}`)) missing.push({ id, why: `settimana in corso (${iso(cur)}) senza tabella` });
    else if (sundayEvening && !has.has(`${id}|${iso(next)}`)) missing.push({ id, why: `prossima settimana (${iso(next)}) senza tabella` });
  }
  if (dry || !missing.length) return NextResponse.json({ ok: true, athletes: ids.length, missing: missing.map((m) => ({ ...m, name: name.get(m.id) })) });
  const secret = process.env.CRON_SECRET;
  const results = await Promise.all(missing.map(async (m) => {
    try {
      const r = await fetch(`${origin(url)}/api/ai/weekly?secret=${secret}&athlete_id=${m.id}`, { cache: "no-store" });
      const j = (await r.json().catch(() => null)) as { results?: Record<string, string> } | null;
      return { ...m, outcome: j?.results?.[m.id] ?? `HTTP ${r.status}` };
    } catch (e) { return { ...m, outcome: `errore: ${(e as Error).message}` }; }
  }));
  const lines = results.map((r) => `${name.get(r.id) ?? r.id.slice(0, 8)}: ${r.why} → ${r.outcome.slice(0, 140)}`);
  if (process.env.TELEGRAM_CHAT_ID) await tgSend(process.env.TELEGRAM_CHAT_ID, `24/7 Coach · controllo tabelle: ${results.length} ${results.length === 1 ? "atleta era scoperto" : "atleti erano scoperti"}\n${lines.join("\n")}`).catch(() => null);
  return NextResponse.json({ ok: true, athletes: ids.length, fixed: results.map((r) => ({ ...r, name: name.get(r.id) })) });
}
