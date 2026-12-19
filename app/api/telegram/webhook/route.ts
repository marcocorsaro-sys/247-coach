// Webhook del bot Telegram @Coachai247_bot: chi lo avvia (link dall'app o
// dall'email di benvenuto) riceve la guida passo-passo per collegare Intervals.
// Telegram firma ogni chiamata con l'header X-Telegram-Bot-Api-Secret-Token.
import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiAthleteIds } from "@/lib/server/appScope";
import { coachName, handleCoachMessage } from "@/lib/ai/coachMessage";
import { eveningMessage, tgSend, todayMessage } from "@/lib/notify/athlete";
import { loadReadiness } from "@/lib/server/readiness";
import { agentEnabled, runAgent } from "@/lib/ai/agent";
import { ACTIVITY_FILE_MAX, ACTIVITY_FILE_RE, describeUploaded, uploadAthleteActivity } from "@/lib/server/activityUpload";

export const maxDuration = 300;

const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://247coachai.com";

const GUIDE = [
  "🏁 *Ciao! Sono il bot di 24/7 Coach.*",
  "Ecco come collegare *Intervals.icu*: è gratis e serve a due cose: leggere il tuo storico Garmin/Strava e mandare gli allenamenti del piano sul tuo orologio.",
  "",
  "*1. Crea l'account* → https://intervals.icu (Sign up, anche con Google)",
  "*2. Collega il dispositivo* → icona ingranaggio *Settings* → *Connections* → *Connect* su Garmin (o Strava, Coros, Polar, Suunto). Per Garmin spunta anche *Upload planned workouts*.",
  "*3. Aspetta l'import* dello storico: qualche minuto, a volte fino a mezz'ora.",
  "*4. Copia la API key* → sempre in *Settings*, in fondo: *Developer Settings* → *Generate API Key*.",
  "*5. Incollala nell'app* → " + APP + "/onboarding#intervals (sezione 5) e premi *Salva i miei dati*. L'Athlete ID è facoltativo.",
  "",
  "Fatto questo leggo i tuoi allenamenti veri e il piano parte dai tuoi dati. Se ti blocchi, rispondi qui con cosa vedi a schermo 👇",
].join("\n");

const GUIDE_EN = [
  "🏁 *Hi! I'm the 24/7 Coach bot.*",
  "Here's how to connect *Intervals.icu*: it's free and does two things: reads your Garmin/Strava history and sends your plan's workouts to your watch.",
  "",
  "*1. Create an account* → https://intervals.icu (Sign up, Google works too)",
  "*2. Connect your device* → gear icon *Settings* → *Connections* → *Connect* on Garmin (or Strava, Coros, Polar, Suunto). For Garmin also tick *Upload planned workouts*.",
  "*3. Wait for the import* of your history: a few minutes, sometimes up to half an hour.",
  "*4. Copy your API key* → still in *Settings*, at the bottom: *Developer Settings* → *Generate API Key*.",
  "*5. Paste it in the app* → " + APP + "/onboarding#intervals (section 5) and press *Save*. The Athlete ID is optional.",
  "",
  "Then I read your real workouts and your plan starts from your data. If you get stuck, reply here with what you see on screen 👇",
].join("\n");

