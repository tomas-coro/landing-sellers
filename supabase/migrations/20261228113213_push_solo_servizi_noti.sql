-- Push solo verso i servizi Apple, Google, Mozilla e Microsoft (stessa lista
-- di send-web-push). Il vincolo sta sulla tabella perche' l'endpoint si puo'
-- cambiare anche con un update diretto, saltando la RPC.

alter table public.web_push_subscriptions
  add constraint web_push_subscriptions_endpoint_noto
  check (endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/');

-- Il client legge le proprie righe e al logout aggiorna solo active e
-- updated_at. La registrazione passa dalla RPC.
revoke all on table public.web_push_subscriptions from anon, authenticated;
grant select on table public.web_push_subscriptions to authenticated;
grant update (active, updated_at) on table public.web_push_subscriptions to authenticated;

create or replace function public.register_web_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns public.web_push_subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.web_push_subscriptions;
  c_servizi_noti constant text :=
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/';
begin
  if v_user_id is null then
    raise exception 'auth.uid() richiesto';
  end if;

  if coalesce(trim(p_endpoint), '') = ''
     or coalesce(trim(p_p256dh), '') = ''
     or coalesce(trim(p_auth), '') = '' then
    raise exception 'endpoint, p256dh e auth non possono essere vuoti';
  end if;

  if p_endpoint !~ c_servizi_noti then
    raise exception 'Servizio di notifiche non riconosciuto';
  end if;

  insert into public.web_push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = v_user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        active = true,
        updated_at = now(),
        last_seen_at = now()
  returning * into v_row;

  return v_row;
end;
$$;
