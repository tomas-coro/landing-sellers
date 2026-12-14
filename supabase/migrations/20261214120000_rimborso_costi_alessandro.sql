alter table public.pagamento_partecipanti
  add column if not exists rimborso_costi numeric(12,2) not null default 0
    check (rimborso_costi >= 0);

create or replace function public._imposta_rimborso_costi_referente()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.ruolo = 'referente' then
    new.rimborso_costi := coalesce((
      select pc.importo_costi
      from public.pagamento_calcoli pc
      where pc.pagamento_id = new.pagamento_id
      limit 1
    ), 0);
  else
    new.rimborso_costi := 0;
  end if;

  return new;
end;
$$;

drop trigger if exists imposta_rimborso_costi_referente
  on public.pagamento_partecipanti;

create trigger imposta_rimborso_costi_referente
  before insert on public.pagamento_partecipanti
  for each row
  execute function public._imposta_rimborso_costi_referente();
