# 24/7 Coach: piano SEO/GEO e giro giornaliero

Scritto il 21/12/2026 con Marco. Lo legge ogni mattina l'attività programmata "247coachai: giro SEO/GEO
giornaliero". Chi lavora un punto della coda lo spunta qui, con la data, nello stesso commit.

## Obiettivo
1.000 visite al giorno su 247coachai.com e iscrizioni al coach (15 euro al mese dal 1/1/2027).

## Punto di partenza (dati al 21/12/2026)
- DataFast, 21/11-20/12: circa 454 visitatori; ChatGPT 219, diretto 177, Bing 23, Google 3. /registrati: 7.
- ChatGPT legge 2.400 pagine al mese per rispondere (home, pagine /registration, risultati) e manda 219 visite.
- Google, 28/10-19/12: 61 clic, 3.120 impression. Fino al 9/11 325-431 impression al giorno, dal 10/11 1-7.
  Il 97% delle impression era su indirizzi con l'anno (oggi 308 verso quelli senza anno).
- Google ha letto il sito una volta (31/10-2/11), quando le versioni in 11 lingue avevano testo italiano.
  Da allora quasi non scansiona: 6-22 richieste di Googlebot a settimana. Su 141 indirizzi ispezionati:
  103 sconosciuti (87 schede gara inglesi, le 12 pagine coach), 26 scansionati non indicizzati, 11 indicizzati.
  Per /en Google ha scelto / come canonica.
- Test del 6/12 su 100 prompt senza marchio: ChatGPT cita il sito in 29, Gemini in 0. Forti: acqua e meteo,
  risultati e classifiche. A zero: calendario per paese e mese, calcolatore e coach.
- Nessun link esterno.

## Dove sono i dati
- Supabase rtupetcwvvtzzqxdcjcq: gsc_site_daily, gsc_page_daily, gsc_query_daily, gsc_url_inspection,
  gsc_sitemaps, gsc_runs (cron Vercel /api/site/gsc, 04:10 UTC). Registro del giro: seo_daily_log.
  Prompt e risposte degli assistenti: seo_prompts, seo_prompt_tests.
- DataFast (connettore): sito 247coachai.com, id 6aeb006affd8e7cf55093c8f. Visite per sorgente, pagine,
  crawler AI (bot_traffic_summary, bot_traffic_pages con category answer_fetch).
- Telegram: /api/site/seo-telegram (06:45 UTC) manda a Marco il campo telegram_text di seo_daily_log.

## Regole
- Si lavora su main: ogni push va in produzione. Prima di ogni push: `npx tsc --noEmit` pulito, e la
  modifica riguarda solo il sito pubblico (app/[lang], lib/site, app/sitemaps, app/llms.txt, app/robots.ts,
  app/api/mcp, middleware per le sole regole del sito, docs). Mai toccare coach AI, tabelle, pagamenti,
  autenticazione, dati degli atleti. Mai i dati o le rotte dell'app di Irene.
- Database: solo le tabelle seo_* in scrittura; gsc_* e il resto in sola lettura. Mai DROP, mai DELETE su altro.
- Una modifica al giorno, piccola e verificabile. Dopo il push controllare il deploy su Vercel e la pagina
  toccata; se il deploy fallisce o la pagina è rotta, revert subito e dirlo nel resoconto.
- Niente testo inventato: numeri e fatti delle gare vengono dai dati del sito. Il nome Ironman resta con il
  disclaimer di non affiliazione. Niente trattini lunghi nei testi.
- Le novità per gli atleti si annunciano con announceFeature (vedi CLAUDE.md); il lavoro SEO non è una novità
  per gli atleti e non si annuncia.

## Coda di lavoro (in ordine)
Fronte 1, farsi riscansionare da Google
- [x] 1.1 (22/12/2026) Sitemap principale al nucleo: gare, hub, coach, magazine, risultati per edizione. Atleti fuori
      dall'indice principale finché Googlebot non supera 500 richieste a settimana (il 22/12 erano 13).
      Interruttore: ATHLETES_IN_INDEX in app/sitemaps/_lib/build.ts.
