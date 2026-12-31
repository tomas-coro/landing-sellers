// js/app-economia.js
// Mixin di appState() con i metodi del dominio Economia (wizard incasso/vendita,
// motore di ripartizione tra partecipanti, costi). Estratto meccanicamente da
// js/app.js, stesso pattern UMD-lite di js/economic-engine.js.
(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appEconomiaMixin = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    valoreAnnualeVenditaEconomia(vendita) {
      return valoreAnnualeCliente(this.clienteEconomiaSelezionato) ||
        (Number(vendita?.importo_vendita) || 0);
    },

    // Mostra un errore del form economico in modo che si veda sempre:
    // banner + toast in basso + scroll esplicito. Lo scroll non puo'
    // dipendere dal solo x-effect del banner: se l'errore e' identico al
    // precedente il valore non cambia e il banner non si riscorre.
    mostraErroreEconomia(messaggio, titolo = 'Vendita non salvata') {
      this.erroreEconomia = messaggio;
      this.mostraToast('error', titolo, messaggio);

      if (this.modalitaEconomia === 'vendita') {
        const passo = this.passoPerErroreVendita(messaggio);
        if (passo) this.passoVendita = passo;
      }

      this.scorriEconomiaA('#errore-economia');
    },

    // ---- Registra vendita a passi (mockup 43) ----
    // Cambia solo cosa si vede: nessun calcolo e nessuna regola economica.
    // Il passo vale solo con modalitaEconomia === 'vendita': l'incasso resta com'e.

    passiVendita() {
      return ['Cliente', 'Vendita', 'Costi', 'Ripartizione', 'Pagamento', 'Riepilogo'];
    },

    inPassoVendita(numero) {
      return this.modalitaEconomia !== 'vendita' || this.passoVendita === numero;
    },

    // Quale passo mostrare per un messaggio di validaVenditaEconomica.
    // Il test test/registra-vendita-passi.test.js controlla che ogni messaggio
    // di quella funzione abbia un passo: un messaggio nuovo non resta orfano.
    passoPerErroreVendita(messaggio) {
      const testo = String(messaggio || '');
      if (/importo della vendita/i.test(testo)) return 2;
      if (/cliente/i.test(testo)) return 1;
      if (/partecipant|effettuato la vendita|fatturata da/i.test(testo)) return 4;
      if (/\brat[ae]\b|pagamento iniziale|metodo di pagamento|incassato/i.test(testo)) return 5;
      return null;
    },

    esitoSwipePassoVendita(dx, dy) {
      const x = Math.abs(Number(dx) || 0);
      const y = Math.abs(Number(dy) || 0);
      if (x < 70 || y > x * 0.6) return null;
      return dx < 0 ? 'avanti' : 'indietro';
    },

    vaiAlPassoVendita(numero) {
      const passo = Math.max(1, Math.min(6, Number(numero) || 1));

      if (passo > 1 && !this.clienteEconomiaSelezionato) {
        this.passoVendita = 1;
        this.mostraErroreEconomia('Seleziona un cliente.', 'Completa i dati');
        return;
      }

      this.erroreEconomia = '';
      this.passoVendita = passo;

      const inAlto = () => globalThis.window?.scrollTo?.({ top: 0, behavior: 'auto' });
      if (typeof this.$nextTick === 'function') this.$nextTick(inAlto);
      else inAlto();
    },

    avantiVendita() {
      if (this.passoVendita < 6) {
        this.vaiAlPassoVendita(this.passoVendita + 1);
        return;
      }
      return this.salvaEconomia();
    },

    indietroVendita() {
      if (this.passoVendita > 1) this.vaiAlPassoVendita(this.passoVendita - 1);
    },

    inizioSwipePassoVendita(evento) {
      this.swipePassoX = null;
      this.swipePassoY = null;

      if (
        this.modalitaEconomia !== 'vendita' ||
        this.dettaglioVenditaAperto ||
        evento.touches?.length !== 1
      ) return;

      if (evento.target?.closest?.(
        'input, textarea, select, [contenteditable="true"], .vendita-no-swipe'
      )) return;

      this.swipePassoX = evento.touches[0].clientX;
      this.swipePassoY = evento.touches[0].clientY;
    },

    fineSwipePassoVendita(evento) {
      if (this.swipePassoX == null) return;

      const tocco = evento.changedTouches?.[0];
      const dx = tocco ? tocco.clientX - this.swipePassoX : 0;
      const dy = tocco ? tocco.clientY - this.swipePassoY : 0;
      this.swipePassoX = null;
      this.swipePassoY = null;

      const esito = this.esitoSwipePassoVendita(dx, dy);
      if (esito === 'avanti' && this.passoVendita < 6) {
        this.vaiAlPassoVendita(this.passoVendita + 1);
      } else if (esito === 'indietro' && this.passoVendita > 1) {
        this.vaiAlPassoVendita(this.passoVendita - 1);
      }
    },

    // Dati del pop-up "Dettaglio vendita": solo metodi gia esistenti, nessun
    // calcolo nuovo. Sette blocchi, nell'ordine del mockup 43.
    dettaglioVendita() {
      const cfg = this.configurazioneVendita();
      const catalogo = this.catalogoPrezzi();
      const form = this.venditaEconomicaForm;
      const formula = catalogo.formule[cfg.formula] || catalogo.formule.mensile;
      const annuale = formula.id === 'annuale';
      const moltiplicatore = annuale ? 12 : 1;
      const durata = Math.max(1, Math.min(4, Number(cfg.durata_contratto_anni) || 1));
      const lordo = this.prezzoLordoRicorrenteVendita();
      const scontato = this.prezzoRicorrenteScontatoVendita();
      const anniScontati = this.anniScontoEffettiviVendita();
      const periodi = cfg.periodicita_contratto === 'annuale' ? 1 : 12;
      const canoneContratto = this.valoreCanoneContrattoVendita();

      const listino = [{ etichetta: formula.nome, importo: Number(formula.prezzoBase) || 0 }];
      (catalogo.upgrade || [])
        .filter(u => (cfg.upgrade || []).includes(u.id))
        .forEach(u => listino.push({
          etichetta: u.nome,
          importo: (Number(u.prezzoMensile) || 0) * moltiplicatore
        }));
      const pagine = Number(cfg.pagine_extra) || 0;
      if (pagine > 0) {
        listino.push({
          etichetta: `Pagine extra x${pagine}`,
          importo: pagine * (Number(catalogo.paginaExtra.prezzoMensile) || 0) * moltiplicatore
        });
      }
      const lingue = Number(cfg.lingue_extra) || 0;
      if (lingue > 0) {
        listino.push({
          etichetta: `Multilingua x${lingue}`,
          importo:
            lingue *
            (Number(catalogo.multilingua.prezzoMensilePerLingua) || 0) *
            moltiplicatore
        });
      }

      const valoreSconto = Number(cfg.sconto_valore) || 0;
      const scontoAttivo = !!cfg.sconto_tipo && valoreSconto > 0;
      const scontoAutomatico =
        scontoAttivo &&
        (this.scontoAutomaticoApplicato || 0) > 0 &&
        cfg.sconto_tipo === 'percentuale' &&
        valoreSconto === this.scontoAutomaticoApplicato &&
        cfg.sconto_durata_anni == null;
      const tipoSconto = {
        percentuale: `${valoreSconto}%`,
        fisso: `-${this.formattaEuroEconomia(valoreSconto)}`,
        prezzo_fisso: `Prezzo concordato ${this.formattaEuroEconomia(valoreSconto)}`
      }[cfg.sconto_tipo] || '';

      const risultato = this.risultatoMotoreEconomia();
      const rate = form.modalitaPagamentoVendita === 'rateizzato'
        ? (form.ratePreviste || []).map(r => ({
            data: r.data_scadenza || '',
            importo: Number(r.importo) || 0
          }))
        : [];

      return {
        suffisso: annuale ? '/anno' : '/mese',
        totale: Number(form.importoVendita) || 0,
        listino,
        canoneListino: lordo,
        sconto: {
          attivo: scontoAttivo,
          automatico: scontoAutomatico,
          tipo: tipoSconto,
          anni: anniScontati,
          durataContratto: durata,
          canoneScontato: scontato,
          risparmio: scontoAttivo
            ? Math.max(0, lordo * periodi * durata - canoneContratto)
            : 0
        },
        contratto: {
          durata,
          dataInizio: cfg.data_attivazione || '',
          canoneContratto
        },
        extra: {
          righe: [
            ...this.righeUnaTantumVendita(),
            ...this.righeAnnualiClienteVendita()
          ],
          totale: this.totaleExtraVendita()
        },
        costi: {
          righe: form.costi || [],
          totale: this.totaleCostiEconomia(),
          margine: this.margineEconomia()
        },
        quote: {
          tasse: risultato.importoTasse,
          percentualeTasse: risultato.percentualeTasse,
          netto: risultato.nettoDistribuibile,
          persone: (form.partecipanti || []).map(p => ({
            id: p.id,
            nome: p.nome,
            venditore: !!p.haVenduto,
            quota: this.calcoloPartecipanteEconomia(p).quotaFinale || 0
          }))
        },
        pagamento: {
          rateizzato: rate.length > 0,
          rate,
          incassato: rate.length ? 0 : Number(form.importoIncassato) || 0
        }
      };
    },

    apriDettaglioVendita() {
      this.dettaglioVenditaAperto = true;
    },

    chiudiDettaglioVendita() {
      this.dettaglioVenditaAperto = false;
    },

    // ---- Feedback dopo la registrazione (mockup 20) ----
    // Vendita = spunta + importo che conta + "La tua quota", poi riquadro con
    // Vedi. Incasso (anche annullato) = scontrino che esce dalla stampante.
    // Errore = conferma rossa con messaggio e Riprova.

    preferisceMenoMovimento() {
      return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    },

    vibra(tipo) {
      if (!this.vibrazioneAttiva || this.preferisceMenoMovimento() ||
          !globalThis.navigator || !('vibrate' in globalThis.navigator)) return;
      try {
        globalThis.navigator.vibrate(tipo === 'errore' ? [20, 40, 20] : tipo === 'incasso' ? 12 : 15);
      } catch { /* Il feedback visivo resta disponibile anche se la vibrazione fallisce. */ }
    },

    // Fa contare un numero del feedback da 0 al valore finale (700 ms).
    contaFeedback(campo, finale) {
      const id = this.feedback?.id;
      if (!id || finale == null) return;

      if (this.preferisceMenoMovimento() || typeof requestAnimationFrame !== 'function') {
        this.feedback[campo] = finale;
        return;
      }

      const inizio = performance.now();
      const passo = adesso => {
        if (this.feedback?.id !== id) return;
        const p = Math.min(1, (adesso - inizio) / 700);
        this.feedback[campo] = finale * (1 - Math.pow(1 - p, 3));
        if (p < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    },

    mostraFeedback(dati) {
      clearTimeout(this._feedbackTimer);
      const id = ++this._feedbackId;
      this.feedback = {
        importoMostrato: 0,
        quotaMostrata: 0,
        stampato: false,
        uscita: false,
        ...dati,
        id
      };

      this.contaFeedback('importoMostrato', dati.importo);
      this.contaFeedback('quotaMostrata', dati.quota);

      if (dati.tipo === 'incasso') {
        // Il tasto Chiudi compare a fine stampa (animationend sul foglio).
        if (this.preferisceMenoMovimento()) this.feedback.stampato = true;
        return;
      }

      // Vendita ed errore: prima il momento di conferma, poi il riquadro.
      this.feedback.fase = 'overlay';
      if (dati.tipo === 'errore') this.vibra('errore');
      this._feedbackTimer = setTimeout(() => {
        if (this.feedback?.id !== id) return;
        if (dati.tipo === 'vendita') {
          this.feedback.fase = 'popup';
          this.preparaPdfRiepilogo?.(this.venditeClienteElenco?.[0]);
          return;
        }
        this.feedback.fase = 'chip';
        if (this.feedback.apriSoldi) this.vediRigaFeedback(this.feedback);
        this._feedbackTimer = setTimeout(
          () => this.chiudiFeedback(),
          dati.tipo === 'errore' ? 8000 : 4500
        );
      }, 1700);
    },

    // Mostra la riga appena registrata: apre il foglio "soldi" e la evidenzia.
    vediRigaFeedback(f) {
      this.apriFoglioScheda?.('soldi');
      if (f?.pagamentoId) this.evidenziaPagamento(f.pagamentoId);
    },

    evidenziaPagamento(id) {
      clearTimeout(this._evidenziaTimer);
      this.pagamentoEvidenziatoId = null;
      const imposta = () => {
        this.pagamentoEvidenziatoId = id;
        this._evidenziaTimer = setTimeout(() => {
          this.pagamentoEvidenziatoId = null;
        }, 4000);
        const riga = globalThis.document?.getElementById('pagamento-' + id);
        riga?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      };
      return typeof this.$nextTick === 'function' ? this.$nextTick(imposta) : imposta();
    },

    // vedi=true: il tasto "Vedi" / "Apri vendita" mostra la riga nello storico.
    chiudiFeedback(vedi = false) {
      clearTimeout(this._feedbackTimer);
      const f = this.feedback;
      if (!f) return;

      if (vedi || f.tipo === 'incasso') this.vediRigaFeedback(f);

      if (f.tipo === 'incasso' && !this.preferisceMenoMovimento()) {
        f.uscita = true;
        setTimeout(() => {
          if (this.feedback?.id === f.id) this.feedback = null;
        }, 260);
        return;
      }
      this.feedback = null;
    },

    feedbackRiprova() {
      this.chiudiFeedback();
      return this.salvaEconomia();
    },

    mostraFeedbackErrore(titolo, messaggio, riprova = false) {
      this.mostraFeedback({ tipo: 'errore', titolo, messaggio, riprova });
    },

    // Dati dello scontrino presi dall'incasso reale e dallo storico della
    // vendita (mai numeri di esempio). Va chiamato DOPO aver ricaricato
    // pagamentiCliente / venditaClienteAttiva.
    costruisciScontrinoIncasso(pagamento, { annullato = false, nomeCliente = '' } = {}) {
      const vendita = this.venditaClienteAttiva || {};
      const utenteId = this.sessione?.user?.id;
      const validi = (this.pagamentiCliente || []).filter(p => p.stato !== 'annullato');
      const incassati = validi.filter(p => p.stato === 'incassato');
      const previste = validi
        .filter(p => p.stato === 'previsto')
        .sort((a, b) => String(a.data_scadenza || '').localeCompare(String(b.data_scadenza || '')));

      const importo = Number(pagamento.importo) || 0;
      const importoVendita = Number(vendita.importo_vendita) || 0;
      const incassatoFinora = incassati.reduce((t, p) => t + (Number(p.importo) || 0), 0);

      const quote = (pagamento.quote_trasferimento || [])
        .map(q => ({
          nome: q.profilo_id === utenteId ? 'Tua quota' : 'Quota ' + this.nomePartecipanteTrasferimento(q),
          importo: Number(q.quota_effettiva) || 0,
          mia: q.profilo_id === utenteId
        }))
        .sort((a, b) => Number(b.mia) - Number(a.mia));

      let rata = '';
      if (!annullato && validi.length > 1) {
        const ordinati = [...incassati].sort((a, b) =>
          String(a.data_pagamento || '').localeCompare(String(b.data_pagamento || '')));
        const posizione = ordinati.findIndex(p => p.id === pagamento.id) + 1;
        if (posizione > 0) rata = `${posizione} di ${validi.length}`;
      }

      return {
        tipo: 'incasso',
        fase: 'scontrino',
        annullato,
        pagamentoId: pagamento.id,
        cliente: nomeCliente,
        servizio: vendita.servizio || '',
        importo,
        quota: quote.find(q => q.mia)?.importo ?? null,
        rata,
        dataIncasso: pagamento.data_pagamento || '',
        metodo: pagamento.metodo || '',
        importoVendita,
        incassatoFinora,
        percentuale: importoVendita > 0
          ? Math.min(100, Math.round((incassatoFinora / importoVendita) * 100))
          : 0,
        quote,
        previste: previste.slice(0, 4).map(p => ({
          data: p.data_scadenza || '',
          importo: Number(p.importo) || 0
        })),
        altrePreviste: Math.max(0, previste.length - 4),
        saldata: importoVendita > 0 && incassatoFinora >= importoVendita
      };
    },

    scorriEconomiaA(selettore, mostraValidita = false) {
      const scorri = () => {
        const elemento = globalThis.document?.querySelector(selettore);
        elemento?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        if (mostraValidita) {
          elemento?.focus({ preventScroll: true });
          elemento?.reportValidity?.();
        }
      };

      return typeof this.$nextTick === 'function'
        ? this.$nextTick(scorri)
        : scorri();
    },

    async apriEconomia(modalita = 'vendita') {
      if (!(await this.confermaUscitaFormCliente())) return;
      await this.preparaFormEconomia(modalita);

      this.view = 'economia';
      this.azzeraRicercaClienteEconomia();
      this.aggiornaSnapshotEconomia();

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // Azzera e prepara il form economico senza cambiare schermata: lo usa
    // anche il foglio "Aggiungi pagine prodotto" della scheda cliente.
    async preparaFormEconomia(modalita = 'vendita') {
      this.venditaEconomicaForm = formVenditaEconomicaVuoto();
      this.venditaEconomicaForm.configurazioneCommerciale.data_attivazione = this.oggiIsoLocale();
      this.modalitaEconomia = modalita;
      this.passoVendita = 1;
      this.sezioneVendita = 'pacchetto';
      this.dettaglioVenditaAperto = false;
      this.venditaInSostituzioneId = null;
      this.venditaEconomicaAttiva = null;

      this.venditeClienteIncasso = [];
      this.venditaIncassoSelezionataId = null;
      this.caricandoVenditeIncasso = false;

      this.costiVenditaRiferimento = [];
      this.pagamentoPrevistoId = null;
      this.pagamentoInModificaId = null;
      this.clienteEconomiaSelezionato = null;
      this.anagraficaEconomiaAperta = false;
      this.erroreEconomia = '';
      this.successoEconomia = '';
      if (modalita === 'vendita') {
        await this.inizializzaPartecipantiEconomia();
        this.aggiornaConfigurazioneVendita();
      }
    },

    async inizializzaPartecipantiEconomia() {
      this.erroreEconomia = '';

      const { data, error } = await window.supabaseClient
        .rpc('get_partecipanti_economici');

      if (error) {
        this.venditaEconomicaForm.partecipanti = [];
        this.erroreEconomia =
          'Impossibile caricare i partecipanti: ' + error.message;
        return;
      }

      const profili = data || [];

      this.venditaEconomicaForm.venditoriDisponibili =
        profili
          .filter(profilo => profilo?.id)
          .filter(
            (profilo, indice, array) =>
              array.findIndex(p => p.id === profilo.id) === indice
          );

      const referente = profili.find(
        p => p.ruolo_economico === 'referente'
      );

      const tomas = profili.find(
        p => p.ruolo_economico === 'produzione'
      );

      if (!referente) {
        this.erroreEconomia =
          'Profilo economico di Alessandro non trovato.';
        this.venditaEconomicaForm.partecipanti = [];
        return;
      }

      if (!tomas) {
        this.erroreEconomia =
          'Profilo economico di Tomas non trovato.';
        this.venditaEconomicaForm.partecipanti = [];
        return;
      }

      const creaPartecipante = (profilo, ruolo) => ({
        id: profilo.id,

        nome:
          ruolo === 'referente'
            ? 'Alessandro'
            : ruolo === 'produzione'
              ? 'Tomas'
              : (
                  profilo.username ||
                  profilo.nome ||
                  'Venditore'
                ),

        ruolo,

        modalitaFatturazione: 'nessuna',
        importoFatturato: 0,
        faFattura: false,
        haVenduto: false,

        quotaOverride: false,
        quotaEffettiva: null,
        noteQuota: '',

        saldato: false,
        dataSaldo: null,
        bloccato: true
      });

      /*
       * La vendita parte sempre dai due partecipanti strutturali.
       * Eventuali venditori terzi vengono aggiunti esplicitamente.
       */
      const partecipanti = [
        creaPartecipante(referente, 'referente')
      ];

      if (tomas.id !== referente.id) {
        partecipanti.push(
          creaPartecipante(tomas, 'produzione')
        );
      }

      const utenteCorrente = !this.isAdmin && profili.find(
        profilo => profilo.id === this.sessione?.user?.id
      );
      if (utenteCorrente && !partecipanti.some(p => p.id === utenteCorrente.id)) {
        partecipanti.push(creaPartecipante(utenteCorrente, 'venditore'));
      }

      const creaTomas = this.utenteCorrenteETomas();
      const venditoreDefault = this.venditoreBaseEconomia(
        partecipanti,
        utenteCorrente?.id,
        creaTomas
      );
      this.venditaEconomicaForm.applicaBonusVenditore = false;

      if (venditoreDefault) {
        venditoreDefault.haVenduto = true;
        this.venditaEconomicaForm.incassatoDa = venditoreDefault.id;
      }

      this.venditaEconomicaForm.partecipanti = partecipanti;
    },

    // Chi ha venduto di base: l'utente che registra, tranne Tomas, che di
    // base lascia la vendita ad Alessandro (referente).
    venditoreBaseEconomia(partecipanti, utenteId, creaTomas) {
      return (
        (!creaTomas && partecipanti.find(p => p.id === utenteId)) ||
        partecipanti.find(p => p.ruolo === 'referente')
      );
    },

    // Passo Cliente: vendite attive e prossimo rinnovo del cliente scelto,
    // per controllare di aver scelto quello giusto.
    riepilogoClienteEconomia() {
      const cliente = this.clienteEconomiaSelezionato;
      if (!cliente?.id) return { vendite: [], rinnovo: '' };
      const vendite = (this.venditeAttivePerCliente?.[cliente.id] || []).map(v => ({
        id: v.id,
        titolo: (v.configurazione_commerciale?.nome_vendita || v.servizio || 'Contratto').trim(),
        importo: Number(v.importo_vendita) || 0,
        data: v.data_vendita || ''
      }));
      return { vendite, rinnovo: String(cliente.data_rinnovo || '').slice(0, 10) };
    },

    venditoriTerziDisponibiliEconomia() {
      const presenti = new Set(
        this.venditaEconomicaForm.partecipanti
          .map(partecipante => partecipante.id)
      );

      return (
        this.venditaEconomicaForm.venditoriDisponibili || []
      ).filter(profilo => !presenti.has(profilo.id));
    },

    aggiungiVenditoreTerzoEconomia(profiloId) {
      if (!profiloId) return;

      const profilo = (
        this.venditaEconomicaForm.venditoriDisponibili || []
      ).find(p => p.id === profiloId);

      if (!profilo) return;

      const esiste =
        this.venditaEconomicaForm.partecipanti.some(
          p => p.id === profilo.id
        );

      if (esiste) return;

      const partecipante = {
        id: profilo.id,

        nome:
          profilo.username ||
          profilo.nome ||
          'Venditore',

        ruolo: 'venditore',

        modalitaFatturazione: 'nessuna',
        importoFatturato: 0,
        faFattura: false,
        haVenduto: false,

        quotaOverride: false,
        quotaEffettiva: null,
        noteQuota: '',

        saldato: false,
        dataSaldo: null,
        bloccato: true
      };

      this.venditaEconomicaForm.partecipanti.push(
        partecipante
      );

      /*
       * Se aggiungo esplicitamente un venditore terzo,
       * viene considerato il venditore della vendita.
       */
      this.impostaVenditoreEconomia(partecipante);
    },

    rimuoviVenditoreTerzoEconomia(partecipante) {
      if (!partecipante || partecipante.ruolo !== 'venditore') {
        return;
      }

      const eraVenditore = partecipante.haVenduto;

      this.venditaEconomicaForm.partecipanti =
        this.venditaEconomicaForm.partecipanti.filter(
          p => p.id !== partecipante.id
        );

      if (eraVenditore) {
        const referente =
          this.venditaEconomicaForm.partecipanti.find(
            p => p.ruolo === 'referente'
          );

        if (referente) {
          this.impostaVenditoreEconomia(referente);
        }
      }
    },

    impostaVenditoreEconomia(partecipante) {
      this.venditaEconomicaForm.partecipanti.forEach(p => {
        p.haVenduto = p.id === partecipante.id;
      });
      if (this.modalitaEconomia === 'vendita') {
        this.venditaEconomicaForm.incassatoDa = partecipante.id;
      }
    },

    modalitaFatturazioneAdminEconomia() {
      const valore = this.venditaEconomicaForm.modalitaFatturazioneAdmin;
      return ['totale', 'mista', 'nessuna'].includes(valore)
        ? valore
        : 'nessuna';
    },

    calcolaImportoFatturatoDaPercentuale() {
      const vendita = Math.max(
        0,
        Number(this.venditaEconomicaForm.importoVendita) || 0
      );
      const percentuale = Math.min(
        100,
        Math.max(
          0,
          Number(this.venditaEconomicaForm.percentualeFatturataAdmin) || 0
        )
      );

      this.venditaEconomicaForm.importoFatturatoAdmin =
        Math.round(vendita * percentuale) / 100;
    },

    calcolaPercentualeFatturataDaImporto() {
      const vendita = Math.max(
        0,
        Number(this.venditaEconomicaForm.importoVendita) || 0
      );
      const importo = Math.max(
        0,
        Number(this.venditaEconomicaForm.importoFatturatoAdmin) || 0
      );

      this.venditaEconomicaForm.percentualeFatturataAdmin =
        vendita > 0
          ? Math.min(100, Math.round((importo / vendita) * 10000) / 100)
          : 0;
    },

    importoFatturatoAdminEconomia() {
      const importo = Math.max(
        0,
        Number(this.venditaEconomicaForm.importoVendita) || 0
      );

      const modalita = this.modalitaFatturazioneAdminEconomia();

      if (modalita === 'totale') return importo;
      if (modalita === 'nessuna') return 0;

      return Math.min(
        importo,
        Math.max(
          0,
          Number(this.venditaEconomicaForm.importoFatturatoAdmin) || 0
        )
      );
    },

    partecipantiPerMotoreEconomia() {
      return this.venditaEconomicaForm.partecipanti.map(partecipante => {
        if (partecipante.ruolo !== 'referente') {
          return { ...partecipante };
        }

        return {
          ...partecipante,
          modalitaFatturazione:
            this.modalitaFatturazioneAdminEconomia(),
          importoFatturato:
            this.importoFatturatoAdminEconomia()
        };
      });
    },

    risultatoMotoreEconomia() {
      const engine = economicEngineApi();

      if (!engine) {
        throw new Error(
          'Motore economico non disponibile.'
        );
      }

      return engine.calcolaRipartizioneEconomica({
        importoVendita:
          Number(this.venditaEconomicaForm.importoVendita) || 0,
        costi: this.venditaEconomicaForm.costi || [],
        partecipanti: this.partecipantiPerMotoreEconomia(),
        percentualeRiduzioneNoFattura:
          Number(
            this.venditaEconomicaForm.percentualeRiduzioneNoFattura
          ) || 0,
        applicaBonusVenditore:
          this.venditaEconomicaForm.applicaBonusVenditore === true
      });
    },

    risultatoPartecipanteMotoreEconomia(partecipante) {
      const risultato = this.risultatoMotoreEconomia();

      if (partecipante.id) {
        const perId = risultato.partecipanti.find(
          p => p.id === partecipante.id
        );

        if (perId) return perId;
      }

      if (partecipante.nome) {
        const perNomeERuolo = risultato.partecipanti.find(
          p =>
            p.ruolo === partecipante.ruolo &&
            p.nome === partecipante.nome
        );

        if (perNomeERuolo) return perNomeERuolo;
      }

      // Nei test e nei dati legacy può mancare id/nome.
      // I ruoli economici principali sono univoci nella vendita,
      // quindi il ruolo è un fallback sicuro.
      const stessoRuolo = risultato.partecipanti.filter(
        p => p.ruolo === partecipante.ruolo
      );

      return stessoRuolo.length === 1
        ? stessoRuolo[0]
        : null;
    },

    percentualeFatturataAdminEconomia() {
      return (
        this.risultatoMotoreEconomia()
          .percentualeFatturataAdmin / 100
      );
    },

    nettoDistribuibileEconomia() {
      return this.risultatoMotoreEconomia()
        .nettoDistribuibile;
    },

    partecipanteUtenteCorrenteEconomia() {
      const partecipanti =
        this.venditaEconomicaForm.partecipanti || [];

      const userId = this.sessione?.user?.id;

      if (userId) {
        const perId = partecipanti.find(
          partecipante => partecipante.id === userId
        );

        if (perId) return perId;
      }

      const identita = [
        this.profilo?.nome,
        this.profilo?.username,
        this.profiloPersonale?.nome,
        this.profiloPersonale?.username
      ]
        .filter(Boolean)
        .map(valore => String(valore).trim().toLowerCase());

      return partecipanti.find(partecipante =>
        identita.includes(
          String(partecipante.nome || '')
            .trim()
            .toLowerCase()
        )
      ) || null;
    },

    quotaUtenteCorrenteEconomia() {
      const partecipante =
        this.partecipanteUtenteCorrenteEconomia();

      if (!partecipante) return 0;

      return this.calcoloPartecipanteEconomia(
        partecipante
      ).quotaFinale || 0;
    },

    quotaBaseLordaEconomia() {
      const risultato = this.risultatoMotoreEconomia();
      return risultato.partecipanti[0]?.quotaBaseLorda || 0;
    },

    quotaBaseEconomia() {
      const risultato = this.risultatoMotoreEconomia();
      return risultato.partecipanti[0]?.quotaBase || 0;
    },

    bonusVenditoreEconomia() {
      if (
        this.venditaEconomicaForm.partecipanti.length !== 2
      ) {
        return 0;
      }

      const venditore =
        this.risultatoMotoreEconomia().partecipanti.find(
          p => p.haVenduto
        );

      if (!venditore) return 0;

      return Math.max(
        0,
        venditore.quotaTeorica - venditore.quotaBase
      );
    },

    quotaTeoricaPartecipanteEconomia(partecipante) {
      return (
        this.risultatoPartecipanteMotoreEconomia(partecipante)
          ?.quotaTeorica || 0
      );
    },

    modalitaFatturazionePartecipanteEconomia(partecipante) {
      const valore =
        partecipante.modalitaFatturazione || 'nessuna';

      return ['totale', 'mista', 'nessuna'].includes(valore)
        ? valore
        : 'nessuna';
    },

    riduzioneNoFatturaPartecipanteEconomia(partecipante) {
      return (
        this.risultatoPartecipanteMotoreEconomia(partecipante)
          ?.riduzioneNoFattura || 0
      );
    },

    bonusNoFatturaAdminEconomia() {
      const referente =
        this.risultatoMotoreEconomia().partecipanti.find(
          p => p.ruolo === 'referente'
        );

      return referente?.bonusAdmin || 0;
    },

    quotaEffettivaPartecipanteEconomia(
      partecipante,
      quotaCalcolata = null
    ) {
      if (quotaCalcolata == null) {
        return (
          this.risultatoPartecipanteMotoreEconomia(partecipante)
            ?.quotaFinale || 0
        );
      }

      const calcolata = Math.max(
        0,
        Number(quotaCalcolata) || 0
      );

      if (!partecipante.quotaOverride) {
        return calcolata;
      }

      const valore = Number(partecipante.quotaEffettiva);

      return Number.isFinite(valore) && valore >= 0
        ? valore
        : calcolata;
    },

    calcoloPartecipanteEconomia(partecipante) {
      const risultato =
        this.risultatoPartecipanteMotoreEconomia(
          partecipante
        );

      if (!risultato) {
        return {
          quotaBase: 0,
          quotaTeorica: 0,
          bonusVendita: 0,
          riduzioneNoFattura: 0,
          bonusAdmin: 0,
          quotaCalcolata: 0,
          quotaFinale: 0,
          quotaEffettiva: 0,
          rimborsoCosti: 0,
          percentualeRiduzione: 0,
          percentualeTasseEffettiva: 0,
          importoTasse: 0,
          importoFatturato: 0,
          importoNonFatturato: 0
        };
      }

      const motore = this.risultatoMotoreEconomia();

      const bonusVendita =
        partecipante.haVenduto &&
        this.venditaEconomicaForm.partecipanti.length === 2
          ? Math.max(
              0,
              risultato.quotaTeorica - risultato.quotaBase
            )
          : 0;

      return {
        quotaBase: risultato.quotaBase,
        quotaTeorica: risultato.quotaTeorica,
        bonusVendita,
        riduzioneNoFattura:
          risultato.riduzioneNoFattura,
        bonusAdmin: risultato.bonusAdmin,
        quotaCalcolata: risultato.quotaCalcolata,
        quotaFinale: risultato.quotaFinale,
        quotaEffettiva: risultato.quotaFinale,
        rimborsoCosti: risultato.rimborsoCosti || 0,

        percentualeRiduzione:
          Number(
            this.venditaEconomicaForm.percentualeRiduzioneNoFattura
          ) || 0,

        percentualeTasseEffettiva:
          motore.percentualeTasse *
          (motore.percentualeFatturataAdmin / 100),

        importoTasse: Math.max(
          0,
          risultato.quotaBaseLorda -
            risultato.quotaBase
        ),

        importoFatturato:
          risultato.importoFatturato,

        importoNonFatturato:
          risultato.importoNonFatturato
      };
    },

    totaleQuoteFinaliEconomia() {
      return this.risultatoMotoreEconomia()
        .totaleQuote;
    },

    totaleTrattenuteEconomia() {
      return this.risultatoMotoreEconomia()
        .partecipanti
        .filter(p => p.ruolo !== 'referente')
        .reduce(
          (totale, p) =>
            totale + p.riduzioneNoFattura,
          0
        );
    },

    etichettaRuoloEconomia(ruolo) {
      if (ruolo === 'referente') return 'Referente';
      if (ruolo === 'produzione') return 'Produzione sito';
      if (ruolo === 'venditore') return 'Venditore';
      return 'Collaboratore';
    },

    apriAnagraficaEconomia() {
      if (!this.clienteEconomiaSelezionato) return;
      this.anagraficaEconomiaAperta = true;
    },

    chiudiAnagraficaEconomia() {
      this.anagraficaEconomiaAperta = false;
    },

    creaCostoEconomia(descrizione, importo) {
      return {
        id: `${Date.now()}-${Math.random()}`,
        descrizione,
        importo
      };
    },

    impostaCostiClienteEconomia(cliente) {
      this.venditaEconomicaForm.costi = costiGestioneCliente(cliente)
        .map(costo => this.creaCostoEconomia(costo.descrizione, costo.importo));
    },

    azzeraRicercaClienteEconomia() {
      this.venditaEconomicaForm.clienteRicerca = '';

      globalThis.requestAnimationFrame(() => {
        const campo =
          document.querySelector('.economy-client-searchbox');

        if (campo) {
          campo.textContent = '';
        }
      });
    },

    clientiEconomiaFiltrati() {
      const testo = (this.venditaEconomicaForm.clienteRicerca || '')
        .trim()
        .toLowerCase();

      if (!testo || this.clienteEconomiaSelezionato) return [];

      return this.clienti
        .filter(cliente => {
          return [
            cliente.nome,
            cliente.referente,
            cliente.telefono,
            cliente.email,
            cliente.piva
          ]
            .filter(Boolean)
            .some(valore => String(valore).toLowerCase().includes(testo));
        })
        .slice(0, 8);
    },

    async selezionaClienteEconomia(cliente, { senzaAvviso = false, restaNelPasso = false } = {}) {
      if (this.modalitaEconomia === 'incasso') {
        return this.apriPagamentoCliente(cliente);
      }

      // Un cliente puo avere piu contratti (es. due domini): se ne ha gia uno
      // attivo chiedo conferma, cosi' non si crea una seconda vendita per errore.
      const haVenditaAttiva =
        cliente.haVenditaAttiva ||
        (this.venditeAttivePerCliente?.[cliente.id] || []).length > 0;
      if (
        !senzaAvviso &&
        haVenditaAttiva &&
        this.modalitaEconomia === 'vendita' &&
        !(await this.chiediConferma(
          `${cliente.nome} ha già una vendita attiva. Vuoi aggiungerne un'altra?`,
          'Aggiungi vendita'
        ))
      ) {
        return;
      }

      this.clienteEconomiaSelezionato = cliente;
      this.venditaEconomicaForm.clienteId = cliente.id;
      this.azzeraRicercaClienteEconomia();
      this.erroreEconomia = '';

      /*
       * Una nuova vendita parte dal configuratore corrente.
       * Non eredita prezzo, pacchetto o costi storici del cliente.
       */
      this.aggiornaConfigurazioneVendita();
      this.aggiornaSnapshotEconomia();

      // Cliente gia scelto altrove (scheda cliente, Nuovo cliente, Modifica
      // vendita): si parte dal passo Vendita. Dalla lista del passo 1 si resta
      // li, a vedere il cliente scelto, finche non si preme Avanti.
      if (!restaNelPasso) this.passoVendita = 2;
    },

    async registraVenditaPerClienteEconomia() {
      const cliente = this.clienteEconomiaSelezionato;
      if (!cliente?.id) return;

      await this.apriEconomia('vendita');
      this.selezionaClienteEconomia(cliente);
    },

    // Riapre lo stesso configuratore usato per registrare un pagamento,
    // precompilato con i dati del pagamento esistente: sull'invio si va a
    // correggere quel pagamento (RPC modifica_pagamento_economico) invece
    // di crearne uno nuovo. Così il ricalcolo delle quote usa lo stesso
    // motore economico della registrazione originale.
    async modificaPagamentoCliente(cliente, pagamento) {
      if (!cliente?.id || !pagamento?.id || pagamento.stato === 'annullato') return;
      if (pagamento.stato === 'incassato' && !this.isAdmin) return;

      await this.apriEconomia('incasso');
      this.clienteEconomiaSelezionato = cliente;
      this.erroreEconomia = '';
      this.successoEconomia = '';
      this.caricandoVenditeIncasso = true;

      try {
        const { data, error } = await window.supabaseClient
          .from('vendite')
          .select('id,cliente_id,venditore_id,servizio,importo_vendita,data_vendita,creato_il,applica_bonus_venditore')
          .eq('id', pagamento.vendita_id)
          .maybeSingle();

        if (error || !data) {
          this.erroreEconomia = 'Vendita collegata al pagamento non disponibile.';
          return;
        }

        this.venditeClienteIncasso = [data];
        await this.selezionaVenditaIncasso(data.id);

        // pagamentoInModificaId segna "sono qui per correggere questo
        // pagamento" (label e pulsante Annulla in UI). pagamentoPrevistoId
        // resta solo l'instradamento RPC per le rate previste: è lo stesso
        // campo che apriPagamentoCliente() usa per il flusso "Incassa" già
        // esistente, che NON deve ereditare l'etichetta di modifica.
        this.pagamentoInModificaId = pagamento.id;

        if (pagamento.stato === 'previsto') {
          this.pagamentoPrevistoId = pagamento.id;
          this.venditaEconomicaForm.statoIncasso = 'previsto';
        } else {
          this.pagamentoPrevistoId = null;
          this.venditaEconomicaForm.statoIncasso = 'incassato';
        }

        this.venditaEconomicaForm.importoIncassato = Number(pagamento.importo) || null;
        this.venditaEconomicaForm.metodoPagamento = pagamento.metodo || '';
        this.venditaEconomicaForm.notePagamento = pagamento.note || '';
        this.venditaEconomicaForm.dataPagamento = pagamento.data_pagamento || this.dataISOOggi();
        this.venditaEconomicaForm.dataScadenza = pagamento.data_scadenza || '';
        this.venditaEconomicaForm.incassatoDa =
          pagamento.incassato_da || data.venditore_id || null;

        this.aggiornaSnapshotEconomia();
      } finally {
        this.caricandoVenditeIncasso = false;
      }

      this.view = 'economia';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    annullaModificaPagamento() {
      this.cambiaClienteEconomia();
    },

    // Un incasso torna a essere una rata prevista tramite RPC atomica:
    // resta così visibile in Agenda/Home e può essere registrato di nuovo.
    async eliminaPagamentoCliente(cliente, pagamento) {
      if (!cliente?.id || !pagamento?.id || this.eliminandoPagamentoId) return;
      if (pagamento.stato === 'incassato' && !this.isAdmin) return;

      const annullaIncasso = pagamento.stato === 'incassato';
      const messaggio = annullaIncasso
        ? `Annullare l’incasso di ${formattaEuro(pagamento.importo)}? Tornerà tra i pagamenti da registrare.`
        : `Eliminare questa rata prevista da ${formattaEuro(pagamento.importo)}?`;

      const confermato = await this.chiediConferma(
        messaggio,
        annullaIncasso ? 'Annulla incasso' : 'Elimina'
      );
      if (!confermato) return;

      this.eliminandoPagamentoId = pagamento.id;
      this.errorePagamentiCliente = '';

      try {
        const risultato = annullaIncasso
          ? await window.supabaseClient.rpc(
              'annulla_incasso_economico',
              { p_pagamento_id: pagamento.id }
            )
          : await window.supabaseClient
              .from('pagamenti')
              .delete()
              .eq('id', pagamento.id)
              .select('id');
        const { data, error } = risultato;

        if (error) {
          this.errorePagamentiCliente =
            `Pagamento non ${annullaIncasso ? 'annullato' : 'eliminato'}: ${error.message}`;
          this.mostraFeedbackErrore(
            annullaIncasso ? 'Incasso non annullato' : 'Rata non eliminata',
            error.message
          );
          return;
        }

        // La RLS filtra in silenzio: se non torna alcuna riga il permesso
        // manca, ma error resta null. Senza questo controllo l'utente non
        // saprebbe perché il pagamento è ancora lì dopo aver confermato.
        if (!data || (!annullaIncasso && data.length === 0)) {
          this.errorePagamentiCliente =
            `Pagamento non ${annullaIncasso ? 'annullato' : 'eliminato'}: non hai i permessi necessari.`;
          this.mostraFeedbackErrore(
            annullaIncasso ? 'Incasso non annullato' : 'Rata non eliminata',
            'Non hai i permessi necessari.'
          );
          return;
        }

        await this.caricaPagamentiCliente(cliente.id, pagamento.vendita_id);

        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
        } else {
          await this.caricaClienti();
          await this.caricaStatisticheVenditore();
        }

        // Incasso annullato: scontrino con i dati dell'incasso appena tolto.
        // L'RPC restituisce l'id della rata tornata "prevista": e' la riga
        // da evidenziare nello storico.
        if (annullaIncasso) {
          this.mostraFeedback({
            ...this.costruisciScontrinoIncasso(
              pagamento,
              { annullato: true, nomeCliente: cliente.nome || '' }
            ),
            pagamentoId: typeof data === 'string' ? data : pagamento.id
          });
        }
      } finally {
        this.eliminandoPagamentoId = null;
      }
    },

    nomePartecipanteTrasferimento(quota) {
      if (quota?.ruolo === 'referente') return 'Alessandro';
      if (quota?.ruolo === 'produzione') return 'Tomas';
      return quota?.profilo?.username || quota?.profilo?.nome ||
        this.nomeVenditorePerId(quota?.profilo_id) || 'Venditore';
    },

    // Nomi di tutti i venditori, presi dalla RPC get_partecipanti_economici
    // (security definer: bypassa la RLS su profili, che altrimenti lascia
    // leggere solo il proprio profilo). Serve per mostrare "a chi"/"da chi"
    // nelle quote di un collega, dove il join diretto su profili torna vuoto.
    async caricaMappaNomiVenditori() {
      if (Object.keys(this.mappaNomiVenditori).length) return;

      const { data, error } = await window.supabaseClient
        .rpc('get_partecipanti_economici');
      if (error || !data) return;

      this.mappaNomiVenditori = data.reduce((mappa, profilo) => {
        if (!profilo?.id) return mappa;
        mappa[profilo.id] =
          profilo.ruolo_economico === 'referente'
            ? 'Alessandro'
            : profilo.ruolo_economico === 'produzione'
              ? 'Tomas'
              : (profilo.username || profilo.nome || 'Venditore');
        return mappa;
      }, {});
    },

    nomeVenditorePerId(profiloId) {
      return this.mappaNomiVenditori[profiloId] || '';
    },

    // Raggruppa più pagamenti reali dello stesso cliente/controparte in
    // un'unica riga (es. Tarantella incassata 2 volte = 1 riga da 60€, non
    // 2 righe da 30€): la causa non era un duplicato, erano 2 incassi veri.
    _raggruppaQuote(lista, chiaveFn) {
      const gruppi = lista.reduce((mappa, quota) => {
        const chiave = chiaveFn(quota);
        if (!mappa[chiave]) {
          mappa[chiave] = {
            ...quota,
            chiave,
            quota_effettiva: 0,
            pagamentoIds: [],
            pesoIncassi: 0,
            pesoFatturato: 0,
            coloreNoto: true
          };
        }
        const gruppo = mappa[chiave];
        gruppo.quota_effettiva += Number(quota.quota_effettiva || 0);
        gruppo.pagamentoIds.push(quota.pagamento_id);
        if (quota.percentualeFatturata === null || quota.percentualeFatturata === undefined) {
          gruppo.coloreNoto = false;
        } else {
          const peso = Number(quota.importoIncasso) > 0 ? Number(quota.importoIncasso) : 1;
          gruppo.pesoIncassi += peso;
          gruppo.pesoFatturato += peso * Number(quota.percentualeFatturata) / 100;
        }
        return mappa;
      }, {});
      return Object.values(gruppi);
    },

    async caricaStatoContratti(pagamentoIds) {
      const ids = [...new Set((pagamentoIds || []).filter(Boolean))];
      if (!ids.length) return;

      const { data, error } = await window.supabaseClient
        .rpc('stato_contratti_pagamenti', { p_pagamento_ids: ids });

      if (error) {
        this.mostraToast('error', 'Incassato del contratto non caricato', error.message);
        return;
      }

      const numero = valore => (valore === null || valore === undefined ? null : Number(valore));
      this.statoContratti = {
        ...this.statoContratti,
        ...Object.fromEntries((data || []).filter(riga => riga.vendita_id).map(riga => [riga.pagamento_id, {
          venditaId: riga.vendita_id,
          totale: Number(riga.totale),
          incassato: Number(riga.incassato),
          mancaFatturato: numero(riga.manca_fatturato),
          mancaCash: numero(riga.manca_cash)
        }]))
      };
    },

    contrattiDi(pagamentoIds) {
      const perVendita = new Map();
      (pagamentoIds || []).forEach(id => {
        const c = this.statoContratti[id];
        if (!c) return;
        const visto = perVendita.get(c.venditaId);
        if (!visto || c.incassato > visto.incassato) perVendita.set(c.venditaId, c);
      });
      return [...perVendita.values()];
    },

    testoMancante(c) {
      const manca = Math.round((c.totale - c.incassato) * 100) / 100;
      if (manca <= 0) return 'Con questa chiudi il contratto';
      const base = 'Mancano ' + formattaEuro(manca);
      if (c.mancaFatturato === null || c.mancaCash === null) return base;
      if (c.mancaFatturato <= 0) return base + ' in cash';
      if (c.mancaCash <= 0) return base + ' da fatturare';
      return base + ' · ' + formattaEuro(c.mancaFatturato) + ' da fatturare e ' + formattaEuro(c.mancaCash) + ' cash';
    },

    async caricaPercentualiFatturate(pagamentoIds) {
      const ids = [...new Set((pagamentoIds || []).filter(Boolean))];
      if (!ids.length) return {};

      await this.caricaStatoContratti(ids);

      const { data, error } = await window.supabaseClient
        .rpc('percentuali_fatturate_pagamenti', { p_pagamento_ids: ids });

      if (error) {
        this.mostraToast('error', 'Fatturato/cash non caricato', error.message);
        return {};
      }

      return Object.fromEntries(
        (data || []).map(riga => [riga.pagamento_id, Number(riga.percentuale_fatturata)])
      );
    },

    clickRigaQuota(quota) {
      if (this.selezioneQuote.attiva) return this.scegliQuota(quota);
      if (quota.pagamentoIds.length > 1) return this.apriDettaglioQuoteGruppo(quota);
      if (!quota.clienteId) return this.confermaQuotaConDettaglio(quota);
      return this.apriScheda(quota.clienteId, { pagamentoId: quota.pagamentoIds[0] });
    },

    etichettaColoreIncasso(pagamento) {
      if (!pagamento || pagamento.stato !== 'incassato' || !pagamento.metodo) return null;
      return pagamento.metodo === 'Contanti'
        ? { testo: 'CASH', classe: 'is-black' }
        : { testo: 'FATTURATO', classe: 'is-white' };
    },

    etichettaColoreQuota(quota) {
      if (!quota?.coloreNoto || !quota.pesoIncassi) return null;
      const white = Math.round(quota.pesoFatturato / quota.pesoIncassi * 100);
      if (white >= 100) return { testo: 'FATTURATO', classe: 'is-white' };
      if (white <= 0) return { testo: 'CASH', classe: 'is-black' };
      return { testo: white + '% fatturato · ' + (100 - white) + '% cash', classe: 'is-mista', white, black: 100 - white };
    },

    trasferimentiDaConfermareRaggruppati() {
      return this._raggruppaQuote(
        this.trasferimentiDaConfermare,
        quota => (quota.clienteId || '') + '|' + (quota.pagamenti?.incassato_da || '')
      );
    },

    quoteDaTrasferireRaggruppate() {
      return this._raggruppaQuote(
        this.quoteDaTrasferire,
        quota => (quota.clienteId || '') + '|' + (quota.profilo_id || '')
      );
    },

    quoteAdminRaggruppate() {
      return this._raggruppaQuote(
        this.quoteAdmin,
        quota => (quota.clienteId || '') + '|' + (quota.pagamenti?.incassato_da || '') + '|' + (quota.profilo_id || '')
      );
    },

    conRimborsoCosti(riga) {
      return {
        ...riga,
        quota_effettiva:
          Number(riga.quota_effettiva || 0) + Number(riga.rimborso_costi || 0)
      };
    },

    totaleQuote(lista) {
      return (lista || []).reduce(
        (totale, quota) => totale + Number(quota.quota_effettiva || 0),
        0
      );
    },

    totaleQuoteDaConfermare() {
      return this.totaleQuote(this.trasferimentiDaConfermare) + this.totaleConsegneInArrivo();
    },

    // Quanto di un elenco di quote e' fatturato e quanto e' cash, in euro.
    // Ogni quota pesa per la percentuale fatturata del suo incasso; se la
    // percentuale non e' nota l'importo va in "nonDefinito", mai nel cash.
    riepilogoFatturatoCash(righe = []) {
      const tot = { fatturato: 0, cash: 0, nonDefinito: 0 };
      (righe || []).forEach(riga => {
        const importo = Number(riga?.quota_effettiva) || 0;
        const pct = riga?.percentualeFatturata;
        if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
          tot.nonDefinito += importo;
          return;
        }
        const peso = Math.max(0, Math.min(100, Number(pct))) / 100;
        tot.fatturato += importo * peso;
        tot.cash += importo * (1 - peso);
      });
      const arrotonda = n => Math.round((n + Number.EPSILON) * 100) / 100;
      return {
        fatturato: arrotonda(tot.fatturato),
        cash: arrotonda(tot.cash),
        nonDefinito: arrotonda(tot.nonDefinito)
      };
    },

    riepilogoFatturatoCashDaConfermare() {
      return this.riepilogoFatturatoCash([
        ...(this.trasferimentiDaConfermare || []),
        ...(this.consegneInArrivo || []).flatMap(g => g.righe || [])
      ]);
    },

    riepilogoFatturatoCashDaTrasferire() {
      return this.riepilogoFatturatoCash(this.isAdmin ? this.quoteAdmin : this.quoteDaTrasferire);
    },

    totaleQuoteDaTrasferire() {
      return this.totaleQuote(this.isAdmin ? this.quoteAdmin : this.quoteDaTrasferire);
    },

    numeroAzioniQuote() {
      return this.isAdmin
        ? this.quoteAdminRaggruppate().length
        : this.trasferimentiDaConfermareRaggruppati().length +
            this.numeroConsegneInArrivo() +
            this.quoteDaTrasferireRaggruppate().length;
    },

    azioniQuoteHome() {
      const quante = n => n === 1 ? '1 quota' : n + ' quote';
      const rete = this.quoteReteDaConfermare || [];
      const conferma = this.trasferimentiDaConfermareRaggruppati().length +
        this.numeroConsegneInArrivo() + rete.length;
      const dare = this.quoteDaTrasferireRaggruppate().length;
      const azioni = [];
      if (conferma) azioni.push({
        titolo: 'Da confermare · ' + quante(conferma),
        poi: 'conferma ' + quante(conferma),
        totale: rete.reduce((somma, q) => somma + Number(q.importo || 0), this.totaleQuoteDaConfermare())
      });
      if (dare) azioni.push({
        titolo: 'Da dare · ' + quante(dare),
        poi: 'dai ' + quante(dare),
        totale: this.totaleQuoteDaTrasferire()
      });
      return azioni;
    },

    totaleQuoteAperte() {
      return this.isAdmin
        ? this.totaleQuoteDaTrasferire()
        : this.totaleQuoteDaConfermare() + this.totaleQuoteDaTrasferire();
    },

    descrizioneAzioniQuote() {
      if (this.isAdmin) {
        return this.numeroAzioniQuote() === 1
          ? '1 trasferimento da verificare'
          : this.numeroAzioniQuote() + ' trasferimenti da verificare';
      }

      const daConfermare = this.trasferimentiDaConfermareRaggruppati().length + this.numeroConsegneInArrivo();
      const daTrasferire = this.quoteDaTrasferireRaggruppate().length;
      return [
        daConfermare ? daConfermare + ' da confermare' : '',
        daTrasferire ? daTrasferire + ' da trasferire' : ''
      ].filter(Boolean).join(' · ');
    },

    async caricaQuoteAperte() {
      await this.caricaTrasferimentiDaConfermare();
      await this.caricaQuoteReteDaConfermare();
      if (this.isAdmin) await this.caricaQuoteAdmin();
      else await this.caricaQuoteDaTrasferire();
    },

    trasferimentoPagamentoCompleto(pagamento) {
      return (pagamento?.quote_trasferimento || [])
        .filter(quota =>
          quota.profilo_id !== pagamento.incassato_da &&
          Number(quota.quota_effettiva) > 0
        )
        .every(quota => !!quota.ricevuta_il);
    },

    async caricaTrasferimentiDaConfermare() {
      const profiloId = this.sessione?.user?.id;
      this.trasferimentiDaConfermare = [];
      this.consegneInArrivo = [];
      if (!profiloId) return;

      const { data, error } = await window.supabaseClient
        .from('pagamento_partecipanti')
        .select(`
          id,
          pagamento_id,
          quota_effettiva,
          rimborso_costi,
          ricevuta_il,
          consegnata_il,
          consegna_gruppo_id,
          pagamenti!inner(
            id,
            incassato_da,
            stato,
            importo,
            data_pagamento,
            note,
            vendite!inner(cliente_id, clienti(nome))
          )
        `)
        .eq('profilo_id', profiloId)
        .is('ricevuta_il', null)
        .gt('quota_effettiva', 0)
        .eq('pagamenti.stato', 'incassato');

      if (error) {
        this.mostraToast('error', 'Quote da confermare non caricate', error.message);
        return;
      }

      await this.caricaMappaNomiVenditori();

      const percentuali = await this.caricaPercentualiFatturate((data || []).map(q => q.pagamento_id));
      const tutte = (data || []).map(riga => this.conRimborsoCosti(riga))
        .filter(quota => quota.pagamenti?.incassato_da !== profiloId)
        .map(quota => ({
          ...quota,
          clienteId: quota.pagamenti?.vendite?.cliente_id || null,
          clienteNome: quota.pagamenti?.vendite?.clienti?.nome || '',
          controparteNome: this.nomeVenditorePerId(quota.pagamenti?.incassato_da),
          dataPagamento: quota.pagamenti?.data_pagamento || null,
          importoIncasso: quota.pagamenti?.importo ?? null,
          percentualeFatturata: percentuali[quota.pagamento_id] ?? null,
          noteIncasso: quota.pagamenti?.note || ''
        }));

      this.trasferimentiDaConfermare = tutte.filter(quota => !quota.consegnata_il);
      this.consegneInArrivo = this.raggruppaConsegne(
        tutte.filter(quota => quota.consegnata_il && quota.consegna_gruppo_id),
        quota => quota.controparteNome,
        percentuali
      );
    },

    // Quote di rete (10%) che HAI diritto di ricevere da pagamenti incassati
    // da altri e che non hai ancora confermato.
    async caricaQuoteReteDaConfermare() {
      const profiloId = this.sessione?.user?.id;
      this.quoteReteDaConfermare = [];
      if (!profiloId) return;

      const { data, error } = await window.supabaseClient
        .from('pagamento_quote_rete')
        .select(`
          id, pagamento_id, importo, da_profilo_id,
          pagamenti!inner(id, incassato_da, stato, importo, data_pagamento,
            vendite!inner(cliente_id, clienti(nome)))
        `)
        .eq('a_profilo_id', profiloId)
        .is('ricevuta_il', null)
        .eq('pagamenti.stato', 'incassato');

      if (error) {
        this.mostraToast('error', 'Quote di rete non caricate', error.message);
        return;
      }

      await this.caricaMappaNomiVenditori();
      await this.caricaStatoContratti((data || []).map(q => q.pagamento_id));

      this.quoteReteDaConfermare = (data || [])
        .filter(q => q.pagamenti?.incassato_da !== profiloId)
        .map(q => ({
          ...q,
          clienteNome: q.pagamenti?.vendite?.clienti?.nome || '',
          controparteNome: this.nomeVenditorePerId(q.pagamenti?.incassato_da),
          dataPagamento: q.pagamenti?.data_pagamento || null
        }));
    },

    async confermaQuotaRete(pagamentoId) {
      if (!pagamentoId || this.confermandoQuotaReteId) return;
      this.confermandoQuotaReteId = pagamentoId;
      let salvata = false;

      try {
        const { error } = await window.supabaseClient.rpc(
          'conferma_quota_rete',
          { p_pagamento_id: pagamentoId }
        );

        if (error) {
          this.mostraToast('error', 'Conferma non salvata', error.message);
          return;
        }

        salvata = true;
      } catch (err) {
        this.mostraToast('error', 'Conferma non salvata', err?.message || String(err));
      } finally {
        this.confermandoQuotaReteId = null;
      }

      // Fuori dal try: un errore di ricarica non deve dire "non salvata".
      if (!salvata) return;
      await this.caricaQuoteReteDaConfermare();
      this.mostraToast('success', 'Quota di rete confermata.');
    },

    // Come confermaQuotaConDettaglio: mostra cliente e importo prima di scrivere.
    async confermaQuotaReteConDettaglio(q) {
      if (!q?.pagamento_id) return;
      const dettaglio = [
        `Confermi di aver ricevuto la quota di rete di ${formattaEuro(q.importo)}`,
        q.clienteNome ? `per ${q.clienteNome}` : ''
      ].filter(Boolean).join(' ') + '?';
      const confermato = await this.chiediConferma(dettaglio, 'Conferma ricezione');
      if (!confermato) return;
      await this.confermaQuotaRete(q.pagamento_id);
    },

    async annullaConfermaQuotaRete(pagamentoId) {
      if (!pagamentoId || this.annullandoConfermaQuotaReteId) return;
      this.annullandoConfermaQuotaReteId = pagamentoId;
      let annullata = false;

      try {
        const { error } = await window.supabaseClient.rpc(
          'annulla_conferma_quota_rete',
          { p_pagamento_id: pagamentoId }
        );

        if (error) {
          this.mostraToast('error', 'Annullamento non riuscito', error.message);
          return;
        }

        annullata = true;
      } catch (err) {
        this.mostraToast('error', 'Annullamento non riuscito', err?.message || String(err));
      } finally {
        this.annullandoConfermaQuotaReteId = null;
      }

      if (!annullata) return;
      await this.caricaQuoteReteDaConfermare();
      this.mostraToast('success', 'Conferma annullata.');
    },

    // Quote che altri partecipanti devono ancora ricevere da pagamenti che
    // HAI incassato tu: risponde a "quanto devo e a chi" lato venditore.
    async caricaQuoteDaTrasferire() {
      const profiloId = this.sessione?.user?.id;
      this.quoteDaTrasferire = [];
      this.consegneInviate = [];
      if (!profiloId) return;

      const { data, error } = await window.supabaseClient
        .from('pagamento_partecipanti')
        .select(`
          id,
          pagamento_id,
          profilo_id,
          quota_effettiva,
          rimborso_costi,
          ricevuta_il,
          consegnata_il,
          consegna_gruppo_id,
          pagamenti!inner(
            id,
            incassato_da,
            stato,
            importo,
            data_pagamento,
            note,
            vendite!inner(cliente_id, clienti(nome))
          )
        `)
        .eq('pagamenti.incassato_da', profiloId)
        .neq('profilo_id', profiloId)
        .is('ricevuta_il', null)
        .gt('quota_effettiva', 0)
        .eq('pagamenti.stato', 'incassato');

      if (error) {
        this.mostraToast('error', 'Quote da trasferire non caricate', error.message);
        return;
      }

      await this.caricaMappaNomiVenditori();
      const percentuali = await this.caricaPercentualiFatturate((data || []).map(q => q.pagamento_id));

      const tutte = (data || []).map(riga => this.conRimborsoCosti(riga)).map(quota => ({
        ...quota,
        clienteId: quota.pagamenti?.vendite?.cliente_id || null,
        clienteNome: quota.pagamenti?.vendite?.clienti?.nome || '',
        aChiNome: this.nomeVenditorePerId(quota.profilo_id),
        dataPagamento: quota.pagamenti?.data_pagamento || null,
        importoIncasso: quota.pagamenti?.importo ?? null,
        percentualeFatturata: percentuali[quota.pagamento_id] ?? null,
        noteIncasso: quota.pagamenti?.note || ''
      }));

      this.quoteDaTrasferire = tutte.filter(quota => !quota.consegnata_il);
      this.consegneInviate = this.raggruppaConsegne(
        tutte.filter(quota => quota.consegnata_il && quota.consegna_gruppo_id),
        quota => quota.aChiNome,
        percentuali
      );
    },

    // Totale da trasferire per destinatario (es. "Quanto devo a Tomas",
    // "Quanto devo ad Alessandro"): riepilogo sopra l'elenco riga per riga.
    quoteDaTrasferirePerDestinatario() {
      const totali = this.quoteDaTrasferire.reduce((mappa, quota) => {
        const nome = quota.aChiNome || 'Da definire';
        mappa[nome] = (mappa[nome] || 0) + Number(quota.quota_effettiva || 0);
        return mappa;
      }, {});
      return Object.entries(totali)
        .map(([nome, totale]) => ({ nome, totale }))
        .sort((a, b) => b.totale - a.totale);
    },

    // Ultime quote confermate da te: permette di annullare un tap per
    // errore senza dover intervenire sul database.
    async caricaQuoteConfermateRecenti() {
      const profiloId = this.sessione?.user?.id;
      this.quoteConfermateRecenti = [];
      this.consegneChiuse = [];
      if (!profiloId) return;

      const { data, error } = await window.supabaseClient
        .from('pagamento_partecipanti')
        .select(`
          id,
          pagamento_id,
          quota_effettiva,
          rimborso_costi,
          ricevuta_il,
          consegna_gruppo_id,
          pagamenti!inner(
            id,
            incassato_da,
            stato,
            vendite!inner(cliente_id, clienti(nome))
          )
        `)
        .eq('profilo_id', profiloId)
        .not('ricevuta_il', 'is', null)
        .gt('quota_effettiva', 0)
        .eq('pagamenti.stato', 'incassato')
        .order('ricevuta_il', { ascending: false })
        .limit(40);

      if (error) {
        this.mostraToast('error', 'Quote confermate non caricate', error.message);
        return;
      }

      await this.caricaMappaNomiVenditori();

      const percentuali = await this.caricaPercentualiFatturate((data || []).map(q => q.pagamento_id));
      const tutte = (data || []).map(riga => this.conRimborsoCosti(riga))
        .filter(quota => quota.pagamenti?.incassato_da !== profiloId)
        .map(quota => ({
          ...quota,
          clienteNome: quota.pagamenti?.vendite?.clienti?.nome || '',
          controparteNome: this.nomeVenditorePerId(quota.pagamenti?.incassato_da)
        }));

      this.quoteConfermateRecenti = tutte.filter(quota => !quota.consegna_gruppo_id).slice(0, 10);
      this.consegneChiuse = this.raggruppaConsegne(
        tutte.filter(quota => quota.consegna_gruppo_id),
        quota => quota.controparteNome,
        percentuali
      );
    },

    // Vista admin: tutte le quote ancora da trasferire, per capire chi deve
    // pagare chi su ogni cliente senza dover aprire ogni scheda.
    async caricaQuoteAdmin() {
      this.quoteAdmin = [];
      if (!this.isAdmin) return;

      const { data, error } = await window.supabaseClient
        .from('pagamento_partecipanti')
        .select(`
          id,
          pagamento_id,
          profilo_id,
          quota_effettiva,
          rimborso_costi,
          ricevuta_il,
          profilo:profili(nome),
          pagamenti!inner(
            id,
            incassato_da,
            stato,
            importo,
            vendite!inner(cliente_id, clienti(nome)),
            incassato_da_profilo:profili!pagamenti_incassato_da_fkey(nome)
          )
        `)
        .is('ricevuta_il', null)
        .gt('quota_effettiva', 0)
        .eq('pagamenti.stato', 'incassato');

      if (error) {
        this.mostraToast('error', 'Quote non caricate', error.message);
        return;
      }

      const percentuali = await this.caricaPercentualiFatturate((data || []).map(q => q.pagamento_id));

      this.quoteAdmin = (data || []).map(riga => this.conRimborsoCosti(riga))
        .filter(quota => quota.pagamenti?.incassato_da !== quota.profilo_id)
        .map(quota => ({
          ...quota,
          clienteId: quota.pagamenti?.vendite?.cliente_id || null,
          clienteNome: quota.pagamenti?.vendite?.clienti?.nome || '',
          daChiNome: quota.pagamenti?.incassato_da_profilo?.nome || '',
          aChiNome: quota.profilo?.nome || '',
          importoIncasso: quota.pagamenti?.importo ?? null,
          percentualeFatturata: percentuali[quota.pagamento_id] ?? null
        }));
    },

    // Mostra sempre il dettaglio (cliente, controparte, importo) prima di
    // scrivere la conferma: un tap sulla riga non basta più da solo, per
    // evitare conferme involontarie come quella che ha generato questo bug.
    async confermaQuotaConDettaglio(quota) {
      const pagamentoIds = quota?.pagamentoIds?.length
        ? quota.pagamentoIds
        : (quota?.pagamento_id ? [quota.pagamento_id] : []);
      if (!pagamentoIds.length) return;

      const dettaglio = [
        `Confermi di aver ricevuto ${formattaEuro(quota.quota_effettiva)}`,
        quota.controparteNome ? `da ${quota.controparteNome}` : '',
        quota.clienteNome ? `per ${quota.clienteNome}` : '',
        pagamentoIds.length > 1 ? `(${pagamentoIds.length} incassi)` : ''
      ].filter(Boolean).join(' ') + '?';

      const confermato = await this.chiediConferma(dettaglio, 'Conferma ricezione');
      if (!confermato) return;

      for (const pagamentoId of pagamentoIds) {
        await this.confermaRicezioneQuota(pagamentoId);
      }
    },

    // Selezione multipla in "Da ricevere": una fattura unica puo coprire
    // quote di clienti diversi, quindi si spuntano le righe e si conferma
    // una volta sola. Una riga raggruppata (es. 2 incassi) conta come una.
    attivaSelezioneQuote() {
      this.selezioneQuote = { attiva: !this.selezioneQuote.attiva, chiavi: [] };
    },

    quotaScelta(quota) {
      return this.selezioneQuote.chiavi.includes(quota.chiave);
    },

    scegliQuota(quota) {
      const chiavi = this.selezioneQuote.chiavi;
      this.selezioneQuote.chiavi = chiavi.includes(quota.chiave)
        ? chiavi.filter(chiave => chiave !== quota.chiave)
        : [...chiavi, quota.chiave];
    },

    quoteScelte() {
      return this.trasferimentiDaConfermareRaggruppati()
        .filter(quota => this.selezioneQuote.chiavi.includes(quota.chiave));
    },

    totaleQuoteScelte() {
      return this.quoteScelte()
        .reduce((somma, quota) => somma + Number(quota.quota_effettiva || 0), 0);
    },

    async confermaQuoteScelte() {
      const scelte = this.quoteScelte();
      if (!scelte.length || this.confermandoTrasferimentoId) return;

      const pagamentoIds = scelte.flatMap(quota => quota.pagamentoIds);
      const nomi = scelte.map(quota => quota.clienteNome || 'Cliente').join(', ');
      const confermato = await this.chiediConferma(
        `Confermi di aver ricevuto ${formattaEuro(this.totaleQuoteScelte())} ` +
          `(${scelte.length} ${scelte.length === 1 ? 'operazione' : 'operazioni'}: ${nomi})?`,
        'Conferma ricezione'
      );
      if (!confermato) return;

      this.confermandoTrasferimentoId = 'multiplo';
      let confermati = 0;

      try {
        for (const pagamentoId of pagamentoIds) {
          const { error } = await window.supabaseClient.rpc(
            'conferma_quota_pagamento',
            { p_pagamento_id: pagamentoId }
          );

          if (error) {
            this.mostraToast(
              'error',
              'Conferma non completata',
              `Confermati ${confermati} incassi su ${pagamentoIds.length}. ${error.message}`
            );
            break;
          }
          confermati += 1;
        }

        await this.caricaTrasferimentiDaConfermare();
        await this.caricaQuoteConfermateRecenti();
        if (this.clienteSelezionatoId) {
          await this.caricaPagamentiCliente(this.clienteSelezionatoId);
        }

        if (confermati === pagamentoIds.length) {
          this.mostraToast(
            'success',
            confermati === 1 ? 'Quota ricevuta confermata.' : `${confermati} quote ricevute confermate.`
          );
        }
      } finally {
        this.confermandoTrasferimentoId = null;
        this.selezioneQuote = { attiva: false, chiavi: [] };
      }
    },

    // Apre il dettaglio di un gruppo "Paoloni 2 in 1, €60": mostra ogni
    // incasso singolo con la sua checkbox, così si può confermarne uno solo
    // o più insieme invece di confermarli tutti in blocco con un click.
    apriDettaglioQuoteGruppo(quotaGruppo) {
      const righe = this.trasferimentiDaConfermare
        .filter(quota => quotaGruppo.pagamentoIds.includes(quota.pagamento_id))
        .map(quota => ({ ...quota, selezionata: false }));

      this.dettaglioQuoteGruppo = {
        aperto: true,
        controparteNome: quotaGruppo.controparteNome || '',
        righe
      };
    },

    chiudiDettaglioQuoteGruppo() {
      this.dettaglioQuoteGruppo = { aperto: false, controparteNome: '', righe: [] };
    },

    totaleQuoteSelezionate() {
      return this.dettaglioQuoteGruppo.righe
        .filter(riga => riga.selezionata)
        .reduce((somma, riga) => somma + Number(riga.quota_effettiva || 0), 0);
    },

    async confermaQuoteSelezionate() {
      const selezionate = this.dettaglioQuoteGruppo.righe.filter(riga => riga.selezionata);
      if (!selezionate.length) return;

      const confermato = await this.chiediConferma(
        `Confermi di aver ricevuto ${formattaEuro(this.totaleQuoteSelezionate())}` +
          (selezionate.length > 1 ? ` (${selezionate.length} incassi)` : '') + '?',
        'Conferma ricezione'
      );
      if (!confermato) return;

      for (const riga of selezionate) {
        await this.confermaRicezioneQuota(riga.pagamento_id);
      }

      const idConfermati = selezionate.map(riga => riga.pagamento_id);
      this.dettaglioQuoteGruppo.righe = this.dettaglioQuoteGruppo.righe
        .filter(riga => !idConfermati.includes(riga.pagamento_id));

      if (!this.dettaglioQuoteGruppo.righe.length) {
        this.chiudiDettaglioQuoteGruppo();
      }
    },

    // Stesso problema lato venditore: "A Tomas · Paoloni, 60€" raggruppa due
    // incassi diversi. Qui non si conferma nulla (è solo lo storico di chi
    // ha incassato), quindi il dettaglio apre direttamente la scheda cliente
    // sull'incasso scelto, non una checkbox.
    apriDettaglioTrasferimentoGruppo(quotaGruppo) {
      const righe = this.quoteDaTrasferire
        .filter(quota => quotaGruppo.pagamentoIds.includes(quota.pagamento_id));

      this.dettaglioTrasferimentoGruppo = {
        aperto: true,
        aChiNome: quotaGruppo.aChiNome || '',
        righe
      };
    },

    chiudiDettaglioTrasferimentoGruppo() {
      this.dettaglioTrasferimentoGruppo = { aperto: false, aChiNome: '', righe: [] };
    },

    vaiASchedaDaDettaglio(riga) {
      this.chiudiDettaglioTrasferimentoGruppo();
      this.apriScheda(riga.clienteId, { pagamentoId: riga.pagamento_id });
    },

    async confermaRicezioneQuota(pagamentoId) {
      if (!pagamentoId || this.confermandoTrasferimentoId) return;
      this.confermandoTrasferimentoId = pagamentoId;

      try {
        const { error } = await window.supabaseClient.rpc(
          'conferma_quota_pagamento',
          { p_pagamento_id: pagamentoId }
        );

        if (error) {
          this.mostraToast('error', 'Conferma non salvata', error.message);
          return;
        }

        await this.caricaTrasferimentiDaConfermare();
        await this.caricaQuoteConfermateRecenti();
        if (this.clienteSelezionatoId) {
          await this.caricaPagamentiCliente(this.clienteSelezionatoId);
        }
        this.mostraToast('success', 'Quota ricevuta confermata.');
      } finally {
        this.confermandoTrasferimentoId = null;
      }
    },

    async annullaConfermaQuota(pagamentoId) {
      if (!pagamentoId || this.annullandoConfermaQuotaId) return;

      const confermato = await this.chiediConferma(
        'Annulli la conferma di ricezione di questa quota? Tornerà tra quelle da confermare.',
        'Annulla conferma'
      );
      if (!confermato) return;

      this.annullandoConfermaQuotaId = pagamentoId;

      try {
        const { error } = await window.supabaseClient.rpc(
          'annulla_conferma_quota_pagamento',
          { p_pagamento_id: pagamentoId }
        );

        if (error) {
          this.mostraToast('error', 'Annullamento non riuscito', error.message);
          return;
        }

        await this.caricaTrasferimentiDaConfermare();
        await this.caricaQuoteConfermateRecenti();
        if (this.clienteSelezionatoId) {
          await this.caricaPagamentiCliente(this.clienteSelezionatoId);
        }
        this.mostraToast('success', 'Conferma annullata.');
      } finally {
        this.annullandoConfermaQuotaId = null;
      }
    },

    raggruppaConsegne(righe, nomeFn, percentuali = {}) {
      const mappa = new Map();
      righe.forEach(riga => {
        const gruppo = mappa.get(riga.consegna_gruppo_id) || {
          gruppoId: riga.consegna_gruppo_id,
          righe: [],
          totale: 0,
          controparteNome: nomeFn(riga),
          data: riga.ricevuta_il || riga.consegnata_il
        };
        gruppo.righe.push(riga);
        gruppo.totale += Number(riga.quota_effettiva || 0);
        mappa.set(riga.consegna_gruppo_id, gruppo);
      });
      return [...mappa.values()]
        .map(gruppo => {
          const pct = percentuali[gruppo.righe[0].pagamento_id];
          const tipo = pct === null || pct === undefined
            ? null
            : (pct >= 100 ? 'FATTURATO' : (pct <= 0 ? 'CASH' : 'MISTO'));
          return { ...gruppo, tipo };
        })
        .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
    },

    etichettaConsegna(gruppo) {
      const n = gruppo.righe.length;
      return n + (n === 1 ? ' incasso' : ' incassi') + (gruppo.tipo === 'FATTURATO' && n > 1 ? ' · 1 fattura' : '');
    },

    numeroConsegneInArrivo() {
      return this.consegneInArrivo.length;
    },

    totaleConsegneInArrivo() {
      return this.consegneInArrivo.reduce((somma, gruppo) => somma + gruppo.totale, 0);
    },

    tipoQuotaConsegna(quota) {
      const pct = quota.percentualeFatturata;
      if (pct === null || pct === undefined) return 'M';
      if (pct >= 100) return 'F';
      if (pct <= 0) return 'C';
      return 'M';
    },

    destinatariConsegna() {
      const mappa = new Map();
      this.quoteDaTrasferire.forEach(quota => {
        const voce = mappa.get(quota.profilo_id) || { id: quota.profilo_id, nome: quota.aChiNome || 'Da definire', totale: 0 };
        voce.totale += Number(quota.quota_effettiva || 0);
        mappa.set(quota.profilo_id, voce);
      });
      return [...mappa.values()].sort((a, b) => b.totale - a.totale);
    },

    righeFoglioConsegna() {
      return this.quoteDaTrasferire.filter(quota =>
        quota.profilo_id === this.foglioConsegna.destinatarioId &&
        this.tipoQuotaConsegna(quota) === this.foglioConsegna.tipo
      );
    },

    numeroQuotePerTipoConsegna(tipo) {
      return this.quoteDaTrasferire.filter(quota =>
        quota.profilo_id === this.foglioConsegna.destinatarioId &&
        this.tipoQuotaConsegna(quota) === tipo
      ).length;
    },

    totaleConsegnaSelezionata() {
      return this.quoteDaTrasferire
        .filter(quota => this.foglioConsegna.selezionate.includes(quota.id))
        .reduce((somma, quota) => somma + Number(quota.quota_effettiva || 0), 0);
    },

    tagQuota(quota) {
      const colore = this.etichettaColoreQuota(quota);
      if (!colore) return 'Non definito';
      if (colore.black) return colore.white + '% fatturato · ' + colore.black + '% cash';
      return colore.testo === 'CASH' ? 'Cash' : 'Fatturato';
    },

    incassiDiRighe(righe) {
      return righe.map(r => ({
        id: r.id,
        pagamentoId: r.pagamento_id,
        clienteId: r.clienteId || null,
        clienteNome: r.clienteNome || 'Cliente',
        controparteNome: r.controparteNome || '',
        importo: Number(r.quota_effettiva || 0),
        quota: r
      }));
    },

    rigaQuota(chiave, fonte, origine, importo, incassi, chi, tag) {
      const clienti = [...new Set(incassi.map(i => i.clienteNome))];
      const ids = [...new Set(incassi.map(i => i.clienteId).filter(Boolean))];
      return {
        chiave, fonte, origine, importo, incassi, chi, tag,
        cliente: clienti.length <= 2 ? clienti.join(', ') : clienti.length + ' clienti',
        clienteId: ids.length === 1 ? ids[0] : null,
        pagamentoIds: incassi.map(i => i.pagamentoId)
      };
    },

    righeDaRicevere() {
      const consegne = this.consegneInArrivo.map(g => this.rigaQuota(
        'consegna-' + g.gruppoId, 'consegna', g, g.totale, this.incassiDiRighe(g.righe),
        'Pagata da ' + (g.controparteNome || '?'),
        g.tipo ? { CASH: 'Cash', FATTURATO: 'Fatturato', MISTO: 'Fatturato e cash' }[g.tipo] : 'Non definito'
      ));
      const trasferimenti = this.trasferimentiDaConfermareRaggruppati().map(quota => this.rigaQuota(
        'da-ricevere-' + quota.chiave, 'trasferimento', quota, quota.quota_effettiva,
        this.incassiDiRighe(this.trasferimentiDaConfermare.filter(r => quota.pagamentoIds.includes(r.pagamento_id))),
        quota.controparteNome ? 'Da ' + quota.controparteNome : 'Da confermare',
        this.tagQuota(quota)
      ));
      const rete = this.quoteReteDaConfermare.map(q => {
        const venditore = this.nomeVenditorePerId(q.da_profilo_id);
        return this.rigaQuota(
          'da-ricevere-rete-' + q.id, 'rete', q, Number(q.importo || 0),
          this.incassiDiRighe([{ id: q.id, pagamento_id: q.pagamento_id, clienteNome: q.clienteNome, quota_effettiva: q.importo }]),
          venditore ? 'Dalla vendita di ' + venditore : 'Quota di rete',
          'Quota di rete'
        );
      });
      return [...consegne, ...trasferimenti, ...rete];
    },

    righeDaDare() {
      if (this.isAdmin) {
        return this.quoteAdminRaggruppate().map(quota => this.rigaQuota(
          'admin-quota-' + quota.chiave, 'admin', quota, quota.quota_effettiva,
          this.incassiDiRighe(this.quoteAdmin.filter(r =>
            quota.pagamentoIds.includes(r.pagamento_id) && r.profilo_id === quota.profilo_id)),
          (quota.daChiNome || '?') + ' → ' + (quota.aChiNome || '?'),
          this.tagQuota(quota)
        ));
      }
      return this.quoteDaTrasferireRaggruppate().map(quota => this.rigaQuota(
        'da-trasferire-' + quota.chiave, 'dare', quota, quota.quota_effettiva,
        this.incassiDiRighe(this.quoteDaTrasferire.filter(r =>
          quota.pagamentoIds.includes(r.pagamento_id) && r.profilo_id === quota.profilo_id)),
        'A ' + (quota.aChiNome || 'definire'),
        this.tagQuota(quota)
      ));
    },

    schedaQuote() {
      return this.quoteScheda || 'ric';
    },

    scegliSchedaQuote(scheda) {
      this.quoteScheda = scheda;
      this.quoteAperta = null;
      this.selezioneQuote = { attiva: false, chiavi: [] };
    },

    righeQuote() {
      return this.schedaQuote() === 'ric' ? this.righeDaRicevere() : this.righeDaDare();
    },

    totaleSchedaQuote(scheda) {
      const righe = scheda === 'ric' ? this.righeDaRicevere() : this.righeDaDare();
      return righe.reduce((somma, r) => somma + Number(r.importo || 0), 0);
    },

    selezionabileQuota(riga) {
      return this.selezioneQuote.attiva && riga.fonte === 'trasferimento';
    },

    toccaQuota(riga) {
      if (this.selezionabileQuota(riga)) return this.scegliQuota(riga.origine);
      this.quoteAperta = this.quoteAperta === riga.chiave ? null : riga.chiave;
    },

    azioneQuota(riga) {
      if (this.selezionabileQuota(riga) || riga.fonte === 'admin') return '';
      if (riga.fonte === 'dare') return 'Paga';
      if (riga.fonte === 'consegna' && this.consegnaInCorsoId === riga.origine.gruppoId) return '...';
      if (riga.fonte === 'trasferimento' && riga.pagamentoIds.includes(this.confermandoTrasferimentoId)) return '...';
      if (riga.fonte === 'rete' && this.confermandoQuotaReteId === riga.origine.pagamento_id) return '...';
      return 'Conferma';
    },

    async eseguiQuota(riga) {
      this.quoteScheda = this.schedaQuote();
      if (riga.fonte === 'dare') return this.apriFoglioConsegna(riga);
      if (riga.fonte === 'rete') return this.confermaQuotaReteConDettaglio(riga.origine);
      if (riga.fonte === 'trasferimento') return this.confermaQuotaConDettaglio(riga.origine);
      if (this.consegnaInCorsoId) return;
      const ok = await this.chiediConferma(
        `Confermi di aver ricevuto ${formattaEuro(riga.importo)} da ${riga.origine.controparteNome || '?'}?`,
        'Conferma ricezione'
      );
      if (ok) await this.confermaConsegna(riga.origine);
    },

    confermaIncasso(incasso) {
      return this.confermaQuotaConDettaglio({
        ...incasso.quota,
        pagamentoIds: [incasso.pagamentoId],
        quota_effettiva: incasso.importo
      });
    },

    apriFoglioConsegna(riga) {
      const destinatari = this.destinatariConsegna();
      if (!destinatari.length) return;
      this.foglioConsegna = { aperto: true, destinatarioId: destinatari[0].id, tipo: 'F', selezionate: [] };
      this.scegliTipoConsegna(this.numeroQuotePerTipoConsegna('F') ? 'F' : (this.numeroQuotePerTipoConsegna('C') ? 'C' : 'M'));
      if (riga) {
        const prima = riga.incassi[0].quota;
        const tipo = this.tipoQuotaConsegna(prima);
        this.foglioConsegna.destinatarioId = prima.profilo_id;
        this.foglioConsegna.tipo = tipo;
        this.foglioConsegna.selezionate = riga.incassi
          .filter(i => this.tipoQuotaConsegna(i.quota) === tipo)
          .map(i => i.id)
          .slice(0, tipo === 'M' ? 1 : undefined);
      }
      this.bloccaScrollApp(true);
    },

    chiudiFoglioConsegna() {
      this.foglioConsegna = { aperto: false, destinatarioId: null, tipo: 'F', selezionate: [] };
      this.bloccaScrollApp(false);
    },

    scegliDestinatarioConsegna(id) {
      this.foglioConsegna.destinatarioId = id;
      this.foglioConsegna.selezionate = [];
      const tipo = ['F', 'C', 'M'].find(t => this.numeroQuotePerTipoConsegna(t)) || 'F';
      this.scegliTipoConsegna(tipo);
    },

    scegliTipoConsegna(tipo) {
      this.foglioConsegna.tipo = tipo;
      this.foglioConsegna.selezionate = tipo === 'M' ? [] : this.righeFoglioConsegna().map(q => q.id);
    },

    alternaQuotaConsegna(id) {
      const sel = this.foglioConsegna.selezionate;
      if (this.foglioConsegna.tipo === 'M') {
        this.foglioConsegna.selezionate = sel.includes(id) ? [] : [id];
        return;
      }
      this.foglioConsegna.selezionate = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id];
    },

    async eseguiAzioneConsegna(chiave, rpc, parametri, messaggio) {
      if (this.consegnaInCorsoId) return false;
      this.consegnaInCorsoId = chiave;
      try {
        const { error } = await window.supabaseClient.rpc(rpc, parametri);
        if (error) {
          this.mostraToast('error', 'Operazione non riuscita', error.message);
          return false;
        }
        await this.caricaQuoteAperte();
        await this.caricaQuoteConfermateRecenti();
        if (this.clienteSelezionatoId) {
          await this.caricaPagamentiCliente(this.clienteSelezionatoId);
        }
        this.mostraToast('success', messaggio);
        return true;
      } finally {
        this.consegnaInCorsoId = null;
      }
    },

    async creaConsegna() {
      const ids = this.foglioConsegna.selezionate;
      if (!ids.length) return;
      const ok = await this.eseguiAzioneConsegna('nuova', 'segna_quote_consegnate', { p_quota_ids: ids }, 'Pagamento registrato. Ora tocca a chi lo riceve.');
      if (ok) this.chiudiFoglioConsegna();
    },

    async annullaConsegna(gruppo) {
      const ok = await this.chiediConferma('Annulli questo pagamento? Le quote tornano da trasferire.', 'Annulla pagamento');
      if (!ok) return;
      await this.eseguiAzioneConsegna(gruppo.gruppoId, 'annulla_consegna_gruppo', { p_gruppo: gruppo.gruppoId }, 'Pagamento annullato.');
    },

    async confermaConsegna(gruppo) {
      await this.eseguiAzioneConsegna(gruppo.gruppoId, 'conferma_gruppo_consegna', { p_gruppo: gruppo.gruppoId }, 'Pagamento ricevuto e confermato.');
    },

    async rifiutaConsegna(gruppo) {
      const ok = await this.chiediConferma('Non hai ricevuto questo pagamento? Torna da trasferire a chi l\'ha segnata.', 'Non ricevuta');
      if (!ok) return;
      await this.eseguiAzioneConsegna(gruppo.gruppoId, 'rifiuta_gruppo_consegna', { p_gruppo: gruppo.gruppoId }, 'Pagamento rifiutato.');
    },

    async annullaConfermaConsegna(gruppo) {
      const ok = await this.chiediConferma('Annulli la conferma di questo pagamento? Torna da confermare.', 'Annulla conferma');
      if (!ok) return;
      await this.eseguiAzioneConsegna(gruppo.gruppoId, 'annulla_conferma_gruppo', { p_gruppo: gruppo.gruppoId }, 'Conferma annullata.');
    },

    cambiaClienteEconomia() {
      this.clienteEconomiaSelezionato = null;
      this.anagraficaEconomiaAperta = false;

      if (this.modalitaEconomia === 'incasso') {
        this.venditeClienteIncasso = [];
        this.venditaIncassoSelezionataId = null;
        this.venditaEconomicaAttiva = null;
        this.venditaClienteAttiva = null;
        this.pagamentiCliente = [];
        this.costiVenditaRiferimento = [];
        this.pagamentoPrevistoId = null;
        this.pagamentoInModificaId = null;
        this.erroreEconomia = '';
        this.successoEconomia = '';
      }
      this.venditaEconomicaForm.clienteId = null;
      this.azzeraRicercaClienteEconomia();
      this.venditaEconomicaForm.servizio = '';
      this.venditaEconomicaForm.importoVendita = null;
      this.venditaEconomicaForm.importoIncassato = null;
      this.venditaEconomicaForm.costi = [];

      this.aggiornaSnapshotEconomia();
    },

    aggiungiCostoEconomia(descrizione = '', importo = null) {
      const nome = (descrizione || '').trim();
      const valore = Number(importo);

      if (!nome || !Number.isFinite(valore) || valore < 0) return;

      this.venditaEconomicaForm.costi.push({
        id: `${Date.now()}-${Math.random()}`,
        descrizione: nome,
        importo: valore
      });

      this.venditaEconomicaForm.costoDescrizione = '';
      this.venditaEconomicaForm.costoImporto = null;
    },

    aggiungiCostoManualeEconomia() {
      this.aggiungiCostoEconomia(
        this.venditaEconomicaForm.costoDescrizione,
        this.venditaEconomicaForm.costoImporto
      );
    },

    rimuoviCostoEconomia(id) {
      this.venditaEconomicaForm.costi =
        this.venditaEconomicaForm.costi.filter(costo => costo.id !== id);
    },

    aggiungiCostoRataEconomia() {
      const descrizione =
        (this.venditaEconomicaForm.costoRataDescrizione || '').trim();

      const importo =
        Number(this.venditaEconomicaForm.costoRataImporto);

      if (
        !descrizione ||
        !Number.isFinite(importo) ||
        importo <= 0
      ) {
        return;
      }

      this.venditaEconomicaForm.costiRata.push({
        id: `${Date.now()}-${Math.random()}`,
        descrizione,
        importo
      });

      this.venditaEconomicaForm.costoRataDescrizione = '';
      this.venditaEconomicaForm.costoRataImporto = null;
    },

    rimuoviCostoRataEconomia(id) {
      this.venditaEconomicaForm.costiRata =
        this.venditaEconomicaForm.costiRata.filter(
          costo => costo.id !== id
        );
    },

    totaleCostiEconomia() {
      return this.venditaEconomicaForm.costi.reduce(
        (totale, costo) => totale + (Number(costo.importo) || 0),
        0
      );
    },

    margineEconomia() {
      const vendita = Number(this.venditaEconomicaForm.importoVendita) || 0;
      return Math.max(0, vendita - this.totaleCostiEconomia());
    },

    formattaEuroEconomia(valore) {
      return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR'
      }).format(Number(valore) || 0);
    },

    dataMassimaRateVendita() {
      const data = new Date(`${this.dataISOOggi()}T12:00:00Z`);
      const giorno = data.getUTCDate();
      data.setUTCDate(1);
      data.setUTCMonth(data.getUTCMonth() + 6);
      data.setUTCDate(Math.min(
        giorno,
        new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0))
          .getUTCDate()
      ));
      return data.toISOString().slice(0, 10);
    },

    dataRataVendita(indice) {
      const data = new Date(`${this.dataISOOggi()}T12:00:00Z`);
      const giorno = data.getUTCDate();
      data.setUTCDate(1);
      data.setUTCMonth(data.getUTCMonth() + Math.min(indice + 1, 6));
      data.setUTCDate(Math.min(
        giorno,
        new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0))
          .getUTCDate()
      ));
      return data.toISOString().slice(0, 10);
    },

    ridistribuisciRateVendita() {
      const rate = this.venditaEconomicaForm.ratePreviste || [];
      if (!rate.length) return;

      const totaleCentesimi = Math.round(
        (Number(this.venditaEconomicaForm.importoVendita) || 0) * 100
      );
      const base = Math.floor(totaleCentesimi / rate.length);
      const resto = totaleCentesimi - base * rate.length;

      rate.forEach((rata, indice) => {
        rata.importo = (base + (indice < resto ? 1 : 0)) / 100;
      });
    },

    differenzaRateVendita() {
      const totaleRate = (this.venditaEconomicaForm.ratePreviste || [])
        .reduce((totale, rata) => totale + Number(rata.importo || 0), 0);
      return (
        Math.round((Number(this.venditaEconomicaForm.importoVendita) || 0) * 100) -
        Math.round(totaleRate * 100)
      ) / 100;
    },

    messaggioDifferenzaRateVendita() {
      const differenza = this.differenzaRateVendita();
      if (differenza > 0) return `Mancano ${formattaEuro(differenza)}`;
      if (differenza < 0) return `Hai inserito ${formattaEuro(Math.abs(differenza))} in più`;
      return 'Totale rate corretto';
    },

    selezionaPagamentoVendita(modalita) {
      if (
        modalita === 'rateizzato' &&
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
      ) return;

      this.venditaEconomicaForm.modalitaPagamentoVendita =
        modalita === 'rateizzato' ? 'rateizzato' : 'unico';

      if (modalita !== 'rateizzato') {
        this.venditaEconomicaForm.ratePreviste = [];
        return;
      }

      this.venditaEconomicaForm.importoIncassato = null;
      this.venditaEconomicaForm.ratePreviste = [0, 1].map(indice => ({
        id: `rata-${Date.now()}-${indice}`,
        importo: 0,
        data_scadenza: this.dataRataVendita(indice)
      }));
      this.ridistribuisciRateVendita();
    },

    aggiungiRataVendita() {
      const rate = this.venditaEconomicaForm.ratePreviste;
      if (rate.length >= 3) return;
      rate.push({
        id: `rata-${Date.now()}-${rate.length}`,
        importo: 0,
        data_scadenza: this.dataRataVendita(rate.length)
      });
      this.ridistribuisciRateVendita();
    },

    rimuoviRataVendita(indice) {
      const rate = this.venditaEconomicaForm.ratePreviste;
      if (rate.length <= 2) return;
      rate.splice(indice, 1);
      this.ridistribuisciRateVendita();
    },

    validaVenditaEconomica() {
      if (!this.venditaEconomicaForm.clienteId) {
        return 'Seleziona un cliente.';
      }

      if (!(Number(this.venditaEconomicaForm.importoVendita) > 0)) {
        return 'L\'importo della vendita deve essere maggiore di zero.';
      }

      if (!this.venditaEconomicaForm.partecipanti.length) {
        return 'Nessun partecipante disponibile.';
      }

      if (!this.venditaEconomicaForm.partecipanti.some(p => p.haVenduto)) {
        return 'Indica chi ha effettuato la vendita.';
      }

      if (this.modalitaFatturazioneAdminEconomia() === 'mista') {
        const fatturatoAdmin = this.importoFatturatoAdminEconomia();
        const totaleVendita =
          Number(this.venditaEconomicaForm.importoVendita) || 0;

        if (!(fatturatoAdmin > 0 && fatturatoAdmin < totaleVendita)) {
          return (
            'La parte fatturata da Alessandro deve essere maggiore di 0 ' +
            'e minore del totale vendita.'
          );
        }
      }

      /*
       * L'importo fatturato dai collaboratori ad Alessandro in modalità
       * "mista" è calcolato in automatico dal motore economico (vedi
       * economic-engine.js -> importoFatturatoCollaboratore): non è più
       * un dato inserito a mano, quindi qui non c'è nulla da validare.
       */

      if (
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
      ) {
        const rate = this.venditaEconomicaForm.ratePreviste || [];
        const oggi = this.dataISOOggi();
        const dataMassima = this.dataMassimaRateVendita();

        if (rate.length < 2) return 'Inserisci almeno due rate.';
        if (rate.length > 3) return 'Puoi inserire al massimo tre rate.';
        if (rate.some(rata => !(Number(rata.importo) > 0))) {
          return 'Ogni rata deve avere un importo maggiore di zero.';
        }
        if (rate.some(rata => !rata.data_scadenza)) {
          return 'Scegli la data prevista di ogni rata.';
        }
        if (rate.some(rata =>
          rata.data_scadenza < oggi || rata.data_scadenza > dataMassima
        )) {
          return 'Le rate devono concludersi entro sei mesi dalla vendita.';
        }

        const totaleRate = rate.reduce(
          (totale, rata) => totale + Number(rata.importo || 0),
          0
        );
        const totaleVendita =
          Number(this.venditaEconomicaForm.importoVendita) || 0;

        if (
          Math.round(totaleRate * 100) !==
          Math.round(totaleVendita * 100)
        ) {
          return 'La somma delle rate deve coincidere con il totale vendita.';
        }
      }

      /*
       * Il pagamento iniziale è facoltativo: importoIncassato > 0 è il
       * segnale che l'utente vuole registrarlo insieme alla vendita.
       * Se lasciato vuoto/0 non viene creato alcun pagamento.
       */
      const importoIniziale =
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
          ? 0
          : Number(this.venditaEconomicaForm.importoIncassato) || 0;

      if (importoIniziale > 0) {
        const totaleVendita =
          Number(this.venditaEconomicaForm.importoVendita) || 0;

        if (importoIniziale > totaleVendita) {
          return 'Il pagamento iniziale non può superare l\'importo della vendita.';
        }

        if (!this.venditaEconomicaForm.metodoPagamento) {
          return 'Seleziona il metodo di pagamento.';
        }
        if (!this.venditaEconomicaForm.partecipanti.some(
          p => p.id === this.venditaEconomicaForm.incassatoDa
        )) {
          return 'Indica chi ha incassato.';
        }
      }

      return '';
    },

    partecipantiPerMotoreRataEconomia() {
      return this.derivaPartecipantiRataDaConsolidato(
        this.venditaEconomicaForm.partecipanti,
        Number(this.venditaEconomicaForm.importoIncassato) || 0,
        Number(this.venditaEconomicaForm.importoVendita) || 0
      );
    },

    previewPagamentoEconomia() {
      if (
        this.modalitaEconomia !== 'incasso' ||
        this.venditaEconomicaForm.statoIncasso === 'previsto' ||
        !this.venditaEconomicaAttiva ||
        !(Number(this.venditaEconomicaForm.importoIncassato) > 0) ||
        !this.venditaEconomicaForm.partecipanti.length
      ) return null;

      try {
        return this.snapshotPagamentoEconomia();
      } catch {
        return null;
      }
    },

    snapshotPagamentoEconomia() {
      const engine = economicEngineApi();

      if (!engine?.calcolaSnapshotPagamento) {
        throw new Error(
          'Motore economico dei pagamenti non disponibile.'
        );
      }

      return engine.calcolaSnapshotPagamento({
        importoPagamento:
          Number(this.venditaEconomicaForm.importoIncassato) || 0,

        costiApplicati:
          this.costiPerMotoreRataEconomia(),

        partecipanti:
          this.partecipantiPerMotoreRataEconomia(),

        percentualeRiduzioneNoFattura:
          Number(
            this.venditaEconomicaForm.percentualeRiduzioneNoFattura
          ) || 0,

        // Deve restare la stessa scelta fatta alla registrazione della
        // vendita (vedi caricamento in selezionaVenditaIncasso), non il
        // default del form vuoto: altrimenti due pagamenti della stessa
        // vendita userebbero condizioni economiche diverse.
        applicaBonusVenditore:
          this.venditaEconomicaForm.applicaBonusVenditore === true,

        esenteTasse:
          this.venditaEconomicaForm.metodoPagamento === 'Contanti'
      });
    },

    payloadSnapshotPagamentoEconomia(
      snapshot = this.snapshotPagamentoEconomia()
    ) {
      return {
        calcolo: {
          importo_pagamento:
            Number(snapshot.importoPagamento) || 0,

          importo_costi:
            Number(snapshot.totaleCosti) || 0,

          margine:
            Number(snapshot.margine) || 0,

          percentuale_tasse:
            Number(snapshot.percentualeTasse) || 0,

          percentuale_fatturata_admin:
            Number(snapshot.percentualeFatturataAdmin) || 0,

          importo_tasse:
            Number(snapshot.importoTasse) || 0,

          netto_distribuibile:
            Number(snapshot.nettoDistribuibile) || 0,

          costi_snapshot:
            (snapshot.costiApplicati || []).map(costo => ({
              descrizione:
                (costo.descrizione || '').trim() || 'Costo',
              importo:
                Number(costo.importo) || 0
            }))
        },

        partecipanti:
          (snapshot.partecipanti || []).map(partecipante => ({
            profilo_id:
              partecipante.id || partecipante.profilo_id,

            ruolo:
              partecipante.ruolo || null,

            modalita_fatturazione:
              partecipante.modalitaFatturazione || 'nessuna',

            importo_fatturato:
              Number(partecipante.importoFatturato) || 0,

            quota_base:
              Number(partecipante.quotaBase) || 0,

            quota_teorica:
              Number(partecipante.quotaTeorica) || 0,

            percentuale_riduzione:
              Number(partecipante.percentualeRiduzione) || 0,

            importo_riduzione:
              Number(partecipante.riduzioneNoFattura) || 0,

            bonus_admin:
              Number(partecipante.bonusAdmin) || 0,

            quota_calcolata:
              Number(partecipante.quotaCalcolata) || 0,

            // Nello snapshot del pagamento conta la quota realmente
            // attribuita a quella rata, cioè quotaFinale.
            quota_effettiva:
              Number(partecipante.quotaFinale) || 0,

            quota_override:
              !!partecipante.quotaOverride,

            note_quota: null
          }))
      };
    },

    validaIncassoEconomia() {
      if (!this.venditaEconomicaAttiva) return 'Nessuna vendita attiva disponibile.';
      const importo = Number(this.venditaEconomicaForm.importoIncassato) || 0;
      const massimo = this.residuoCliente();
      if (!(importo > 0 && importo <= massimo)) return 'Inserisci un importo non superiore al residuo.';
      if (this.venditaEconomicaForm.statoIncasso === 'previsto' && !this.venditaEconomicaForm.dataScadenza) {
        return 'Inserisci la scadenza della rata.';
      }
      if (
        this.venditaEconomicaForm.statoIncasso !== 'previsto' &&
        !this.venditaEconomicaForm.metodoPagamento
      ) {
        return 'Seleziona il metodo di pagamento.';
      }
      if (
        this.venditaEconomicaForm.statoIncasso !== 'previsto' &&
        !this.venditaEconomicaForm.partecipanti.some(
          p => p.id === this.venditaEconomicaForm.incassatoDa
        )
      ) {
        return 'Indica chi ha incassato.';
      }

    if (this.venditaEconomicaForm.statoIncasso !== 'previsto') {
  const importoRata = importo;

  const partecipanti =
    this.partecipantiPerMotoreRataEconomia();

  for (const partecipante of partecipanti) {
    // Solo il referente fattura davvero il cliente: per i collaboratori
    // l'importo fatturato ad Alessandro in modalità "mista" è calcolato
    // in automatico dal motore economico, quindi non va validato qui.
    if (
      partecipante.ruolo === 'referente' &&
      partecipante.modalitaFatturazione === 'mista' &&
      !(
        partecipante.importoFatturato > 0 &&
        partecipante.importoFatturato < importoRata
      )
    ) {
      return 'L’importo della fatturazione mista deve essere maggiore di 0 e inferiore alla rata.';
    }

    if (
      partecipante.quotaOverride &&
      (
        partecipante.quotaEffettiva == null ||
        partecipante.quotaEffettiva < 0
      )
    ) {
      return 'Inserisci una quota manuale valida per la rata.';
    }
  }

  const snapshot = this.snapshotPagamentoEconomia();

  if (!snapshot.valido) {
    return snapshot.errore ||
      'La ripartizione economica della rata non quadra.';
  }
}
      return '';
    },

    async salvaIncassoEconomia() {
      if (this.salvandoVenditaEconomica) return;

      this.erroreEconomia = this.validaIncassoEconomia();
      this.successoEconomia = '';

      if (this.erroreEconomia) {
        const metodoMancante =
          this.erroreEconomia === 'Seleziona il metodo di pagamento.';

        this.mostraToast('error', 'Completa i dati', this.erroreEconomia);
        this.scorriEconomiaA(
          metodoMancante ? '#metodo-incasso' : '.payment-entry-panel',
          metodoMancante
        );
        return;
      }

      this.salvandoVenditaEconomica = true;

      try {
        const previsto =
          this.venditaEconomicaForm.statoIncasso === 'previsto';

        const modificaId = this.pagamentoInModificaId;

        let rpcNome;
        let rpcPayload;

        if (previsto) {
          rpcNome = 'registra_pagamento_vendita';

          rpcPayload = {
            p_vendita_id:
              this.venditaEconomicaAttiva.id,

            p_importo:
              Number(
                this.venditaEconomicaForm.importoIncassato
              ),

            p_stato: 'previsto',

            p_data_scadenza:
              this.venditaEconomicaForm.dataScadenza,

            p_data_pagamento: null,

            p_metodo: null,

            p_note:
              (this.venditaEconomicaForm.notePagamento || '')
                .trim() || null,

            p_pagamento_previsto_id:
              this.pagamentoPrevistoId
          };
        } else {
          const snapshot =
            this.snapshotPagamentoEconomia();

          if (!snapshot.valido) {
            this.erroreEconomia =
              snapshot.errore ||
              'La ripartizione economica della rata non quadra.';
            return;
          }

          const payloadEconomico =
            this.payloadSnapshotPagamentoEconomia(snapshot);

          // Se pagamentoPrevistoId è ancora impostato, questo pagamento è
          // una rata prevista che sta passando a incassato ora: deve
          // seguire il percorso di conversione esistente (che scrive anche
          // lo snapshot per la prima volta), non la RPC di modifica - che
          // per un pagamento ancora 'previsto' salterebbe lo snapshot e
          // lascerebbe lo stato invariato.
          if (modificaId && !this.pagamentoPrevistoId) {
            rpcNome = 'modifica_pagamento_con_trasferimenti';

            rpcPayload = {
              p_pagamento_id: modificaId,

              p_importo:
                Number(
                  this.venditaEconomicaForm.importoIncassato
                ),

              p_data_pagamento:
                this.venditaEconomicaForm.dataPagamento ||
                this.dataISOOggi(),

              p_metodo:
                (this.venditaEconomicaForm.metodoPagamento || '')
                  .trim() || null,

              p_note:
                (this.venditaEconomicaForm.notePagamento || '')
                  .trim() || null,

              p_calcolo:
                payloadEconomico.calcolo,

              p_partecipanti:
                payloadEconomico.partecipanti,

              p_incassato_da:
                this.venditaEconomicaForm.incassatoDa
            };
          } else {
            rpcNome = 'registra_pagamento_con_trasferimenti';

            rpcPayload = {
              p_vendita_id:
                this.venditaEconomicaAttiva.id,

              p_importo:
                Number(
                  this.venditaEconomicaForm.importoIncassato
                ),

              p_data_pagamento:
                this.venditaEconomicaForm.dataPagamento ||
                this.dataISOOggi(),

              p_metodo:
                (this.venditaEconomicaForm.metodoPagamento || '')
                  .trim() || null,

              p_note:
                (this.venditaEconomicaForm.notePagamento || '')
                  .trim() || null,

              p_pagamento_previsto_id:
                this.pagamentoPrevistoId,

              p_calcolo:
                payloadEconomico.calcolo,

              p_partecipanti:
                payloadEconomico.partecipanti,

              p_incassato_da:
                this.venditaEconomicaForm.incassatoDa
            };
          }
        }

        const nomeClienteIncasso =
          this.clienteEconomiaSelezionato?.nome || '';

        const { data: pagamentoSalvatoId, error } =
          await window.supabaseClient.rpc(
            rpcNome,
            rpcPayload
          );

        if (error) {
          this.erroreEconomia =
            'Pagamento non salvato: ' + error.message;
          this.mostraFeedbackErrore(
            'Incasso non registrato',
            error.message,
            true
          );
          return;
        }

        // Scontrino solo per un incasso effettivo appena registrato: rata
        // prevista e modifica restano il toast di testo.
        const nuovoIncasso =
          rpcNome === 'registra_pagamento_con_trasferimenti' &&
          !!pagamentoSalvatoId;

        this.successoEconomia = modificaId
          ? 'Pagamento aggiornato.'
          : previsto
            ? 'Rata prevista registrata.'
            : 'Incasso registrato.';

        this.pagamentoInModificaId = null;

        await this.caricaPagamentiCliente(
          this.venditaEconomicaAttiva.cliente_id,
          this.venditaEconomicaAttiva.id
        );

        this.aggiornaSnapshotEconomia();

        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
        } else {
          await this.caricaClienti();
          await this.caricaStatisticheVenditore();
        }

        await this.caricaTrasferimentiDaConfermare();
        await this.caricaQuoteReteDaConfermare();

        if (nuovoIncasso) {
          // Resto sulla scheda cliente: il foglio "soldi" si apre sulla riga
          // nuova e lo scontrino esce sopra.
          this.sostituisciEconomiaDopoIncasso = true;
          await this.apriScheda(
            this.venditaEconomicaAttiva.cliente_id,
            { pagamentoId: pagamentoSalvatoId }
          );

          const incasso = (this.pagamentiCliente || [])
            .find(p => p.id === pagamentoSalvatoId);

          if (incasso) {
            this.mostraFeedback(this.costruisciScontrinoIncasso(
              incasso,
              { nomeCliente: nomeClienteIncasso }
            ));
          } else {
            this.mostraToast('success', this.successoEconomia);
          }
          return;
        }

        this.mostraToast('success', this.successoEconomia);
        this.scorriEconomiaA('.payment-history-panel');
      } finally {
        this.salvandoVenditaEconomica = false;
      }
    },

    salvaEconomia() {
      return this.modalitaEconomia === 'incasso'
        ? this.salvaIncassoEconomia()
        : this.salvaVenditaEconomica();
    },

    async salvaVenditaEconomica() {
      if (this.salvandoVenditaEconomica) return;

      this.venditaGiaAttivaClienteId = null;
      this.successoEconomia = '';
      const erroreValidazione = this.validaVenditaEconomica();
      if (erroreValidazione) {
        this.mostraErroreEconomia(erroreValidazione, 'Completa i dati');
        return;
      }
      this.erroreEconomia = '';

      const venditore =
        this.venditaEconomicaForm.partecipanti.find(p => p.haVenduto);
      const referente =
        this.venditaEconomicaForm.partecipanti.find(p => p.ruolo === 'referente');

      if (!venditore || !referente) {
        this.mostraErroreEconomia('Venditore o referente economico non disponibile.');
        return;
      }

      const partecipanti = this.venditaEconomicaForm.partecipanti.map(p => {
        const calcolo = this.calcoloPartecipanteEconomia(p);
        const modalita = p.ruolo === 'referente'
          ? this.modalitaFatturazioneAdminEconomia()
          : this.modalitaFatturazionePartecipanteEconomia(p);

        return {
          profilo_id: p.id,
          ruolo: p.ruolo,
          fa_fattura: modalita === 'totale',
          quota_base: calcolo.quotaBase,
          percentuale_tasse: calcolo.percentualeTasseEffettiva,
          importo_tasse: calcolo.importoTasse,
          percentuale_riduzione:
            p.ruolo === 'referente' ? 0 : calcolo.percentualeRiduzione,
          importo_riduzione: calcolo.riduzioneNoFattura,
          importo_trasferito_admin:
            p.ruolo === 'referente' ? 0 : calcolo.riduzioneNoFattura,
          quota_finale: calcolo.quotaFinale,
          modalita_fatturazione: modalita,
          importo_fatturato: calcolo.importoFatturato,
          quota_calcolata: calcolo.quotaCalcolata,
          quota_effettiva: calcolo.quotaEffettiva,
          quota_override: !!p.quotaOverride,
          note_quota: (p.noteQuota || '').trim() || null,
          saldato: !!p.saldato,
          data_saldo: p.saldato
            ? (p.dataSaldo || this.dataISOOggi())
            : null
        };
      });

      /*
       * Pagamento iniziale opzionale (PROBLEMA 1): se l'utente ha indicato
       * un importo già incassato, viene registrato nella stessa
       * transazione della vendita, con lo stesso snapshot economico
       * (calcolo + partecipanti) usato dal flusso Incassa - stessa logica,
       * derivata dalla configurazione consolidata appena costruita sopra
       * (vedi derivaPartecipantiRataDaConsolidato), non da campi "rata"
       * editabili a parte.
       */
      const importoPagamentoIniziale =
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
          ? 0
          : Number(this.venditaEconomicaForm.importoIncassato) || 0;

      let pagamento = null;

      if (importoPagamentoIniziale > 0) {
        const partecipantiConsolidatiEngine =
          this.venditaEconomicaForm.partecipanti.map(p => {
            const calcolo = this.calcoloPartecipanteEconomia(p);
            const modalita = p.ruolo === 'referente'
              ? this.modalitaFatturazioneAdminEconomia()
              : this.modalitaFatturazionePartecipanteEconomia(p);

            return {
              id: p.id,
              nome: p.nome,
              ruolo: p.ruolo,
              haVenduto: !!p.haVenduto,
              modalitaFatturazione: modalita,
              importoFatturato: calcolo.importoFatturato,
              quotaOverride: !!p.quotaOverride,
              quotaEffettiva: calcolo.quotaEffettiva
            };
          });

        const partecipantiRata = this.derivaPartecipantiRataDaConsolidato(
          partecipantiConsolidatiEngine,
          importoPagamentoIniziale,
          Number(this.venditaEconomicaForm.importoVendita) || 0
        );

        const engine = economicEngineApi();
        const snapshot = engine.calcolaSnapshotPagamento({
          importoPagamento: importoPagamentoIniziale,
          costiApplicati: this.costiPerMotoreRataEconomia(
            this.venditaEconomicaForm.costi
          ),
          partecipanti: partecipantiRata,
          percentualeRiduzioneNoFattura:
            Number(
              this.venditaEconomicaForm.percentualeRiduzioneNoFattura
            ) || 0,
          applicaBonusVenditore:
            this.venditaEconomicaForm.applicaBonusVenditore === true,
          esenteTasse:
            this.venditaEconomicaForm.metodoPagamento === 'Contanti'
        });

        if (!snapshot.valido) {
          this.mostraErroreEconomia(
            snapshot.errore ||
            'La ripartizione del pagamento iniziale non quadra.'
          );
          return;
        }

        const payloadEconomico =
          this.payloadSnapshotPagamentoEconomia(snapshot);

        pagamento = {
          importo: importoPagamentoIniziale,
          stato: 'incassato',
          data_pagamento:
            this.venditaEconomicaForm.dataPagamento ||
            this.dataISOOggi(),
          metodo:
            (this.venditaEconomicaForm.metodoPagamento || '').trim() ||
            null,
          note:
            (this.venditaEconomicaForm.notePagamento || '').trim() ||
            null,
          incassato_da: this.venditaEconomicaForm.incassatoDa,
          calcolo: payloadEconomico.calcolo,
          partecipanti: payloadEconomico.partecipanti
        };
      }

      const payloadVendita = {
        cliente_id: this.venditaEconomicaForm.clienteId,
        venditore_id: venditore.id,
        admin_id: referente.id,
        servizio:
          this.venditaEconomicaForm.servizio || 'Servizio registrato',
        descrizione: null,
        importo_vendita:
          Number(this.venditaEconomicaForm.importoVendita) || 0,
        data_vendita: this.dataISOOggi(),
        modalita_fatturazione_admin:
          this.modalitaFatturazioneAdminEconomia(),
        importo_fatturato_admin: this.importoFatturatoAdminEconomia(),
        percentuale_tasse_admin: percentualeTasseEconomia(
          this.venditaEconomicaForm.partecipanti
        ),
        applica_bonus_venditore:
          this.venditaEconomicaForm.applicaBonusVenditore === true
      };

      const costi = this.venditaEconomicaForm.costi.map(c => ({
        descrizione: c.descrizione,
        importo: Number(c.importo) || 0
      }));

      const ratePreviste =
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
          ? this.venditaEconomicaForm.ratePreviste.map(rata => ({
              importo: Number(rata.importo) || 0,
              data_scadenza: rata.data_scadenza
            }))
          : [];

      // Dati per la conferma: presi dal form prima che la RPC lo azzeri.
      const confermaVendita = {
        cliente: this.clienteEconomiaSelezionato?.nome || '',
        servizio: this.venditaEconomicaForm.servizio || 'Servizio registrato',
        importo: Number(this.venditaEconomicaForm.importoVendita) || 0,
        quota: this.quotaUtenteCorrenteEconomia() || null,
        conIncasso: !!pagamento
      };

      this.salvandoVenditaEconomica = true;

      try {
        // In modifica: la vendita senza incassi viene sostituita nella stessa
        // transazione (la vecchia resta nello storico come annullata).
        const inModifica = !!this.venditaInSostituzioneId;
        const { data, error } = await window.supabaseClient.rpc(
          inModifica ? 'sostituisci_vendita' : 'registra_vendita_con_trasferimenti',
          {
            ...(inModifica ? { p_vendita_id: this.venditaInSostituzioneId } : {}),
            p_vendita: payloadVendita,
            p_configurazione:
              this.venditaEconomicaForm.configurazioneCommerciale,
            p_costi: costi,
            p_partecipanti: partecipanti,
            p_pagamento: pagamento,
            p_rate_previste: ratePreviste
          }
        );

        if (error) {
          this.erroreEconomia = 'Vendita non salvata: ' + error.message;
          this.mostraFeedbackErrore('Vendita non registrata', error.message, true);
          return;
        }

        this.successoEconomia = inModifica
          ? 'Vendita modificata correttamente.'
          : 'Vendita registrata correttamente.';
        this.venditaInSostituzioneId = null;
        this.aggiornaSnapshotEconomia();

        const clienteId = this.venditaEconomicaForm.clienteId;

        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
        } else {
          await this.caricaClienti();
          await this.caricaStatisticheVenditore();
        }

        if (!clienteId) {
          this.vaiHome();
          return;
        }

        // Resto sulla scheda cliente (non torno in home): conferma animata
        // sopra, poi riquadro con Vedi.
        await this.apriScheda(clienteId);

        const incassoIniziale = confermaVendita.conIncasso
          ? (this.pagamentiCliente || []).find(p => p.stato === 'incassato')
          : null;

        this.mostraFeedback({
          tipo: 'vendita',
          titolo: inModifica ? 'Vendita modificata' : 'Vendita registrata',
          ...confermaVendita,
          pagamentoId: incassoIniziale?.id || null,
          apriSoldi: !!incassoIniziale
        });
      } finally {
        this.salvandoVenditaEconomica = false;
      }
    },

    // Va alla scheda del cliente che ha gia' una vendita attiva.
    async vaiAllaVenditaEsistente() {
      const clienteId = this.venditaGiaAttivaClienteId;
      if (!clienteId) return;
      this.venditaGiaAttivaClienteId = null;
      this.erroreEconomia = '';
      await this.apriScheda(clienteId);
    },

    // Riapre il configuratore di vendita precompilato con la vendita attiva
    // del cliente. Sul salvataggio la vendita viene sostituita
    // (sostituisci_vendita), cosi' quote e rate usano lo stesso motore della
    // registrazione. Possibile solo senza incassi (lo verifica anche la SQL).
    // Senza argomento modifica la vendita corrente della scheda; con una
    // vendita (blocco Contratto) modifica quella.
    async modificaVenditaCliente(venditaScelta = null) {
      const vendita = venditaScelta || this.venditaClienteAttiva;
      const cliente = this.clienti.find(c => c.id === this.clienteSelezionatoId);
      if (!vendita?.id || !cliente) return;

      // I pagamenti caricati sono quelli della vendita corrente: per le altre
      // vendite il controllo sugli incassi lo fa sostituisci_vendita nel database.
      if (
        vendita.id === this.venditaClienteAttiva?.id &&
        (this.pagamentiCliente || []).some(p => p.stato === 'incassato')
      ) {
        this.mostraToast(
          'error',
          'Vendita non modificabile',
          'Ci sono incassi registrati: chiedi all\'admin.'
        );
        return;
      }

      await this.apriEconomia('vendita');
      await this.selezionaClienteEconomia(cliente, { senzaAvviso: true });

      const config = vendita.configurazione_commerciale;
      if (config && typeof config === 'object') {
        Object.assign(this.venditaEconomicaForm.configurazioneCommerciale, config);
      }
      this.venditaInSostituzioneId = vendita.id;
      this.aggiornaConfigurazioneVendita();
      await this.precaricaFatturazioneVendita(vendita.id);
      this.aggiornaSnapshotEconomia();
    },

    // In modifica il form deve ripartire dai valori salvati: senza questo
    // ogni partecipante tornava a "fatturazione: nessuna".
    async precaricaFatturazioneVendita(venditaId) {
      const { data, error } = await window.supabaseClient
        .from('vendita_partecipanti')
        .select('profilo_id,ruolo,modalita_fatturazione,fa_fattura,importo_fatturato')
        .eq('vendita_id', venditaId);

      if (error) {
        this.mostraToast(
          'error',
          'Fatturazione non precaricata',
          'Controlla la fatturazione prima di salvare: ' + error.message
        );
        return;
      }

      (data || []).forEach(riga => {
        const modalita =
          riga.modalita_fatturazione ||
          (riga.fa_fattura ? 'totale' : 'nessuna');
        const importo = Number(riga.importo_fatturato) || 0;

        if (riga.ruolo === 'referente') {
          this.venditaEconomicaForm.modalitaFatturazioneAdmin = modalita;
          this.venditaEconomicaForm.importoFatturatoAdmin = importo;
          this.calcolaPercentualeFatturataDaImporto();
          return;
        }

        const partecipante = this.venditaEconomicaForm.partecipanti.find(
          p => p.id === riga.profilo_id
        );
        if (!partecipante) return;
        partecipante.modalitaFatturazione = modalita;
        partecipante.importoFatturato = importo;
        partecipante.faFattura = modalita === 'totale';
      });
    },

    // Annulla una vendita del cliente (solo se senza incassi: lo verifica
    // la funzione SQL, che controlla anche i permessi). Senza argomento
    // annulla la vendita corrente della scheda. Con testoConferma serve
    // per annullare un'aggiunta di pagine prodotto.
    async annullaVenditaCliente(venditaScelta = null, testoConferma = null) {
      const vendita = venditaScelta || this.venditaClienteAttiva;
      const clienteId = this.clienteSelezionatoId;
      if (!vendita?.id || !clienteId || this.annullandoVendita) return;

      const confermato = await this.chiediConferma(
        testoConferma ||
          `Annullare la vendita di ${formattaEuro(vendita.importo_vendita)}? Le rate previste vengono eliminate e potrai registrarne una nuova.`,
        testoConferma ? 'Annulla aggiunta' : 'Annulla vendita'
      );
      if (!confermato) return;

      this.annullandoVendita = true;

      try {
        const { error } = await window.supabaseClient.rpc(
          'annulla_vendita',
          { p_vendita_id: vendita.id }
        );

        if (error) {
          this.mostraToast('error', testoConferma ? 'Aggiunta non annullata' : 'Vendita non annullata', error.message);
          return;
        }

        this.mostraToast('success', testoConferma ? 'Aggiunta annullata' : 'Vendita annullata');

        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
        } else {
          await this.caricaClienti();
          await this.caricaStatisticheVenditore();
        }

        await Promise.all([
          this.caricaPagamentiCliente(clienteId),
          this.caricaAttivitaCliente(clienteId)
        ]);

        if (!(this.venditeClienteElenco || []).length) {
          this.chiudiFoglioScheda?.();
        }
      } finally {
        this.annullandoVendita = false;
      }
    },

    async apriEconomiaDaAzioniCliente() {
      const cliente = this.clienteAzioniRapide();
      if (!cliente?.id) return;

      this.chiudiAzioniCliente();

      if (cliente.haVenditaAttiva) {
        await this.apriPagamentoCliente(cliente);
        return;
      }

      await this.apriEconomia('vendita');
      this.selezionaClienteEconomia(cliente);
    },

    // Dalla scheda cliente: apre "Registra vendita" con il cliente già scelto,
    // senza passare dalla home. Il "Torna al cliente" riporta qui.
    async registraVenditaDaScheda() {
      const cliente = this.clienteSelezionato();
      if (!cliente?.id) return;

      await this.apriEconomia('vendita');
      this.selezionaClienteEconomia(cliente);
    },

    async registraIncassoDaScheda() {
      const cliente = this.clienteSelezionato();
      if (!cliente?.id) return;

      await this.apriPagamentoCliente(cliente);
    },

    snapshotFormEconomia() {
      const {
        clienteRicerca,
        ...form
      } = this.venditaEconomicaForm || {};

      return JSON.stringify({
        modalita: this.modalitaEconomia,
        clienteId: this.clienteEconomiaSelezionato?.id || null,
        venditaId: this.venditaEconomicaAttiva?.id || null,
        pagamentoPrevistoId: this.pagamentoPrevistoId || null,
        form
      });
    },

    economiaFormModificato() {
      return this.view === 'economia' &&
        this.economiaFormSnapshot !== null &&
        this.snapshotFormEconomia() !== this.economiaFormSnapshot;
    },

    aggiornaSnapshotEconomia() {
      this.economiaFormSnapshot = this.snapshotFormEconomia();
    },
  };
});
