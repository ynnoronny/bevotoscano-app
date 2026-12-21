-- CRM: chi ci interessa per il futuro, e le risposte arrivate su info@ che Claude legge per aggiornare le schede.
-- Solo aggiunte, si può rilanciare.

-- 1. Contrassegno "interessante": realtà con cui potremmo lavorare (es. eventi in prevendita su Bevotoscano).
alter table public.contatti_produttori
  add column if not exists interessante boolean not null default false,
  add column if not exists opportunita text,              -- perché ci interessa (es. "fanno eventi, proporre la prevendita")
  add column if not exists aggiornato_da_mail_il timestamptz; -- ultima volta che Claude ha aggiornato la scheda da una loro mail

-- 2. Il testo delle risposte: il CRM lo salva quando trova una risposta nuova su info@ (vedi src/eventi/crm.js).
--    Claude le legge (routine o a richiesta), aggiorna CRM e scheda della cantina, e scrive cosa ha cambiato in "esito".
create table if not exists public.risposte_mail (
  id bigint generated always as identity primary key,
  contatto_id bigint references public.contatti_produttori(id) on delete cascade,
  uid bigint not null,                 -- uid IMAP nella cartella INBOX di info@
  da_email text,
  da_nome text,
  oggetto text,
  data timestamptz,
  testo text,
  letta_il timestamptz,                -- null = Claude non l'ha ancora letta
  esito text,                          -- cosa ha cambiato (lo mostra il CRM)
  creato timestamptz not null default now(),
  unique (uid)
);
alter table public.risposte_mail enable row level security;
drop policy if exists "risposte mail admin" on public.risposte_mail;
create policy "risposte mail admin" on public.risposte_mail
  for all to authenticated using (is_admin()) with check (is_admin());