- [x] 1.2 (23/12/2026) Conflitto / contro /en: la home canonica è /en. Redirect 308 da / (dal 6/12), canonical,
      x-default e sitemap dicevano già /en; restava il WebSite nei dati strutturati con url alla radice, ora
      punta alla home della lingua. Google ha letto /en l'ultima volta il 22/11, prima del redirect: serve
      una nuova scansione (richiesta a mano, vedi 1.6).
- [x] 1.3 (24/12/2026) Le 12 pagine coach raggiungibili con un link testuale dalla home e da ogni scheda gara, e
      presenti in sitemaps/static.xml con lastmod vero. I link c'erano già: il piede di ogni pagina (SiteShell)
      elenca le sei pagine coach della lingua. Mancava il lastmod: ora è COACH_UPDATED in lib/site/coach.ts
      (2026-12-06, ultima modifica ai testi), da aggiornare a mano quando i testi cambiano.
- [x] 1.4 (25/12/2026) Coda di ispezione: prima home per lingua, hub, pagine coach, schede gara inglesi; poi il resto.
      Le pagine chiave (home per lingua, elenco gare, calcolatore, calendario, mappa, pagine coach: una
      cinquantina) si ricontrollano a ogni giro, così si vede il giorno in cui Google le scansiona; il resto
      dei 150 controlli va agli indirizzi mai visti, in ordine di importanza, poi ai più vecchi. Prima le
      pagine chiave erano ferme al controllo del 21/12. Ordine in inspectionOrder (app/sitemaps/_lib/build.ts),
      usato da pickUrls in app/api/site/gsc/route.ts. Primo giro con il nuovo ordine: 26/12, 04:10 UTC.
- [x] 1.5 (26/12/2026) Elenco di 10 link esterni ottenibili, passato a Marco nel resoconto del 26/12 (seo_daily_log,
      campo work). I link li chiede lui. In ordine: 1) pagina LinkedIn 24/7 Coach, campo sito web; 2) profilo
      LinkedIn di Marco, sezione in primo piano; 3) Instagram @247coachai, link in bio verso /en; 4) sito di
      77OS Srl, se c'è, link nel piede; 5) descrizione dei bot Telegram @Coachraceai_bot e @Coachai247_bot;
      6) club Strava 24/7 Coach con il sito; 7) forum di Intervals.icu, presentazione dell'integrazione;
      8) registri dei server MCP pubblici, per /api/mcp/results; 9) directory di strumenti AI e Product Hunt;
      10) società di triathlon di Marco e forum (Slowtwitch, r/triathlon) per il calcolatore. Sono proposte:
      quali esistono davvero lo sa Marco.
- [ ] 1.6 Ogni giorno, nel resoconto, le 10 pagine da richiedere a mano in Search Console (Controllo URL,
      Richiedi indicizzazione), finché le pagine chiave non risultano scansionate.
Fronte 2, convertire il traffico agentico
- [ ] 2.1 Blocco citabile "piano per questa gara" sulle pagine /registration e sulle schede gara: settimane
      alla gara, quando iniziare, prima settimana tipo, link al coach con la gara già scelta.
      Nota del 26/12: settimane alla gara e link al coach con la gara scelta ci sono già (ServiceBridge in
      components/site/RaceLinks.tsx). Mancano "quando iniziare" e "prima settimana tipo": nei testi del sito
      non c'è una regola sulla durata del piano, e non si inventa. Serve da Marco: quante settimane dura il
      piano per 70.3 e per full, e una settimana tipo da mostrare. In attesa, si passa a 2.2.
- [x] 2.2 (29/12/2026) /.well-known/mcp.json, citazione del server MCP nelle pagine, /api/mcp/ ammesso in robots.txt.
      Fatto il 26/12: robots.txt ammette /api/mcp/results (solo il server pubblico; il connettore personale
      /api/mcp/<token> resta vietato). Restano: /.well-known/mcp.json (chiede una riga nell'elenco dei
      percorsi pubblici di lib/supabase/middleware.ts, che è il file dell'accesso: serve l'ok di Marco).
      Fatto il 27/12: citazione del server nella pagina dei risultati (/en/athletes e /it/atleti), blocco
      "Per gli assistenti AI" con l'indirizzo e gli strumenti; testi in ATH (lib/site/athletes.ts).
      Fatto il 29/12, con l'ok di Marco: /.well-known/mcp.json (app/.well-known/mcp.json/route.ts) descrive
      il server pubblico con indirizzo e strumenti presi da PUBLIC_TOOLS; una riga nell'elenco dei percorsi
      pubblici di lib/supabase/middleware.ts. Punto chiuso.
