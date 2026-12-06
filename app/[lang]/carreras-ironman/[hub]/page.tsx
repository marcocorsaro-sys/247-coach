// Hub del catalogo gare: paese, continente, mese, distanza, classifiche (segmento "carreras-ironman"). Il codice è in components/site/HubPages.
import type { Metadata } from "next";
import { HubPage, hubMetadata } from "@/components/site/HubPages";

export const revalidate = 3600;
export function generateStaticParams() { return []; }
type Props = { params: Promise<{ lang: string; hub: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const p = await params; return hubMetadata(p.lang, p.hub); }
export default async function Page({ params }: Props) {
  const p = await params;
  return <HubPage lang={p.lang} seg="carreras-ironman" slug={p.hub} />;
}
