"use client";
// Post Instagram incorporato dall'originale: il contenuto resta su Instagram, qui c'è solo
// il riquadro ufficiale. Lo script di Instagram si carica una volta, quando serve.
import { useEffect } from "react";

declare global { interface Window { instgrm?: { Embeds: { process: () => void } } } }

export default function IgEmbed({ urls }: { urls: string[] }) {
  useEffect(() => {
    if (!urls.length) return;
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    if (document.getElementById("ig-embed-js")) return;
    const s = document.createElement("script");
    s.id = "ig-embed-js"; s.async = true; s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
  }, [urls]);
  return (
    <div className="ld-mag-ig">
      {urls.map((u) => (
        <blockquote key={u} className="instagram-media" data-instgrm-permalink={u} data-instgrm-version="14" data-instgrm-captioned>
          <a href={u} target="_blank" rel="noopener nofollow">{u}</a>
        </blockquote>
      ))}
    </div>
  );
}
