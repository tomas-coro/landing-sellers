-- Landing Sellers
-- Stato produzione per singolo sito (vendita-contratto), non solo per cliente.
-- Un cliente puo avere un sito pubblicato e uno in lavorazione.
--  1. vendite.stato_produzione: da_avviare / in_lavorazione / pubblicato.
--     Le aggiunte di pagine prodotto non sono siti e restano a null.
--  2. Lo stato del cliente (clienti.stato, clienti.stato_produzione) resta per
--     le schermate esistenti ed e' ricalcolato dai suoi siti.
--  3. imposta_stato_produzione_vendita: cambia lo stato di un solo sito.
--  4. elenca_siti_cliente: elenco siti per l'utente "automazione" (script).
--  5. sostituisci_vendita: la modifica di un contratto non riporta il sito a
--     "da avviare": il nuovo contratto eredita lo stato di quello sostituito.

begin;

alter table public.vendite
  add column if not exists stato_produzione text;

alter table public.vendite
  drop constraint if exists vendite_stato_produzione_check;

alter table public.vendite
  add constraint vendite_stato_produzione_check
  check (stato_produzione is null or stato_produzione in (
    'da_avviare', 'in_lavorazione', 'pubblicato'
  ));

-- Siti gia esistenti: ereditano lo stato del cliente (completato = pubblicato).
update public.vendite v
set stato_produzione = case
      when c.stato = 'completato' then 'pubblicato'
      else coalesce(c.stato_produzione, 'da_avviare')
    end
