// ============================================================================
// SEO multilingua: una pagina esiste "davvero" in una lingua solo se il suo
// contenuto è tradotto. Le versioni non tradotte (testo italiano dentro la
// cornice di un'altra lingua) sono duplicati: noindex,follow, fuori da hreflang
// e sitemap. Così Google non spreca la scansione su migliaia di copie identiche.
// Niente canonical verso la versione italiana: noindex + canonical verso un'altra
// URL sono segnali in conflitto (Google può portare il noindex sulla pagina di
// destinazione), e la pagina di destinazione è proprio quella che deve posizionarsi.
// ============================================================================
import type { Metadata } from "next";
import { createPublicClient } from "@/lib/supabase/public";
import { DEFAULT_LANG, LANGS, SOURCE_LANG, type Lang } from "@/lib/i18n/config";

type Tbl = "event_race_translations" | "event_race_article_translations" | "site_magazine_translations";
const KEY: Record<Tbl, string> = { event_race_translations: "race_id", event_race_article_translations: "article_id", site_magazine_translations: "post_id" };

/** Lingue in cui il contenuto esiste (sorgente + traduzioni presenti). */
export async function availableLangs(tbl: Tbl, id: string): Promise<Lang[]> {
  const { data } = await createPublicClient().from(tbl).select("lang").eq(KEY[tbl], id);
  const have = new Set<string>([SOURCE_LANG, ...((data ?? []) as { lang: string }[]).map((r) => r.lang)]);
  return LANGS.filter((l) => have.has(l));
}

/** Mappa id → lingue disponibili, per la sitemap (una query per tabella). */
export async function availableLangsMap(tbl: Tbl): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data } = await createPublicClient().from(tbl).select(`${KEY[tbl]},lang`).order(KEY[tbl]).order("lang").range(from, from + page - 1);
    const rows = (data ?? []) as unknown as Record<string, string>[];
    for (const r of rows) {
      const k = r[KEY[tbl]];
      if (!out.has(k)) out.set(k, new Set([SOURCE_LANG]));
      out.get(k)!.add(r.lang);
    }
    if (rows.length < page) break;
  }
  return out;
}

export function hasLang(map: Map<string, Set<string>>, id: string, lang: Lang): boolean {
  return lang === SOURCE_LANG || !!map.get(id)?.has(lang);
}

/** Come availableLangsMap, ma con la data dell'ultima traduzione: id → lingua → updated_at.
 *  Serve alla sitemap per il lastmod di ogni versione linguistica. La lingua sorgente non è
 *  nella mappa (la sua data è quella della riga originale). */
export async function translationDatesMap(tbl: Tbl): Promise<Map<string, Map<string, string>>> {
  const out = new Map<string, Map<string, string>>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data } = await createPublicClient().from(tbl).select(`${KEY[tbl]},lang,updated_at`).order(KEY[tbl]).order("lang").range(from, from + page - 1);
    const rows = (data ?? []) as unknown as Record<string, string>[];
    for (const r of rows) {
      const k = r[KEY[tbl]];
      if (!out.has(k)) out.set(k, new Map());
      out.get(k)!.set(r.lang, r.updated_at);
    }
    if (rows.length < page) break;
  }
  return out;
}

/** Lingua a cui punta x-default: l'inglese se la pagina è tradotta, altrimenti la sorgente. */
export function xDefaultLang(avail: readonly string[]): Lang {
  return avail.includes(DEFAULT_LANG) ? DEFAULT_LANG : SOURCE_LANG;
}

/** canonical, hreflang (solo lingue tradotte + x-default) e robots per una pagina.
 *  Pagina tradotta: canonical su se stessa e hreflang verso le altre lingue tradotte.
 *  Pagina non tradotta: solo noindex,follow (nessun canonical, nessun hreflang: non fa parte
 *  del gruppo di lingue e le altre versioni non la richiamano). */
export function seoFor(lang: Lang, avail: Lang[], pathFor: (l: Lang) => string): Pick<Metadata, "alternates" | "robots"> {
  if (!avail.includes(lang)) return { robots: { index: false, follow: true } };
  const languages: Record<string, string> = Object.fromEntries(avail.map((l) => [l, pathFor(l)]));
  languages["x-default"] = pathFor(xDefaultLang(avail));
  return { alternates: { canonical: pathFor(lang), languages } };
}
