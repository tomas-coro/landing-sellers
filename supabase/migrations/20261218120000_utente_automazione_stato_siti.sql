-- Landing Sellers
-- Utente "automazione": un account usato solo da script per cambiare lo stato
-- produzione dei siti. Permessi minimi: non ha ruolo economico, quindi non vede
-- dati economici, cestino o gerarchia. Puo solo chiamare le due funzioni sotto.
--  1. utenti_automazione: elenco degli id autorizzati (nessuna policy: la
--     scrive solo chi ha accesso al database, mai l'app).
--  2. is_automazione(): true se l'utente connesso e in elenco.
--  3. elenca_siti_cliente e imposta_stato_produzione_vendita accettano anche
--     l'utente automazione.

begin;

create table if not exists public.utenti_automazione (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creato_il timestamptz not null default now()
);

alter table public.utenti_automazione enable row level security;
revoke all on public.utenti_automazione from public, anon, authenticated;

create or replace function public.is_automazione()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.utenti_automazione a where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_automazione() from public, anon;
grant execute on function public.is_automazione() to authenticated;

create or replace function public.imposta_stato_produzione_vendita(
  p_vendita_id uuid,
  p_stato text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Utente non autenticato';
  end if;

  if p_stato is null or p_stato not in ('da_avviare', 'in_lavorazione', 'pubblicato') then
    raise exception 'Stato produzione non valido';
  end if;

  select v.cliente_id
  into v_cliente_id
  from public.vendite v
  join public.clienti c on c.id = v.cliente_id
  where v.id = p_vendita_id
    and v.stato = 'attiva'
    and coalesce(v.configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto'
    and c.stato in ('vinto', 'completato')
    and (
      c.venditore_id = auth.uid()
      or public.is_admin()
      or public.is_automazione()
      or exists (
        select 1 from public.profili p
        where p.id = auth.uid()
          and p.ruolo_economico in ('referente', 'produzione')
      )
      or v.venditore_id = auth.uid()
    )
  for update of v;

  if v_cliente_id is null then
    raise exception 'Sito non accessibile o cliente non convertito';
  end if;

  update public.vendite
  set stato_produzione = p_stato,
      aggiornato_il = now()
  where id = p_vendita_id;

  perform public.ricalcola_stato_cliente_da_siti(v_cliente_id);
end;
$$;

revoke all on function public.imposta_stato_produzione_vendita(uuid, text)
from public, anon;
grant execute on function public.imposta_stato_produzione_vendita(uuid, text)
to authenticated;

create or replace function public.elenca_siti_cliente(p_nome_cliente text)
returns table (
  vendita_id uuid,
  cliente_id uuid,
  cliente_nome text,
  nome_vendita text,
  stato_produzione text,
  data_vendita date
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Utente non autenticato';
  end if;

  if not (
    public.is_admin()
    or public.is_automazione()
    or exists (
      select 1 from public.profili p
      where p.id = auth.uid()
        and p.ruolo_economico in ('referente', 'produzione')
    )
  ) then
    raise exception 'Elenco siti non consentito';
  end if;

  if p_nome_cliente is null or length(trim(p_nome_cliente)) < 2 then
    raise exception 'Nome cliente troppo corto';
  end if;

  return query
  select
    v.id,
    c.id,
    c.nome::text,
    nullif(trim(coalesce(v.configurazione_commerciale ->> 'nome_vendita', '')), '')::text,
    v.stato_produzione::text,
    v.data_vendita::date
  from public.vendite v
  join public.clienti c on c.id = v.cliente_id
  where c.cancellato_il is null
    and c.stato in ('vinto', 'completato')
    and c.nome ilike '%' || trim(p_nome_cliente) || '%'
    and v.stato = 'attiva'
    and coalesce(v.configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto'
  order by c.nome, v.data_vendita nulls first, v.creato_il;
end;
$$;

revoke all on function public.elenca_siti_cliente(text) from public, anon;
grant execute on function public.elenca_siti_cliente(text) to authenticated;

commit;
