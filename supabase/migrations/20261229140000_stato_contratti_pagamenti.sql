create or replace function public.stato_contratti_pagamenti(p_pagamento_ids uuid[])
returns table (
  pagamento_id uuid, vendita_id uuid, totale numeric, incassato numeric,
  manca_fatturato numeric, manca_cash numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, v.id, v.importo_vendita, s.incassato,
    case when f.previsto is null then null
      else least(greatest(v.importo_vendita - s.incassato, 0), greatest(f.previsto - s.fatturato, 0)) end,
    case when f.previsto is null then null
      else greatest(v.importo_vendita - s.incassato, 0)
        - least(greatest(v.importo_vendita - s.incassato, 0), greatest(f.previsto - s.fatturato, 0)) end
  from public.pagamenti p
  join public.vendite v on v.id = p.vendita_id
  cross join lateral (
    select case v.modalita_fatturazione_admin
      when 'totale' then v.importo_vendita
      when 'nessuna' then 0
      when 'mista' then v.importo_fatturato_admin
    end as previsto
  ) f
  cross join lateral (
    select sum(x.importo) as incassato,
      sum(x.importo * coalesce(
        pc.percentuale_fatturata_admin,
        case v.modalita_fatturazione_admin when 'totale' then 100 when 'nessuna' then 0 end,
        case when x.metodo = 'Contanti' then 0 else 100 end
      ) / 100) as fatturato
    from public.pagamenti x
    left join public.pagamento_calcoli pc on pc.pagamento_id = x.id
    where x.vendita_id = p.vendita_id
      and x.stato = 'incassato'
      and (coalesce(x.data_pagamento, date '1900-01-01'), x.creato_il, x.id)
        <= (coalesce(p.data_pagamento, date '1900-01-01'), p.creato_il, p.id)
  ) s
  where p.id = any(p_pagamento_ids)
    and p.stato = 'incassato'
    and auth.uid() is not null
    and (
      public.is_admin()
      or v.venditore_id = auth.uid()
      or v.creato_da = auth.uid()
      or p.incassato_da = auth.uid()
      or exists (
        select 1
        from public.pagamento_partecipanti pp
        where pp.pagamento_id = p.id
          and pp.profilo_id = auth.uid()
      )
      or exists (
        select 1
        from public.pagamento_quote_rete qr
        where qr.pagamento_id = p.id
          and qr.a_profilo_id = auth.uid()
      )
    );
$$;

revoke all on function public.stato_contratti_pagamenti(uuid[]) from public, anon;
grant execute on function public.stato_contratti_pagamenti(uuid[]) to authenticated;
