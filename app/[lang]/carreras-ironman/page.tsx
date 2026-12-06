// Indice degli hub del catalogo gare (segmento "carreras-ironman"). Il codice è in components/site/HubPages.
import type { Metadata } from "next";
import { HubIndexPage, hubIndexMetadata } from "@/components/site/HubPages";

export const revalidate = 3600;
export function generateStaticParams() { return []; }
type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return hubIndexMetadata((await params).lang); }
export default async function Page({ params }: Props) {
  return <HubIndexPage lang={(await params).lang} seg="carreras-ironman" />;
}
