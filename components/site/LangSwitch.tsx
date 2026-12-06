"use client";
// Selettore lingua: un <details> con link veri (<a href hreflang>) alla stessa pagina
// nelle altre lingue, così i motori di ricerca li seguono e funziona anche senza
// JavaScript. Al clic salva la scelta in un cookie (letto dal middleware per il
// redirect da /). Aggiorna <html lang>.
import { useEffect, useRef } from "react";

export default function LangSwitch({ lang, langs, label = "Language" }: { lang: string; langs: { code: string; name: string; href: string }[]; label?: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const close = (e: Event) => {
      const d = box.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, []);
  return (
    <details className="ld-langs" ref={box}>
      <summary className="ld-lang" aria-label={label}>{lang.toUpperCase()}</summary>
      <ul>
        {langs.map((l) => (
          <li key={l.code}>
            <a href={l.href} hrefLang={l.code} lang={l.code} aria-current={l.code === lang ? "page" : undefined}
              onClick={() => { document.cookie = `site_lang=${l.code}; path=/; max-age=31536000; samesite=lax`; }}>
              {l.code.toUpperCase()} · {l.name}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