- [ ] 2.3 Strumenti MCP sulle gare (cerca per mese, clima, dislivello; iscrizione e prezzo; meteo) e
      anteprima piano con link di attivazione.
      Fatto il 28/12: primo strumento sulle gare nel server pubblico /api/mcp/results, find_races: cerca le
      gare in calendario per mese, paese, distanza, acqua del nuoto e dislivello massimo della bici, con data,
      città, dislivello e indirizzo della scheda (lib/site/publicTools.ts; citato in llms.txt).
      Fatto il 29/12: secondo strumento, get_race_info: per una gara della guida, stato dell'iscrizione e
      prezzi pubblicati dall'organizzatore, orari di partenza, tempi massimi, meteo storico del giorno di gara
      e temperatura dell'acqua, ognuno con l'indirizzo della pagina da citare. I dati sono quelli di
      event_race_facts, gli stessi delle pagine iscrizione e meteo; dove mancano il campo è nullo.
      Resta: anteprima piano con link di attivazione (dipende dalla durata del piano, vedi 2.1).
- [ ] 2.4 Versione markdown di ogni pagina (.md o Accept: text/markdown), elencata in llms.txt.
      Fatto il 30/12: prima parte, la scheda gara. Ogni scheda ha la versione markdown all'indirizzo
      della scheda più /md (per esempio /en/races/ironman-frankfurt/md), nelle 12 lingue: fatti chiave,
      percorso, split, consigli, viaggio, domande frequenti e link alle pagine di approfondimento, dagli
      stessi dati della pagina (lib/site/raceMarkdown.ts, app/[lang]/[section]/[slug]/md/route.ts).
      Risponde text/markdown con canonical alla scheda e noindex; citata in llms.txt.
      Fatto il 31/12: seconda parte, le cinque pagine di percorso sotto la gara (nuoto, bici, corsa, giorno
      gara, viaggio). Stesso indirizzo più /md (per esempio /en/races/ironman-frankfurt/bike-course/md):
      fatti del tratto, segmenti, fatti chiave, split, logistica e luoghi, guida, domande, dagli stessi
      dati della pagina (lib/site/facetMarkdown.ts, app/[lang]/[section]/[slug]/[article]/md/route.ts).
      Le domande e i fatti chiave per pagina ora stanno in lib/site/facets.ts, usati da pagina e markdown.
      Fatto il 1/1/2027: terza parte, le pagine dei dati sotto la gara: risultati, iscrizione e prezzi,
      meteo e acqua, tempi massimi. Stesso indirizzo più /md (per esempio
      /en/races/ironman-frankfurt/weather-and-water-temperature/md): numeri, tabelle, fonte e domande,
      dagli stessi dati della pagina (lib/site/dataMarkdown.ts, stessa rotta delle pagine di percorso).
      Le domande per pagina dei dati (DATA_FAQ_RX) ora stanno in lib/site/facets.ts.
      Fatto il 2/1/2027: quarta parte, la pagina dei negozi bici e meccanici sotto la gara. Stesso
      indirizzo più /md (per esempio /en/races/ironman-frankfurt/bike-shops-and-mechanics/md): per ogni
      negozio distanza, voto, riparazioni e noleggio, indirizzo, orari, telefono, sito e mappa, con la
      fonte, dagli stessi dati della pagina (lib/site/dataMarkdown.ts, MD_DATA_FACETS).
      Restano: recensioni e slot mondiali, hub, coach; Accept: text/markdown.
- [ ] 2.5 Obiettivo "iscrizione" in DataFast e lettura per sorgente.
- [ ] 2.6 Pagine hub per i prompt a zero: calendario per paese e mese, calcolatore e coach.
Poi, a coda finita: la "pagina del giorno" (vedi sotto).

## Il giro di ogni mattina
1. Controllo. Ultima riga di gsc_runs (ok?), ultimo giorno in gsc_site_daily, deploy di produzione READY.
2. Numeri. DataFast di ieri e ultimi 7 giorni contro i 7 precedenti: visitatori, sorgenti (ChatGPT, Google,
   Bing, diretto), visitatori di /registrati; letture answer_fetch e richieste di Googlebot. Google: clic e
   impression ultimi 7 giorni con dati. Indicizzazione: conteggio per coverage_state in gsc_url_inspection.
