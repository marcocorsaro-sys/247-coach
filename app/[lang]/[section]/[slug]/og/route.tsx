// Immagine di condivisione di una gara (1200×630), generata dai dati della scheda:
// nome, data, luogo e le tre distanze. Usata da scheda, facet e articoli come og:image.
// Se la gara non si trova o il database non risponde resta l'immagine generica del sito.
import { ImageResponse } from "next/og";
import { isLang, LOCALE, type Lang } from "@/lib/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import { resolveRaceSlug, type Race } from "@/lib/site/races";
import { raceName, racePlace } from "@/lib/site/raceSeo";

export const revalidate = 86400;
const size = { width: 1200, height: 630 };

type Card = { kicker: string; title: string; sub: string; legs: { v: string; l: string }[] };
const GENERIC: Card = { kicker: "24/7 COACH", title: "Race guides", sub: "Courses, splits, travel and AI training plans for every Ironman and 70.3", legs: [] };

async function card(lang: Lang, seg: string): Promise<Card> {
  try {
    const slug = await resolveRaceSlug(seg);
    if (!slug) return GENERIC;
    const sb = createPublicClient();
    const { data } = await sb.from("event_races").select("id,series,distance,name,city,region,country,race_date,swim_km,bike_km,bike_dplus_m,run_km").eq("slug", slug).eq("status", "published").maybeSingle();
    const r = data as (Pick<Race, "id" | "series" | "distance" | "name" | "city" | "region" | "country" | "race_date" | "swim_km" | "bike_km" | "bike_dplus_m" | "run_km">) | null;
    if (!r) return GENERIC;
    const [{ data: tr }, { data: fx }] = await Promise.all([
      lang === "it" ? Promise.resolve({ data: null }) : sb.from("event_race_translations").select("name").eq("race_id", r.id).eq("lang", lang).maybeSingle(),
      sb.from("event_race_facts").select("geo_label").eq("race_id", r.id).maybeSingle(),
    ]);
    const name = (tr as { name?: string | null } | null)?.name || r.name;
    const loc = LOCALE[lang];
    const km = (n: number | null) => (n == null ? "" : `${Number(n).toLocaleString(loc, { maximumFractionDigits: 1 })} km`);
    const date = r.race_date ? new Date(`${r.race_date}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
    return {
      kicker: `24/7 COACH · ${r.distance === "half" ? "70.3" : "FULL DISTANCE"}`,
      title: raceName({ ...r, name }),
      sub: [date, racePlace(r, lang, (fx as { geo_label?: string | null } | null)?.geo_label).label].filter(Boolean).join(" · "),
      legs: [
        { v: km(r.swim_km), l: "SWIM" },
        { v: km(r.bike_km), l: r.bike_dplus_m != null ? `BIKE · ${r.bike_dplus_m.toLocaleString(loc)} m D+` : "BIKE" },
        { v: km(r.run_km), l: "RUN" },
      ].filter((x) => x.v),
    };
  } catch {
    return GENERIC;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  const c = await card(isLang(lang) ? lang : "en", slug);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0d0b09", color: "#f4efe8", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 6, color: "#ff6a1a", fontWeight: 800 }}>{c.kicker}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: c.title.length > 26 ? 68 : 92, fontWeight: 900, lineHeight: 1.02, textTransform: "uppercase" }}>{c.title}</div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 34, color: "#b8ad9f" }}>{c.sub}</div>
        </div>
        {c.legs.length ? (
          <div style={{ display: "flex" }}>
            {c.legs.map((x) => (
              <div key={x.l} style={{ display: "flex", flexDirection: "column", marginRight: 64 }}>
                <div style={{ display: "flex", fontSize: 54, fontWeight: 900, color: "#ff6a1a" }}>{x.v}</div>
                <div style={{ display: "flex", fontSize: 22, letterSpacing: 3, color: "#b8ad9f" }}>{x.l}</div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 54, fontWeight: 900, color: "#ff6a1a", textTransform: "uppercase" }}>swim · bike · run</div>
        )}
      </div>
    ),
    { ...size, headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}
