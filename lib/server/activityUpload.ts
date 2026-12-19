// ============================================================================
// Caricamento manuale di un'attività SVOLTA su Intervals.icu a nome dell'atleta
// (24/7 Coach): l'atleta manda il file .fit al coach (in chat Telegram) o lo
// carica dall'app, noi lo passiamo a Intervals con la sua API key e subito dopo
// sincronizziamo, così il coach la vede come ogni altra attività.
// Serve quando l'attività non arriva da sola (Zwift/Garmin non collegati a
// Intervals, collegamento caduto).
// ============================================================================
import { uploadActivityFile } from "@/lib/intervals/api";
import { loadIntervalsConnection } from "@/lib/server/intervals";
import { syncIcuActivities } from "@/lib/server/icuSync";
import { createAdminClient } from "@/lib/supabase/admin";

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Formati che Intervals accetta (anche compressi). */
export const ACTIVITY_FILE_RE = /\.(fit|tcx|gpx)(\.gz)?$|\.zip$/i;
export const ACTIVITY_FILE_MAX = 20 * 1024 * 1024; // limite di download dei bot Telegram

export type UploadedActivity = { name: string | null; discipline: string; start_date: string | null; distance_m: number | null; moving_time_s: number | null; average_watts: number | null; average_heartrate: number | null };
export type ActivityUploadResult =
  | { ok: true; created: boolean; activities: UploadedActivity[] }
  | { ok: false; reason: "format" | "size" | "noconn" | "rejected" | "error"; detail?: string };

export async function uploadAthleteActivity(db: Db, athleteId: string, bytes: Uint8Array, filename: string): Promise<ActivityUploadResult> {
  const name = (filename || "attivita.fit").replace(/[^\w.\- ]+/g, "_").slice(-120);
  if (!ACTIVITY_FILE_RE.test(name)) return { ok: false, reason: "format" };
  if (!bytes.length || bytes.length > ACTIVITY_FILE_MAX) return { ok: false, reason: "size" };
  const conn = await loadIntervalsConnection(db as never, athleteId);
  if (!conn?.api_key) return { ok: false, reason: "noconn" };

  const up = await uploadActivityFile({ intervals_athlete_id: conn.intervals_athlete_id, api_key: conn.api_key }, bytes, name);
  if (!up.ok) {
    const rejected = up.status >= 400 && up.status < 500 && up.status !== 401 && up.status !== 403;
    // File rifiutato da Intervals: ne teniamo copia in uno spazio privato (solo service
    // role) per capire cosa non va. Se il salvataggio fallisce si va avanti lo stesso.
    if (rejected) {
      try {
        const key = `${athleteId}/${new Date().toISOString().replace(/[:.]/g, "-")}_${name.replace(/\s+/g, "_")}`;
        await createAdminClient().storage.from("rejected-activities").upload(key, bytes, { contentType: "application/octet-stream", upsert: true });
      } catch (e) {
        console.error("[activity-upload] copia del file rifiutato non salvata", (e as Error).message);
      }
    }
    // 4xx = file non leggibile da Intervals (non è un'attività, file rovinato); il resto è un guasto.
    return { ok: false, reason: rejected ? "rejected" : "error", detail: `${bytes.length} byte · HTTP ${up.status}: ${(up.detail ?? "").slice(0, 200)}` };
  }

  // Intervals elabora il file in pochi secondi: sincronizziamo finché l'attività compare.
  let activities: UploadedActivity[] = [];
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 4000));
    await syncIcuActivities(db as never, athleteId, conn, 30).catch(() => null);
    if (!up.ids.length) break;
    const { data } = await db.from("icu_activities").select("name, discipline, start_date, distance_m, moving_time_s, average_watts, average_heartrate").eq("athlete_id", athleteId).in("icu_activity_id", up.ids);
    activities = (data ?? []) as UploadedActivity[];
    if (activities.length && activities.every((a) => a.moving_time_s || a.distance_m)) break;
  }
  return { ok: true, created: up.created, activities };
}

const DISC: Record<string, [string, string]> = { swim: ["Nuoto", "Swim"], bike: ["Bici", "Ride"], run: ["Corsa", "Run"], athletics: ["Forza", "Strength"], other: ["Attività", "Activity"] };

/** Una riga leggibile per attività: "Bici · Zwift FTP test · 19/12 08:10 · 45' · 21,3 km · 214 W · FC 152". */
export function describeUploaded(a: UploadedActivity, en = false): string {
  const t = a.moving_time_s ? Math.round(a.moving_time_s / 60) : 0;
  const dur = t >= 60 ? `${Math.floor(t / 60)}h${String(t % 60).padStart(2, "0")}` : t ? `${t}'` : "";
  const d = a.start_date ? `${a.start_date.slice(8, 10)}/${a.start_date.slice(5, 7)} ${a.start_date.slice(11, 16)}` : "";
  return [
    (DISC[a.discipline] ?? DISC.other)[en ? 1 : 0],
    a.name ?? "",
    d,
    dur,
    a.distance_m ? `${(a.distance_m / 1000).toFixed(1).replace(".", en ? "." : ",")} km` : "",
    a.average_watts ? `${Math.round(a.average_watts)} W` : "",
    a.average_heartrate ? `${en ? "HR" : "FC"} ${Math.round(a.average_heartrate)}` : "",
  ].filter(Boolean).join(" · ");
}
