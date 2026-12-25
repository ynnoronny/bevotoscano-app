-- 25/12/2026 · Risposte e mail tornate indietro lette in automatico (thread "Aggiornare le cantine dalle risposte mail").
-- Già eseguito sul database. Solo aggiunte, si può rilanciare.
-- Edge Function "risposte" ogni ora; Claude (routine notturna) legge risposte_mail: docs/routine-risposte-mail.md.

alter table public.risposte_mail
  add column if not exists tipo text not null default 'risposta',   -- risposta | rimbalzo
  add column if not exists attore_id bigint references public.scanner_attori(id) on delete set null;
alter table public.risposte_mail alter column contatto_id drop not null;

alter table public.scanner_attori
  add column if not exists email_rimbalzata text,      -- l'indirizzo da cui la mail è tornata indietro
  add column if not exists rimbalzo_il timestamptz,
  add column if not exists rimandata_il timestamptz;   -- quando è ripartita la mail all'indirizzo nuovo

insert into public.scanner_regole (nome, testo) values ('risposte_ultimo_uid', '0') on conflict (nome) do nothing;

-- Ogni ora, alle :07 (la funzione manda i rimandi solo nei giorni feriali non festivi, 9:30-18 ora italiana).
select cron.schedule('risposte', '7 * * * *', $$
  select net.http_post(
    url := 'https://davnmxhgoxvtoypdrjkz.supabase.co/functions/v1/risposte',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave', public.lotto_mattina_chiave()),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000)
$$);

-- 25/12 (dopo): CRM "Da rispondere" e risposte automatiche. Già eseguito.
alter table public.contatti_produttori add column if not exists risposto_il timestamptz;  -- quando Ronny ha risposto dal CRM (o "non serve")
alter table public.risposte_mail add column if not exists automatica boolean not null default false; -- fuori ufficio, chiusure
-- Rimbalzo temporaneo (casella piena): email_rimbalzata = 'temporaneo:<email>' fa ripartire la mail una volta allo stesso indirizzo.

-- 25/12 (Ronny: ricercare ogni volta che una mail torna indietro, anche con strade non convenzionali). Già eseguito.
alter table public.scanner_attori
  add column if not exists email_provate text[] not null default '{}',   -- indirizzi tornati indietro: mai più da usare
  add column if not exists ricerca_email_il timestamptz,
  add column if not exists ricerca_email_tentativi int not null default 0,
  add column if not exists ricerca_email_note text;                       -- strade già provate
