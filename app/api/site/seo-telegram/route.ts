// Manda a Marco su Telegram il resoconto del giro giornaliero SEO/GEO. Accesso: CRON_SECRET o token ops.
// Il testo lo scrive l'attività programmata di Claude in seo_daily_log (telegram_text) verso le 07:10;
// questo cron passa alle 07:45 (ora solare italiana) e manda le righe non ancora inviate. Se la riga di
// oggi manca, manda comunque i numeri di Search Console che ha, e dice che il giro non ha scritto.
//   &dry=1   non manda nulla: mostra il testo
import { NextResponse } from "next/server";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

async function telegram(text: string): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return "skipped";
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }) });
  return r.ok ? "sent" : `error ${r.status}`;
}

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const db = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data: rows, error } = await db.from("seo_daily_log").select("day,telegram_text").is("telegram_sent_at", null).not("telegram_text", "is", null).order("day").limit(3);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const out: { day: string; status: string }[] = [];
  for (const r of (rows ?? []) as { day: string; telegram_text: string }[]) {
    const status = dry ? "dry" : await telegram(r.telegram_text);
    if (status === "sent") await db.from("seo_daily_log").update({ telegram_sent_at: new Date().toISOString() }).eq("day", r.day);
    out.push({ day: r.day, status });
  }
  const { data: mine } = await db.from("seo_daily_log").select("day").eq("day", today).maybeSingle();
  if (!mine) {
    const { data: g } = await db.from("gsc_site_daily").select("day,clicks,impressions").order("day", { ascending: false }).limit(7);
    const week = (g ?? []) as { day: string; clicks: number; impressions: number }[];
    const { data: run } = await db.from("gsc_runs").select("ran_at,ok").order("id", { ascending: false }).limit(1);
    const last = (run ?? [])[0] as { ran_at: string; ok: boolean } | undefined;
    const text = `24/7 Coach · SEO ${today}\nIl giro giornaliero di Claude oggi non ha scritto il resoconto.\nGoogle ultimi 7 giorni con dati: ${week.reduce((t, x) => t + x.clicks, 0)} clic, ${week.reduce((t, x) => t + x.impressions, 0)} impression (ultimo giorno ${week[0]?.day ?? "n.d."}).\nCron Search Console: ${last ? `${last.ok ? "ok" : "in errore"} alle ${last.ran_at.slice(11, 16)} UTC` : "mai girato"}.`;
    const status = dry ? "dry" : await telegram(text);
    if (status === "sent") await db.from("seo_daily_log").insert({ day: today, work: "giro non eseguito", telegram_text: text, telegram_sent_at: new Date().toISOString() });
    out.push({ day: today, status: `fallback ${status}` });
  }
  return NextResponse.json({ ok: out.every((o) => !o.status.includes("error")), sent: out });
}
