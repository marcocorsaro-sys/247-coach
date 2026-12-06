// Segnala a IndexNow (Bing, Yandex, Seznam, Naver) gli indirizzi del sito. Accesso: CRON_SECRET
// (cron Vercel, intestazione Authorization) oppure il token ops.
//   GET ?hours=26                solo le pagine nuove o cambiate nelle ultime 26 ore (cron giornaliero):
//                                gare, facet, articoli del magazine e traduzioni appena arrivate, in base
//                                al lastmod della sitemap; recap e risultati contano per 10 giorni, perché
//                                compaiono qualche giorno dopo la data della gara
//   GET ?token=…                 tutte le pagine delle sitemap (atleti esclusi), a blocchi di 10.000
//   GET ?token=…&url=/it/…       un solo indirizzo (ripetibile: &url=…&url=…)
//   &dry=1                       non invia nulla: mostra quanti indirizzi partirebbero e i primi 50
// La chiave è quella generata in Bing Webmaster Tools, pubblicata in /public.
import { NextResponse } from "next/server";
import { opsAuthorized } from "@/lib/server/opsAuth";
import { absUrl, allEntries } from "@/app/sitemaps/_lib/build";

export const maxDuration = 120;
const KEY = "f4ffc00a15b148158a7933c1632db63c";
const HOST = "247coachai.com";
const LATE_DAYS = 10;

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const u = new URL(req.url);
  const one = u.searchParams.getAll("url").map((p) => (p.startsWith("http") ? p : `https://${HOST}${p.startsWith("/") ? p : `/${p}`}`)).filter((x) => x.startsWith(`https://${HOST}/`));
  const hours = Number(u.searchParams.get("hours") ?? 0);
  let urls = one;
  if (!one.length) {
    let entries = await allEntries();
    if (hours > 0) {
      const now = Date.now(), since = now - hours * 3600e3, sinceLate = now - LATE_DAYS * 86400e3;
      entries = entries.filter((e) => { const t = e.lastmod ? Date.parse(e.lastmod) : NaN; return !Number.isNaN(t) && t <= now && t >= (e.late ? sinceLate : since); });
    }
    urls = [...new Set(entries.map((e) => absUrl(e.path)))].filter((x) => x.startsWith(`https://${HOST}`));
  }
  if (u.searchParams.get("dry") === "1") return NextResponse.json({ ok: true, dry: true, total: urls.length, sample: urls.slice(0, 50) });
  const out: { n: number; status: number; body: string }[] = [];
  for (let i = 0; i < urls.length; i += 10000) {
    const batch = urls.slice(i, i + 10000);
    const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: batch }) });
    out.push({ n: batch.length, status: r.status, body: (await r.text()).slice(0, 200) });
  }
  return NextResponse.json({ ok: out.every((o) => o.status === 200 || o.status === 202), total: urls.length, batches: out });
}
