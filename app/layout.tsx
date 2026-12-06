import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import ViewAsGlobal from "@/components/ViewAsGlobal";
import { APP_TITLE, APP_DESCRIPTION, IS_AI_APP } from "@/lib/branding";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? (IS_AI_APP ? "https://247coachai.com" : "https://irene-coletto-tabella.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  applicationName: IS_AI_APP ? "24/7 Coach" : undefined,
  openGraph: { siteName: IS_AI_APP ? "24/7 Coach" : "Tabella", locale: "it_IT", type: "website" },
  // Google Search Console: il codice di verifica arriva dalla variabile su Vercel.
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Lingua del documento: la dice l'indirizzo (/de/…, /en/…). Il layout radice non conosce [lang],
  // quindi la legge dall'intestazione x-site-lang che il middleware mette sulle pagine del sito
  // (solo il middleware: quella in arrivo dal client viene scartata). Così <html lang> è giusto già
  // nell'HTML, anche per i crawler che non eseguono JavaScript. Fuori dal sito (app, login) resta "it".
  // Nota: leggere le intestazioni rende la pagina dinamica, ma lo è già (ViewAsGlobal legge i cookie).
  const siteLang = (await headers()).get("x-site-lang");
  const htmlLang = siteLang && /^[a-z]{2}$/.test(siteLang) ? (siteLang === "no" ? "nb" : siteLang) : "it";
  return (
    <html lang={htmlLang} suppressHydrationWarning>
      <head>
        {/* Rete di sicurezza lato browser, se l'intestazione non arrivasse. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=location.pathname.split("/")[1];if(/^(en|it|de|fr|es|pt|nl|da|sv|no|fi|pl)$/.test(l))document.documentElement.lang=l==="no"?"nb":l;})();` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap"
          rel="stylesheet"
        />
        {IS_AI_APP ? (
          // Tema 24/7 Coach: Barlow + Barlow Condensed (pettorale / cartelli di gara)
          <link
            href="https://fonts.googleapis.com/css2?family=Barlow:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Barlow+Condensed:wght@600;700;800;900&display=swap"
            rel="stylesheet"
          />
        ) : null}
        {!IS_AI_APP ? (
          // Font del sito irenecolettocoaching.com (tema "Irene")
          <link
            href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600&family=Jost:wght@300;400;500;600;700&family=DM+Mono&display=swap"
            rel="stylesheet"
          />
        ) : null}
      </head>
      <body className={IS_AI_APP ? "theme-247" : "theme-irene"}>
        {children}
        <ViewAsGlobal />
        {/* Vercel Web Analytics: visite e pagine viste nel pannello del progetto. */}
        {IS_AI_APP ? <Analytics /> : null}
        {IS_AI_APP ? (
          // DataFast analytics: solo 247coachai.com (non la tabella di Irene).
          <Script
            src="https://datafa.st/js/script.js"
            data-website-id="dfid_Eu8S4LdzoHuFWuGIwxsru"
            data-domain="247coachai.com"
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}
