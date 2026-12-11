-- Landing Sellers
-- Le vendite di sole pagine prodotto (configurazione_commerciale.tipo =
-- 'pagine_prodotto') non devono sovrascrivere sul cliente il nome del
-- pacchetto ne' gli altri campi contratto.
--
-- Cambia solo l'inizio di sincronizza_cliente_da_configurazione: il resto
-- della funzione e' identico alla versione 20260925164500. Nessun permesso
-- cambia (create or replace mantiene i grant esistenti).
--
-- Applicare con query mirata (supabase db query --linked -f), NON db push.

create or replace function public.sincronizza_cliente_da_configurazione(
  p_cliente_id uuid,
  p_configurazione jsonb,
  p_descrizione text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg jsonb := coalesce(p_configurazione, '{}'::jsonb);
  v_formula text;
  v_descrizione text;
  v_durata integer;
  v_sconto_tipo text;
  v_sconto_valore numeric;
  v_sconto_durata integer;
begin
  if p_cliente_id is null then
    return;
  end if;

  -- Le pagine prodotto aggiunte dopo la vendita sono un'aggiunta, non un
  -- contratto: non devono riscrivere nome pacchetto e campi contratto.
  if v_cfg ->> 'tipo' = 'pagine_prodotto' then
    return;
  end if;

  v_formula :=
    coalesce(
      nullif(trim(v_cfg ->> 'formula'), ''),
      nullif(trim(v_cfg ->> 'periodicita_contratto'), '')
    );

  if v_formula not in ('mensile', 'annuale') then
    v_formula := null;
  end if;

  v_descrizione :=
    coalesce(
      nullif(trim(p_descrizione), ''),
      public.descrizione_configurazione_commerciale(
        v_cfg,
        null
      )
    );

  v_durata :=
    case
      when v_cfg ? 'durata_contratto_anni'
        then greatest(
          1,
          least(
            4,
            coalesce(
              (v_cfg ->> 'durata_contratto_anni')::integer,
              1
            )
          )
        )
      else null
    end;

  v_sconto_tipo :=
    case
      when v_cfg ? 'sconto_tipo'
        then nullif(trim(v_cfg ->> 'sconto_tipo'), '')
      else null
    end;

  if v_sconto_tipo not in (
    'percentuale',
    'fisso',
    'prezzo_fisso'
  ) then
    v_sconto_tipo := null;
  end if;

  v_sconto_valore :=
    case
      when v_cfg ? 'sconto_valore'
        then greatest(
          0,
          coalesce(
            (v_cfg ->> 'sconto_valore')::numeric,
            0
          )
        )
      else null
    end;

  v_sconto_durata :=
    case
      when v_cfg ? 'sconto_durata_anni'
        and nullif(
          trim(v_cfg ->> 'sconto_durata_anni'),
          ''
        ) is not null
      then greatest(
        1,
        least(
          coalesce(v_durata, 4),
          (v_cfg ->> 'sconto_durata_anni')::integer
        )
      )
      else null
    end;

  update public.clienti
  set
    nome_pacchetto =
      coalesce(
        v_descrizione,
        nome_pacchetto
      ),

    periodicita_contratto =
      coalesce(
        v_formula,
        periodicita_contratto
      ),

    data_attivazione =
      case
        when
          v_cfg ? 'data_attivazione'
          and nullif(
            trim(v_cfg ->> 'data_attivazione'),
            ''
          ) is not null
        then
          (v_cfg ->> 'data_attivazione')::date
        else data_attivazione
      end,

    durata_contratto_anni =
      case
        when v_cfg ? 'durata_contratto_anni'
          then v_durata
        else durata_contratto_anni
      end,

    sconto_tipo =
      case
        when v_cfg ? 'sconto_tipo'
          then v_sconto_tipo
        else sconto_tipo
      end,

    sconto_valore =
      case
        when v_cfg ? 'sconto_valore'
          then coalesce(v_sconto_valore, 0)
        else sconto_valore
      end,

    sconto_durata_anni =
      case
        when v_cfg ? 'sconto_durata_anni'
          then v_sconto_durata
        else sconto_durata_anni
      end,

    pagine_extra =
      case
        when v_cfg ? 'pagine_extra'
          then greatest(
            0,
            least(
              15,
              coalesce(
                (v_cfg ->> 'pagine_extra')::integer,
                0
              )
            )
          )
        else pagine_extra
      end,

    lingue_extra =
      case
        when v_cfg ? 'lingue_extra'
          then greatest(
            0,
            least(
              5,
              coalesce(
                (v_cfg ->> 'lingue_extra')::integer,
                0
              )
            )
          )
        else lingue_extra
      end,

    cliente_ha_dominio =
      case
        when v_cfg ? 'cliente_ha_dominio'
          then coalesce(
            (v_cfg ->> 'cliente_ha_dominio')::boolean,
            true
          )
        else cliente_ha_dominio
      end,

    dominio_it =
      case
        when v_cfg ? 'dominio_it'
          then greatest(
            0,
            least(
              10,
              coalesce(
                (v_cfg ->> 'dominio_it')::integer,
                0
              )
            )
          )
        else dominio_it
      end,

    dominio_com =
      case
        when v_cfg ? 'dominio_com'
          then greatest(
            0,
            least(
              10,
              coalesce(
                (v_cfg ->> 'dominio_com')::integer,
                0
              )
            )
          )
        else dominio_com
      end,

    email_5_caselle =
      case
        when v_cfg ? 'email_5_caselle'
          then greatest(
            0,
            least(
              10,
              coalesce(
                (v_cfg ->> 'email_5_caselle')::integer,
                0
              )
            )
          )
        else email_5_caselle
      end,

    pacchetto_sicurezza =
      case
        when v_cfg ? 'pacchetto_sicurezza'
          then coalesce(
            (v_cfg ->> 'pacchetto_sicurezza')::boolean,
            false
          )
        else pacchetto_sicurezza
      end

  where id = p_cliente_id;
end;
$$;
