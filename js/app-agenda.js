(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appAgendaMixin = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    agendaDaFareNav() {
      const oggi = this.dataISOOggi();
      return this.eventiAgenda().filter(evento =>
        ['contatto', 'mancante', 'rata', 'rinnovo'].includes(evento.tipo) && evento.data <= oggi
      ).length;
    },

    eventiOggiHome() {
      const oggi = this.dataISOOggi();
      const limite = this.aggiungiGiorniISO(oggi, 7);

      return this.eventiAgenda()
        .filter(evento => {
          if (evento.tipo === 'contatto') {
            return evento.data <= oggi;
          }

          if (evento.tipo === 'mancante') return evento.data <= oggi;

          if (evento.tipo === 'rinnovo' || evento.tipo === 'rata') {
            // Scaduto e non ancora gestito: resta visibile come per i
            // contatti, invece di sparire da solo al passare della data.
            return evento.data < oggi || (evento.data >= oggi && evento.data <= limite);
          }

          return false;
        })
        .map(evento => {
          let priorita = 4;

          if (evento.tipo === 'contatto' && evento.data < oggi) priorita = 1;
          else if (evento.data === oggi) priorita = 2;
          else if (evento.tipo === 'rinnovo') priorita = 3;
          else if (evento.tipo === 'rata' || evento.tipo === 'mancante') priorita = 3;

          return { ...evento, priorita };
        })
        .sort((a, b) =>
          a.priorita - b.priorita ||
          a.data.localeCompare(b.data) ||
          a.clienteNome.localeCompare(b.clienteNome)
        );
    },

    descrizioneEventoHome(evento) {
      const oggi = this.dataISOOggi();

      if (evento.tipo === 'contatto') {
        if (evento.brief) return evento.data < oggi ? 'Brief da inviare · in ritardo' : 'Brief da inviare oggi';
        if (evento.data < oggi) return 'Contatto in ritardo';
        return 'Da contattare oggi';
      }

      const giorni = Math.max(
        0,
        Math.round(
          (
            Date.parse(evento.data + 'T00:00:00Z') -
            Date.parse(oggi + 'T00:00:00Z')
          ) / 86400000
        )
      );

      if (evento.tipo === 'rinnovo') {
        if (evento.data < oggi) return `Rinnovo in ritardo · ${this.etichettaGiorniFaAgenda(evento.data)}`;
        if (giorni === 0) return 'Rinnovo oggi';
        if (giorni === 1) return 'Rinnovo domani';
        return `Rinnovo tra ${giorni} giorni`;
      }

      if (evento.tipo === 'rata') {
        const importo = evento.titolo.includes('·')
          ? evento.titolo.split('·').slice(1).join('·').trim()
          : '';

        let testo = 'Rata prevista';

        if (evento.data < oggi) testo = `Rata in ritardo · ${this.etichettaGiorniFaAgenda(evento.data)}`;
        else if (giorni === 0) testo = 'Rata oggi';
        else if (giorni === 1) testo = 'Rata domani';
        else testo = `Rata tra ${giorni} giorni`;

        return importo ? `${testo} · ${importo}` : testo;
      }

      return evento.titolo;
    },

    dataISOOggi() {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const g = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${g}`;
    },

    normalizzaDataAgenda(value) {
      if (!value) return null;
      const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
      return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
    },

    oraAgenda(value) {
      if (!value || !String(value).includes('T')) return '';
      const data = new Date(value);
      return Number.isNaN(data.getTime())
        ? ''
        : new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' }).format(data);
    },

    aggiungiGiorniISO(iso, giorni) {
      const [y, m, d] = iso.split('-').map(Number);
      const date = new Date(Date.UTC(y, m - 1, d + giorni));
      return date.toISOString().slice(0, 10);
    },

    eventiAgenda() {
      const oggi = this.dataISOOggi();
      const eventi = [];
      const clientiAgenda = this.isAdmin ? this.adminClienti : this.clientiDiretti();

      clientiAgenda.forEach(cliente => {
        const contattoImpostato = this.normalizzaDataAgenda(cliente.prossimo_contatto);

        // Cliente "contattato" senza una data di contatto scelta: il brief e la
        // prima cosa da fare, quindi compare in agenda con il flag "Brief".
        // Vale il giorno di creazione: se passa senza brief diventa in ritardo.
        // Con una data di contatto gia impostata resta il normale contatto.
        // Gli admin non hanno creato_il nel loro elenco e non mandano brief.
        const briefDaInviare = !this.isAdmin && cliente.stato === 'contattato' && !contattoImpostato;
        const contatto = contattoImpostato ||
          (briefDaInviare ? (this.normalizzaDataAgenda(cliente.creato_il) || oggi) : null);

        if (contatto && this.puoRicontattareCliente(cliente)) {
          eventi.push({
            id: briefDaInviare
              ? `brief-${cliente.id}`
              : `contatto-${cliente.id}-${contatto}`,
            clienteId: cliente.id,
            clienteNome: cliente.nome,
            venditoreId: cliente.venditore_id,
            venditoreNome: this.adminVenditoriPerId[cliente.venditore_id] || '',
            data: contatto,
            dataOra: cliente.prossimo_contatto,
            ora: this.oraAgenda(cliente.prossimo_contatto),
            tipo: 'contatto',
            brief: briefDaInviare,
            titolo: briefDaInviare
              ? 'Brief da inviare'
              : (contatto < oggi ? 'Contatto in ritardo' : 'Contatto cliente'),
            scaduto: contatto < oggi
          });
        }

        // Piu vendite attive = un rinnovo per contratto, calcolato dalla
        // vendita (data attivazione + periodicita), non dal cliente.
        const venditeCliente = this.venditeAttivePerCliente?.[cliente.id] || [];
        if (venditeCliente.length > 1) {
          venditeCliente.forEach(vendita => {
            const cfg = vendita.configurazione_commerciale || {};
            const periodicita = cfg.periodicita_contratto || cfg.formula;
            const base =
              this.normalizzaDataAgenda(cfg.data_attivazione) ||
              this.normalizzaDataAgenda(vendita.data_vendita || vendita.creato_il);
            if (!['mensile', 'annuale'].includes(periodicita) || !base) return;
            const importoVendita = Number(vendita.importo_vendita) || 0;
            const data = this.primoRinnovoDaPagare({
              venditaId: vendita.id,
              anchor: base,
              periodicita,
              canone: periodicita === 'mensile' ? importoVendita / 12 : importoVendita,
              data: this.calcolaProssimoRinnovo(base, periodicita, oggi)
            });
            if (!data) return;
            const nomeVendita = (cfg.nome_vendita || vendita.servizio || '').trim();
            eventi.push({
              id: `rinnovo-${cliente.id}-${vendita.id}-${data}`,
              clienteId: cliente.id,
              clienteNome: cliente.nome,
              venditaId: vendita.id,
              venditoreId: cliente.venditore_id,
              venditoreNome: this.adminVenditoriPerId[cliente.venditore_id] || '',
              data,
              tipo: 'rinnovo',
              titolo: (periodicita === 'annuale' ? 'Rinnovo annuale' : 'Rinnovo contratto') +
                (nomeVendita ? ' - ' + nomeVendita : ''),
              scaduto: data < oggi
            });
          });
        }

        const rinnovo = venditeCliente.length > 1
          ? null
          : this.rinnovoDaPagareCliente(
              cliente,
              this.normalizzaDataAgenda(cliente.data_rinnovo)
            );
        if (rinnovo) {
          eventi.push({
            id: `rinnovo-${cliente.id}-${rinnovo}`,
            clienteId: cliente.id,
            clienteNome: cliente.nome,
            venditoreId: cliente.venditore_id,
            venditoreNome: this.adminVenditoriPerId[cliente.venditore_id] || '',
            data: rinnovo,
            tipo: 'rinnovo',
            titolo: cliente.periodicita_contratto === 'annuale'
              ? 'Rinnovo annuale'
              : 'Rinnovo contratto',
            scaduto: rinnovo < oggi
          });
        }

        (this.scadenzePagamentoPerCliente[cliente.id] || []).forEach(rata => {
          if (!rata?.data) return;
          eventi.push({
            id: `rata-${rata.id || cliente.id + '-' + rata.data}`,
            pagamentoId: rata.id || null,
            importo: rata.importo,
            clienteId: cliente.id,
            clienteNome: cliente.nome,
            venditoreId: cliente.venditore_id,
            venditoreNome: this.adminVenditoriPerId[cliente.venditore_id] || '',
            data: rata.data,
            tipo: 'rata',
            titolo: rata.importo > 0
              ? `Rata prevista · ${this.formattaNumeroEuro(rata.importo)}`
              : 'Rata prevista',
            scaduto: rata.data < oggi
          });
        });

        this.mesiNonRegistratiCliente(cliente).forEach(mese => {
          eventi.push({
            id: `mancante-${cliente.id}-${mese.chiaveMese}`,
            venditaId: mese.venditaId,
            importo: mese.importo,
            clienteId: cliente.id,
            clienteNome: cliente.nome,
            venditoreId: cliente.venditore_id,
            venditoreNome: this.adminVenditoriPerId[cliente.venditore_id] || '',
            data: mese.data,
            tipo: 'mancante',
            titolo: mese.importo > 0
              ? `Pagamento non registrato · ${this.formattaNumeroEuro(mese.importo)}`
              : 'Pagamento non registrato',
            scaduto: true
          });
        });
      });

      // Quote ricevute da altri che devi ancora confermare: compaiono in
      // agenda alla data dell'incasso, finché non confermi o annulli.
      (this.trasferimentiDaConfermare || []).forEach(quota => {
        const data = this.normalizzaDataAgenda(quota.pagamenti?.data_pagamento) || oggi;
        eventi.push({
          id: `quota-${quota.pagamento_id}`,
          pagamentoId: quota.pagamento_id,
          importo: quota.quota_effettiva,
          clienteId: quota.clienteId,
          clienteNome: quota.clienteNome || 'Cliente',
          controparteNome: quota.controparteNome,
          venditoreId: this.sessione?.user?.id,
          venditoreNome: '',
          data,
          tipo: 'quota',
          titolo: `Quota da confermare · ${this.formattaNumeroEuro(quota.quota_effettiva)}`,
          scaduto: false
        });
      });

      // Quote di rete (10%) da riscattare: una voce per ogni riga, chiave q.id
      // perché sullo stesso pagamento possono esserci più righe rete.
      (this.quoteReteDaConfermare || []).forEach(q => {
        const data = this.normalizzaDataAgenda(q.dataPagamento) || oggi;
        const sotto = this.nomeVenditorePerId(q.da_profilo_id);
        eventi.push({
          id: `quota-rete-${q.id}`,
          pagamentoId: q.pagamento_id,
          importo: q.importo,
          clienteId: null,
          clienteNome: q.clienteNome || 'Cliente',
          controparteNome: q.controparteNome,
          sottotitolo: sotto ? `Dalla vendita di ${sotto}` : '',
          venditoreId: this.sessione?.user?.id,
          venditoreNome: '',
          data,
          tipo: 'quota',
          rete: true,
          titolo: `Quota di rete da riscattare · ${this.formattaNumeroEuro(q.importo)}`,
          scaduto: false
        });
      });

      return eventi.sort((a, b) =>
        a.data.localeCompare(b.data) ||
        a.clienteNome.localeCompare(b.clienteNome)
      );
    },

    // Divide i pagamenti per vendita in due gruppi:
    // - mesiCoperti: mesi già legati a una scadenza (rata prevista, oppure
    //   rata prevista poi incassata: vale la scadenza, non il giorno in cui
    //   sono arrivati i soldi, altrimenti pagarla in ritardo riapre il mese);
    // - incassiLiberi: incassi senza scadenza, da abbinare ai mesi dovuti in
    //   mesiNonRegistratiCliente.
    indicizzaPagamentiAgenda(pagamenti) {
      const mesiCoperti = {};
      const incassiLiberi = {};
      const mesiPrevisti = {};

      (pagamenti || []).forEach(pagamento => {
        if (pagamento.stato === 'annullato') return;

        const scadenza = this.normalizzaDataAgenda(pagamento.data_scadenza);
        if (scadenza) {
          (mesiCoperti[pagamento.vendita_id] ||= new Set())
            .add(scadenza.slice(0, 7));
          if (pagamento.stato === 'previsto') {
            (mesiPrevisti[pagamento.vendita_id] ||= new Set())
              .add(scadenza.slice(0, 7));
          }
          return;
        }

        const data = this.normalizzaDataAgenda(pagamento.data_pagamento);
        if (pagamento.stato !== 'incassato' || !data) return;
        (incassiLiberi[pagamento.vendita_id] ||= [])
          .push({ data, importo: Number(pagamento.importo) || 0 });
      });

      return { mesiCoperti, incassiLiberi, mesiPrevisti };
    },

    // Abbina gli incassi liberi: restituisce i mesi chiusi dal solo mese di
    // pagamento e quanti periodi chiudere partendo dal più vecchio scoperto.
    ripartisciIncassiLiberi(incassi, meseAttivazione, canone, periodicita) {
      const mesi = new Set();
      let periodi = 0;
      let primoPeriodoPagato = false;

      [...incassi]
        .sort((a, b) => a.data.localeCompare(b.data))
        .forEach(({ data, importo }) => {
          const mese = data.slice(0, 7);
          const rapporto = canone > 0 ? importo / canone : 1;
          const multiplo = Math.round(rapporto);
          const esatto = multiplo >= 1 && Math.abs(importo - multiplo * canone) < 0.01;

          if (mese <= meseAttivazione) {
            // Incasso della vendita: può contenere setup ed extra, quindi
            // vale solo il primo periodo, salvo un anno intero di canoni.
            const anni = periodicita === 'mensile' ? Math.floor((rapporto + 0.001) / 12) : 0;
            if (anni >= 1) periodi += anni * 12 - 1;
            else if (primoPeriodoPagato && mese === meseAttivazione && esatto && multiplo === 1) {
              periodi += 1; // canone successivo pagato in anticipo
            }
            primoPeriodoPagato = true;
            return;
          }

          // Acconto inferiore al canone: non chiude un arretrato, copre solo
          // il mese in cui è stato pagato.
          if (canone > 0 && importo < canone - 0.01) {
            mesi.add(mese);
            return;
          }

          periodi += canone > 0 && esatto ? multiplo : 1;
        });

      return { mesi, periodi };
    },

    // Mesi/anni di canone già scaduti per cui non esiste in pagamenti
    // nessuna riga (previsto o incassata): la rata non è mai stata creata,
    // quindi senza questo controllo l'importo spariva senza lasciare traccia
    // in agenda. L'ancora è data_attivazione (o pubblicato_il se manca) e i
    // candidati seguono lo stesso schema di calcolaProssimoRinnovo/
    // calcola_prossimo_rinnovo lato DB, partendo da n=1 perché il primo
    // periodo è quello incassato alla vendita.
    mesiNonRegistratiCliente(cliente) {
      const periodicita = cliente.periodicita_contratto;
      if (!['mensile', 'annuale'].includes(periodicita)) return [];

      const anchor =
        this.normalizzaDataAgenda(cliente.data_attivazione) ||
        this.normalizzaDataAgenda(cliente.pubblicato_il);
      if (!anchor) return [];

      // Due mappe separate (mai condivise) perché hanno scope diversi: quella
      // admin è costruita una volta sola, su TUTTI i clienti, in
      // caricaDashboardAdmin; quella venditore viene ricostruita ogni volta
      // che si apre la lista clienti ed è scoped a this.clienti - mischiarle
      // vorrebbe dire che aprire "Registra" su una riga admin restringe la
      // copertura e genera mancanti falsi su tutti gli altri clienti.
      // Senza admin la copertura arriva da una query a parte (pagamenti) che
      // può fallire dopo che pacchettoVenditaPerCliente è già popolato: se
      // non è andata a buon fine, "non lo so" non deve leggersi come
      // "non pagato mai".
      if (!this.isAdmin && !this.coperturaPagamentiAffidabile) return [];

      const venditaId = this.isAdmin
        ? this.venditaIdPerClienteAdmin?.[cliente.id] || null
        : this.pacchettoVenditaPerCliente?.[cliente.id]?.venditaId || null;
      if (!venditaId) return [];

      return this.periodiNonRegistrati({
        venditaId, anchor, periodicita,
        canone: Number(cliente.importo_abbonamento) || 0,
        finoA: this.dataISOOggi()
      });
    },

    // Periodi dovuti fino a "finoA" (compreso) senza rata ne' incasso.
    periodiNonRegistrati({ venditaId, anchor, periodicita, canone, finoA, contaAcconti = true }) {
      const mesiCoperti = (this.isAdmin
        ? this.mesiCopertiPerVenditaAdmin
        : this.mesiCopertiPerVenditaVenditore)?.[venditaId] || new Set();
      const incassiLiberi = (this.isAdmin
        ? this.incassiLiberiPerVenditaAdmin
        : this.incassiLiberiPerVenditaVenditore)?.[venditaId] || [];
      const ripartiti = this.ripartisciIncassiLiberi(
        incassiLiberi, anchor.slice(0, 7), canone, periodicita
      );
      let periodiDaChiudere = ripartiti.periodi;

      const [annoBase, meseBase, giornoBase] = anchor.split('-').map(Number);
      const risultati = [];

      for (let n = 1; n <= 600; n += 1) {
        let anno = annoBase;
        let mese = meseBase;

        if (periodicita === 'mensile') {
          const indice = (meseBase - 1) + n;
          anno = annoBase + Math.floor(indice / 12);
          mese = (indice % 12) + 1;
        } else {
          anno = annoBase + n;
        }

        const ultimoGiorno = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
        const giorno = Math.min(giornoBase, ultimoGiorno);
        const candidato =
          `${anno}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;

        if (candidato > finoA) break;

        const chiaveMese = `${anno}-${String(mese).padStart(2, '0')}`;
        const conAcconto = contaAcconti && ripartiti.mesi.has(chiaveMese);
        if (!mesiCoperti.has(chiaveMese) && !conAcconto) {
          // Il canone più vecchio ancora scoperto si chiude per primo, anche
          // se è stato pagato in un mese diverso da quello dovuto.
          if (periodiDaChiudere > 0) {
            periodiDaChiudere -= 1;
            continue;
          }
          risultati.push({
            data: candidato,
            chiaveMese,
            venditaId,
            importo: canone
          });
        }
      }

      return risultati;
    },

    // Il cliente puo' pagare in anticipo: un rinnovo gia' coperto non e' una
    // scadenza, si passa al primo ancora da pagare. Se non si sa (dati
    // mancanti o non caricati) la data resta quella di partenza.
    primoRinnovoDaPagare({ venditaId, anchor, periodicita, canone, data }) {
      if (!data || !venditaId || !anchor) return data;
      if (!['mensile', 'annuale'].includes(periodicita)) return data;
      if (!this.isAdmin && !this.coperturaPagamentiAffidabile) return data;

      // Una rata solo prevista non e' un pagamento: ha gia' la sua voce, ma
      // il rinnovo resta finche' non viene incassata.
      let corrente = data;
      for (let n = 0; n < 60; n += 1) {
        const mese = corrente.slice(0, 7);
        if (mese <= anchor.slice(0, 7) || this.meseConRataPrevista(venditaId, mese)) break;
        // Data di rinnovo scritta a mano, fuori dal ciclo del contratto: non
        // si puo' abbinare a un canone, resta com'e'.
        if (this.calcolaProssimoRinnovo(anchor, periodicita, mese + '-01')?.slice(0, 7) !== mese) break;
        const scoperto = this.periodiNonRegistrati({
          venditaId, anchor, periodicita, canone, finoA: mese + '-31', contaAcconti: false
        }).some(periodo => periodo.chiaveMese === mese);
        if (scoperto) break;
        const successivo = this.calcolaProssimoRinnovo(
          anchor, periodicita, this.aggiungiGiorniISO(corrente, 1)
        );
        if (!successivo || successivo <= corrente) break;
        corrente = successivo;
      }
      return corrente;
    },

    meseConRataPrevista(venditaId, mese) {
      const mappa = this.isAdmin
        ? this.mesiPrevistiPerVenditaAdmin
        : this.mesiPrevistiPerVenditaVenditore;
      return !!mappa?.[venditaId]?.has(mese);
    },

    rinnovoDaPagareCliente(cliente, data) {
      const venditaId = this.isAdmin
        ? this.venditaIdPerClienteAdmin?.[cliente.id]
        : this.pacchettoVenditaPerCliente?.[cliente.id]?.venditaId;
      return this.primoRinnovoDaPagare({
        venditaId,
        anchor: this.normalizzaDataAgenda(cliente.data_attivazione) ||
          this.normalizzaDataAgenda(cliente.pubblicato_il),
        periodicita: cliente.periodicita_contratto,
        canone: Number(cliente.importo_abbonamento) || 0,
        data
      });
    },

    eventiAgendaVisibili() {
      const oggi = this.dataISOOggi();
      const eventi = this.eventiAgenda();

      // "Da fare" = tutto l'arretrato non gestito piu quello di oggi, senza
      // finestra temporale: un pagamento mai creato non deve sparire.
      // "In programma" = da domani in poi. L'ordine e quello di eventiAgenda
      // (per data, dal piu vecchio al piu lontano).
      if (this.agendaVista === 'programma') {
        return eventi.filter(e => e.data > oggi);
      }

      return eventi.filter(e => e.data <= oggi);
    },

    giorniFaAgenda(iso) {
      const [a1, m1, g1] = iso.split('-').map(Number);
      const [a2, m2, g2] = this.dataISOOggi().split('-').map(Number);
      return Math.round((Date.UTC(a2, m2 - 1, g2) - Date.UTC(a1, m1 - 1, g1)) / 86400000);
    },

    etichettaGiorniFaAgenda(iso) {
      const n = this.giorniFaAgenda(iso);
      if (n <= 0) return '';
      return n === 1 ? 'ieri' : `${n} giorni fa`;
    },

    etichettaTipoEventoAgenda(evento) {
      if (evento.tipo === 'contatto') return evento.brief ? 'Brief' : 'Contatto';
      if (evento.tipo === 'rata') return 'Rata';
      if (evento.tipo === 'mancante') return 'Pagamento';
      if (evento.tipo === 'quota') return 'Quota';
      return 'Rinnovo';
    },

    sottotitoloEventoAgenda(evento) {
      let testo;
      if (evento.tipo === 'quota') {
        testo = evento.rete
          ? (evento.sottotitolo ? evento.sottotitolo + ' · ' : '') + evento.titolo
          : (evento.controparteNome ? 'Da ' + evento.controparteNome : evento.titolo);
      } else {
        testo = evento.titolo;
      }
      return testo;
    },

    contatoriAgenda() {
      const eventi = this.eventiAgendaVisibili();
      const conta = fn => eventi.filter(fn).length;

      if (this.agendaVista === 'programma') {
        const limite = this.aggiungiGiorniISO(this.dataISOOggi(), 7);
        return [
          { etichetta: 'entro 7 giorni', valore: conta(e => e.data <= limite), rosso: false },
          { etichetta: 'più avanti', valore: conta(e => e.data > limite), rosso: false },
          { etichetta: 'totale', valore: eventi.length, rosso: false }
        ];
      }

      return [
        { etichetta: 'scadute', valore: conta(e => e.data < this.dataISOOggi()), rosso: conta(e => e.data < this.dataISOOggi()) > 0 },
        { etichetta: 'oggi', valore: conta(e => e.data === this.dataISOOggi()), rosso: false },
        { etichetta: 'totale', valore: eventi.length, rosso: false }
      ];
    },

    dataEventoAgenda(evento) {
      const oggi = this.dataISOOggi();
      const [a, m, g] = evento.data.split('-').map(Number);
      const giorno = new Date(Date.UTC(a, m - 1, g));
      const breve = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' })
        .format(giorno).replace('.', '');
      const ora = evento.tipo === 'contatto' && evento.ora ? ' · ' + evento.ora : '';

      if (evento.data < oggi) {
        const scaduto = evento.tipo === 'rata' || evento.tipo === 'quota' ? 'Scaduta' : 'Scaduto';
        return `${scaduto} il ${breve} · ${this.etichettaGiorniFaAgenda(evento.data)}`;
      }
      if (evento.data === oggi) return `Oggi · ${breve}${ora}`;
      if (evento.data === this.aggiungiGiorniISO(oggi, 1)) return `Domani · ${breve}${ora}`;

      const settimana = new Intl.DateTimeFormat('it-IT', { weekday: 'short', timeZone: 'UTC' })
        .format(giorno).replace('.', '');
      return `${settimana.charAt(0).toUpperCase() + settimana.slice(1)} ${breve}${ora}`;
    },

    riquadroDataAgenda(evento) {
      const oggi = this.dataISOOggi();
      const [a, m, g] = evento.data.split('-').map(Number);
      const mese = new Intl.DateTimeFormat('it-IT', { month: 'short', timeZone: 'UTC' })
        .format(new Date(Date.UTC(a, m - 1, g))).replace('.', '').toUpperCase();

      let tono = 'prossimo';
      if (evento.data < oggi) tono = 'ritardo';
      else if (evento.data === oggi) tono = 'oggi';

      return { mese, giorno: String(g), tono };
    },

    titoloMeseAgenda(evento, indice) {
      const eventi = this.eventiAgendaVisibili();
      if (indice > 0 && eventi[indice - 1].data.slice(0, 7) === evento.data.slice(0, 7)) return '';
      const [a, m] = evento.data.split('-').map(Number);
      return new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(Date.UTC(a, m - 1, 1)));
    },

    statoVuotoAgenda() {
      if (this.agendaVista === 'programma') {
        return { titolo: 'Niente in programma', testo: 'Nessuna attività da domani in poi.' };
      }
      return { titolo: 'Tutto fatto', testo: 'Niente da fare oggi e nessun arretrato.' };
    }
  };
});
