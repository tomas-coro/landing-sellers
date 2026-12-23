// js/app-clienti.js
// Mixin di appState() per la pagina Clienti del venditore (view === 'clienti'):
// sezioni per urgenza (In ritardo, Questa settimana, Più avanti, Senza scadenze),
// filtri a pillola per tappa, filtro Venditori a foglio, ricerca.
// Mockup approvato: mockups/32-clienti-tre-direzioni.html (direzione A).
// Perimetro dei venditori = stessa regola dell'albero rete_vendita_albero().
// Stesso pattern UMD-lite di js/app-rete.js.
(function (root, factory) {
  const api = factory(
    root && root.appReteMixin
      ? root.appReteMixin
      : (typeof require === 'function' ? require('./app-rete.js') : null)
  );

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appClientiMixin = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (reteMixin) {
  // Albero e sottoalbero vengono da app-rete.js: una sola definizione.
  const { escapaHtml, indicizzaAlbero, sottoalbero } = reteMixin.__puri;

  const TAPPE = [
    { n: 1, nome: 'Contattato' },
    { n: 2, nome: 'Acquisito' },
    { n: 3, nome: 'Mandato brief' },
    { n: 4, nome: 'Convertito' },
    { n: 5, nome: 'Completato' },
    { n: 6, nome: 'Mancati' }
  ];
  const MASSIMO_VISIBILI = 5;
  const GIORNI_SETTIMANA = 7;

  function tappaCliente(cliente = {}) {
    if (cliente.stato === 'perso') return 6;
    if (cliente.stato === 'completato' ||
        (cliente.stato === 'vinto' && cliente.stato_produzione === 'pubblicato')) return 5;
    if (cliente.stato === 'vinto') return 4;
    if (cliente.stato === 'brief_mandato') return 3;
    if (cliente.stato === 'acquisito') return 2;
    return 1;
  }

  // 2026-10-13 -> "13/10" (la data arriva gia' normalizzata da prossimaScadenzaCliente).
  function dataBreve(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] : '';
  }

  // Giorni di calendario da `daIso` ad `aIso` (positivo se `aIso` e' dopo).
  function giorniTra(daIso, aIso) {
    const parse = valore => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valore || ''));
      return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    };
    const da = parse(daIso);
    const a = parse(aIso);
    return da === null || a === null ? null : Math.round((a - da) / 86400000);
  }

  function dataBreveLocale(valore) {
    const d = new Date(valore);
    if (Number.isNaN(d.getTime())) return '';
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  }

  // "Oggi", "Ieri", "3 giorni fa", "2 mesi fa" a partire da un timestamp.
  function quandoFa(valore, adesso = new Date()) {
    const d = new Date(valore);
    if (Number.isNaN(d.getTime())) return '';
    const giorno = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const giorni = Math.round((giorno(adesso) - giorno(d)) / 86400000);
    if (giorni <= 0) return 'Oggi';
    if (giorni === 1) return 'Ieri';
    if (giorni < 31) return giorni + ' giorni fa';
    const mesi = Math.floor(giorni / 30);
    return mesi === 1 ? '1 mese fa' : mesi + ' mesi fa';
  }

  // Frase sotto "Da fare" e nelle righe della lista: "Scaduta da 11 giorni",
  // "Oggi", "Domani", "Il 10/12".
  function frasePerScadenza(dataIso, oggiIso) {
    const ritardo = giorniTra(dataIso, oggiIso);
    if (ritardo === null) return '';
    if (ritardo === 1) return 'Scaduta ieri';
    if (ritardo > 1) return 'Scaduta da ' + ritardo + ' giorni';
    if (ritardo === 0) return 'Oggi';
    if (ritardo === -1) return 'Domani';
    return 'Il ' + dataBreve(dataIso);
  }

  // Elenco "Da fare" della scheda. Le scadenze arrivano da schedaClienteCompleta
  // (rinnovo, rata, contatto); `prossima_azione` e' il testo scritto a mano.
  function daFareCliente(cliente = {}, scheda = null, { oggiIso = '', puoRicontattare = false, puoChiamare = false } = {}) {
    if (cliente.stato === 'perso') return [];
    const voci = [];
    const scadenza = scheda?.prossimaScadenza || null;
    const azione = String(cliente.prossima_azione || '').trim();

    if (scadenza) {
      let testo = 'Scadenza';
      let pulsante = null;
      if (scadenza.tipo === 'rata') {
        testo = scheda.prossimaScadenzaLabel;
        pulsante = cliente.haVenditaAttiva ? 'incassa' : null;
      } else if (scadenza.tipo === 'rinnovo') {
        testo = 'Rinnovo del contratto';
        pulsante = puoChiamare ? 'chiama' : null;
      } else if (scadenza.tipo === 'contatto') {
        testo = azione || 'Ricontattare il cliente';
        pulsante = puoRicontattare ? 'ricontatto' : (puoChiamare ? 'chiama' : null);
      }
      voci.push({
        chiave: 'scadenza',
        testo,
        sub: frasePerScadenza(scadenza.data, oggiIso),
        ritardo: Boolean(scheda?.prossimaScadenzaInRitardo),
        azione: pulsante
      });
    }

    if (azione && scadenza?.tipo !== 'contatto') {
      voci.push({ chiave: 'azione', testo: azione, sub: 'Senza data', ritardo: false, azione: puoChiamare ? 'chiama' : null });
    }
    return voci;
  }

  // Una riga della lista, calcolata una sola volta a partire dalla scheda gia'
  // pronta (schedaClienteCompleta). "Scaduta" = prossima scadenza (contatto,
  // rata o rinnovo) nel passato; i clienti mancati non hanno urgenze.
  function rigaCliente(cliente, scheda, oggiIso = '') {
    const tappa = tappaCliente(cliente);
    const scadenza = scheda?.prossimaScadenza || null;
    const azioneScritta = String(cliente.prossima_azione || '').trim();
    const ritardo = tappa !== 6 && Boolean(scheda?.prossimaScadenzaInRitardo);
    const totalePagamento = Number(scheda?.totalePagamento) || 0;
    const incassato = Number(scheda?.incassato) || 0;
    const residuo = scheda?.haVenditaAttiva && tappa !== 6 ? Math.max(0, totalePagamento - incassato) : 0;
    const inAttesa = cliente.stato === 'vinto' && residuo > 0 && incassato <= 0 && cliente.stato_produzione !== 'pubblicato';
    const giorniDaVendita = inAttesa && scheda?.dataVendita ? giorniTra(scheda.dataVendita, oggiIso) : null;

    return {
      id: cliente.id,
      nome: scheda?.nome || cliente.nome || 'Cliente senza nome',
      venditoreId: cliente.venditore_id || null,
      referente: String(cliente.referente || ''),
      produzione: String(cliente.stato_produzione || ''),
      pubblicatoIl: String(cliente.pubblicato_il || ''),
      creatoIl: String(cliente.creato_il || ''),
      tappa,
      valore: Number(scheda?.totalePagamento) > 0
        ? Number(scheda.totalePagamento)
        : Number(scheda?.valoreAnnuale) || 0,
      // Un cliente mancato non ha scadenze: sotto il nome si legge il motivo.
      azione: tappa === 6
        ? String(cliente.esito_motivazione || '').trim()
        : (azioneScritta || (scadenza ? scheda.prossimaScadenzaLabel : '')),
      data: tappa === 6 ? '' : (scadenza?.data || ''),
      quando: tappa !== 6 && scadenza ? frasePerScadenza(scadenza.data, oggiIso) : '',
      giorniAllaData: scadenza ? giorniTra(oggiIso, scadenza.data) : null,
      ritardo,
      residuo,
      inAttesa,
      giorniAttesa: giorniDaVendita === null ? null : Math.max(0, giorniDaVendita)
    };
  }

  // Dentro un gruppo i clienti piu' recenti (data di creazione) stanno in cima;
  // a parita' di data, o senza data, ordine alfabetico. L'urgenza la decidono i gruppi.
  function ordinaRighe(righe) {
    return [...righe].sort((a, b) => {
      const ca = a.creatoIl || '';
      const cb = b.creatoIl || '';
      if (ca !== cb) {
        if (!ca) return 1;
        if (!cb) return -1;
        return cb.localeCompare(ca);
      }
      return a.nome.localeCompare(b.nome, 'it');
    });
  }

  const SEZIONI = [
    { chiave: 'ritardo', titolo: 'In ritardo' },
    { chiave: 'settimana', titolo: 'Da fare questa settimana' },
    { chiave: 'dopo', titolo: 'Più avanti' },
    { chiave: 'nessuna', titolo: 'Senza scadenze' },
    { chiave: 'mancati', titolo: 'Mancati' }
  ];

  function chiaveSezione(riga) {
    if (riga.tappa === 6) return 'mancati';
    if (riga.ritardo) return 'ritardo';
    if (!riga.data) return 'nessuna';
    return riga.giorniAllaData !== null && riga.giorniAllaData <= GIORNI_SETTIMANA ? 'settimana' : 'dopo';
  }

  // Le righe stanno per urgenza; le sezioni vuote non compaiono.
  function sezioniUrgenza(righe) {
    return SEZIONI.map(s => {
      const del = ordinaRighe(righe.filter(r => chiaveSezione(r) === s.chiave));
      return { ...s, righe: del };
    }).filter(s => s.righe.length);
  }

  function fraseAttesa(riga) {
    if (riga.giorniAttesa === null) return 'In attesa di pagamento';
    if (riga.giorniAttesa === 0) return 'In attesa da oggi';
    return 'In attesa da ' + riga.giorniAttesa + (riga.giorniAttesa === 1 ? ' giorno' : ' giorni');
  }

  // Filtri "In attesa di pagamento" e "Da incassare": un solo elenco, non per urgenza.
  // Attesa: i piu' fermi in alto. Da incassare: il residuo piu' alto in alto.
  function sezioniPerFiltro(righe, filtro) {
    if (filtro !== 'attesa' && filtro !== 'incassare') return null;
    const ordinate = [...righe].sort((a, b) => filtro === 'attesa'
      ? (b.giorniAttesa ?? -1) - (a.giorniAttesa ?? -1) || b.residuo - a.residuo
      : b.residuo - a.residuo);
    const decorate = ordinate.map(r => ({
      ...r,
      azione: r.inAttesa ? fraseAttesa(r) : 'Residuo da incassare',
      quando: '',
      valore: r.residuo
    }));
    return decorate.length
      ? [{ chiave: filtro, titolo: filtro === 'attesa' ? 'In attesa di pagamento' : 'Da incassare', righe: decorate }]
      : [];
  }

  // Stesso calcolo del numero "Pubblicati nel mese" della Home admin: mese locale di oggi.
  function pubblicatoQuestoMese(iso, adesso = new Date()) {
    if (!iso) return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    return d.getFullYear() === adesso.getFullYear() && d.getMonth() === adesso.getMonth();
  }

  // Filtro a pillola: 'tutti', 'ritardo', una tappa 1..5, 'mancati', oppure
  // 'lavorazione', 'da_iniziare' e 'pubblicati_mese' (arrivano dai numeri della Home admin).
  function filtraRighe(righe, filtro, testo = '') {
    const cerca = String(testo).trim().toLowerCase();
    return righe.filter(r => {
      // I mancati stanno in una schermata a parte: solo il filtro 'mancati' li mostra.
      if ((filtro === 'mancati') !== (r.tappa === 6)) return false;
      if (filtro === 'ritardo' && !r.ritardo) return false;
      if (filtro === 'lavorazione' && r.produzione !== 'in_lavorazione') return false;
      if (filtro === 'pubblicati_mese' && !(r.produzione === 'pubblicato' && pubblicatoQuestoMese(r.pubblicatoIl))) return false;
      if (filtro === 'attesa' && !r.inAttesa) return false;
      if (filtro === 'da_iniziare' && !(r.tappa === 4 && r.produzione !== 'in_lavorazione')) return false;
      if (filtro === 'incassare' && !(r.residuo > 0)) return false;
      if (typeof filtro === 'number' && r.tappa !== filtro) return false;
      return !cerca || r.nome.toLowerCase().includes(cerca) || r.referente.toLowerCase().includes(cerca);
    });
  }

  // Pillole con il numero di clienti; quelle a zero non si mostrano.
  function filtriDisponibili(righe) {
    const attive = righe.filter(r => r.tappa !== 6);
    const pillole = [{ chiave: 'tutti', etichetta: 'Tutti', n: attive.length }];
    const ritardo = attive.filter(r => r.ritardo).length;
    if (ritardo) pillole.push({ chiave: 'ritardo', etichetta: 'In ritardo', n: ritardo, urgente: true });
    TAPPE.filter(t => t.n <= 5).forEach(t => {
      const n = attive.filter(r => r.tappa === t.n).length;
      if (n) pillole.push({ chiave: t.n, etichetta: t.nome, n });
    });
    return pillole;
  }

  // Chi vede cosa. `albero` = indicizzaAlbero(rete_vendita_albero()).
  // - nodo = chi guarda e' un venditore dell'albero; Tomas (developer) o un
  //   profilo di produzione non lo sono: vedono la rete e basta.
  // - segmento "I miei diretti / Tutta la rete" solo se il nodo ha sottoposti.
  // - ids === null significa "nessun filtro per venditore" (compresi i clienti
  //   non assegnati): vale per chi non e' nodo e non ha scelto nessuno.
  function perimetroClienti({ albero, viewerId, modo = 'own', scelti = [] }) {
    const nodo = Boolean(albero.perId[viewerId]);
    const scope = nodo ? sottoalbero(albero, viewerId) : albero.ordine.slice();
    const haSegmento = nodo && scope.length > 1;
    const modoEffettivo = haSegmento ? modo : (nodo ? 'own' : 'rete');
    const scelteValide = scelti.filter(id => scope.includes(id));
    const filtrato = scelteValide.length > 0 && scelteValide.length < scope.length;

    let ids;
    if (modoEffettivo === 'own') ids = [viewerId];
    else if (filtrato) ids = scelteValide;
    else ids = nodo ? scope : null;

    return {
      nodo,
      scope,
      haSegmento,
      modo: modoEffettivo,
      haCampo: modoEffettivo === 'rete' && scope.length > 1,
      filtrato,
      ids
    };
  }

  function markupRiga(r, { mostraVenditore, nomeVenditore }) {
    const sotto = [r.azione, r.quando].filter(Boolean).join(' · ');
    const trattini = r.tappa === 6
      ? ''
      : '<span class="cli-dots" aria-hidden="true">' +
          [1, 2, 3, 4, 5].map(n => '<i' + (n < r.tappa ? ' class="f"' : (n === r.tappa ? ' class="c"' : '')) + '></i>').join('') +
        '</span>';
    return '<button type="button" class="cli-it' + (r.ritardo ? ' lt' : '') + '" data-scorri="cliente" data-scorri-id="' + escapaHtml(r.id) + '" data-cliente="' + escapaHtml(r.id) + '">' +
      '<span class="cli-av" aria-hidden="true">' + escapaHtml(r.nome.trim().charAt(0).toUpperCase() || '?') + '</span>' +
      '<span class="cli-it-main">' +
        '<b>' + escapaHtml(r.nome) +
          (mostraVenditore ? '<span class="cli-sel">' + escapaHtml(nomeVenditore(r.venditoreId)) + '</span>' : '') +
        '</b>' +
        (sotto ? '<small class="' + (r.ritardo ? 'late' : '') + '">' + escapaHtml(sotto) + '</small>' : '') +
      '</span>' +
      '<span class="cli-side">' + trattini +
        (r.valore > 0 ? '<span class="cli-val">' + escapaHtml(euroIntero(r.valore)) + '</span>' : '') +
      '</span>' +
    '</button>';
  }

  function markupSezioni({ sezioni, altri, mostraTutte, mostraVenditore, nomeVenditore }) {
    return sezioni.map(s => {
      const tutte = altri[s.chiave] || mostraTutte;
      const visibili = tutte ? s.righe : s.righe.slice(0, MASSIMO_VISIBILI);
      const altro = !tutte && s.righe.length > MASSIMO_VISIBILI
        ? '<button type="button" class="cli-mo" data-altri="' + s.chiave + '">Mostra altri ' + (s.righe.length - MASSIMO_VISIBILI) + '</button>'
        : '';
      return '<section class="cli-sec">' +
        '<h2 class="cli-sec-h' + (s.chiave === 'ritardo' ? ' late' : '') + '">' + escapaHtml(s.titolo) +
          '<span>' + s.righe.length + '</span></h2>' +
        visibili.map(r => markupRiga(r, { mostraVenditore, nomeVenditore })).join('') + altro +
      '</section>';
    }).join('');
  }

  function euroIntero(valore) {
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
      .format(Number(valore) || 0);
  }

  // ----- Metodi di appState -----
  const mixin = {
    // Albero dei venditori: serve per sapere chi sta sotto chi. Se la funzione
    // fallisce lo diciamo (nessuna lista vuota che finge di essere corretta).
    async caricaAlberoClienti() {
      this.erroreAlberoClienti = '';
      const { data, error } = await window.supabaseClient.rpc('rete_vendita_albero');
      if (error) {
        console.warn('Albero venditori non disponibile:', error.message);
        this.erroreAlberoClienti = 'Non riesco a caricare i venditori. Riprova tra poco.';
        this.clientiNodi = null;
        return;
      }
      this.clientiNodi = data || [];
    },

    clientiPerimetro() {
      return perimetroClienti({
        albero: indicizzaAlbero(this.clientiNodi || []),
        viewerId: this.sessione?.user?.id || '',
        modo: this.clientiModo,
        scelti: this.clientiScelti
      });
    },

    // Clienti del perimetro scelto (prima di ricerca e gruppi).
    clientiNelPerimetro() {
      const p = this.clientiPerimetro();
      const ids = p.ids ? new Set(p.ids) : null;
      return this.clienti.filter(c => !ids || ids.has(c.venditore_id));
    },

    // Home: quanti clienti aspettano il primo pagamento e quanto resta da incassare in tutto.
    riepilogoPagamentiLavoro() {
      const oggi = this.dataISOOggi();
      const righe = this.clientiDiretti().map(c => rigaCliente(c, this.schedaClienteCompleta(c), oggi));
      const conResiduo = righe.filter(r => r.residuo > 0);
      return {
        attesa: righe.filter(r => r.inAttesa).length,
        daIncassareClienti: conResiduo.length,
        daIncassareTotale: conResiduo.reduce((somma, r) => somma + r.residuo, 0)
      };
    },

    // --- Home: elenco "Ultimi clienti" con riga che si apre ---
    tappaHomeCliente(cliente) {
      return tappaCliente(cliente);
    },

    tappeHome() {
      return TAPPE.filter(t => t.n <= 5);
    },

    apriRigaHomeCliente(clienteId) {
      this.clienteHomeAperto = this.clienteHomeAperto === clienteId ? null : clienteId;
    },

    // Prossima scadenza in una frase corta: "Contatto 04/11", "Rata 150 €".
    prossimaHomeCliente(cliente) {
      const scheda = this.schedaClienteCompleta(cliente);
      const scadenza = scheda.prossimaScadenza;
      if (!scadenza) return { testo: 'Nessuna', ritardo: false };
      const data = dataBreve(scadenza.data);
      const nome = scadenza.tipo === 'rata' ? scheda.prossimaScadenzaLabel
        : scadenza.tipo === 'rinnovo' ? 'Rinnovo'
        : 'Contatto';
      return { testo: data ? nome + ' ' + data : nome, ritardo: scheda.prossimaScadenzaInRitardo };
    },

    // Valore e pagato per la riga chiusa: senza decimali.
    valoreHomeCliente(cliente) {
      const scheda = this.schedaClienteCompleta(cliente);
      const totale = scheda.totalePagamento > 0 ? scheda.totalePagamento : scheda.valoreAnnuale;
      return totale > 0 ? euroIntero(totale) : '';
    },

    euroHome(valore) {
      return euroIntero(valore);
    },

    pagatoHomeCliente(cliente) {
      const scheda = this.schedaClienteCompleta(cliente);
      return scheda.totalePagamento > 0 ? euroIntero(scheda.incassato) + ' pagati' : '';
    },

    // --- Scheda cliente: percorso principale a 5 tappe ---
    tappaSchedaCliente() {
      return tappaCliente(this.clienteSelezionato());
    },

    // Cosa fare per questo cliente: stessa scadenza che usa la lista per
    // metterlo "in ritardo", piu' l'azione scritta dal venditore.
    clientiInRitardoNav() {
      return this.clientiRighe().filter(r => r.ritardo).length;
    },

    etichettaPallinoNav(n) {
      return n > 9 ? '9+' : String(n);
    },

    residuoSchedaCliente() {
      const s = this.schedaClienteCompleta(this.clienteSelezionato());
      return Math.max(0, (Number(s?.totalePagamento) || 0) - (Number(s?.incassato) || 0));
    },

    daFareScheda() {
      const cliente = this.clienteSelezionato();
      if (!cliente) return [];
      return daFareCliente(cliente, this.schedaClienteCompleta(cliente), {
        oggiIso: this.dataISOOggi(),
        puoRicontattare: this.puoRicontattareCliente(cliente),
        puoChiamare: Boolean(cliente.telefono)
      });
    },

    ultimaAttivitaScheda() {
      const ultimo = this.timelineCliente()[0];
      if (!ultimo) return null;
      return { quando: quandoFa(ultimo.data), titolo: ultimo.titolo };
    },

    formattaDataBreveScheda(valore) {
      return dataBreveLocale(valore);
    },

    clientiRighe() {
      const oggiIso = this.dataISOOggi();
      return this.clientiNelPerimetro().map(c => rigaCliente(c, this.schedaClienteCompleta(c), oggiIso));
    },

    clientiPillole() {
      const righe = this.clientiRighe();
      const pillole = filtriDisponibili(righe);
      const extra = {
        lavorazione: { etichetta: 'In lavorazione', n: filtraRighe(righe, 'lavorazione').length },
        pubblicati_mese: { etichetta: 'Pubblicati nel mese', n: filtraRighe(righe, 'pubblicati_mese').length },
        attesa: { etichetta: 'In attesa di pagamento', n: filtraRighe(righe, 'attesa').length },
        da_iniziare: { etichetta: 'Da iniziare', n: filtraRighe(righe, 'da_iniziare').length },
        incassare: { etichetta: 'Da incassare', n: filtraRighe(righe, 'incassare').length }
      }[this.clientiFiltro];
      if (extra) {
        const pillola = { chiave: this.clientiFiltro, ...extra };
        // Attesa e Da incassare stanno subito dopo "Tutti", cosi' la pillola attiva si vede senza scorrere.
        if (['attesa', 'incassare', 'da_iniziare'].includes(this.clientiFiltro)) pillole.splice(1, 0, pillola);
        else pillole.push(pillola);
      }
      return pillole;
    },

    clientiApriFiltrati(filtro) {
      this.apriClienti();
      this.clientiFiltro = filtro;
    },

    // Se la pillola scelta non ha piu' clienti si torna a "Tutti".
    clientiMancati() {
      return this.clientiRighe().filter(r => r.tappa === 6);
    },

    clientiFiltroEffettivo() {
      if (this.clientiFiltro === 'mancati') return this.clientiMancati().length ? 'mancati' : 'tutti';
      return this.clientiPillole().some(p => p.chiave === this.clientiFiltro) ? this.clientiFiltro : 'tutti';
    },

    clientiVistaSezioni() {
      const filtro = this.clientiFiltroEffettivo();
      const righe = filtraRighe(this.clientiRighe(), filtro, this.clientiTesto);
      return sezioniPerFiltro(righe, filtro) || sezioniUrgenza(righe);
    },

    clientiMarkup() {
      const p = this.clientiPerimetro();
      const sezioni = this.clientiVistaSezioni();
      if (!sezioni.length) {
        return '<div class="cli-empty">' +
          (this.clientiTesto.trim() ? 'Nessun cliente con questa ricerca' : 'Nessun cliente da mostrare qui') + '</div>';
      }
      return markupSezioni({
        sezioni,
        altri: this.clientiAltri,
        mostraTutte: Boolean(this.clientiTesto.trim()),
        mostraVenditore: !p.ids || p.ids.length > 1,
        nomeVenditore: id => this.nomeVenditoreCliente({ venditore_id: id })
      });
    },

    clientiImpostaFiltro(chiave) {
      this.clientiFiltro = chiave;
      this.clientiAltri = {};
    },

    clientiCapFiltro() {
      const p = this.clientiPerimetro();
      const albero = indicizzaAlbero(this.clientiNodi || []);
      if (!p.filtrato) return 'Tutti (' + p.scope.length + ')';
      return p.ids.length === 1 ? (albero.perId[p.ids[0]]?.nome || '1') : p.ids.length + ' di ' + p.scope.length;
    },

    clientiElencoFoglio() {
      const albero = indicizzaAlbero(this.clientiNodi || []);
      const testo = this.clientiRicerca.trim().toLowerCase();
      return this.clientiPerimetro().scope
        .map(id => albero.perId[id])
        .filter(n => n && n.nome.toLowerCase().includes(testo));
    },

    clientiImpostaModo(modo) {
      this.clientiModo = modo;
      this.clientiScelti = []; // cambiare modo riparte da "tutti"
      this.clientiAltri = {};
    },

    clientiGestisciClick(evento) {
      const altri = evento.target.closest('[data-altri]');
      if (altri) {
        this.clientiAltri = { ...this.clientiAltri, [altri.dataset.altri]: true };
        return;
      }
      const cliente = evento.target.closest('[data-cliente]');
      if (cliente) this.clientiApriCliente(cliente.dataset.cliente);
    },

    clientiApriCliente(id) {
      this.clientiChiudiFogli();
      this.apriScheda(id);
    },

    // Fogli: un solo flag per foglio; chiuderli ripristina lo scroll della pagina.
    clientiApriFoglioVenditori() {
      this.clientiFoglioTmp = (this.clientiScelti.length ? this.clientiScelti : this.clientiPerimetro().scope).slice();
      this.clientiRicerca = '';
      this.clientiFoglio = 'venditori';
      this.bloccaScrollApp(true);
    },

    clientiChiudiFogli() {
      this.clientiFoglio = '';
      this.bloccaScrollApp(false);
    },

    clientiToggleFoglio(id) {
      this.clientiFoglioTmp = this.clientiFoglioTmp.includes(id)
        ? this.clientiFoglioTmp.filter(x => x !== id)
        : this.clientiFoglioTmp.concat(id);
    },

    clientiScorciatoia(tipo) {
      const scope = this.clientiPerimetro().scope;
      const io = this.sessione?.user?.id;
      if (tipo === 'tutti') this.clientiFoglioTmp = scope.slice();
      else if (tipo === 'io') this.clientiFoglioTmp = scope.includes(io) ? [io] : [];
      else {
        const team = sottoalbero(indicizzaAlbero(this.clientiNodi || []), io);
        this.clientiFoglioTmp = team.length ? team.filter(id => scope.includes(id)) : scope.slice();
      }
    },

    clientiApplicaFoglio() {
      const scope = this.clientiPerimetro().scope;
      // Nessuna spunta o tutte equivalgono a "tutti": nessun filtro.
      this.clientiScelti = this.clientiFoglioTmp.length && this.clientiFoglioTmp.length < scope.length
        ? this.clientiFoglioTmp.slice()
        : [];
      this.clientiAltri = {};
      this.clientiChiudiFogli();
    },

    clientiReset() {
      this.clientiModo = 'own';
      this.clientiScelti = [];
      this.clientiTesto = '';
      this.clientiFiltro = 'tutti';
      this.clientiAltri = {};
      this.clientiChiudiFogli();
    }
  };

  // Funzioni pure per i test: non enumerabili, cosi Object.assign(appState, mixin)
  // non le copia nello stato di Alpine.
  Object.defineProperty(mixin, '__puri', {
    value: { tappaCliente, giorniTra, quandoFa, frasePerScadenza, daFareCliente, rigaCliente, ordinaRighe, sezioniUrgenza, filtraRighe, sezioniPerFiltro, pubblicatoQuestoMese, filtriDisponibili, perimetroClienti, markupSezioni, TAPPE }
  });

  return mixin;
});
