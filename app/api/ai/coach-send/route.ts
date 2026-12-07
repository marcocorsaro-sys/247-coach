// Messaggio immediato del coach AI a UN atleta 24/7 Coach su Telegram, con i file .FIT
// degli allenamenti se richiesto. Solo con il token ops: serve quando il titolare deve far
// rispondere subito il coach senza aspettare il giro orario della coda.
//   POST ?token=<ops>  body: { athlete_id, text, files?: "today"|"tomorrow"|"week"|"YYYY-MM-DD" }
import { NextResponse } from "next/server";
import { isAiCoachMode } from "@/lib/ai/mode";
import { callTool, type Ctx } from "@/lib/ai/athleteTools";
import { tgSend } from "@/lib/notify/athlete";
import { aiAthleteIds } from "@/lib/server/appScope";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAiCoachMode()) return NextResponse.json({ error: "not available" }, { status: 404 });
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { athlete_id?: string; text?: string; files?: string } | null;
  const athleteId = String(b?.athlete_id ?? ""), text = String(b?.text ?? "").trim();
  if (!athleteId || text.length < 2) return NextResponse.json({ ok: false, error: "athlete_id e text obbligatori" }, { status: 400 });
  // mai agli atleti di Irene
  if (!(await aiAthleteIds()).has(athleteId)) return NextResponse.json({ ok: false, error: "non è un atleta 24/7 Coach" }, { status: 403 });
  const admin = createAdminClient();
  const [{ data: ap }, { data: pr }] = await Promise.all([
    admin.from("ai_athlete_profiles").select("coach_name, telegram_chat_id").eq("athlete_id", athleteId).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", athleteId).maybeSingle(),
  ]);
  const a = (ap ?? {}) as { coach_name?: string | null; telegram_chat_id?: number | string | null };
  if (!a.telegram_chat_id) return NextResponse.json({ ok: false, error: "l'atleta non ha Telegram collegato" });
  const coach = a.coach_name?.trim() || "Coach";
  const sent = await tgSend(a.telegram_chat_id, `${text}\n\n${coach}`);
  let files: string | null = null;
  if (sent && b?.files) {
    const ctx: Ctx = { admin, athleteId, name: (pr as { full_name?: string | null } | null)?.full_name ?? "atleta", lang: "it", coach };
    try { files = await callTool(ctx, "send_workout_files", { when: b.files }); } catch (e) { files = `errore: ${(e as Error).message}`; }
  }
  return NextResponse.json({ ok: sent, coach, files });
}
