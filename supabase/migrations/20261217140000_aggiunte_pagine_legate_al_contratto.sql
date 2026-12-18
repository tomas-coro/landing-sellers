-- Landing Sellers
-- Le aggiunte di pagine prodotto sono legate al contratto (vendita) a cui
-- appartengono: il legame e' configurazione_commerciale ->> 'vendita_base_id'.
--  1. annulla_vendita: un contratto con aggiunte attive non si annulla, prima
--     si annullano le aggiunte (niente aggiunte orfane di un contratto che non c'e').
--  2. sostituisci_vendita: la modifica annulla il contratto e ne registra uno
--     nuovo con un altro id; le aggiunte attive vengono riagganciate al nuovo,
--     cosi' restano legate e il loro sconto continua a seguire il contratto.

create or replace function public.annulla_vendita(
  p_vendita_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_vendita_id uuid;
begin
  if v_user is null then
    raise exception 'Utente non autenticato';
  end if;

  if not public.is_admin() then
    raise exception 'Solo l''admin puo'' annullare una vendita: puoi modificarla oppure chiedere all''admin';
  end if;

  select v.id
  into v_vendita_id
  from public.vendite v
  where v.id = p_vendita_id
    and v.stato = 'attiva'
  for update of v;

  if v_vendita_id is null then
    raise exception 'Vendita non disponibile';
  end if;

  if exists (
    select 1
    from public.vendite a
    where a.stato = 'attiva'
      and a.configurazione_commerciale ->> 'tipo' = 'pagine_prodotto'
      and a.configurazione_commerciale ->> 'vendita_base_id' = v_vendita_id::text
  ) then
    raise exception 'Questo contratto ha aggiunte di pagine prodotto attive: annullale prima';
  end if;

  if exists (
    select 1
    from public.pagamenti p
    where p.vendita_id = v_vendita_id
      and p.stato = 'incassato'
  ) then
    raise exception 'Questa vendita ha incassi registrati: annulla prima gli incassi';
  end if;

  update public.pagamenti
  set stato = 'annullato'
  where vendita_id = v_vendita_id
    and stato = 'previsto';

  update public.vendite
  set stato = 'annullata',
      aggiornato_il = now()
  where id = v_vendita_id;

  return v_vendita_id;
end;
$$;

revoke all on function public.annulla_vendita(uuid) from public, anon;
grant execute on function public.annulla_vendita(uuid) to authenticated;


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
begin
  if v_user is null then
    raise exception 'Utente non autenticato';
  end if;

  -- Blocca la riga: due modifiche simultanee non si sovrappongono.
  select v.id, v.cliente_id
  into v_vendita_id, v_cliente_id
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

  return v_nuova_id;
end;
$$;

revoke all on function public.sostituisci_vendita(
  uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.sostituisci_vendita(
  uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb
) to authenticated;
