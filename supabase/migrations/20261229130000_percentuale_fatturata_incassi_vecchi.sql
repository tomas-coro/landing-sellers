create or replace function public.percentuali_fatturate_pagamenti(p_pagamento_ids uuid[])
returns table (pagamento_id uuid, percentuale_fatturata numeric)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, coalesce(
    pc.percentuale_fatturata_admin,
    case v.modalita_fatturazione_admin when 'totale' then 100 when 'nessuna' then 0 end
  )
  from public.pagamenti p
  left join public.pagamento_calcoli pc on pc.pagamento_id = p.id
  join public.vendite v on v.id = p.vendita_id
  where p.id = any(p_pagamento_ids)
    and (pc.pagamento_id is not null or v.modalita_fatturazione_admin in ('totale', 'nessuna'))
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

revoke all on function public.percentuali_fatturate_pagamenti(uuid[]) from public, anon;
grant execute on function public.percentuali_fatturate_pagamenti(uuid[]) to authenticated;
