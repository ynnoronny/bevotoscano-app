-- 17/12/2026 · Pubblicazione automatica delle cantine a lotti (thread "Pubblicare in automatico le cantine complete").
-- Già eseguito sul database. Tenuto qui come registro.
--
-- Come funziona:
--   sera (dom-gio 18:41, routine "Bevotoscano · prepara il lotto cantine"): sceglie 30 piccole/medie complete,
--     ricontrolla sito, email, indirizzo e descrizione, e scrive in note_admin "Lotto N · controllata il GG/MM".
--     Nel gestionale: Cantine qualificate, cerca "lotto N" per vederle; per toglierne una cancella la nota o premi Rifai.
--   mattina (lun-ven dalle 9:30, questo lavoro + Edge Function lotto-mattina): pubblica il lotto N, manda la mail
--     "cantina aggiunta" (modello in Produttori > Modelli mail, una volta sola per cantina) e un riepilogo a info@.
--   Interruttore: scanner_regole.pubblicazione_auto = attiva | ferma.

-- Chiave tra pg_cron e la Edge Function: sta nel Vault, la funzione la legge con la service role.
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'lotto_mattina_chiave', 'Chiave tra il lavoro pg_cron lotto-mattina e la Edge Function')
where not exists (select 1 from vault.secrets where name = 'lotto_mattina_chiave');

create or replace function public.lotto_mattina_chiave() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'lotto_mattina_chiave';
$$;
revoke all on function public.lotto_mattina_chiave() from public, anon, authenticated;
grant execute on function public.lotto_mattina_chiave() to service_role;

insert into public.scanner_regole (nome, testo) values ('pubblicazione_auto', 'attiva'), ('lotto_prossimo', '1')
on conflict (nome) do nothing;

-- Ogni 15 minuti tra le 7 e le 9:45 UTC nei giorni feriali; la funzione lavora solo tra le 9:25 e le 10:30
-- ora italiana (così l'orario resta giusto anche con l'ora legale).
select cron.schedule('lotto-mattina', '*/15 7-9 * * 1-5', $$
  select net.http_post(
    url := 'https://davnmxhgoxvtoypdrjkz.supabase.co/functions/v1/lotto-mattina',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave', public.lotto_mattina_chiave()),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000)
$$);

-- Prova a vuoto (non cambia niente): dice quali cantine pubblicherebbe.
-- select (extensions.http(('POST', 'https://davnmxhgoxvtoypdrjkz.supabase.co/functions/v1/lotto-mattina',
--   array[extensions.http_header('x-chiave', public.lotto_mattina_chiave())], 'application/json', '{"prova":true}')::extensions.http_request)).content;
