-- Landing Sellers
-- Il pacchetto sicurezza vale anche per la formula annuale: la descrizione
-- commerciale canonica non lo scarta piu' quando la formula non e' mensile.
-- Cambia solo la descrizione delle vendite nuove o salvate di nuovo: prezzi,
-- pagamenti, quote e costi storici non vengono ricalcolati.

create or replace function public.descrizione_configurazione_commerciale(
  p_configurazione jsonb,
  p_fallback text default null
)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_cfg jsonb := coalesce(p_configurazione, '{}'::jsonb);
  v_formula text;
  v_descrizione_salvata text;
  v_voci text[] := array[]::text[];
  v_upgrade text;
  v_pagine integer;
  v_lingue integer;
  v_dominio_it integer;
  v_dominio_com integer;
  v_email integer;
begin
  v_descrizione_salvata :=
    nullif(trim(v_cfg ->> 'descrizione_pacchetto'), '');

  if v_descrizione_salvata is not null then
    return v_descrizione_salvata;
  end if;

  v_formula :=
    coalesce(
      nullif(trim(v_cfg ->> 'formula'), ''),
      nullif(trim(v_cfg ->> 'periodicita_contratto'), '')
    );

  if v_formula = 'mensile' then
    v_voci := array_append(v_voci, 'Start mensile');
  elsif v_formula = 'annuale' then
    v_voci := array_append(v_voci, 'Start annuale');
  end if;

  for v_upgrade in
    select value
    from jsonb_array_elements_text(
      case
        when jsonb_typeof(v_cfg -> 'upgrade') = 'array'
          then v_cfg -> 'upgrade'
        else '[]'::jsonb
      end
    )
  loop
    if v_upgrade = 'modulo_dinamico' then
      v_voci := array_append(
        v_voci,
        'Modulo di contatto dinamico'
      );
    elsif v_upgrade = 'gallery_dinamica' then
      v_voci := array_append(
        v_voci,
        'Gallery dinamica'
      );
    elsif v_upgrade = 'chatbot_ai' then
      v_voci := array_append(
        v_voci,
        'Chatbot AI personalizzato'
      );
    end if;
  end loop;

  v_pagine :=
    greatest(
      0,
      coalesce((v_cfg ->> 'pagine_extra')::integer, 0)
    );

  if v_pagine = 1 then
    v_voci := array_append(v_voci, '1 pagina extra');
  elsif v_pagine > 1 then
    v_voci := array_append(
      v_voci,
      v_pagine || ' pagine extra'
    );
  end if;

  v_lingue :=
    greatest(
      0,
      coalesce((v_cfg ->> 'lingue_extra')::integer, 0)
    );

  if v_lingue = 1 then
    v_voci := array_append(v_voci, '1 lingua extra');
  elsif v_lingue > 1 then
    v_voci := array_append(
      v_voci,
      v_lingue || ' lingue extra'
    );
  end if;

  if coalesce(
    (v_cfg ->> 'cliente_ha_dominio')::boolean,
    true
  ) = false then

    v_dominio_it :=
      greatest(
        0,
        coalesce((v_cfg ->> 'dominio_it')::integer, 0)
      );

    v_dominio_com :=
      greatest(
        0,
        coalesce((v_cfg ->> 'dominio_com')::integer, 0)
      );

    v_email :=
      greatest(
        0,
        coalesce(
          (v_cfg ->> 'email_5_caselle')::integer,
          0
        )
      );

    if v_dominio_it > 0 then
      v_voci := array_append(
        v_voci,
        'Dominio .it' ||
        case
          when v_dominio_it > 1
            then ' x' || v_dominio_it
          else ''
        end
      );
    end if;

    if v_dominio_com > 0 then
      v_voci := array_append(
        v_voci,
        'Dominio .com' ||
        case
          when v_dominio_com > 1
            then ' x' || v_dominio_com
          else ''
        end
      );
    end if;

    if v_email > 0 then
      v_voci := array_append(
        v_voci,
        'Email - 5 caselle da 1 GB' ||
        case
          when v_email > 1
            then ' x' || v_email
          else ''
        end
      );
    end if;
  end if;

  if
    coalesce(
      (v_cfg ->> 'pacchetto_sicurezza')::boolean,
      false
    )
  then
    v_voci := array_append(
      v_voci,
      'Conservazione garantita per 12 mesi'
    );
  end if;

  if cardinality(v_voci) > 0 then
    return array_to_string(v_voci, ' + ');
  end if;

  return nullif(trim(p_fallback), '');
end;
$$;
