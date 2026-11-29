-- Ricerca atleti: parole in qualsiasi ordine, una condizione LIKE per parola (indice a trigrammi),
-- e indice (race_key, cid) per la ricerca dentro una gara. Applicata sul progetto il 29/11/2026;
-- la definizione della funzione ath_search è nella migrazione sul progetto (ath_search_tokens_indexed).
create index if not exists ath_results_race_cid on public.ath_results (race_key, cid);
