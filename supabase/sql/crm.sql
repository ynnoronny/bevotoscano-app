-- CRM: la tabella contatti_produttori diventa il CRM (scheda "CRM" in /admin).
-- Ci finiscono a mano, dal pulsante "Nel CRM" su cantine/enoteche/eventi, e da soli quando rispondono alle nostre mail.
-- Solo aggiunte, si può rilanciare.
alter table public.contatti_produttori
  add column if not exists tipo text not null default 'cantina',     -- cantina, enoteca, evento, altro
  add column if not exists evento_id bigint references public.eventi(id) on delete set null,
  add column if not exists origine text not null default 'manuale',  -- manuale, archivio, evento, risposta
  add column if not exists risposta_il timestamptz,                  -- ultima risposta arrivata su info@
  add column if not exists risposta_oggetto text;
