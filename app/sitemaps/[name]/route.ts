// File della sitemap per tipo di contenuto: /sitemaps/static.xml, /sitemaps/races-en.xml,
// /sitemaps/facets-de.xml, /sitemaps/magazine.xml, /sitemaps/results.xml.
// L'elenco è in /sitemap.xml; il contenuto si costruisce in app/sitemaps/_lib/build.ts.
// Si generano alla prima richiesta e restano in cache un'ora: nessun carico sul database al deploy.
import { SITEMAPS_ON, childEntries, urlsetXml, xmlResponse } from "../_lib/build";

export const revalidate = 3600;
export const maxDuration = 60;

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!SITEMAPS_ON) return new Response("not found", { status: 404 });
  const { name } = await params;
  const m = /^([a-z]+(?:-[a-z]{2})?)\.xml$/.exec(name);
  const entries = m ? await childEntries(m[1]) : null;
  if (!entries) return new Response("not found", { status: 404 });
  return xmlResponse(urlsetXml(entries));
}
