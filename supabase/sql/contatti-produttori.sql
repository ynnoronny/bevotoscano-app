-- Contatti produttori: il piccolo gestionale per gli inviti alla beta (/admin, scheda "Produttori").
-- Solo l'admin legge e scrive. Solo aggiunte: niente viene cancellato. Si può rilanciare.

create table if not exists public.contatti_produttori (
  id bigint generated always as identity primary key,
  cantina text not null check (char_length(cantina) <= 160),
  referente text,                 -- persona con cui parlare (es. "Carlo Sarti, direttore commerciale")
  comune text,
  provincia text,                 -- sigla: FI, PI, LI…
  indirizzo text,
  email text,
  telefoni text,                  -- uno o più, separati da virgola
  instagram text,                 -- senza @
  sito text,
  fonte text,                     -- dove li abbiamo conosciuti
  note text,
  attore_id bigint references public.scanner_attori(id) on delete set null, -- la scheda nell'archivio cantine, se c'è
  contattato_il timestamptz,      -- null = da contattare
  creato timestamptz not null default now()
);
alter table public.contatti_produttori enable row level security;
drop policy if exists "contatti produttori admin" on public.contatti_produttori;
create policy "contatti produttori admin" on public.contatti_produttori
  for all to authenticated using (is_admin()) with check (is_admin());

-- I primi cinque: conosciuti da Marianna a un evento del vino (biglietti da visita, dicembre 2026).
insert into public.contatti_produttori (cantina, referente, comune, provincia, indirizzo, email, telefoni, instagram, sito, fonte, attore_id)
select v.cantina, v.referente, v.comune, v.provincia, v.indirizzo, v.email, v.telefoni, v.instagram, v.sito,
       'Evento del vino, conosciuti da Marianna (dic 2026)', v.attore_id
from (values
  ('Bacco del Monte', null, 'Vicchio', 'FI', 'Frazione Mulinuccio 24/A, 50039 Vicchio (FI)', 'info@baccodelmonte.com', '+39 339 675 5781', null, null, null::bigint),
  ('Azienda Agricola Purovino', 'Carlo Sarti, direttore commerciale', 'Magliano in Toscana', 'GR', 'Podere Corso 27, Montiano, 58051 Magliano in Toscana (GR)', 'vendite@purovino.it', '+39 353 409 9166', 'agricolapurovino', 'www.agricolapurovino.it', 743),
  ('Azienda Agricola Castelvecchio', null, 'Terricciola', 'PI', 'SP 42 Via Terricciolese km 4,2, Terricciola (PI)', 'info@agricastelvecchio.it', '0587 658318, +39 380 323 8845, +39 347 794 8296', 'castelvecchio_wine', 'www.agricastelvecchio.it', 935),
  ('Tenuta La Batistina', 'Irene, Margherita', 'Suvereto', 'LI', 'Località Ventoluccia 157, 57028 Suvereto (LI)', 'info@tenutalabatistina.com', 'Irene +39 389 310 9000, Margherita +39 331 456 2711', null, 'www.tenutalabatistina.com', null),
  ('Cantina La Cava', null, 'Riparbella', 'PI', 'Località La Cava 9/C, 56046 Riparbella (PI)', 'info@lacava-winery.com', '+39 379 255 3996', 'cantinalacava', 'www.lacava-winery.com', 950)
) as v(cantina, referente, comune, provincia, indirizzo, email, telefoni, instagram, sito, attore_id)
where not exists (select 1 from public.contatti_produttori c where lower(c.email) = lower(v.email));
