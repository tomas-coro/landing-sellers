// js/app-vendita.js
// Mixin di appState() con i metodi del dominio Vendita.
// Estratto meccanicamente da js/app.js, stesso pattern UMD-lite di js/economic-engine.js.
(function (root, factory) {
  const api = factory(root);

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appVenditaMixin = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const PagineProdotto = typeof require === 'function'
    ? require('./pagine-prodotto.js')
    : root.PagineProdotto;

  const SCONTO_PER_ANNI = { 2: 5, 3: 10, 4: 15 };

  function euro(valore) {
    if (typeof formattaEuro === 'function') return formattaEuro(valore);
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
      .format(Number(valore) || 0);
  }

  return {
    configurazioneVendita() {
      return this.venditaEconomicaForm.configurazioneCommerciale;
    },

    selezionaFormulaVendita(formula) {
      const cfg = this.configurazioneVendita();

      cfg.formula = formula === 'annuale'
        ? 'annuale'
        : 'mensile';

      cfg.periodicita_contratto = cfg.formula;

      this.aggiornaConfigurazioneVendita();
    },

    applicaScontoAutomaticoDurata(cfg, durata) {
      const percentuale = SCONTO_PER_ANNI[durata] || 0;
      const precedente = this.scontoAutomaticoApplicato || 0;

      if (percentuale > 0) {
        cfg.sconto_tipo = 'percentuale';
        cfg.sconto_valore = percentuale;
        cfg.sconto_durata_anni = null;
        this.scontoAutomaticoApplicato = percentuale;
        return;
      }

      if (
        precedente > 0 &&
        cfg.sconto_tipo === 'percentuale' &&
        Number(cfg.sconto_valore) === precedente &&
        cfg.sconto_durata_anni == null
      ) {
        cfg.sconto_tipo = '';
        cfg.sconto_valore = 0;
      }

      this.scontoAutomaticoApplicato = 0;
    },

    toggleUpgradeVendita(id) {
      const cfg = this.configurazioneVendita();
      const attuali = Array.isArray(cfg.upgrade)
        ? cfg.upgrade
        : [];

      cfg.upgrade = attuali.includes(id)
        ? attuali.filter(x => x !== id)
        : [...attuali, id];

      this.aggiornaConfigurazioneVendita();
    },

    setQuantitaExtraVendita(campo, delta, max) {
      const cfg = this.configurazioneVendita();
      const corrente = Number(cfg[campo]) || 0;

      cfg[campo] = Math.max(
        0,
        Math.min(max, corrente + Number(delta || 0))
      );

      this.aggiornaConfigurazioneVendita();
    },

    normalizzaQuantitaExtraVendita(campo, max) {
      const cfg = this.configurazioneVendita();

      cfg[campo] = Math.max(
        0,
        Math.min(max, Number(cfg[campo]) || 0)
      );

      this.aggiornaConfigurazioneVendita();
    },

    setDurataContrattoVendita(anni) {
      const cfg = this.configurazioneVendita();

      cfg.durata_contratto_anni = Math.max(
        1,
        Math.min(4, Number(anni) || 1)
      );

      this.applicaScontoAutomaticoDurata(
        cfg,
        cfg.durata_contratto_anni
      );

      if (
        cfg.sconto_durata_anni != null &&
        Number(cfg.sconto_durata_anni) >
          cfg.durata_contratto_anni
      ) {
        cfg.sconto_durata_anni =
          cfg.durata_contratto_anni;
      }

      this.aggiornaConfigurazioneVendita();
    },

    normalizzaScontoVendita() {
      const cfg = this.configurazioneVendita();

      let valore = Math.max(
        0,
        Number(cfg.sconto_valore) || 0
      );

      if (
        cfg.sconto_tipo === 'percentuale' &&
        valore > 100
      ) {
        valore = 100;
      }

      cfg.sconto_valore = valore;
      this.aggiornaConfigurazioneVendita();
    },

    setDurataScontoVendita(anni) {
      const cfg = this.configurazioneVendita();

      if (anni == null || anni === '') {
        cfg.sconto_durata_anni = null;
      } else {
        cfg.sconto_durata_anni = Math.max(
          1,
          Math.min(
            Number(cfg.durata_contratto_anni) || 1,
            Number(anni) || 1
          )
        );
      }

      this.aggiornaConfigurazioneVendita();
    },

    prezzoUpgradeMensileVendita() {
      const cfg = this.configurazioneVendita();
      const catalogo = this.catalogoPrezzi();

      const toggle = catalogo.upgrade
        .filter(u => (cfg.upgrade || []).includes(u.id))
        .reduce(
          (totale, u) =>
            totale + (Number(u.prezzoMensile) || 0),
          0
        );

      const pagine =
        (Number(cfg.pagine_extra) || 0) *
        (Number(catalogo.paginaExtra.prezzoMensile) || 0);

      const lingue =
        (Number(cfg.lingue_extra) || 0) *
        (Number(
          catalogo.multilingua.prezzoMensilePerLingua
        ) || 0);

      return toggle + pagine + lingue;
    },

    prezzoLordoRicorrenteVendita() {
      const cfg = this.configurazioneVendita();
      const catalogo = this.catalogoPrezzi();

      const formula =
        catalogo.formule[cfg.formula] ||
        catalogo.formule.mensile;

      const extraMensili =
        this.prezzoUpgradeMensileVendita();

      return formula.id === 'annuale'
        ? (Number(formula.prezzoBase) || 0) +
            extraMensili * 12
        : (Number(formula.prezzoBase) || 0) +
            extraMensili;
    },

    prezzoRicorrenteScontatoVendita() {
      return prezzoRicorrenteDaForm(
        this.prezzoLordoRicorrenteVendita(),
        this.configurazioneVendita()
      );
    },

    oggiIsoLocale() {
      const d = new Date();
      const doppia = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${doppia(d.getMonth() + 1)}-${doppia(d.getDate())}`;
    },

    /* Data di fine contratto: inizio piu durata in anni (29/02 diventa 28/02). */
    scadenzaContrattoDaConfigurazione(cfg) {
      const inizio = String(cfg?.data_attivazione || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inizio)) return '';
      const anni = Math.max(1, Math.min(4, Number(cfg.durata_contratto_anni) || 1));
      const [a, m, g] = inizio.split('-').map(Number);
      const fine = new Date(a + anni, m - 1, g);
      if (fine.getMonth() !== (m - 1 + 12) % 12) fine.setDate(0);
      const doppia = n => String(n).padStart(2, '0');
      return `${fine.getFullYear()}-${doppia(fine.getMonth() + 1)}-${doppia(fine.getDate())}`;
    },

    dataScadenzaContrattoVendita() {
      return this.scadenzaContrattoDaConfigurazione(this.configurazioneVendita());
    },

    /* Sconto espresso in euro sul canone del periodo (mese o anno):
       e l'equivalente dell'eventuale percentuale, oppure l'importo fisso. */
    scontoEuroPeriodoVendita() {
      const cfg = this.configurazioneVendita();
      if (!['percentuale', 'fisso'].includes(cfg.sconto_tipo)) return 0;
      if (!(Number(cfg.sconto_valore) > 0)) return 0;
      const euro = this.prezzoLordoRicorrenteVendita() - this.prezzoRicorrenteScontatoVendita();
      return Math.round(Math.max(0, euro) * 100) / 100;
    },

    scontoEuroSuffissoVendita() {
      const cfg = this.configurazioneVendita();
      const formula = this.catalogoPrezzi().formule[cfg.formula];
      return formula?.id === 'annuale' ? '€/anno' : '€/mese';
    },

    scontoEuroTotaleContrattoVendita() {
      const cfg = this.configurazioneVendita();
      const formula = this.catalogoPrezzi().formule[cfg.formula];
      const periodiAnno = formula?.id === 'annuale' ? 1 : 12;
      return Math.round(
        this.scontoEuroPeriodoVendita() * periodiAnno * this.anniScontoEffettiviVendita() * 100
      ) / 100;
    },

    /* Scrivendo gli euro lo sconto diventa un importo fisso: non si muove
       piu se poi cambi pacchetto o extra. */
    setScontoEuroVendita(valore) {
      const cfg = this.configurazioneVendita();
      const massimo = this.prezzoLordoRicorrenteVendita();
      const euro = Math.min(massimo, Math.max(0, Number(valore) || 0));
      cfg.sconto_tipo = euro > 0 ? 'fisso' : '';
      cfg.sconto_valore = Math.round(euro * 100) / 100;
      if (!(euro > 0)) cfg.sconto_durata_anni = null;
      this.aggiornaConfigurazioneVendita();
    },

    anniScontoEffettiviVendita() {
      const cfg = this.configurazioneVendita();

      if (
        !cfg.sconto_tipo ||
        Number(cfg.sconto_valore) <= 0
      ) {
        return 0;
      }

      const durata = Math.max(
        1,
        Math.min(
          4,
          Number(cfg.durata_contratto_anni) || 1
        )
      );

      if (cfg.sconto_durata_anni == null) {
        return durata;
      }

      return Math.max(
        1,
        Math.min(
          durata,
          Number(cfg.sconto_durata_anni) || 1
        )
      );
    },

    /* Aggiunta di sole pagine prodotto a un cliente che ha gia un contratto:
       niente canone, niente setup, niente costi di gestione. */
    inModalitaPagineProdotto() {
      return this.configurazioneVendita()?.tipo === 'pagine_prodotto';
    },

    async iniziaAggiuntaPagineProdotto() {
      const cliente = this.clienti.find(c => c.id === this.clienteSelezionatoId);
      if (!cliente) return;

      const esistenti = this.riepilogoPagineProdottoCliente().totale;

      await this.apriEconomia('vendita');
      await this.selezionaClienteEconomia(cliente, { senzaAvviso: true });

      Object.assign(this.configurazioneVendita(), {
        tipo: 'pagine_prodotto',
        pagine_prodotto: 1,
        pagine_prodotto_esistenti: esistenti,
        data_pagine_prodotto: this.dataISOOggi()
      });
      this.aggiornaConfigurazioneVendita();
      this.aggiornaSnapshotEconomia();
    },

    async apriFoglioPagineProdotto() {
      const vendite = this.venditeClienteElenco || [];
      if (!vendite.length) return;

      const cliente = this.clienti.find(c => c.id === this.clienteSelezionatoId);
      if (!cliente) return;

      if (!cliente.venditore_id) {
        this.mostraToast(
          'error',
          'Cliente senza venditore',
          'Assegna prima un venditore al cliente.'
        );
        return;
      }

      this.foglioPagine = {
        aperto: true,
        caricando: true,
        quantita: 5,
        esistenti: this.riepilogoPagineProdottoCliente().totale,
        altraData: false,
        data: this.dataISOOggi(),
        venditaBaseId: vendite[0].id,
        scontoTipo: 'percentuale',
        scontoValore: '',
        scontoRinnovi: false,
        scadenzaBase: '',
        incassato: false,
        ultimoTotale: 0,
        salvando: false
      };
      this.bloccaScrollApp(true);

      try {
        await this.preparaFormEconomia('vendita');
        await this.selezionaClienteEconomia(cliente, { senzaAvviso: true, restaNelPasso: true });

        if (!this.impostaVenditoreClientePagine(cliente)) {
          this.mostraErroreEconomia(
            'Il venditore del cliente non è tra i partecipanti disponibili.',
            'Pagine non aggiunte'
          );
          this.chiudiFoglioPagineProdotto();
          return;
        }

        this.foglioPagine.caricando = false;
        this.aggiornaFoglioPagine();
      } catch (errore) {
        this.mostraToast('error', 'Foglio non aperto', errore?.message || 'Riprova tra poco.');
        this.foglioPagine = { ...this.foglioPagine, aperto: false, caricando: false };
        this.bloccaScrollApp(false);
      }
    },

    chiudiFoglioPagineProdotto() {
      if (this.foglioPagine?.salvando) return;
      this.foglioPagine = { ...this.foglioPagine, aperto: false };
      this.bloccaScrollApp(false);
    },

    cambiaQuantitaFoglioPagine(delta) {
      const quantita = Math.max(
        1,
        Math.min(500, (Number(this.foglioPagine.quantita) || 0) + delta)
      );
      this.foglioPagine.quantita = quantita;
      this.aggiornaFoglioPagine();
    },

    cambiaEsistentiFoglioPagine(delta) {
      this.foglioPagine.esistenti = Math.max(
        0,
        Math.min(500, (Number(this.foglioPagine.esistenti) || 0) + delta)
      );
      this.aggiornaFoglioPagine();
    },

    esistentiFoglioPagine() {
      return Math.max(0, Math.floor(Number(this.foglioPagine.esistenti) || 0));
    },

    totaleFoglioPagine() {
      const segmenti = PagineProdotto.segmentiPagine(
        this.esistentiFoglioPagine(),
        Number(this.foglioPagine.quantita) || 0
      );
      return PagineProdotto.costoCreazione(segmenti);
    },

    dettaglioFoglioPagine() {
      return PagineProdotto.dettaglioScaglioni(
        this.esistentiFoglioPagine(),
        Number(this.foglioPagine.quantita) || 0
      );
    },

    // Totale che il cliente paga, sconto compreso: e' l'importo della vendita.
    totaleFinaleFoglioPagine() {
      return Number(this.venditaEconomicaForm?.importoVendita) || 0;
    },

    scontoFoglioPagine() {
      return this.scontoPagineProdottoVendita();
    },

    // Scrive le scelte del foglio nella vendita e ricalcola importo, fatturato
    // e incasso: cosi quota e totali mostrati sono quelli che si salvano.
    aggiornaFoglioPagine() {
      const foglio = this.foglioPagine;
      if (!foglio?.aperto || foglio.caricando) return;

      const form = this.venditaEconomicaForm;
      const cfg = this.configurazioneVendita();
      const base = (this.venditeClienteElenco || []).find(v => v.id === foglio.venditaBaseId);
      const scadenza = this.scadenzaContrattoDaConfigurazione(base?.configurazione_commerciale);
      foglio.scadenzaBase = scadenza;

      let valore = Math.max(0, Number(foglio.scontoValore) || 0);
      if (foglio.scontoTipo === 'percentuale') valore = Math.min(100, valore);

      Object.assign(cfg, {
        tipo: 'pagine_prodotto',
        pagine_prodotto: Math.max(0, Math.floor(Number(foglio.quantita) || 0)),
        pagine_prodotto_esistenti: this.esistentiFoglioPagine(),
        data_pagine_prodotto: (foglio.altraData && foglio.data) || this.dataISOOggi(),
        vendita_base_id: foglio.venditaBaseId || null,
        sconto_pagine_tipo: valore > 0 ? foglio.scontoTipo : '',
        sconto_pagine_valore: valore,
        sconto_pagine_rinnovi: !!(foglio.scontoRinnovi && valore > 0),
        sconto_pagine_fino_al: scadenza
      });
      this.aggiornaConfigurazioneVendita();

      const totale = Number(form.importoVendita) || 0;
      const modalita = this.modalitaFatturazioneAdminEconomia();
      if (modalita === 'totale') {
        form.importoFatturatoAdmin = totale;
      } else if (modalita === 'mista' && totale !== foglio.ultimoTotale) {
        this.calcolaImportoFatturatoDaPercentuale();
      }
      foglio.ultimoTotale = totale;

      if (foglio.incassato) {
        form.statoIncasso = 'incassato';
        form.importoIncassato = totale;
        form.dataPagamento = form.dataPagamento || this.dataISOOggi();
      } else {
        form.importoIncassato = null;
      }
    },

    scegliScontoPercentualeFoglio(percentuale) {
      this.foglioPagine.scontoTipo = 'percentuale';
      this.foglioPagine.scontoValore = percentuale > 0 ? percentuale : '';
      if (!(percentuale > 0)) this.foglioPagine.scontoRinnovi = false;
      this.aggiornaFoglioPagine();
    },

    // Cambiando tipo lo sconto resta lo stesso, espresso nel nuovo modo.
    cambiaTipoScontoFoglio(tipo) {
      const foglio = this.foglioPagine;
      const listino = this.listinoPagineProdottoVendita();
      const sconto = this.scontoPagineProdottoVendita();
      const arrotonda = n => Math.round(n * 100) / 100;

      foglio.scontoTipo = tipo;
      if (!(sconto > 0) || !(listino > 0)) {
        foglio.scontoValore = '';
      } else if (tipo === 'percentuale') {
        foglio.scontoValore = arrotonda(sconto / listino * 100);
      } else if (tipo === 'fisso') {
        foglio.scontoValore = sconto;
      } else {
        foglio.scontoValore = arrotonda(listino - sconto);
      }
      this.aggiornaFoglioPagine();
    },

    scontoFoglioAttivo() {
      return this.scontoPagineProdottoVendita() > 0;
    },

    impostaIncassatoFoglio(incassato) {
      this.foglioPagine.incassato = !!incassato;
      this.aggiornaFoglioPagine();
    },

    // Il venditore resta quello del cliente, chiunque prema il tasto: nessun
    // altro venditore tra i partecipanti (es. un venditore sopra di lui che
    // apre il foglio). Il bonus venditore +12% sulle pagine prodotto non c'e'.
    impostaVenditoreClientePagine(cliente) {
      const form = this.venditaEconomicaForm;
      form.partecipanti = form.partecipanti.filter(
        p => p.ruolo !== 'venditore' || p.id === cliente.venditore_id
      );
      let partecipante = form.partecipanti.find(p => p.id === cliente.venditore_id);

      if (!partecipante) {
        this.aggiungiVenditoreTerzoEconomia(cliente.venditore_id);
        partecipante = form.partecipanti.find(p => p.id === cliente.venditore_id);
      }
      if (!partecipante) return false;

      this.impostaVenditoreEconomia(partecipante);
      form.applicaBonusVenditore = false;
      return true;
    },

    // Alessandro verso il cliente: Tutto, Misto (percentuale o importo) o No.
    impostaFatturazioneAdminPagine(modalita) {
      const form = this.venditaEconomicaForm;
      form.modalitaFatturazioneAdmin = modalita;

      if (modalita === 'totale') {
        form.importoFatturatoAdmin = Number(form.importoVendita) || 0;
      } else if (modalita === 'nessuna') {
        form.importoFatturatoAdmin = 0;
      } else {
        const percentuale = Number(form.percentualeFatturataAdmin) || 0;
        if (!(percentuale > 0 && percentuale < 100)) form.percentualeFatturataAdmin = 50;
        this.calcolaImportoFatturatoDaPercentuale();
      }
    },

    // Ogni collaboratore verso Alessandro. Il "misto" lo calcola il motore.
    impostaFatturazioneCollaboratorePagine(partecipante, modalita) {
      partecipante.modalitaFatturazione = modalita;
      partecipante.faFattura = modalita === 'totale';
    },

    // Scorciatoia per tutti i livelli insieme. true/false restano validi.
    impostaFatturazionePagine(modo) {
      const modalita = modo === true ? 'totale' : modo === false ? 'nessuna' : modo;
      const form = this.venditaEconomicaForm;

      this.impostaFatturazioneAdminPagine(modalita);
      form.partecipanti
        .filter(p => p.ruolo !== 'referente')
        .forEach(p => this.impostaFatturazioneCollaboratorePagine(p, modalita));
    },

    // Vero quando Alessandro e tutti i collaboratori hanno la stessa modalita.
    fatturazioneTuttiFoglio(modalita) {
      const partecipanti = this.venditaEconomicaForm?.partecipanti || [];
      if (!partecipanti.length) return false;

      return partecipanti.every(p =>
        (p.ruolo === 'referente'
          ? this.modalitaFatturazioneAdminEconomia()
          : this.modalitaFatturazionePartecipanteEconomia(p)) === modalita
      );
    },

    // "La tua quota": solo se chi guarda e tra i partecipanti di questa vendita.
    quotaFoglioPagine() {
      const partecipante = this.partecipanteUtenteCorrenteEconomia();
      if (!partecipante) return null;

      return {
        nome: partecipante.nome,
        quota: this.quotaUtenteCorrenteEconomia(),
        riduzione: this.riduzioneNoFatturaPartecipanteEconomia(partecipante)
      };
    },

    async salvaFoglioPagineProdotto() {
      const foglio = this.foglioPagine;
      if (!foglio?.aperto || foglio.salvando || foglio.caricando) return;

      const quantita = Math.floor(Number(foglio.quantita) || 0);
      if (quantita < 1) {
        this.mostraToast('error', 'Pagine non valide', 'Indica almeno una pagina.');
        return;
      }

      this.aggiornaFoglioPagine();

      this.foglioPagine.salvando = true;
      try {
        await this.salvaVenditaEconomica();

        // In caso di errore il foglio resta aperto, con le scelte fatte.
        if (!this.erroreEconomia && this.successoEconomia) {
          this.foglioPagine = { ...this.foglioPagine, aperto: false, salvando: false };
          this.bloccaScrollApp(false);
        }
      } finally {
        this.foglioPagine = { ...this.foglioPagine, salvando: false };
      }
    },

    valoreCanoneContrattoVendita() {
      const cfg = this.configurazioneVendita();
      if (cfg.tipo === 'pagine_prodotto') return 0;

      const durata = Math.max(
        1,
        Math.min(
          4,
          Number(cfg.durata_contratto_anni) || 1
        )
      );

      const lordo =
        this.prezzoLordoRicorrenteVendita();

      const scontato =
        prezzoRicorrenteDaForm(lordo, cfg);

      const anniScontati =
        this.anniScontoEffettiviVendita();

      const periodiPerAnno =
        cfg.periodicita_contratto === 'annuale'
          ? 1
          : 12;

      return (
        scontato *
          periodiPerAnno *
          anniScontati
        +
        lordo *
          periodiPerAnno *
          (durata - anniScontati)
      );
    },

    totaleAnnualiSeparatiVendita() {
      const cfg = this.configurazioneVendita();

      if (cfg.cliente_ha_dominio !== false) {
        return 0;
      }

      const annuali = this.catalogoPrezzi().annuali;

      return (
        (Number(cfg.dominio_it) || 0) * (Number(annuali.dominioIt.prezzo) || 0)
        +
        (Number(cfg.dominio_com) || 0) * (Number(annuali.dominioCom.prezzo) || 0)
        +
        (Number(cfg.email_5_caselle) || 0) * (Number(annuali.email5.prezzo) || 0)
      );
    },

    /* Pagine prodotto: 12 mesi pagati subito, fuori dal canone. */
    listinoPagineProdottoVendita() {
      const cfg = this.configurazioneVendita();
      const segmenti = PagineProdotto.segmentiPagine(
        Number(cfg.pagine_prodotto_esistenti) || 0,
        cfg.pagine_prodotto
      );
      return PagineProdotto.costoCreazione(segmenti);
    },

    /* Lo sconto sulle pagine esiste solo nel foglio "Aggiungi pagine prodotto":
       nel configuratore di una vendita normale le pagine restano a listino. */
    scontoPagineDaConfigurazione(cfg) {
      if (cfg?.tipo !== 'pagine_prodotto') return null;
      return {
        tipo: cfg.sconto_pagine_tipo,
        valore: cfg.sconto_pagine_valore,
        rinnovi: !!cfg.sconto_pagine_rinnovi,
        fino_al: cfg.sconto_pagine_fino_al,
        vendita_base_id: cfg.vendita_base_id
      };
    },

    scontoPagineProdottoVendita() {
      return PagineProdotto.scontoPagine(
        this.listinoPagineProdottoVendita(),
        this.scontoPagineDaConfigurazione(this.configurazioneVendita())
      );
    },

    costoPagineProdottoVendita() {
      return PagineProdotto.prezzoPagineScontato(
        this.listinoPagineProdottoVendita(),
        this.scontoPagineDaConfigurazione(this.configurazioneVendita())
      );
    },

    testoPagineProdottoVendita() {
      const cfg = this.configurazioneVendita();
      const segmenti = PagineProdotto.segmentiPagine(
        Number(cfg.pagine_prodotto_esistenti) || 0,
        cfg.pagine_prodotto
      );
      const fasce = segmenti
        .map(s => `${s.pagine} a ${euro(s.prezzoMensile)}`)
        .join(' + ');
      return `${fasce} al mese = ${euro(this.costoPagineProdottoVendita())} per 12 mesi`;
    },

    totaleUnaTantumVendita() {
      const cfg = this.configurazioneVendita();
      if (cfg.tipo === 'pagine_prodotto') return this.costoPagineProdottoVendita();
      const catalogo = this.catalogoPrezzi();

      const formula =
        catalogo.formule[cfg.formula] ||
        catalogo.formule.mensile;

      return (
        (Number(formula.setup) || 0)
        +
        (
          cfg.pacchetto_sicurezza
            ? Number(catalogo.sicurezza.prezzo) || 0
            : 0
        )
        +
        this.costoPagineProdottoVendita()
      );
    },

    /* Extra = tutto cio' che esce dal canone: una tantum, dominio ed email. */
    totaleExtraVendita() {
      return this.totaleUnaTantumVendita() + this.totaleAnnualiSeparatiVendita();
    },

    /* Totale vendita: canone + extra. E' il valore su cui si calcolano le quote. */
    valoreTotaleContrattoStimatoVendita() {
      const cfg = this.configurazioneVendita();

      return totaleContrattoDaForm(
        this.valoreCanoneContrattoVendita(),
        this.totaleExtraVendita(),
        cfg
      );
    },

    /* Costi aggiuntivi una tantum, con le sottovoci per il riepilogo. */
    righeUnaTantumVendita() {
      const cfg = this.configurazioneVendita();
      const catalogo = this.catalogoPrezzi();
      const formula = catalogo.formule[cfg.formula] || catalogo.formule.mensile;
      const righe = [];
      const setup = cfg.tipo === 'pagine_prodotto' ? 0 : Number(formula.setup) || 0;
      if (setup > 0) righe.push({ descrizione: 'Realizzazione', importo: setup });
      if (cfg.pacchetto_sicurezza) {
        righe.push({
          descrizione: 'Sicurezza',
          importo: Number(catalogo.sicurezza.prezzo) || 0
        });
      }
      const pagineProdotto = Number(cfg.pagine_prodotto) || 0;
      if (pagineProdotto > 0) {
        righe.push({
          descrizione: `Pagine prodotto x${pagineProdotto} (12 mesi)`,
          importo: this.costoPagineProdottoVendita()
        });
      }
      return righe;
    },

    /* Dominio ed email: pagati dal cliente ogni anno, parte degli extra. */
    righeAnnualiClienteVendita() {
      const cfg = this.configurazioneVendita();
      if (cfg.cliente_ha_dominio !== false) return [];
      const a = this.catalogoPrezzi().annuali;
      return [
        ['Dominio .it', cfg.dominio_it, a.dominioIt],
        ['Dominio .com', cfg.dominio_com, a.dominioCom],
        ['Email 5 caselle', cfg.email_5_caselle, a.email5]
      ]
        .map(([descrizione, qta, voce]) => ({
          descrizione: Number(qta) > 1 ? `${descrizione} x${Number(qta)}` : descrizione,
          importo: (Number(qta) || 0) * (Number(voce.prezzo) || 0)
        }))
        .filter(riga => riga.importo > 0);
    },

    descrizioneConfigurazioneCommerciale(
      configurazione,
      fallback = '',
      usaDescrizioneSalvata = true
    ) {
      const cfg =
        configurazione &&
        typeof configurazione === 'object'
          ? configurazione
          : null;

      if (!cfg) {
        return String(fallback || '').trim();
      }

      /*
       * Le vendite nuove conservano anche la descrizione leggibile
       * nello snapshot. In consultazione questa e' prioritaria per
       * preservare esattamente il significato storico della vendita.
       */
      const salvata =
        String(cfg.descrizione_pacchetto || '').trim();

      if (usaDescrizioneSalvata && salvata) {
        return salvata;
      }

      const catalogo = this.catalogoPrezzi?.();

      if (!catalogo) {
        return String(fallback || '').trim();
      }

      const formulaId =
        cfg.formula ||
        cfg.periodicita_contratto ||
        null;

      const formula =
        catalogo.formule?.[formulaId] ||
        null;

      const voci = [];

      if (formula?.nome) {
        voci.push(formula.nome);
      }

      const upgradeSelezionati =
        Array.isArray(cfg.upgrade)
          ? cfg.upgrade
          : [];

      (catalogo.upgrade || [])
        .filter(upgrade =>
          upgradeSelezionati.includes(upgrade.id)
        )
        .forEach(upgrade => {
          if (upgrade.nome) {
            voci.push(upgrade.nome);
          }
        });

      const pagine =
        Number(cfg.pagine_extra) || 0;

      if (pagine > 0) {
        voci.push(
          `${pagine} ${
            pagine === 1
              ? 'pagina extra'
              : 'pagine extra'
          }`
        );
      }

      const pagineProdotto =
        Number(cfg.pagine_prodotto) || 0;

      if (pagineProdotto > 0) {
        voci.push(
          `${pagineProdotto} ${
            pagineProdotto === 1
              ? 'pagina prodotto'
              : 'pagine prodotto'
          }`
        );
      }

      const lingue =
        Number(cfg.lingue_extra) || 0;

      if (lingue > 0) {
        voci.push(
          `${lingue} ${
            lingue === 1
              ? 'lingua extra'
              : 'lingue extra'
          }`
        );
      }

      /*
       * cliente_ha_dominio === false significa che il dominio/
       * servizio annuale viene acquistato tramite Landing Evolution.
       * Mostriamo solo le scelte realmente presenti nello snapshot.
       */
      if (cfg.cliente_ha_dominio === false) {
        const annuali = catalogo.annuali || {};

        const qtaIt =
          Number(cfg.dominio_it) || 0;

        const qtaCom =
          Number(cfg.dominio_com) || 0;

        const qtaEmail =
          Number(cfg.email_5_caselle) || 0;

        if (qtaIt > 0 && annuali.dominioIt?.nome) {
          voci.push(
            `${annuali.dominioIt.nome}${
              qtaIt > 1 ? ` x${qtaIt}` : ''
            }`
          );
        }

        if (qtaCom > 0 && annuali.dominioCom?.nome) {
          voci.push(
            `${annuali.dominioCom.nome}${
              qtaCom > 1 ? ` x${qtaCom}` : ''
            }`
          );
        }

        if (
          qtaEmail > 0 &&
          annuali.email5?.nome
        ) {
          voci.push(
            `${annuali.email5.nome}${
              qtaEmail > 1
                ? ` x${qtaEmail}`
                : ''
            }`
          );
        }
      }

      if (
        cfg.pacchetto_sicurezza &&
        catalogo.sicurezza?.nome
      ) {
        voci.push(catalogo.sicurezza.nome);
      }

      /*
       * Non inventiamo una descrizione se lo snapshot non contiene
       * abbastanza informazioni: in quel caso resta il testo storico.
       */
      return voci.length
        ? voci.join(' + ')
        : String(fallback || '').trim();
    },

    nomePacchettoVendita() {
      const cfg = this.configurazioneVendita();
      if (cfg?.tipo === 'pagine_prodotto') {
        const n = Number(cfg.pagine_prodotto) || 0;
        return n > 0 ? `Pagine prodotto x${n}` : 'Pagine prodotto';
      }
      return this.descrizioneConfigurazioneCommerciale(
        this.configurazioneVendita(),
        '',
        false
      );
    },

    // ---- Passo Vendita a sezioni (mockup 43): solo cosa si vede, nessun calcolo ----
    apriSezioneVendita(id) {
      this.sezioneVendita = this.sezioneVendita === id ? '' : id;
    },

    sezioneVenditaModificata(id) {
      const cfg = this.configurazioneVendita();
      if (!cfg) return false;

      if (id === 'pacchetto') return cfg.formula !== 'mensile';
      if (id === 'extra') {
        return (cfg.upgrade || []).length > 0 ||
          Number(cfg.pagine_extra) > 0 ||
          Number(cfg.pagine_prodotto) > 0 ||
          Number(cfg.lingue_extra) > 0 ||
          !!cfg.pacchetto_sicurezza;
      }
      if (id === 'contratto') {
        return Number(cfg.durata_contratto_anni) !== 1 ||
          !!cfg.data_attivazione ||
          !!String(cfg.nome_vendita || '').trim();
      }
      if (id === 'dominio') return cfg.cliente_ha_dominio === false;
      if (id === 'sconto') return !!cfg.sconto_tipo && Number(cfg.sconto_valore) > 0;
      return false;
    },

    scontoAttivoTestoVendita() {
      const cfg = this.configurazioneVendita();
      if (!cfg || !cfg.sconto_tipo || !(Number(cfg.sconto_valore) > 0)) return '';

      const valore = Number(cfg.sconto_valore);
      if (cfg.sconto_tipo === 'percentuale') return '-' + valore + '%';
      if (cfg.sconto_tipo === 'fisso') return '-' + euro(valore);
      return 'Prezzo concordato ' + euro(valore);
    },

    riassuntoSezioneVendita(id) {
      const cfg = this.configurazioneVendita();
      if (!cfg) return '';

      if (id === 'pacchetto') {
        return cfg.formula === 'annuale' ? 'Start annuale' : 'Start mensile';
      }
      if (id === 'extra') {
        const n = (cfg.upgrade || []).length +
          (Number(cfg.pagine_extra) > 0 ? 1 : 0) +
          (Number(cfg.pagine_prodotto) > 0 ? 1 : 0) +
          (Number(cfg.lingue_extra) > 0 ? 1 : 0) +
          (cfg.pacchetto_sicurezza ? 1 : 0);
        return n === 0 ? 'Nessuno' : n + (n === 1 ? ' scelto' : ' scelti');
      }
      if (id === 'contratto') {
        const anni = Number(cfg.durata_contratto_anni) || 1;
        return anni + (anni === 1 ? ' anno' : ' anni') +
          (cfg.data_attivazione ? ' · dal ' + cfg.data_attivazione.split('-').reverse().join('/') : '');
      }
      if (id === 'dominio') {
        if (cfg.cliente_ha_dominio !== false) return 'Già presente';
        const n = (Number(cfg.dominio_it) || 0) + (Number(cfg.dominio_com) || 0) + (Number(cfg.email_5_caselle) || 0);
        return n > 0 ? 'Da acquistare · ' + n + (n === 1 ? ' voce' : ' voci') : 'Da acquistare';
      }
      if (id === 'sconto') return this.scontoAttivoTestoVendita() || 'Nessuno';
      return '';
    },

    aggiornaConfigurazioneVendita() {
      const cfg = this.configurazioneVendita();

      if (!cfg) return;

      cfg.periodicita_contratto =
        cfg.formula === 'annuale'
          ? 'annuale'
          : 'mensile';

      const descrizionePacchetto =
        this.nomePacchettoVendita();

      /*
       * Congela anche la descrizione leggibile nello snapshot:
       * in futuro eventuali rinominazioni del catalogo non alterano
       * la descrizione storica della vendita.
       */
      cfg.descrizione_pacchetto =
        descrizionePacchetto;

      cfg.pagine_prodotto_lotti = Number(cfg.pagine_prodotto) > 0
        ? [PagineProdotto.creaLotto(
            Number(cfg.pagine_prodotto_esistenti) || 0,
            cfg.pagine_prodotto,
            (cfg.tipo === 'pagine_prodotto'
              ? cfg.data_pagine_prodotto
              : cfg.data_attivazione) || this.dataISOOggi(),
            this.scontoPagineDaConfigurazione(cfg)
          )]
        : [];

      this.venditaEconomicaForm.servizio =
        descrizionePacchetto;

      /*
       * Valore economico complessivo della vendita.
       * La configurazione resta mensile/annuale, ma quote,
       * margine e ripartizione lavorano sul valore contratto.
       */
      this.venditaEconomicaForm.importoVendita =
        this.valoreTotaleContrattoStimatoVendita();

      if (
        this.venditaEconomicaForm.modalitaPagamentoVendita === 'rateizzato'
      ) {
        this.ridistribuisciRateVendita();
      }

      const automatici = (
        cfg.tipo === 'pagine_prodotto'
          ? []
          : costiGestioneCliente(cfg, false)
      ).map((costo, indice) => ({
        id: `automatico-${indice}-${costo.descrizione}`,
        descrizione: costo.descrizione,
        importo: Number(costo.importo) || 0,
        automatico: true
      }));

      /*
       * Evita di mantenere come "manuale" una vecchia copia
       * dello stesso costo automatico.
       */
      const firmeAutomatiche = new Set(
        automatici.map(costo =>
          `${costo.descrizione}::${Number(costo.importo) || 0}`
        )
      );

      const manuali = (
        this.venditaEconomicaForm.costi || []
      ).filter(costo => {
        if (costo.automatico) return false;

        const firma =
          `${costo.descrizione}::${Number(costo.importo) || 0}`;

        return !firmeAutomatiche.has(firma);
      });

      this.venditaEconomicaForm.costi = [
        ...automatici,
        ...manuali
      ];
    },
  };
});