from public.clienti c
where c.id = v.cliente_id
  and v.stato = 'attiva'
  and v.stato_produzione is null
  and coalesce(v.configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto'
  and c.stato in ('vinto', 'completato');

-- Nuovi contratti: partono da "da avviare". Le aggiunte di pagine no.
create or replace function public.vendite_stato_produzione_iniziale()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stato_produzione is null
     and coalesce(new.configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto' then
    new.stato_produzione := 'da_avviare';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_vendite_stato_produzione_iniziale on public.vendite;
create trigger trg_vendite_stato_produzione_iniziale
  before insert on public.vendite
  for each row execute function public.vendite_stato_produzione_iniziale();

-- Stato del cliente dedotto dai suoi siti attivi (uso interno, non esposto).
--   tutti pubblicati -> completato / pubblicato
--   almeno uno in lavorazione -> vinto / in_lavorazione
--   altrimenti -> vinto / da_avviare
create or replace function public.ricalcola_stato_cliente_da_siti(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_totale int;
  v_pubblicati int;
  v_in_lavorazione int;
begin
  select
    count(*),
    count(*) filter (where v.stato_produzione = 'pubblicato'),
    count(*) filter (where v.stato_produzione = 'in_lavorazione')
  into v_totale, v_pubblicati, v_in_lavorazione
  from public.vendite v
  where v.cliente_id = p_cliente_id
    and v.stato = 'attiva'
    and v.stato_produzione is not null;

  if v_totale = 0 then
    return;
  end if;

  update public.clienti c
  set stato = case when v_pubblicati = v_totale then 'completato' else 'vinto' end,
      stato_produzione = case
        when v_pubblicati = v_totale then 'pubblicato'
        when v_in_lavorazione > 0 then 'in_lavorazione'
        else 'da_avviare'
      end
  where c.id = p_cliente_id
    and c.stato in ('vinto', 'completato');
end;
$$;

revoke all on function public.ricalcola_stato_cliente_da_siti(uuid)
from public, anon, authenticated;

-- Cambia lo stato di un solo sito.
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

-- Elenco siti di un cliente per nome (solo admin, referente, produzione).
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

-- Dalla scheda cliente: lo stato scelto vale per tutti i suoi siti attivi.
create or replace function public.imposta_stato_produzione(p_cliente_id uuid, p_stato text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Utente non autenticato'; end if;
  if p_stato is null or p_stato not in ('da_avviare', 'in_lavorazione', 'pubblicato') then
    raise exception 'Stato produzione non valido';
  end if;
  if not exists (
    select 1 from public.clienti c
    where c.id = p_cliente_id and c.stato in ('vinto', 'completato') and (
      c.venditore_id = auth.uid() or public.is_admin()
      or exists (select 1 from public.profili p where p.id = auth.uid() and p.ruolo_economico in ('referente', 'produzione'))
      or exists (select 1 from public.vendite v where v.cliente_id = c.id and v.venditore_id = auth.uid())
    )
  ) then raise exception 'Cliente non accessibile o non convertito'; end if;

  update public.clienti
  set stato_produzione = p_stato,
      stato = case
        when p_stato = 'pubblicato' then 'completato'
        else 'vinto'
      end
  where id = p_cliente_id;

  update public.vendite
  set stato_produzione = p_stato,
      aggiornato_il = now()
  where cliente_id = p_cliente_id
    and stato = 'attiva'
    and coalesce(configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto';
end;
$$;

-- Percorso cliente: Completato = tutti i siti pubblicati; tornare a Convertito
-- dopo un Completato rimette i siti da avviare.
create or replace function public.imposta_stato_cliente(p_cliente_id uuid, p_stato text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stato_prima text;
begin
  if auth.uid() is null then raise exception 'Utente non autenticato'; end if;
  if p_stato is null or p_stato not in (
    'contattato', 'acquisito', 'brief_mandato',
    'vinto', 'completato', 'perso'
  ) then
    raise exception 'Stato non valido';
  end if;
  if not exists (
    select 1 from public.clienti c
    where c.id = p_cliente_id and (
      c.venditore_id = auth.uid() or public.is_admin()
      or exists (select 1 from public.profili p where p.id = auth.uid() and p.ruolo_economico in ('referente', 'produzione'))
      or exists (select 1 from public.vendite v where v.cliente_id = c.id and v.venditore_id = auth.uid())
    )
  ) then raise exception 'Cliente non accessibile'; end if;

  select c.stato into v_stato_prima from public.clienti c where c.id = p_cliente_id;

  update public.clienti
  set stato = p_stato,
      stato_produzione = case
        when p_stato = 'completato' then 'pubblicato'
        when p_stato = 'vinto' then
          case when stato_produzione in ('da_avviare', 'in_lavorazione')
            then stato_produzione else 'da_avviare' end
        else null
      end
  where id = p_cliente_id;

  if p_stato = 'completato' then
    update public.vendite
    set stato_produzione = 'pubblicato', aggiornato_il = now()
    where cliente_id = p_cliente_id
      and stato = 'attiva'
      and coalesce(configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto';
  elsif p_stato = 'vinto' then
    update public.vendite
    set stato_produzione = case
          when v_stato_prima = 'completato' then 'da_avviare'
          else coalesce(stato_produzione, 'da_avviare')
        end,
        aggiornato_il = now()
    where cliente_id = p_cliente_id
      and stato = 'attiva'
      and coalesce(configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto';
  end if;
end;
$$;

-- La modifica di un contratto annulla il vecchio e ne registra uno nuovo con
-- un altro id: il sito non deve tornare a "da avviare" per colpa della modifica.
create or replace function public.sostituisci_vendita(
  p_vendita_id uuid,
  p_vendita jsonb,
  p_configurazione jsonb,
  p_costi jsonb,
  p_partecipanti jsonb,
  p_pagamento jsonb,
  p_rate_previste jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_vendita_id uuid;
  v_cliente_id uuid;
  v_nuova_id uuid;
  v_stato_produzione text;
begin
  if v_user is null then
    raise exception 'Utente non autenticato';
  end if;

  -- Blocca la riga: due modifiche simultanee non si sovrappongono.
  select v.id, v.cliente_id, v.stato_produzione
  into v_vendita_id, v_cliente_id, v_stato_produzione
  from public.vendite v
  where v.id = p_vendita_id
    and v.stato = 'attiva'
    and (
      v.venditore_id = v_user
      or v.creato_da = v_user
      or public.is_admin()
    )
  for update of v;

  if v_vendita_id is null then
    raise exception 'Vendita non disponibile o non hai i permessi per modificarla';
  end if;

  if (p_vendita ->> 'cliente_id')::uuid is distinct from v_cliente_id then
    raise exception 'La modifica deve restare sullo stesso cliente';
  end if;

  if exists (
    select 1
    from public.pagamenti p
    where p.vendita_id = v_vendita_id
      and p.stato = 'incassato'
  ) then
    raise exception 'Questa vendita ha incassi registrati: non si puo'' piu'' modificare';
  end if;

  update public.pagamenti
  set stato = 'annullato'
  where vendita_id = v_vendita_id
    and stato = 'previsto';

  update public.vendite
  set stato = 'annullata',
      aggiornato_il = now()
  where id = v_vendita_id;

  -- Stessa transazione: se la nuova registrazione fallisce, la vecchia
  -- vendita torna attiva da sola (rollback).
  v_nuova_id := public.registra_vendita_con_trasferimenti(
    p_vendita,
    p_configurazione,
    p_costi,
    p_partecipanti,
    p_pagamento,
    p_rate_previste
  );

  -- Il nuovo contratto eredita lo stato produzione di quello sostituito.
  if v_stato_produzione is not null then
    update public.vendite
    set stato_produzione = v_stato_produzione,
        aggiornato_il = now()
    where id = v_nuova_id
      and coalesce(configurazione_commerciale ->> 'tipo', '') <> 'pagine_prodotto';
  end if;

  -- Le aggiunte di pagine prodotto seguono il contratto sostituito.
  update public.vendite
  set configurazione_commerciale = jsonb_set(
        configurazione_commerciale,
        '{vendita_base_id}',
        to_jsonb(v_nuova_id::text)
      ),
      aggiornato_il = now()
  where stato = 'attiva'
    and configurazione_commerciale ->> 'tipo' = 'pagine_prodotto'
    and configurazione_commerciale ->> 'vendita_base_id' = v_vendita_id::text;

  perform public.ricalcola_stato_cliente_da_siti(v_cliente_id);

  return v_nuova_id;
end;
$$;

revoke all on function public.sostituisci_vendita(
  uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.sostituisci_vendita(
  uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb
) to authenticated;

commit;