async function send(chatId: number, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown", disable_web_page_preview: true }),
  }).catch(() => {});
}

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const upd = (await req.json().catch(() => null)) as { message?: { chat?: { id: number; first_name?: string; username?: string }; from?: { language_code?: string }; text?: string; caption?: string; document?: { file_id: string; file_name?: string; file_size?: number } } } | null;
  const msg = upd?.message;
  const chatId = msg?.chat?.id;
  if (!chatId) return NextResponse.json({ ok: true });
  const text = (msg?.text ?? "").trim();
  const owner = process.env.TELEGRAM_CHAT_ID;
  const en = !(msg?.from?.language_code ?? "it").toLowerCase().startsWith("it");

  const admin = createAdminClient();
  const who = [msg?.chat?.first_name, msg?.chat?.username ? `@${msg.chat.username}` : null].filter(Boolean).join(" ");

  // 1) Collegamento dall'app: /start l_<token personale> → questa chat diventa il canale del coach.
  const link = text.match(/^\/start\s+l_([0-9a-f-]{36})/i);
  if (link) {
    const { data: p } = await admin.from("profiles").select("id, full_name").eq("mcp_token" as never, link[1]).maybeSingle();
    const prof = p as { id: string; full_name: string | null } | null;
    if (prof && (await aiAthleteIds()).has(prof.id)) {
      await admin.from("ai_athlete_profiles").update({ telegram_chat_id: null } as never).eq("telegram_chat_id" as never, chatId);
      await admin.from("ai_athlete_profiles").update({ telegram_chat_id: chatId } as never).eq("athlete_id", prof.id);
      const coach = await coachName(prof.id);
      await send(chatId, en
        ? `✅ *Connected!* I'm ${coach}, your coach on 24/7 Coach.\n\nEvery evening I'll send you tomorrow's workout, and I'll tell you here whenever I change your plan.\nWrite to me here like in the app: how a workout went, if you're tired, if you're travelling.\n\nCommands: /domani tomorrow's workout · /oggi today · /stato readiness`
        : `✅ *Collegato!* Sono ${coach}, il tuo coach su 24/7 Coach.\n\nOgni sera ti mando l'allenamento di domani e ti avviso qui quando cambio la tabella.\nScrivimi qui come nell'app: com'è andato un allenamento, se sei stanco, se sei in viaggio.\n\nComandi: /domani allenamento di domani · /oggi oggi · /stato prontezza`);
      if (owner) await send(Number(owner), `🔗 ${prof.full_name ?? who} ha collegato Telegram al coach`);
    } else {
      await send(chatId, en ? "This link is not valid anymore: open the app and tap the Telegram button again." : "Questo link non è più valido: apri l'app e premi di nuovo il bottone Telegram.");
    }
    return NextResponse.json({ ok: true });
  }

  // 2) Chat già collegata a un atleta: comandi o messaggio al coach.
  const { data: linked } = await admin.from("ai_athlete_profiles").select("athlete_id").eq("telegram_chat_id" as never, chatId).maybeSingle();
  const athleteId = (linked as { athlete_id?: string } | null)?.athlete_id;

  // 2a) L'atleta manda un file di attività (.fit, .tcx, .gpx, anche .zip/.gz): il coach
  // lo carica su Intervals.icu al posto suo e sincronizza. Serve quando l'attività non
  // arriva da sola (Zwift o Garmin non collegati a Intervals, collegamento caduto).
  const doc = msg?.document;
  if (athleteId && doc) {
    const fileName = doc.file_name ?? "attivita.fit";
    const caption = (msg?.caption ?? "").trim();
    after(async () => {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      let outcome = "";
      try {
        if (!ACTIVITY_FILE_RE.test(fileName)) {
          outcome = "formato non valido";
          await send(chatId, en
            ? "I can load a workout file to Intervals for you, but I need the activity file: .fit (or .tcx, .gpx, also zipped). Send it here as a file."
            : "Posso caricare io l'allenamento su Intervals, ma mi serve il file dell'attività: .fit (oppure .tcx, .gpx, anche dentro uno .zip). Mandamelo qui come file.");
          return;
        }
        if ((doc.file_size ?? 0) > ACTIVITY_FILE_MAX) {
          outcome = "file troppo grande";
          await send(chatId, en ? "This file is too big for me (max 20 MB). Send the single activity's .fit file." : "Questo file è troppo grande (massimo 20 MB). Mandami il .fit della singola attività.");
          return;
        }
        await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, action: "upload_document" }) }).catch(() => {});
        const meta = (await (await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(doc.file_id)}`)).json().catch(() => null)) as { result?: { file_path?: string } } | null;
        const path = meta?.result?.file_path;
        const fileRes = path ? await fetch(`https://api.telegram.org/file/bot${token}/${path}`) : null;
        if (!fileRes?.ok) throw new Error("download da Telegram non riuscito");
        const bytes = new Uint8Array(await fileRes.arrayBuffer());
        const r = await uploadAthleteActivity(admin as never, athleteId, bytes, fileName);
        if (r.ok) {
          const lines = r.activities.map((a) => `• ${describeUploaded(a, en)}`).join("\n");
          outcome = `${r.created ? "caricato" : "già presente"} su Intervals${lines ? `\n${lines}` : ""}`;
          const head = r.created
            ? (en ? "✅ Done: I've uploaded it to Intervals.icu for you." : "✅ Fatto: l'ho caricato io su Intervals.icu.")
            : (en ? "This activity was already on Intervals.icu: nothing duplicated." : "Questa attività era già su Intervals.icu: nessun doppione.");
          const tail = lines
            ? (en ? "Now I can see it too: I'll look at it and write you my comment." : "Adesso la vedo anch'io: la guardo e ti scrivo il mio commento.")
            : (en ? "Intervals is still processing it: I'll see it at the next sync." : "Intervals la sta ancora elaborando: la vedo al prossimo sync.");
          await tgSend(chatId, [head, lines.replace(/&/g, "&amp;").replace(/</g, "&lt;"), tail].filter(Boolean).join("\n\n"));
          // Se insieme al file ha scritto qualcosa, quel messaggio va al coach come sempre.
          if (caption.length > 1) {
            const cr = await handleCoachMessage(athleteId, caption.slice(0, 4000), "telegram").catch(() => null);
            if (cr) await tgSend(chatId, cr.reply.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
          }
        } else {
          outcome = `non caricato (${r.reason}${r.detail ? `: ${r.detail}` : ""})`;
          const why: Record<typeof r.reason, [string, string]> = {
            format: ["Mi serve il file dell'attività: .fit (oppure .tcx, .gpx, anche dentro uno .zip).", "I need the activity file: .fit (or .tcx, .gpx, also zipped)."],
            size: ["Il file è vuoto o troppo grande (massimo 20 MB).", "The file is empty or too big (max 20 MB)."],
            noconn: [`Per caricarlo devo avere il tuo Intervals.icu collegato: fallo qui → ${APP}/atleta#dispositivi e poi rimandami il file.`, `To upload it I need your Intervals.icu connected: do it here → ${APP}/atleta#dispositivi then send me the file again.`],
            rejected: ["Il file è arrivato ma Intervals non lo legge: dentro non trova i dati registrati dell'allenamento. Proviamo così: dal sito connect.garmin.com apri l'attività → ingranaggio → Esporta originale, e mandami qui in chat lo .zip così com'è (è la strada che funziona anche per le attività di Zwift). Lo carico io. Intanto passo il file al team per capire cosa non va.", "The file arrived but Intervals can't read it: it finds no recorded workout data inside. Let's try this: on connect.garmin.com open the activity → gear icon → Export Original, and send me the .zip here as it is (it works for Zwift activities too). I'll upload it. Meanwhile I'm passing the file to the team to see what's wrong."],
            error: ["Non sono riuscito a caricarlo su Intervals adesso: riprova tra qualche minuto, intanto avviso il team.", "I couldn't upload it to Intervals right now: try again in a few minutes, I'm telling the team meanwhile."],
          };
          await send(chatId, why[r.reason][en ? 1 : 0]);
        }
      } catch (e) {
        outcome = `errore: ${(e as Error).message}`;
        console.error("[telegram-upload]", (e as Error).message);
        await send(chatId, en ? "I couldn't upload it right now: try again in a few minutes." : "Non sono riuscito a caricarlo adesso: riprova tra qualche minuto.");
      } finally {
        if (owner && String(chatId) !== owner) await tgSend(Number(owner), `📎 ${who || chatId} → coach: file ${fileName.replace(/</g, "&lt;")} → ${outcome.replace(/</g, "&lt;")}`.slice(0, 3500));
      }
    });
    return NextResponse.json({ ok: true });
  }

  if (athleteId && text) {
    if (/^\/(domani|tomorrow)/i.test(text)) {
      const m = await eveningMessage(athleteId);
      if (m) await tgSend(chatId, m.text);
    } else if (/^\/(oggi|today)/i.test(text)) {
      const m = await todayMessage(athleteId);
      await tgSend(chatId, m);
    } else if (/^\/(stato|status|prontezza)/i.test(text)) {
      const r = await loadReadiness(admin as never, athleteId).catch(() => null);
      await tgSend(chatId, r ? `<b>${r.score}/100 · ${r.level}</b>\n${r.advice}\n\n${r.factors.map((f) => `• ${f.label}: ${f.value} (${f.note})`).join("\n")}` : "Nessun dato di benessere ancora (serve Garmin collegato a Intervals.icu).");
    } else if (/^\/start/i.test(text)) {
      await send(chatId, en ? GUIDE_EN : GUIDE);
    } else if (agentEnabled(athleteId)) {
      // Agente sperimentale (solo atleti in TELEGRAM_AGENT_ATHLETE_IDS): risponde dopo
      // aver risposto 200 a Telegram, così non rimanda l'aggiornamento. Se fallisce
      // il messaggio passa al coach come prima.
      after(async () => {
        const typing = () => fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, action: "typing" }) }).catch(() => {});
        await typing();
        const keepTyping = setInterval(typing, 4500);
        try {
          const reply = await runAgent(athleteId, text.slice(0, 4000));
          await tgSend(chatId, reply.slice(0, 3900).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
        } catch (e) {
          console.error("[telegram-agent]", (e as Error).message);
          try {
            const r = await handleCoachMessage(athleteId, text.slice(0, 4000), "telegram");
            await tgSend(chatId, r.reply.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
          } catch {
            await send(chatId, en ? "Sorry, something went wrong: try again in a minute." : "Scusa, qualcosa è andato storto: riprova tra un minuto.");
          }
        } finally {
          clearInterval(keepTyping);
        }
      });
    } else {
      await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, action: "typing" }) }).catch(() => {});
      try {
        const r = await handleCoachMessage(athleteId, text.slice(0, 4000), "telegram");
        const what = r.decision === "now" ? (en ? "\n\n🔄 I'm updating your plan from tomorrow: you'll get a message here when it's ready." : "\n\n🔄 Sto aggiornando la tabella da domani: ti scrivo qui quando è pronta.") : r.decision === "sunday" ? (en ? "\n\n🗓 I'll factor it into Sunday's review." : "\n\n🗓 Ne tengo conto nella revisione di domenica.") : "";
        await tgSend(chatId, `${r.reply.replace(/&/g, "&amp;").replace(/</g, "&lt;")}${what}`);
      } catch {
        await send(chatId, en ? "Sorry, something went wrong: try again in a minute." : "Scusa, qualcosa è andato storto: riprova tra un minuto.");
      }
    }
    if (owner && String(chatId) !== owner) await send(Number(owner), `💬 ${who || chatId} → coach: ${text.slice(0, 500)}`);
    return NextResponse.json({ ok: true });
  }

  if (text.startsWith("/start") || /intervals|guida|help|aiuto/i.test(text)) {
    await send(chatId, en ? GUIDE_EN : GUIDE);
  } else if (String(chatId) !== owner) {
    await send(chatId, en ? "Thanks! I've passed your message to the team, we'll reply here. To see the Intervals guide again type /start" : "Grazie! Ho girato il tuo messaggio al team, ti rispondiamo qui. Per rivedere la guida Intervals scrivi /start");
  }
  // Ogni messaggio di un atleta arriva anche al titolare.
  if (owner && String(chatId) !== owner) {
    await send(Number(owner), `💬 Telegram da ${who || chatId}: ${text.slice(0, 500)}`);
  }
  return NextResponse.json({ ok: true });
}
