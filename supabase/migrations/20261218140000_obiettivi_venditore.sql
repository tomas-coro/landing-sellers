-- Landing Sellers
-- Obiettivi di vendita personali del venditore.
--  1. obiettivi_ricorrenti: regola "ogni mese almeno X" (si rinnova da sola).
--  2. obiettivi_venditore: un obiettivo con importo e periodo (mese, trimestre,
--     semestre, anno o date libere). Quelli nati da una regola puntano a lei.
--  3. Permessi: SOLO il proprietario. Nessuna eccezione per gli admin: le
--     policy usano solo profilo_id = auth.uid(), senza is_admin().
-- Nessuna funzione security definer: il client scrive direttamente, la RLS
-- impedisce di toccare le righe degli altri.

begin;

create table if not exists public.obiettivi_ricorrenti (
  id uuid primary key default gen_random_uuid(),
  profilo_id uuid not null references public.profili(id) on delete cascade,
  importo numeric(12,2) not null check (importo > 0),
  attiva boolean not null default true,
  dal date not null,
  creato_il timestamptz not null default now()
);

create table if not exists public.obiettivi_venditore (
  id uuid primary key default gen_random_uuid(),
  profilo_id uuid not null references public.profili(id) on delete cascade,
  importo numeric(12,2) not null check (importo > 0),
  tipo text not null check (tipo in ('mese', 'trimestre', 'semestre', 'anno', 'date')),
  data_inizio date not null,
  data_fine date not null,
  ricorrente_id uuid references public.obiettivi_ricorrenti(id) on delete set null,
  creato_il timestamptz not null default now(),
  check (data_fine >= data_inizio)
);

-- Indice unico NON parziale: l'upsert del client (on_conflict) non puo'
-- indicare un predicato. Le righe senza regola (ricorrente_id null) non
-- confliggono mai, perche' in Postgres i null sono tutti distinti.
create unique index if not exists obiettivi_venditore_ricorrente_mese_uq
  on public.obiettivi_venditore (ricorrente_id, data_inizio);

create index if not exists obiettivi_venditore_profilo_idx
  on public.obiettivi_venditore (profilo_id, data_fine);

create index if not exists obiettivi_ricorrenti_profilo_idx
  on public.obiettivi_ricorrenti (profilo_id);

alter table public.obiettivi_ricorrenti enable row level security;
alter table public.obiettivi_venditore enable row level security;

drop policy if exists obiettivi_ricorrenti_proprietario on public.obiettivi_ricorrenti;
create policy obiettivi_ricorrenti_proprietario on public.obiettivi_ricorrenti
  for all to authenticated
  using (profilo_id = (select auth.uid()))
  with check (profilo_id = (select auth.uid()));

drop policy if exists obiettivi_venditore_proprietario on public.obiettivi_venditore;
create policy obiettivi_venditore_proprietario on public.obiettivi_venditore
  for all to authenticated
  using (profilo_id = (select auth.uid()))
  with check (
    profilo_id = (select auth.uid())
    and (
      ricorrente_id is null
      or exists (
        select 1 from public.obiettivi_ricorrenti r
        where r.id = ricorrente_id
          and r.profilo_id = (select auth.uid())
      )
    )
  );

revoke all on public.obiettivi_ricorrenti from public, anon;
revoke all on public.obiettivi_venditore from public, anon;
grant select, insert, update, delete on public.obiettivi_ricorrenti to authenticated;
grant select, insert, update, delete on public.obiettivi_venditore to authenticated;

commit;
