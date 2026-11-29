// Segnala a IndexNow (Bing, Yandex, Seznam) gli indirizzi del sito (solo con il token ops).
//   GET ?token=…                 tutta la sitemap principale, a blocchi di 10.000
//   GET ?token=…&url=/it/…       un solo indirizzo (ripetibile: &url=…&url=…)
// La chiave è quella generata in Bing Webmaster Tools, pubblicata in /public.
import { NextResponse } from "next/server";
import { opsAuthorized } from "@/lib/server/opsAuth";
import sitemap from "@/app/sitemap";

export const maxDuration = 120;
const KEY = "f4ffc00a15b148158a7933c1632db63c";
const HOST = "247coachai.com";

export async function GET(req: Request) {
  if (!(await opsAuthorized(req))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const u = new URL(req.url);
  const one = u.searchParams.getAll("url").map((p) => (p.startsWith("http") ? p : `https://${HOST}${p.startsWith("/") ? p : `/${p}`}`)).filter((x) => x.startsWith(`https://${HOST}/`));
  const urls = one.length ? one : (await sitemap()).map((e) => e.url.replace(/&amp;/g, "&")).filter((x) => x.startsWith(`https://${HOST}`));
  const out: { n: number; status: number; body: string }[] = [];
  for (let i = 0; i < urls.length; i += 10000) {
    const batch = urls.slice(i, i + 10000);
    const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: batch }) });
    out.push({ n: batch.length, status: r.status, body: (await r.text()).slice(0, 200) });
  }
  return NextResponse.json({ ok: out.every((o) => o.status === 200 || o.status === 202), total: urls.length, batches: out });
}
