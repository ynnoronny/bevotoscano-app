-- Modelli delle mail che partono da info@ (scheda Produttori > Modelli mail) e data dell'avviso
-- mandato a cantine ed eventi pubblicati. Solo aggiunte, si può rilanciare.

create table if not exists public.modelli_mail (
  chiave text primary key,          -- invito_beta, cantina_aggiunta, evento_pubblicato
  nome text not null,
  oggetto text not null,
  testo text not null,              -- segnaposto: {saluto} {nome} {link} {titolo} {data}
  automatico boolean not null default false, -- parte da sola quando pubblichi
  aggiornato timestamptz not null default now()
);
alter table public.modelli_mail enable row level security;
drop policy if exists "modelli mail admin" on public.modelli_mail;
create policy "modelli mail admin" on public.modelli_mail
  for all to authenticated using (is_admin()) with check (is_admin());

-- quando è partita la mail "ti abbiamo aggiunto" / "il tuo evento è online" (una volta sola)
alter table public.scanner_attori add column if not exists avviso_il timestamptz;
alter table public.eventi add column if not exists avviso_il timestamptz;

insert into public.modelli_mail (chiave, nome, oggetto, testo, automatico) values
('invito_beta', 'Invito alla beta', 'Da Marianna di Bevotoscano: vi va di provare la nostra app?',
$t${saluto},

sono Ronny di Bevotoscano. A Mare di Vino e di Gusto avete fatto due chiacchiere con Marianna, la nostra sommelier, ed è tornata a casa con il vostro biglietto da visita. Vi scrivo per questo.

Bevotoscano è un'app gratuita che fa da punto d'incontro tra le persone e il vino toscano: raccoglie gli eventi del vino in Toscana (degustazioni, cantine aperte, fiere, visite) e dà spazio soprattutto alle piccole cantine e ai territori meno battuti, segnalando anche quando ci si arriva senza auto.

È in beta e ci piacerebbe che foste tra i primi a provarla. Le cantine le stiamo cercando e aggiungendo noi, un territorio alla volta, ma non serve aspettarci:

- aprite bevotoscano.com dal telefono (si può aggiungere alla schermata Home come un'app);
- inserite la vostra cantina da bevotoscano.com/segnala/cantina e i vostri eventi (degustazioni, visite, cantine aperte) da bevotoscano.com/segnala: li controlliamo e li pubblichiamo, senza costi;
- diteci cosa manca o cosa non vi torna, anche solo rispondendo a questa mail. In questa fase ogni parere di chi il vino lo fa vale doppio.

E se vi va, seguiteci su Instagram: @bevotoscano. Raccontiamo eventi, territori e le persone che fanno il vino, e ogni tanto passiamo in cantina con la domanda "Qual è il vino più toscano che hai?". Magari la prossima volta passiamo da voi.

A presto,
Ronny$t$, false),
('cantina_aggiunta', 'Cantina aggiunta all''app', '{nome} è su Bevotoscano',
$t${saluto},

vi scriviamo da Bevotoscano, l'app gratuita che fa da punto d'incontro tra le persone e il vino toscano: eventi del vino, piccole cantine e territori meno battuti, anche senza auto.

Abbiamo aggiunto {nome} all'app con le informazioni che abbiamo trovato online. La scheda è qui: {link}

Se c'è qualcosa di sbagliato o che manca (indirizzo, descrizione, contatti, vini), rispondete pure a questa mail e lo correggiamo. E se organizzate degustazioni, visite o eventi, potete segnalarceli da bevotoscano.com/segnala: li pubblichiamo senza costi.

Se vi va, seguiteci su Instagram: @bevotoscano. Raccontiamo eventi, territori e le persone che fanno il vino.

A presto,
Ronny$t$, true),
('evento_pubblicato', 'Evento pubblicato', 'Il vostro evento è su Bevotoscano: {titolo}',
$t${saluto},

vi scriviamo da Bevotoscano, l'app gratuita che raccoglie gli eventi del vino in Toscana, con le piccole cantine e i territori meno battuti al centro.

Abbiamo pubblicato "{titolo}" ({data}). Lo trovate qui: {link}

Se ce l'avete segnalato voi, grazie! Se l'abbiamo trovato noi online, dategli un'occhiata: se c'è qualcosa da correggere (date, orari, prezzi, come arrivare), rispondete a questa mail e lo sistemiamo. Per i prossimi eventi c'è bevotoscano.com/segnala.

Se vi va, seguiteci su Instagram: @bevotoscano. Lì raccontiamo gli eventi e le persone che fanno il vino.

A presto,
Ronny$t$, true)
on conflict (chiave) do nothing;