3. Lavoro. Il primo punto aperto della coda. A coda finita, la pagina del giorno: la più letta da ChatGPT
   senza blocco coach, oppure una pagina con impression tra 5ª e 15ª posizione, oppure una gara entro 120
   giorni; migliorare titolo, risposta in apertura, FAQ, blocco coach.
4. Test agentico. 10 prompt di seo_prompts a rotazione (i meno recenti), su ChatGPT e Gemini con Firecrawl
   (5 crediti a risposta, quindi 100 al giorno): cited, cited_url, concorrenti in seo_prompt_tests.
   Al primo giro creare seo_prompts con 100 prompt senza marchio: 40 inglese, 30 italiano, 15 tedesco,
   10 francese, 5 spagnolo; famiglie: percorso e dislivello, acqua e meteo, calendario per paese e mese,
   più veloci/facili/dure, risultati e classifiche, iscrizione/cut-off/viaggio/slot, calcolatore e coach.
5. Resoconto. Una riga in seo_daily_log (day, metrics, work, telegram_text) entro le 07:40 ora italiana.
   telegram_text: testo semplice, al massimo 1.200 caratteri, senza maiuscole gridate, link come URL su riga
   propria. Ordine: visite di ieri e settimana contro settimana, sorgenti, Google, indicizzazione, citazioni
   AI, cosa è stato fatto oggi, cosa serve da Marco. La domenica: confronto settimanale con l'obiettivo.

## Registro delle modifiche
- 21/12/2026: Search Console in Supabase, resoconto Telegram, reinvio settimanale della sitemap, questo piano.
- 22/12/2026: /sitemap.xml elenca solo il nucleo (static, gare, facet, magazine, risultati, hub); i 26 file
  degli atleti escono dall'indice ma restano raggiungibili (punto 1.1).
- 23/12/2026: dati strutturati della home, WebSite.url punta a /{lingua} e non più alla radice (punto 1.2).
- 24/12/2026: le 12 pagine coach in /sitemaps/static.xml hanno il lastmod (COACH_UPDATED, 2026-12-06) (punto 1.3).
- 25/12/2026: coda di ispezione di Search Console in ordine di importanza, pagine chiave ricontrollate ogni
  giorno (punto 1.4).
- 26/12/2026: robots.txt ammette /api/mcp/results, il server MCP pubblico dei risultati (prima parte del punto
  2.2); elenco dei 10 link esterni passato a Marco (punto 1.5); 2.1 in attesa di una scelta di Marco.
- 27/12/2026: la pagina dei risultati (/en/athletes, /it/atleti) cita il server MCP pubblico con indirizzo e
  strumenti (seconda parte del punto 2.2; resta /.well-known/mcp.json, in attesa di Marco).
- 28/12/2026: il server MCP pubblico ha lo strumento find_races, gare per mese, paese, distanza, acqua e
  dislivello bici (prima parte del punto 2.3).
- 29/12/2026: il server MCP pubblico ha lo strumento get_race_info, iscrizione e prezzi, orari, tempi massimi,
  meteo storico e acqua di una gara (seconda parte del punto 2.3).
- 29/12/2026: /.well-known/mcp.json pubblico, con l'ok di Marco (chiude il punto 2.2).
- 30/12/2026: ogni scheda gara ha la versione markdown all'indirizzo della scheda più /md, citata in
  llms.txt (prima parte del punto 2.4).
- 31/12/2026: le pagine di percorso di ogni gara (nuoto, bici, corsa, giorno gara, viaggio) hanno la
  versione markdown all'indirizzo della pagina più /md, citata in llms.txt (seconda parte del punto 2.4).
- 1/1/2027: le pagine dei dati di ogni gara (risultati, iscrizione, meteo e acqua, tempi massimi) hanno la
  versione markdown all'indirizzo della pagina più /md, citata in llms.txt (terza parte del punto 2.4).
- 2/1/2027: la pagina dei negozi bici e meccanici di ogni gara ha la versione markdown all'indirizzo della
  pagina più /md, citata in llms.txt (quarta parte del punto 2.4).
