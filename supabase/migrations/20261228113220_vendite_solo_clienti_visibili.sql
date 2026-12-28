-- Vendite solo su clienti che chi registra puo' gia' vedere.
-- Stessa firma: i permessi di esecuzione esistenti restano invariati.

create or replace function public.registra_vendita_economica(
  p_vendita jsonb,
  p_costi jsonb default '[]'::jsonb,
  p_partecipanti jsonb default '[]'::jsonb,
  p_pagamento jsonb default null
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
  v_venditore_id uuid;
  v_admin_id uuid;
  v_importo numeric(12,2);
  v_elemento jsonb;
  v_pagamento_id uuid;
  v_importo_pagamento numeric(12,2);
begin
  if v_user is null then
    raise exception 'Utente non autenticato';
  end if;

  if p_vendita is null then
    raise exception 'Dati vendita mancanti';
  end if;

  v_cliente_id := nullif(p_vendita->>'cliente_id', '')::uuid;
  v_venditore_id := nullif(p_vendita->>'venditore_id', '')::uuid;
  v_admin_id := nullif(p_vendita->>'admin_id', '')::uuid;
  v_importo := coalesce((p_vendita->>'importo_vendita')::numeric, 0);

  if v_cliente_id is null or v_venditore_id is null or v_admin_id is null then
    raise exception 'Cliente, venditore o referente economico mancanti';
  end if;

  if v_importo <= 0 then
    raise exception 'Importo vendita non valido';
  end if;

  if not exists (
    select 1
    from public.clienti c
    where c.id = v_cliente_id
      and c.cancellato_il is null
  ) then
    raise exception 'Cliente non valido';
  end if;

  -- Stessa regola della policy clienti_select: la funzione gira con i permessi
  -- del proprietario, quindi la RLS qui non si applica da sola. Va controllato
  -- prima dell'insert, perche' la vendita nuova renderebbe visibile il cliente.
  if not (
    public.is_admin()
    or exists (
      select 1 from public.profili p
      where p.id = v_user
        and p.ruolo_economico in ('referente', 'produzione')
    )
    or exists (
      select 1 from public.clienti c
      where c.id = v_cliente_id
        and public.venditore_nel_team_corrente(c.venditore_id)
    )
    or exists (
      select 1 from public.vendite v
      where v.cliente_id = v_cliente_id
        and v.venditore_id = v_user
    )
  ) then
    raise exception 'Puoi registrare vendite solo sui clienti che vedi';
  end if;

  if jsonb_typeof(coalesce(p_costi, '[]'::jsonb)) <> 'array' then
    raise exception 'Costi non validi';
  end if;

  if jsonb_typeof(coalesce(p_partecipanti, '[]'::jsonb)) <> 'array' then
    raise exception 'Partecipanti non validi';
  end if;

  if jsonb_array_length(coalesce(p_partecipanti, '[]'::jsonb)) = 0 then
    raise exception 'Nessun partecipante indicato';
  end if;

  if (
    select count(*)
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb)) e
  ) <> (
    select count(distinct nullif(e->>'profilo_id', ''))
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb)) e
  ) then
    raise exception 'Partecipanti duplicati';
  end if;

  if not exists (
    select 1
    from public.profili p
    where p.id = v_admin_id
      and p.ruolo = 'venditore'
      and p.ruolo_economico = 'referente'
  ) then
    raise exception 'Referente economico non valido';
  end if;

  if not exists (
    select 1
    from public.profili p
    where p.id = v_venditore_id
      and p.ruolo = 'venditore'
  ) then
    raise exception 'Venditore non valido';
  end if;

  if not public.is_admin() and not exists (
    select 1
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb)) e
    where nullif(e->>'profilo_id', '')::uuid = v_user
  ) then
    raise exception 'Chi registra deve essere incluso tra i partecipanti';
  end if;

  if not exists (
    select 1
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb)) e
    where nullif(e->>'profilo_id', '')::uuid = v_admin_id
      and e->>'ruolo' = 'referente'
  ) then
    raise exception 'Referente economico assente dalla ripartizione';
  end if;

  if not exists (
    select 1
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb)) e
    where nullif(e->>'profilo_id', '')::uuid = v_venditore_id
  ) then
    raise exception 'Venditore assente dalla ripartizione';
  end if;

  insert into public.vendite (
    cliente_id,
    venditore_id,
    admin_id,
    creato_da,
    servizio,
    descrizione,
    importo_vendita,
    stato,
    data_vendita,
    modalita_fatturazione_admin,
    importo_fatturato_admin,
    percentuale_tasse_admin,
    applica_bonus_venditore
  ) values (
    v_cliente_id,
    v_venditore_id,
    v_admin_id,
    v_user,
    coalesce(nullif(trim(p_vendita->>'servizio'), ''), 'Servizio registrato'),
    nullif(trim(p_vendita->>'descrizione'), ''),
    v_importo,
    'attiva',
    coalesce(nullif(p_vendita->>'data_vendita', '')::date, current_date),
    coalesce(nullif(p_vendita->>'modalita_fatturazione_admin', ''), 'nessuna'),
    coalesce((p_vendita->>'importo_fatturato_admin')::numeric, 0),
    coalesce((p_vendita->>'percentuale_tasse_admin')::numeric, 40),
    coalesce((p_vendita->>'applica_bonus_venditore')::boolean, true)
  )
  returning id into v_vendita_id;

  for v_elemento in
    select value
    from jsonb_array_elements(coalesce(p_costi, '[]'::jsonb))
  loop
    insert into public.costi_vendita (
      vendita_id,
      descrizione,
      importo
    ) values (
      v_vendita_id,
      coalesce(nullif(trim(v_elemento->>'descrizione'), ''), 'Costo'),
      coalesce((v_elemento->>'importo')::numeric, 0)
    );
  end loop;

  for v_elemento in
    select value
    from jsonb_array_elements(coalesce(p_partecipanti, '[]'::jsonb))
  loop
    insert into public.vendita_partecipanti (
      vendita_id,
      profilo_id,
      ruolo,
      fa_fattura,
      quota_base,
      percentuale_tasse,
      importo_tasse,
      percentuale_riduzione,
      importo_riduzione,
      importo_trasferito_admin,
      quota_finale,
      saldato,
      data_saldo,
      modalita_fatturazione,
      importo_fatturato,
      quota_calcolata,
      quota_effettiva,
      quota_override,
      note_quota
    ) values (
      v_vendita_id,
      nullif(v_elemento->>'profilo_id', '')::uuid,
      nullif(v_elemento->>'ruolo', ''),
      coalesce((v_elemento->>'fa_fattura')::boolean, false),
      coalesce((v_elemento->>'quota_base')::numeric, 0),
      coalesce((v_elemento->>'percentuale_tasse')::numeric, 0),
      coalesce((v_elemento->>'importo_tasse')::numeric, 0),
      coalesce((v_elemento->>'percentuale_riduzione')::numeric, 0),
      coalesce((v_elemento->>'importo_riduzione')::numeric, 0),
      coalesce((v_elemento->>'importo_trasferito_admin')::numeric, 0),
      coalesce((v_elemento->>'quota_finale')::numeric, 0),
      coalesce((v_elemento->>'saldato')::boolean, false),
      nullif(v_elemento->>'data_saldo', '')::date,
      coalesce(nullif(v_elemento->>'modalita_fatturazione', ''), 'nessuna'),
      coalesce((v_elemento->>'importo_fatturato')::numeric, 0),
      coalesce((v_elemento->>'quota_calcolata')::numeric, 0),
      coalesce((v_elemento->>'quota_effettiva')::numeric, 0),
      coalesce((v_elemento->>'quota_override')::boolean, false),
      nullif(trim(v_elemento->>'note_quota'), '')
    );
  end loop;

  if p_pagamento is not null then
    v_importo_pagamento := coalesce((p_pagamento->>'importo')::numeric, 0);

    if v_importo_pagamento <= 0 then
      raise exception 'Importo pagamento non valido';
    end if;

    -- Stessa RPC di autorizzazione/residuo usata da Incassa: la vendita e
    -- i partecipanti appena inseriti sono già visibili in questa stessa
    -- transazione.
    v_pagamento_id := public.registra_pagamento_vendita(
      v_vendita_id,
      v_importo_pagamento,
      coalesce(nullif(p_pagamento->>'stato', ''), 'incassato'),
      nullif(p_pagamento->>'data_scadenza', '')::date,
      nullif(p_pagamento->>'data_pagamento', '')::date,
      nullif(trim(p_pagamento->>'metodo'), ''),
      nullif(trim(p_pagamento->>'note'), ''),
      null
    );

    -- Lo snapshot economico (calcolo + partecipanti) è opzionale solo per
    -- compatibilità con chiamate legacy che passano un pagamento "grezzo":
    -- il flusso app.js attuale lo invia sempre per un pagamento incassato.
    if (p_pagamento ? 'calcolo') and (p_pagamento ? 'partecipanti') then
      perform public._registra_snapshot_pagamento(
        v_pagamento_id,
        v_vendita_id,
        v_importo_pagamento,
        p_pagamento -> 'calcolo',
        p_pagamento -> 'partecipanti'
      );
    end if;
  end if;

  return v_vendita_id;
end;
$$;
