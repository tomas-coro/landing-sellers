// js/app.js
function formModuloVuoto() {
  return { nome: '', referente: '', telefono: '', email: '',
    piva: '', iban: '', sito_url: '', importo_abbonamento: null,
    nome_pacchetto: '', note_prezzo: '', data_rinnovo: null,
    brief_cliente: '', prossima_azione: '', prossimo_contatto: '',
    esito_motivazione: '',
    data_attivazione: '', periodicita_contratto: 'mensile',
    durata_contratto_anni: 1,
    giorni_preavviso_notifica: 7,
    sconto_tipo: '', sconto_valore: 0, sconto_durata_anni: null,
    pagine_extra: 0, lingue_extra: 0,
    cliente_ha_dominio: true,
    dominio_it: 0, dominio_com: 0, email_5_caselle: 0,
    pacchetto_sicurezza: false };
}

function filtroVenditoreClienti(isAdmin, venditoreId) {
  return isAdmin ? venditoreId : '';
}

function ultimiClienti(clienti = [], limite = 5) {
  return [...clienti]
    .sort((a, b) => String(b.creato_il || '').localeCompare(String(a.creato_il || '')))
    .slice(0, limite);
}

function filtraClientiVenditore(clienti = [], venditoreId = '', venditoriTeamIds = []) {
  if (venditoreId) {
    return clienti.filter(cliente => cliente.venditore_id === venditoreId);
  }
  if (venditoriTeamIds.length) {
    const ids = new Set(venditoriTeamIds);
    return clienti.filter(cliente => ids.has(cliente.venditore_id));
  }
  return clienti;
}

function profiloHaAccessoGlobaleClienti(profilo = {}) {
  return profilo.ruolo === 'developer' || profilo.ruolo_economico === 'referente';
}

// Di default vede tutti i clienti solo chi non ha clienti diretti (Tomas,
// developer). Alessandro e i capi-rete partono dai propri e allargano
// la vista con il filtro "Venditore".
function profiloVedeTuttiPerDefault(profilo = {}) {
  return profilo.ruolo === 'developer';
}

function filtroVenditoreTeamIniziale(venditoriTeam = [], utenteId = '', vedeTutti = false) {
  return vedeTutti ? '' : utenteId;
}

function clientiHomeProfilo(clienti = [], utenteId = '', accessoGlobale = false) {
  return accessoGlobale ? clienti : filtraClientiVenditore(clienti, utenteId);
}

function clientiConVenditoreDellaVendita(clienti = [], venditeAttive = []) {
  const venditorePerCliente = {};
  venditeAttive.forEach(vendita => {
    if (vendita.cliente_id && vendita.venditore_id) {
      venditorePerCliente[vendita.cliente_id] ||= vendita.venditore_id;
    }
  });
  return clienti.map(cliente => ({
    ...cliente,
    venditore_id: venditorePerCliente[cliente.id] || cliente.venditore_id
  }));
}

function nomeVenditoreCliente(cliente = {}, venditori = []) {
  return venditori.find(venditore => venditore.id === cliente.venditore_id)?.nome || 'Non assegnato';
}

function normalizzaClientePerSalvataggio(form) {
  return {
    ...form,
    sconto_tipo: form.sconto_tipo || null,
    data_attivazione: form.data_attivazione || null,
    data_rinnovo: form.data_rinnovo || null,
    prossimo_contatto: form.prossimo_contatto || null,
    brief_cliente: (form.brief_cliente || '').trim() || null,
    prossima_azione: (form.prossima_azione || '').trim() || null,
    esito_motivazione: (form.esito_motivazione || '').trim() || null
  };
}

function normalizzaAnagraficaClientePerSalvataggio(form) {
  return {
    nome: (form.nome || '').trim(),
    referente: (form.referente || '').trim() || null,
    telefono: (form.telefono || '').trim() || null,
    email: (form.email || '').trim() || null,
    piva: (form.piva || '').trim() || null,
    iban: (form.iban || '').trim() || null,
    sito_url: (form.sito_url || '').trim() || null,
    brief_cliente: (form.brief_cliente || '').trim() || null,
    prossima_azione: (form.prossima_azione || '').trim() || null,
    prossimo_contatto: form.prossimo_contatto || null,
    esito_motivazione: (form.esito_motivazione || '').trim() || null
  };
}

function prezzoRicorrenteDaForm(prezzoCatalogo, form) {
  const lordo = Math.max(0, Number(prezzoCatalogo) || 0);
  const valore = Math.max(0, Number(form.sconto_valore) || 0);

  if (form.sconto_tipo === 'prezzo_fisso') {
    return valore;
  }

  if (form.sconto_tipo === 'percentuale') {
    // Un valore oltre 100% è invalido:
    // non deve azzerare il prezzo configurato.
    if (valore > 100) return lordo;

    return lordo * (1 - valore / 100);
  }

  if (form.sconto_tipo === 'fisso') {
    return Math.max(0, lordo - valore);
  }

  return lordo;
}

function totaleContrattoDaForm(canone, extra, form) {
  /*
   * Setup, dominio ed email sono costi reali distinti dal canone:
   * si aggiungono sempre, anche quando il canone e' a prezzo fisso
   * (il prezzo fisso riguarda solo il canone concordato, non questi extra).
   */
  return Number(canone) + Number(extra);
}

function costiGestioneCliente(cliente, rinnovo = false) {
  const costi = [{ descrizione: 'Gestione sito', importo: 30 }];
  /*
   * Dominio ed email acquistati tramite noi sono un costo reale: nel primo
   * anno costano meno che nei rinnovi (il prezzo al cliente e' un'altra cosa,
   * vedi catalogo-prezzi.js).
   */
  if (cliente.cliente_ha_dominio === false) {
    const qtaIt = Number(cliente.dominio_it) || 0;
    if (qtaIt > 0) {
      costi.push({
        descrizione:
          (rinnovo ? 'Dominio .it - rinnovo' : 'Dominio .it - primo anno') +
          (qtaIt > 1 ? ` x${qtaIt}` : ''),
        importo: (rinnovo ? 15 : 10) * qtaIt
      });
    }
    const qtaCom = Number(cliente.dominio_com) || 0;
    if (qtaCom > 0) {
      costi.push({
        descrizione:
          (rinnovo ? 'Dominio .com - rinnovo' : 'Dominio .com - primo anno') +
          (qtaCom > 1 ? ` x${qtaCom}` : ''),
        importo: (rinnovo ? 20 : 15) * qtaCom
      });
    }
    const qtaEmail = Number(cliente.email_5_caselle) || 0;
    if (qtaEmail > 0) {
      costi.push({
        descrizione:
          (rinnovo ? 'Email 5 caselle - rinnovo' : 'Email 5 caselle - primo anno') +
          (qtaEmail > 1 ? ` x${qtaEmail}` : ''),
        importo: (rinnovo ? 10 : 5) * qtaEmail
      });
    }
  }
  return costi;
}

function economicEngineApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.EconomicEngine
  ) {
    return globalThis.EconomicEngine;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./economic-engine.js');
  }

  return null;
}

function validatorsApi() {
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.formattaStato === 'function' &&
    typeof globalThis.classeStato === 'function'
  ) {
    return {
      formattaStato: globalThis.formattaStato,
      classeStato: globalThis.classeStato,
      classeUrgenza: globalThis.classeUrgenza
    };
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./validators.js');
  }

  return {
    formattaStato: stato => stato,
    classeStato: () => 'contattato',
    classeUrgenza: () => ''
  };
}

function appEconomiaMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appEconomiaMixin
  ) {
    return globalThis.appEconomiaMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-economia.js');
  }

  return null;
}

function percentualeTasseEconomia(partecipanti) {
  const engine = economicEngineApi();

  if (engine) {
    return engine.percentualeTasse(partecipanti);
  }

  // Fallback difensivo: normalmente browser e test caricano EconomicEngine.
  const collaboratori = partecipanti.filter(
    p => p.ruolo !== 'referente'
  );

  return collaboratori.length &&
    collaboratori.every(
      p => (p.modalitaFatturazione || 'nessuna') === 'nessuna'
    )
      ? 60
      : 40;
}

function etichettaDurataScontoForm(form) {
  if (form.sconto_durata_anni == null) return 'Per sempre';
  const anni = Number(form.sconto_durata_anni) || 1;
  return anni === 1 ? 'Per il primo anno' : `Per i primi ${anni} anni`;
}

function posizioneAvatarDaUrl(url = '') {
  const match = String(url).match(
  /#(?:pos|crop)=(\d{1,3}(?:\.\d+)?),(\d{1,3}(?:\.\d+)?)(?:,([\d.]+))?$/
);
  return match ? {
    x: Math.min(100, Number(match[1])),
    y: Math.min(100, Number(match[2])),
    zoom: Math.max(1, Math.min(2, Number(match[3]) || 1))
  } : { x: 50, y: 50, zoom: 1 };
}

function avatarUrlConPosizione(url = '', x = 50, y = 50, zoom = 1) {
  const base = String(url).split('#')[0];
  const limita = valore => Math.max(0, Math.min(100, Number(valore) || 0));
  const scala = Math.max(1, Math.min(2, Number(zoom) || 1));
  return base ? `${base}#crop=${limita(x)},${limita(y)},${scala}` : '';
}

function clientiAttribuitiAlProfilo(profiloId, clienti = [], vendite = [], partecipanti = []) {
  const venditeDelProfilo = new Set(
    partecipanti.filter(p => p.profilo_id === profiloId).map(p => p.vendita_id)
  );
  const venditeConPartecipanti = new Set(partecipanti.map(p => p.vendita_id));
  const clientiDelProfilo = new Set(
    vendite.filter(v => venditeDelProfilo.has(v.id)).map(v => v.cliente_id)
  );
  const clientiConPartecipanti = new Set(
    vendite.filter(v => venditeConPartecipanti.has(v.id)).map(v => v.cliente_id)
  );

  return clienti.filter(cliente =>
    clientiDelProfilo.has(cliente.id) ||
    (!clientiConPartecipanti.has(cliente.id) && cliente.venditore_id === profiloId)
  );
}

function ordinaTeamEconomico(venditori = []) {
  const ordine = ['tomas', 'alessandro', 'nicola', 'nicholas cerma', 'selim'];
  return [...venditori].sort((a, b) => {
    const nomeA = String(a.nome || '').trim().toLowerCase();
    const nomeB = String(b.nome || '').trim().toLowerCase();
    const prioritaA = ordine.includes(nomeA) ? ordine.indexOf(nomeA) : ordine.length;
    const prioritaB = ordine.includes(nomeB) ? ordine.indexOf(nomeB) : ordine.length;
    return prioritaA - prioritaB || nomeA.localeCompare(nomeB, 'it');
  });
}

function ordinaClassificaVenditori(venditori = []) {
  return venditori
    .filter(v => v.ruolo !== 'Developer')
    .sort((a, b) =>
      (Number(b.totaleVenduto) || 0) - (Number(a.totaleVenduto) || 0) ||
      (Number(b.totaleGenerato) || 0) - (Number(a.totaleGenerato) || 0) ||
      String(a.nome || '').localeCompare(String(b.nome || ''), 'it')
    );
}

function clientiDelVenditoreRiferimento(profiloId, clienti = [], vendite = []) {
  const clientiConVendita = new Set(vendite.map(v => v.cliente_id));
  const clientiDelVenditore = new Set(
    vendite.filter(v => v.venditore_id === profiloId).map(v => v.cliente_id)
  );

  return clienti.filter(cliente =>
    clientiDelVenditore.has(cliente.id) ||
    (!clientiConVendita.has(cliente.id) && cliente.venditore_id === profiloId)
  );
}

function valoreAnnualeCliente(cliente) {
  const importo = Number(cliente?.importo_abbonamento) || 0;
  return cliente?.periodicita_contratto === 'mensile' ? importo * 12 : importo;
}

// Soldi gia' incassati su una vendita (pagamenti letti insieme alla vendita).
function incassatoVendita(vendita) {
  return (vendita?.pagamenti || [])
    .filter(p => p.stato === 'incassato')
    .reduce((somma, p) => somma + (Number(p.importo) || 0), 0);
}

// Totale pieno della vendita: per i mensili e' gia' il valore annuale, per i
// pagamenti a rate e' l'intero importo e non la singola rata.
function importoPienoVendita(vendita, clientiPerId = {}) {
  return (Number(vendita?.importo_vendita) || 0) ||
    valoreAnnualeCliente(clientiPerId[vendita?.cliente_id]);
}

// Quanto vale una vendita attiva nel fatturato:
// - cliente convertito ('vinto') o completato: totale pieno, anche se il sito
//   non e' ancora pubblicato;
// - cliente perso: solo quanto ha pagato davvero;
// - tutto il resto (contattato, acquisito, brief): zero finche' non viene
//   segnato come convertito, anche se ha gia' versato un acconto.
// Senza lo stato del cliente non si puo' escludere nulla: vale il totale pieno.
function valoreContrattoVendita(vendita, clientiPerId = {}) {
  const stato = clientiPerId[vendita?.cliente_id]?.stato;
  if (stato === 'perso') return incassatoVendita(vendita);
  const inAttesa = ['contattato', 'acquisito', 'brief_mandato'].includes(stato);
  return inAttesa ? 0 : importoPienoVendita(vendita, clientiPerId);
}

// Vendite registrate ma non ancora nel fatturato (i clienti persi non sono in attesa).
function sommaVenditeInAttesa(vendite = [], clientiPerId = {}) {
  return vendite
    .filter(v => v.stato === 'attiva' && clientiPerId[v.cliente_id]?.stato !== 'perso')
    .filter(v => valoreContrattoVendita(v, clientiPerId) === 0)
    .reduce((somma, v) => somma + importoPienoVendita(v, clientiPerId), 0);
}

const MESI_LABEL_TREND = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

function ultimiMesiTrend(n = 12) {
  const oggi = new Date();
  const risultato = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(oggi.getFullYear(), oggi.getMonth() - i, 1);
    risultato.push({
      chiave: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
      label: MESI_LABEL_TREND[d.getMonth()]
    });
  }
  return risultato;
}

// Aggregazione mensile del valore contratto (stessa funzione dei tile
// "Venduto"). Il dedupe e' per mese, non globale come nel tile: un cliente
// con piu' vendite attive in mesi diversi (es. rinnovo) compare nel mese
// giusto in ogni punto - e' la lettura corretta per un trend temporale,
// anche se puo' differire dal totale cumulativo del tile sopra.
function serieMensileValore(vendite = [], clientiPerId = {}, filtroVenditoreId = null) {
  const mesi = ultimiMesiTrend(12);
  const somme = Object.fromEntries(mesi.map(m => [m.chiave, 0]));
  const conteggi = Object.fromEntries(mesi.map(m => [m.chiave, 0]));

  vendite
    .filter(v => v.stato === 'attiva' && v.data_vendita)
    .filter(v => !filtroVenditoreId || v.venditore_id === filtroVenditoreId)
    .forEach(v => {
      const chiaveMese = String(v.data_vendita).slice(0, 7);
      if (!(chiaveMese in somme)) return;
      const valore = valoreContrattoVendita(v, clientiPerId);
      if (valore <= 0) return;
      somme[chiaveMese] += valore;
      conteggi[chiaveMese] += 1;
    });

  return mesi.map(m => ({ ...m, valore: somme[m.chiave], numero: conteggi[m.chiave] }));
}

// Somma quota_effettiva per vendita, solo per i pagamenti incassati
// nell'anno indicato: stesso criterio di anno usato dalla vista "Il tuo
// incassato" (fatturatoAnno), cosi' la card Home mostra lo stesso numero
// invece di un totale di sempre.
function incassatoPerVenditaAnnoCorrente(righeQuotePagamenti = [], anno) {
  const risultato = {};
  righeQuotePagamenti.forEach(r => {
    const venditaId = r.pagamenti?.vendita_id;
    const dataPagamento = r.pagamenti?.data_pagamento;
    if (!venditaId || !dataPagamento) return;
    if (Number(String(dataPagamento).slice(0, 4)) !== anno) return;
    risultato[venditaId] = (risultato[venditaId] || 0) + (Number(r.quota_effettiva) || 0);
  });
  return risultato;
}

// Serie degli ultimi 12 mesi da righe { data: 'YYYY-MM-DD', valore }.
// Serve ai grafici Guadagno e Incassato della Home (stessa forma di serieMensileValore).
function serieMensileDaRighe(righe = []) {
  const mesi = ultimiMesiTrend(12);
  const somme = Object.fromEntries(mesi.map(m => [m.chiave, 0]));
  righe.forEach(riga => {
    const chiave = String(riga?.data || '').slice(0, 7);
    if (chiave in somme) somme[chiave] += Number(riga.valore) || 0;
  });
  return mesi.map(m => ({ ...m, valore: somme[m.chiave], numero: 0 }));
}

// Quota incassata di sempre (tutti gli anni), per "Gia' incassato" e "Ancora da ricevere".
function sommaQuoteIncassate(righeQuotePagamenti = []) {
  return righeQuotePagamenti.reduce((somma, r) => somma + (Number(r?.quota_effettiva) || 0), 0);
}

// Quote gia' incassate dai clienti, divise in "ricevute" (il venditore le ha in
// tasca: ricevuta_il compilata) e "da ricevere dal team" (il cliente ha pagato
// ma la quota non e' ancora arrivata a lui).
function dividiQuoteRicevute(righeQuotePagamenti = []) {
  const totale = { ricevuto: 0, daRicevereTeam: 0 };
  righeQuotePagamenti.forEach(r => {
    const quota = Number(r?.quota_effettiva) || 0;
    if (r?.ricevuta_il) totale.ricevuto += quota;
    else totale.daRicevereTeam += quota;
  });
  return totale;
}

// Percentuali intere che sommano sempre 100 (l'ultima voce assorbe l'arrotondamento).
// Quanto del generato e gia venduto, in % intera tra 0 e 100 (generato 0 = niente da mostrare).
function percentualeVendutoGenerato(venduto = 0, generato = 0) {
  const g = Number(generato) || 0;
  if (g <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((Number(venduto) || 0) / g * 100)));
}

function percentualiIncassoVenditore(ricevuto = 0, daRicevereTeam = 0, daPagareClienti = 0) {
  const parti = [ricevuto, daRicevereTeam, daPagareClienti].map(v => Math.max(0, Number(v) || 0));
  const totale = parti.reduce((somma, v) => somma + v, 0);
  if (totale <= 0) return { ricevuto: 0, team: 0, clienti: 0 };
  const ricevutoPct = Math.round(parti[0] / totale * 100);
  const teamPct = Math.min(100 - ricevutoPct, Math.round(parti[1] / totale * 100));
  return { ricevuto: ricevutoPct, team: teamPct, clienti: 100 - ricevutoPct - teamPct };
}

function sommaValoreContratti(vendite = [], clientiPerId = {}) {
  return vendite
    .filter(v => v.stato === 'attiva')
    .reduce((somma, v) => somma + valoreContrattoVendita(v, clientiPerId), 0);
}

// Totale degli ultimi `mesi` mesi e confronto con i `mesi` precedenti.
// Con 12 mesi non c'e' un periodo precedente in memoria: percento resta null.
function confrontoPeriodoTrend(serie = [], mesi = 6) {
  const somma = punti => punti.reduce((t, p) => t + (Number(p.valore) || 0), 0);
  const corrente = serie.slice(-mesi);
  const precedenti = serie.slice(-2 * mesi, -mesi);
  const totale = somma(corrente);
  const precedente = precedenti.length === mesi ? somma(precedenti) : null;
  return {
    totale,
    precedente,
    percento: precedente ? Math.round((totale - precedente) / precedente * 100) : null
  };
}

// Venduto di un profilo in un periodo: stesso valore per vendita del tile
// "Venduto" della Home (valoreContrattoVendita, solo vendite attive di cui e'
// il venditore effettivo), ma filtrato per data_vendita tra inizio e fine
// (estremi inclusi, formato YYYY-MM-DD).
function vendutoNelPeriodo(vendite = [], clientiPerId = {}, profiloId = '', inizio = '', fine = '') {
  const attive = vendite.filter(v => v.stato === 'attiva');
  return attive
    .filter(v => v.venditore_id === profiloId && v.data_vendita)
    .filter(v => {
      const giorno = String(v.data_vendita).slice(0, 10);
      return giorno >= inizio && giorno <= fine;
    })
    .reduce((somma, v) => somma + valoreContrattoVendita(v, clientiPerId), 0);
}

function calcolaStatisticheVenditore(
  vendite = [],
  pagamenti = [],
  quotePerVendita = {},
  profiloId = '',
  clientiPerId = {},
  incassatoPerVendita = {}
) {
  const venditeAttive = vendite.filter(v => v.stato === 'attiva');

  const totali = venditeAttive.reduce((totali, v) => {
    // Vendita condivisa nel team: ognuno vede solo la propria quota (quota_finale),
    // mai l'importo pieno della vendita degli altri partecipanti.
    const quota = Number(quotePerVendita[v.id]) || 0;
    const importoVendita = valoreContrattoVendita(v, clientiPerId);

    totali.generato += quota;
    // Incassato reale: somma di quota_effettiva dal motore economico
    // (pagamento_partecipanti), non un'approssimazione quota*proporzione -
    // l'approssimazione ignorava tasse/riduzioni/bonus admin applicati sul
    // singolo pagamento.
    totali.incassato += Number(incassatoPerVendita[v.id]) || 0;

    // Valore commerciale: conta ogni vendita gia' nel fatturato (vedi
    // valoreContrattoVendita) quando questo profilo risulta essere il
    // venditore effettivo. Quelle in attesa non abbassano la media.
    if (v.venditore_id === profiloId && importoVendita > 0) {
      totali.venduto += importoVendita;
      totali.numeroVendite += 1;
    }

    return totali;
  }, {
    generato: 0,
    incassato: 0,
    venduto: 0,
    mediaVendita: 0,
    numeroVendite: 0
  });

  totali.mediaVendita = totali.numeroVendite > 0
    ? totali.venduto / totali.numeroVendite
    : 0;

  return totali;
}

// ===== Sezione Fatturato: aggregazione per anno/mese =====
// Righe di input nella forma { data: 'YYYY-MM-DD', valore: number }.
// A differenza di serieMensileValore (finestra fissa ultimi 12 mesi) questi
// helper lavorano su un anno solare specifico e su tutto lo storico, per la
// vista "Fatturato" (mensile + confronto tra anni).
function mesiAnnoFatturato(anno) {
  return MESI_LABEL_TREND.map((label, i) => ({
    chiave: anno + '-' + String(i + 1).padStart(2, '0'),
    label
  }));
}

function serieMensileAnno(righe = [], anno) {
  const mesi = mesiAnnoFatturato(anno);
  const somme = Object.fromEntries(mesi.map(m => [m.chiave, 0]));

  righe.forEach(riga => {
    if (!riga?.data) return;
    const chiave = String(riga.data).slice(0, 7);
    if (!(chiave in somme)) return;
    somme[chiave] += Number(riga.valore) || 0;
  });

  return mesi.map(m => ({ ...m, valore: somme[m.chiave] }));
}

// Vista "I tuoi incassi": l'attivita' parte ad agosto 2026, quindi quell'anno
// mostra solo ago-dic (niente 7 mesi vuoti); gli anni dopo tutti i 12 mesi.
const PRIMO_MESE_INCASSI = { anno: 2026, mese: 8 };

function serieIncassatoAnno(righe = [], anno) {
  const primo = anno === PRIMO_MESE_INCASSI.anno ? PRIMO_MESE_INCASSI.mese : 1;
  return serieMensileAnno(righe, anno).slice(primo - 1);
}

// Mese da selezionare quando si apre la vista o si cambia anno: il mese
// corrente se l'anno e' quello in corso, altrimenti l'ultimo mese con
// incassi (o il primo dell'anno se non ce ne sono).
function meseInizialeIncassato(serie = [], oggi = new Date()) {
  if (!serie.length) return null;
  const chiaveOggi = oggi.getFullYear() + '-' + String(oggi.getMonth() + 1).padStart(2, '0');
  const corrente = serie.find(m => m.chiave === chiaveOggi);
  if (corrente) return corrente.chiave;
  const conIncassi = serie.filter(m => m.valore > 0);
  return (conIncassi.length ? conIncassi[conIncassi.length - 1] : serie[0]).chiave;
}

function totaliPerAnno(righe = []) {
  const totali = {};
  righe.forEach(riga => {
    if (!riga?.data) return;
    const anno = Number(String(riga.data).slice(0, 4));
    if (!Number.isFinite(anno)) return;
    totali[anno] = (totali[anno] || 0) + (Number(riga.valore) || 0);
  });
  return totali;
}

function anniDisponibiliFatturato(gruppiRighe = []) {
  const anni = new Set([new Date().getFullYear()]);
  gruppiRighe.forEach(righe => {
    (righe || []).forEach(riga => {
      if (!riga?.data) return;
      const anno = Number(String(riga.data).slice(0, 4));
      if (Number.isFinite(anno)) anni.add(anno);
    });
  });
  return [...anni].sort((a, b) => b - a);
}

function formVenditaEconomicaVuoto() {
  return {
    clienteRicerca: '',
    clienteId: null,
    servizio: '',
    importoVendita: null,

    configurazioneCommerciale: {
      // Nome breve del contratto (es. "Sito shop - dominio.it"): serve a
      // distinguere piu vendite attive sullo stesso cliente.
      nome_vendita: '',
      formula: 'mensile',
      upgrade: [],
      periodicita_contratto: 'mensile',
      pagine_extra: 0,
      lingue_extra: 0,
      pagine_prodotto: 0,
      pagine_prodotto_lotti: [],

      durata_contratto_anni: 1,
      sconto_tipo: '',
      sconto_valore: 0,
      sconto_durata_anni: null,

      // Sconto sulle sole pagine prodotto (foglio di aggiunta pagine).
      sconto_pagine_tipo: '',
      sconto_pagine_valore: 0,
      sconto_pagine_rinnovi: false,
      sconto_pagine_fino_al: '',
      vendita_base_id: null,

      // Inserita una sola volta durante la vendita e sincronizzata
      // automaticamente con la scheda cliente.
      data_attivazione: '',

      cliente_ha_dominio: true,
      dominio_it: 0,
      dominio_com: 0,
      email_5_caselle: 0,

      pacchetto_sicurezza: false
    },

    costi: [],
    costoDescrizione: '',
    costoImporto: null,

    // Regole economiche attualmente definite.
    percentualeRiduzioneNoFattura: 20,
    applicaBonusVenditore: false,

    modalitaFatturazioneAdmin: 'nessuna',
    importoFatturatoAdmin: 0,
    percentualeFatturataAdmin: 0,

    modalitaPagamentoVendita: 'unico',
    ratePreviste: [],

    statoIncasso: 'incassato',
    importoIncassato: null,
    dataPagamento: '',
    dataScadenza: '',
    metodoPagamento: '',
    notePagamento: '',
    incassatoDa: null,

    // Costi propri della singola rata (es. commissioni di incasso):
    // concetto distinto dai costi della vendita, non vengono applicati
    // automaticamente da una rata all'altra.
    costiRata: [],
    costoRataDescrizione: '',
    costoRataImporto: null,

    partecipanti: [],
    venditoriDisponibili: [],
    nuovoPartecipanteNome: ''
  };
}

// js/app-economia.js e js/app-vendita.js vengono richiesti come moduli Node
// separati (scope proprio): le funzioni top-level di questo file che i loro
// metodi richiamano per nome nudo vanno esposte sull'oggetto globale,
// altrimenti in Node (non nel browser, dove gli script condividono lo stesso
// scope globale) risultano "not defined". Nessun cambio di comportamento:
// nel browser sono gia' globali di per se' (dichiarazioni function a
// livello di script).
if (typeof globalThis !== 'undefined') {
  globalThis.costiGestioneCliente = costiGestioneCliente;
  globalThis.economicEngineApi = economicEngineApi;
  globalThis.percentualeTasseEconomia = percentualeTasseEconomia;
  globalThis.valoreAnnualeCliente = valoreAnnualeCliente;
  globalThis.sommaVenditeInAttesa = sommaVenditeInAttesa;
  globalThis.formVenditaEconomicaVuoto = formVenditaEconomicaVuoto;
  globalThis.prezzoRicorrenteDaForm = prezzoRicorrenteDaForm;
  globalThis.totaleContrattoDaForm = totaleContrattoDaForm;
}

function appVenditaMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appVenditaMixin
  ) {
    return globalThis.appVenditaMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-vendita.js');
  }

  return null;
}

function appClienteMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appClienteMixin
  ) {
    return globalThis.appClienteMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-cliente.js');
  }

  return null;
}

function appAdminMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appAdminMixin
  ) {
    return globalThis.appAdminMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-admin.js');
  }

  return null;
}

function appReteMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appReteMixin
  ) {
    return globalThis.appReteMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-rete.js');
  }

  return null;
}

function appGraficiMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appGraficiMixin
  ) {
    return globalThis.appGraficiMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-grafici.js');
  }

  return {};
}

function appRegistroMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appRegistroMixin
  ) {
    return globalThis.appRegistroMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-registro.js');
  }

  return null;
}

function appGestiMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appGestiMixin
  ) {
    return globalThis.appGestiMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-gesti.js');
  }

  return null;
}

function appClientiMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appClientiMixin
  ) {
    return globalThis.appClientiMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-clienti.js');
  }

  return null;
}

function appFatturatoMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appFatturatoMixin
  ) {
    return globalThis.appFatturatoMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-fatturato.js');
  }

  return null;
}

function appAgendaMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appAgendaMixin
  ) {
    return globalThis.appAgendaMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-agenda.js');
  }

  return null;
}

function appPdfRiepilogoMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appPdfRiepilogoMixin
  ) {
    return globalThis.appPdfRiepilogoMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./pdf-riepilogo.js').mixin;
  }

  return {};
}

function appObiettiviMixinApi() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.appObiettiviMixin
  ) {
    return globalThis.appObiettiviMixin;
  }

  if (
    typeof module === 'object' &&
    module.exports &&
    typeof require === 'function'
  ) {
    return require('./app-obiettivi.js').mixin;
  }

  return {};
}

const GIORNI_RINVIO_INVITO_NOTIFICHE = 14;

function tipoInvitoNotifiche({ verificato, personale, pushStato, iosDaInstallare, rinvio, adesso }) {
  if (!verificato || !personale) return null;
  if (rinvio && rinvio.volte >= 2) return null;
  if (rinvio && adesso - rinvio.quando < GIORNI_RINVIO_INVITO_NOTIFICHE * 24 * 60 * 60 * 1000) return null;
  if (iosDaInstallare) return 'ios';
  return pushStato === 'inattivo' ? 'attiva' : null;
}

function appState() {
  return Object.assign({
    view: '',
    avvioVisibile: true,
    avvioLento: false,
    sessione: null,
    clienteSelezionatoId: null,
    erroreLogin: '',
    messaggioAccesso: '',
    emailInput: '',
    passwordInput: '',
    modalitaAccesso: 'login',
    nuovaPasswordInput: '',
    emailRecupero: '',
    confermaPasswordInput: '',
    recuperoInCorso: false,

    // toast: feedback non bloccante per azioni che oggi salvano senza alcun riscontro visivo
    toasts: [],
    _toastId: 0,

    // feedback dopo vendita / incasso / errore di registrazione (conferma
    // animata o scontrino): la logica sta in js/app-economia.js
    feedback: null,
    _feedbackId: 0,
    _feedbackTimer: null,
    pagamentoEvidenziatoId: null,
    _evidenziaTimer: null,

    // modal di conferma generico: sostituisce window.confirm() nativo per
    // azioni distruttive o con perdita di dati, restando coerente con lo
    // stile dell'app. risolve la Promise quando l'utente sceglie.
    confermaGenerica: {
      aperto: false,
      messaggio: '',
      testoConferma: 'Conferma',
      _risolvi: null
    },

    accountSlot: globalThis.window?.AccountSessions?.getActiveSlot() || 'personale',
    accountSwitcherAperto: false,
    accountSwitchInCorso: false,
    personaleSessioneDisponibile: false,
    adminSessioneDisponibile: false,
    adminEmail: 'info@landingevolution.it',
    adminPasswordInput: '',
    adminLoginInCorso: false,
    adminLoginErrore: '',
    mostraLoginAdmin: false,

    clienti: [],
    erroreClienti: '',
    // Bottone "Riprova": { fn } quando l'errore e' di rete/server, null sui
    // validazione. Avvolto in un oggetto perche' Alpine auto-invoca i
    // riferimenti a funzione bare in x-show/x-text (userebbe il return della
    // funzione come condizione, non la sua esistenza) - un oggetto invece no.
    retryClienti: null,
    caricandoClienti: true,
    isAdmin: false,
    statoContratti: {},
    filtroVenditoreId: '',
    filtroVenditoreNome: '',
    venditoriTeam: [],
    filtroVenditoreTeamId: '',
    filtroTesto: '',
    filtroStato: '',
    cmdkAperta: false,
    cmdkTesto: '',
    cmdkIndiceAttivo: 0,
    filtroSoloRitardo: false,
    ordinamento: 'prossimo_contatto',
    ordinamentoDesc: false,
    paginaClienti: 1,
    clientiPerPagina: 20,
    mostraTuttiClientiHome: false,
    clienteHomeAperto: null,
    viewPrecedenteScheda: 'lista',
    viewPrecedenteRicerca: 'lista',

    // mini CRM
    agendaVista: 'dafare',

    pipelineIndice: 0,
    caricandoStatistiche: true,
    statisticheVenditore: {
      generato: 0,
      incassato: 0,
      venduto: 0,
      mediaVendita: 0,
      numeroVendite: 0
    },

    // grafici: trend vendite mensile (sempre 12 mesi in memoria, la vista
    // mostra uno slice di 6 o 12 - vedi trendRangeVenditore/trendRangeAdmin)
    trendDatiVenditore: [],
    trendRangeVenditore: 6,
    trendMetricaVenditore: 'venduto',
    trendSerieGuadagnoVenditore: [],
    trendSerieIncassatoVenditore: [],
    incassatoTotaleVenditore: 0,
    incassiHomeAperti: false,
    ricevutoTotaleVenditore: 0,
    daRicevereTeamVenditore: 0,
    valoreContrattiVenditore: 0,
    venditeProprieObiettivi: [],
    valoreContrattiLanding: 0,
    dettaglioLavoroAperto: false,
    trendHoverVenditore: null,

    trendDatiAdmin: [], // [{ id, nome, color, punti: [{chiave,label,valore}] }]
    trendRangeAdmin: 12,
    trendHoverAdmin: null, // indice barra selezionata (come trendHoverVenditore)
    trendSerieAdminId: 'totale', // serie mostrata: 'totale' o id venditore

    // Vista Rete vendita (js/app-rete.js): caricata a richiesta da apriRete.
    caricandoRete: false,
    erroreRete: '',
    reteAnno: new Date().getFullYear(),
    vendutoReteHome: null,   // {rete, diretto, mediaVendita, haTeam} o null (nessun team)
    reteNodi: [],            // righe di rete_vendita_albero()
    reteQuoteRete: {},       // id gestore -> { totale, daNomi } (quote di rete 10% ricevute)
    reteStatistiche: {},     // id venditore -> { venduto, generato, incassato, ... }
    reteSelezionati: [],     // venditori spuntati nel foglio
    reteFocusId: null,       // venditore in cui si e entrati (null = tutta la rete)
    reteSchedaId: null,      // venditore di cui e aperta la scheda (null = albero)
    reteSchedaTab: 'clienti', // 'clienti' | 'incassi'
    reteSchedaTeam: false,   // includi il team del venditore
    reteSchedaMese: null,    // mese scelto nelle barre ('2026-10')
    reteSchedaClienti: [],
    reteIncassiRighe: [],    // righe grezze di rete_vendita_incassi
    reteVenditeRighe: [],
    reteClientiPerId: {},
    caricandoScheda: false,
    erroreScheda: '',
    schedaCaricamento: false,
    reteFoglioAperto: false,
    reteFoglioTmp: [],
    reteRicerca: '',

    // Pagina Clienti del venditore (js/app-clienti.js).
    clientiNodi: null,       // righe di rete_vendita_albero(); null = non ancora caricate
    erroreAlberoClienti: '',
    clientiModo: 'own',      // 'own' = I miei diretti, 'rete' = Tutta la rete
    clientiScelti: [],       // venditori spuntati nel foglio (vuoto = tutti)
    clientiTesto: '',
    clientiFiltro: 'tutti',  // pillola scelta: tutti | ritardo | 1..5 (tappa) | mancati
    clientiAltri: {},        // sezioni in cui e stato premuto "Mostra altri"
    clientiFoglio: '',       // '' | 'venditori' | 'dafare'
    clientiFoglioTmp: [],
    clientiRicerca: '',

    // Vista Fatturato: caricata a richiesta (apriFatturato), mai in cache -
    // così resta sempre coerente con l'ultimo incasso/vendita registrati.
    caricandoFatturato: false,
    erroreFatturato: '',
    fatturatoAnno: new Date().getFullYear(),
    fatturatoAnniDisponibili: [new Date().getFullYear()],
    fatturatoVenditeRighe: [],   // admin: [{ data, valore }] - venduto azienda
    fatturatoIncassiRighe: [],   // admin: [{ data, valore }] - incassato azienda
    fatturatoBreakdownRighe: [], // admin: [{ profiloId, nome, data, valore }] - guadagni per persona
    fatturatoGuadagniRighe: [],  // utente corrente: [{ data, valore, clienteNome, pagamentoId }]
    fatturatoMeseSelezionato: null, // chiave 'YYYY-MM' per l'elenco dettagliato sotto il grafico
    fatturatoHover: null,
    incassatoHoverMensile: null, // indice barra evidenziata nel grafico "Il tuo incassato"
    portafoglioModo: 'incassi',
    portafoglioPeriodo: '1M',
    portafoglioVendite: [],
    portafoglioHover: null,

    ricercaGlobale: '',
    indiceNoteRicerca: [],
    erroreRicerca: '',

    assistenteDomanda: '',
    assistenteMessaggi: [{
      ruolo: 'bot',
      testo: 'Ciao! Chiedimi come usare l’app. Ti risponderò solo con indicazioni già verificate.'
    }],

    nuovoClienteForm: formModuloVuoto(),
    ritornoDopoNuovoCliente: null,
    clienteCreatoId: null,
    clienteCreatoPromptAperto: false,
    clienteFormSnapshot: null,

    // CRM economico / vendite
    venditaEconomicaForm: formVenditaEconomicaVuoto(),
    modalitaEconomia: 'vendita',
    // Registra vendita a passi: 1 Cliente, 2 Vendita, 3 Costi, 4 Ripartizione,
    // 5 Pagamento, 6 Riepilogo. Vale solo con modalitaEconomia === 'vendita'.
    passoVendita: 1,
    sezioneVendita: 'pacchetto',
    dettaglioVenditaAperto: false,
    swipePassoX: null,
    swipePassoY: null,
    venditaEconomicaAttiva: null,
    economiaFormSnapshot: null,

    // Incasso: un cliente può avere più vendite attive.
    venditeClienteIncasso: [],
    venditaIncassoSelezionataId: null,
    caricandoVenditeIncasso: false,

    costiVenditaRiferimento: [],
    pagamentoPrevistoId: null,
    pagamentoInModificaId: null,
    eliminandoPagamentoId: null,
    annullandoVendita: false,
    // Id della vendita che si sta modificando (null = nuova vendita).
    venditaInSostituzioneId: null,
    venditaGiaAttivaClienteId: null,
    clienteEconomiaSelezionato: null,
    anagraficaEconomiaAperta: false,
    menuAzioneAperto: false,

    // Azioni rapide cliente
    clienteAzioniRapideId: null,
    clienteAzioniPosizione: { top: 0, left: 0 },
    eliminazioneDaAzioniRapide: false,
    clienteAzioniStatoAperto: false,
    clienteAzioniContattoAperto: false,
    clienteAzioniNotaAperta: false,
    clienteProssimoContattoData: '',
    clienteNotaRapidaTesto: '',
    completandoEventoAgendaId: null,
    salvandoProssimoContattoRapido: false,
    salvandoNotaRapida: false,
    messaggioAzioneCliente: '',
    erroreAzioneCliente: '',
    retryAzioneCliente: null,
    salvandoVenditaEconomica: false,
    erroreEconomia: '',
    successoEconomia: '',

    selezionePrezzo: { modalita: 'catalogo', formula: 'mensile', upgrade: [] },
    erroriNuovoCliente: {},
    retryNuovoCliente: null,
    clienteInModificaId: null,
    salvandoCliente: false,

    confermaEliminazione: false,
    eliminandoCliente: false,

    cestino: [],
    erroreCestino: '',
    filtroTestoCestino: '',
    ripristinandoClienteId: null,

    note: [],
    nuovaNotaTesto: '',
    aggiungendoNota: false,
    erroreScheda: '',
    cambiandoStato: false,
    cambiandoStatoProduzione: false,

    attivitaCliente: [],
    caricandoAttivitaCliente: false,

    // pagamenti cliente
    venditaClienteAttiva: null,
    // Tutte le vendite attive del cliente aperto in scheda (blocchi Contratto).
    venditeClienteElenco: [],
    venditePagineCliente: [],
    foglioPagine: {
      aperto: false,
      quantita: 5,
      esistenti: 0,
      altraData: false,
      data: '',
      fattura: false,
      venditaBaseId: null,
      salvando: false
    },
    pagamentiCliente: [],
    trasferimentiDaConfermare: [],
    quoteReteDaConfermare: [],
    confermandoQuotaReteId: null,
    annullandoConfermaQuotaReteId: null,
    quoteDaTrasferire: [],
    quoteConfermateRecenti: [],
    consegneInviate: [],
    consegneInArrivo: [],
    consegneChiuse: [],
    registroMovimenti: [],
    registroCaricando: false,
    registroErrore: '',
    registroTesto: '',
    registroFiltro: 'tutte',   // tutte | ricevute | daRicevere | date | daDare
    registroLimite: 40,
    registroAperta: null,
    foglioConsegna: { aperto: false, destinatarioId: null, tipo: 'F', selezionate: [] },
    consegnaInCorsoId: null,
    quoteAdmin: [],
    mappaNomiVenditori: {},
    dettaglioQuoteGruppo: { aperto: false, controparteNome: '', righe: [] },
    dettaglioTrasferimentoGruppo: { aperto: false, aChiNome: '', righe: [] },
    confermandoTrasferimentoId: null,
    selezioneQuote: { attiva: false, chiavi: [] },
    quoteScheda: null,
    quoteAperta: null,
    quotePiega: { attesa: false, fatte: false },
    annullandoConfermaQuotaId: null,
    caricandoPagamentiCliente: false,
    errorePagamentiCliente: '',
    scadenzePagamentoPerCliente: {},
    mesiCopertiPerVenditaVenditore: {},
    mesiCopertiPerVenditaAdmin: {},
    incassiLiberiPerVenditaVenditore: {},
    incassiLiberiPerVenditaAdmin: {},
    mesiPrevistiPerVenditaVenditore: {},
    mesiPrevistiPerVenditaAdmin: {},
    venditaIdPerClienteAdmin: {},
    coperturaPagamentiAffidabile: false,
    riepilogoPagamentiPerCliente: {},
    pacchettoVenditaPerCliente: {},
    // Tutte le vendite attive di ogni cliente (piu contratti sullo stesso cliente).
    venditeAttivePerCliente: {},

    // PROBLEMA 3: consultazione read-only della configurazione economica
    // consolidata della vendita, dalla scheda cliente.
    dettagliEconomiciPartecipanti: [],
    dettagliEconomiciCosti: [],
    caricandoDettagliEconomici: false,
    erroreDettagliEconomici: '',

    schedaAperture: { stato: true, crm: true, pacchetto: false, contatti: false, attivita: true, note: false, economia: false },
    schedaFoglio: '',        // dettaglio aperto dalla scheda: tappa | soldi | contratto | persone | storia | pdf
    pdfRiepilogo: null,
    schedaMenu: false,       // menu ••• in alto nella scheda cliente

    aggiornamentoDisponibile: false,
    aggiornamentoStato: 'controllo', // controllo | aggiornato | disponibile | errore

    temaPreferenza: (() => {
      try { return globalThis.localStorage?.getItem('le-theme') || 'system'; }
      catch { return 'system'; }
    })(),
    vibrazioneAttiva: (() => {
      try { return globalThis.localStorage?.getItem('le-vibrazione') !== 'off'; }
      catch { return true; }
    })(),

    toggleVibrazione() {
      this.vibrazioneAttiva = !this.vibrazioneAttiva;
      try { globalThis.localStorage?.setItem('le-vibrazione', this.vibrazioneAttiva ? 'on' : 'off'); }
      catch { /* La preferenza resta valida per questa sessione. */ }
    },

    accedendo: false,

    // notifiche push (Web Push standard)
    pushStato: 'inattivo', // 'non-supportato' | 'bloccato' | 'attivo' | 'inattivo'
    pushInCorso: false,
    pushErrore: '',
    pushVerificato: false,
    invitoRinvio: null,
    invitoPassiAperti: false,
    invitoRiuscito: false,

    // dashboard admin
    venditori: [],
    adminClienti: [],
    adminVenditoriPerId: {},
    adminClientiPerVenditore: {},
    adminStats: {
      volumeVendite: 0,
      incassatoEffettivo: 0,
      residuoIncasso: 0,
      venditeAttive: 0,
      clienti: 0,
      pubblicati: 0,
      pubblicatiMese: 0,
      inLavorazione: 0
    },
    erroreAdmin: '',
    filtroTestoAdmin: '',

    // gestione utenti (creazione nuovo profilo venditore da admin)
    tuttiProfiliAdmin: [],
    nuovoProfiloAperto: false,
    nuovoProfiloForm: { nome: '', email: '', responsabileId: '' },
    reteInvitiPendenti: [],  // id dei venditori mai entrati (rete_vendita_inviti_pendenti)
    reinvioInCorso: '',      // id del venditore a cui sta partendo il reinvio
    nuovoProfiloCaricando: false,
    nuovoProfiloErrore: '',
    nuovoProfiloSuccesso: '',

    profilo: { nome: '', username: '', avatar_url: '', codice_referente: '', ruolo: '', ruolo_economico: null },
    profiloPersonale: { nome: '', username: '', avatar_url: '', codice_referente: '', ruolo: '', email: '' },
    profiloForm: { username: '' },
    avatarPosizione: { x: 50, y: 50, zoom: 1 },
    avatarTrascinamento: null,
    modificaInquadraturaAperta: false,
    modificaProfiloAperta: false,
    profiloErrore: '',
    versioneApp: '',
    profiloSalvando: false,
    avatarCaricando: false,
    avatarErrore: false,
    avatarPersonaleErrore: false,
    pressioneProfiloTimer: null,
    pressioneProfiloLunga: false,

    // navigazione mobile
    swipeStartX: null,
    swipeStartY: null,
    swipeLastX: null,
    swipeStartedAt: 0,
    swipeTracking: false,
    swipeDirection: null,
    swipeElement: null,

    historyPronta: false,
    historyRipristino: false,
    historyUltimaChiave: '',
    historyUltimaVista: '',
    sostituisciEconomiaDopoIncasso: false,
    posizioniScroll: {},
    // Chiavi delle schermate attraversate: servono a capire se si sta tornando
    // indietro (si riprende la posizione di scorrimento) o aprendo qualcosa di
    // nuovo (si parte dall'alto). navTabScadenza: tocco sulla barra in basso.
    pilaNavigazione: [],
    navTabScadenza: 0,

    statoHistoryCorrente() {
      return {
        le: true,
        view: this.view,
        clienteId: this.clienteSelezionatoId || null,
        modalitaEconomia: this.modalitaEconomia || null,
        agendaVista: this.agendaVista || null,
        pipelineIndice: Number(this.pipelineIndice) || 0,
        reteFocusId: this.view === 'rete' ? (this.reteFocusId || null) : null,
        reteSchedaId: this.view === 'rete' ? (this.reteSchedaId || null) : null
      };
    },

    chiaveHistory(stato = this.statoHistoryCorrente()) {
      return JSON.stringify(stato);
    },

    sincronizzaHistoryNavigazione() {
      if (
        !this.historyPronta ||
        this.historyRipristino ||
        this.view === 'login'
      ) return;

      const stato = this.statoHistoryCorrente();
      const chiave = this.chiaveHistory(stato);

      if (chiave === this.historyUltimaChiave) return;

      // La posizione la tiene aggiornata l'ascoltatore di scroll: a questo punto
      // il contenitore potrebbe essere gia stato accorciato dalla nuova vista.
      const appEl = document.getElementById('app');
      if (appEl && this.posizioniScroll[this.historyUltimaChiave] === undefined) {
        this.posizioniScroll[this.historyUltimaChiave] = appEl.scrollTop;
      }

      const sostituisci = this.sostituisciEconomiaDopoIncasso &&
        this.historyUltimaVista === 'economia' && stato.view === 'scheda';
      this.sostituisciEconomiaDopoIncasso = false;
      if (sostituisci) {
        history.replaceState(stato, '', location.href);
        this.pilaNavigazione[this.pilaNavigazione.length - 1] = chiave;
      } else {
        history.pushState(stato, '', location.href);
      }
      this.historyUltimaChiave = chiave;

      const vistaCambiata = stato.view !== this.historyUltimaVista;
      this.historyUltimaVista = stato.view;
      // In Rete vendita ogni ingresso in un venditore e un passo a se: indietro
      // torna al livello prima, non alla Home.
      if (vistaCambiata || stato.view === 'rete') this.gestisciScrollCambioVista(chiave);
    },

    // Torno indietro (la schermata e gia nella pila) = riprendo dove ero.
    // Apro una schermata nuova o tocco la barra in basso = parto dall'alto.
    // Vale per ogni vista dell'app, non solo per il gesto indietro del browser.
    gestisciScrollCambioVista(chiave) {
      const daBarra = Date.now() < this.navTabScadenza;
      this.navTabScadenza = 0;
      const indice = this.pilaNavigazione.lastIndexOf(chiave);

      if (daBarra || indice === -1) {
        this.pilaNavigazione = (daBarra ? [chiave] : this.pilaNavigazione.concat(chiave)).slice(-50);
        this.posizioniScroll[chiave] = 0;
        this.scrollApp(0);
        return;
      }

      this.pilaNavigazione = this.pilaNavigazione.slice(0, indice + 1);
      this.scrollApp(this.posizioniScroll[chiave] || 0);
    },

    // Scorre #app alla posizione data. Se la pagina non e ancora alta abbastanza
    // (dati in caricamento) riprova per qualche frame invece di fermarsi a meta.
    scrollApp(top) {
      const appEl = document.getElementById('app');
      if (!appEl) return;

      if (!top) {
        appEl.scrollTop = 0;
        requestAnimationFrame(() => { appEl.scrollTop = 0; });
        return;
      }

      let tentativi = 0;
      const prova = () => {
        const massimo = appEl.scrollHeight - appEl.clientHeight;
        if (massimo >= top || tentativi++ >= 40) {
          appEl.scrollTo({ top, behavior: 'auto' });
          return;
        }
        requestAnimationFrame(prova);
      };
      requestAnimationFrame(prova);
    },

    bloccaScrollApp(bloccato) {
      const appEl = document.getElementById('app');
      if (appEl) appEl.style.overflowY = bloccato ? 'hidden' : '';
      document.body.style.overflow = bloccato ? 'hidden' : '';
    },

    inizializzaHistoryNavigazione() {
      if (this.historyPronta || this.view === 'login') return;

      const iniziale = this.statoHistoryCorrente();

      history.replaceState(iniziale, '', location.href);
      this.historyUltimaChiave = this.chiaveHistory(iniziale);
      this.historyUltimaVista = iniziale.view;
      this.pilaNavigazione = [this.historyUltimaChiave];
      this.historyPronta = true;

      const appEl = document.getElementById('app');
      if (appEl) {
        let scrollTick = false;
        appEl.addEventListener('scroll', () => {
          if (scrollTick) return;
          scrollTick = true;
          requestAnimationFrame(() => {
            this.posizioniScroll[this.historyUltimaChiave] = appEl.scrollTop;
            scrollTick = false;
          });
        }, { passive: true });
      }

      window.addEventListener('popstate', async event => {
        const stato = event.state;
        if (!stato?.le) return;

        // Schermata di partenza (nessuna precedente nella pila, ad esempio dopo un tocco
        // sulla barra): il gesto indietro del browser non deve risalire la cronologia.
        if (this.pilaNavigazione.length < 2 && !this.historyRipristino) {
          history.pushState(this.statoHistoryCorrente(), '', location.href);
          return;
        }

        if (!(await this.confermaUscitaFormCliente())) {
          const corrente = this.statoHistoryCorrente();

          history.pushState(
            corrente,
            '',
            location.href
          );

          this.historyUltimaChiave =
            this.chiaveHistory(corrente);

          return;
        }

        this.historyRipristino = true;

        try {
          await this.applicaStatoNavigazione(stato);

          this.historyUltimaChiave = this.chiaveHistory(stato);
          this.historyUltimaVista = stato.view;

          const posizioneNellaPila = this.pilaNavigazione.lastIndexOf(this.historyUltimaChiave);
          this.pilaNavigazione = posizioneNellaPila === -1
            ? [this.historyUltimaChiave]
            : this.pilaNavigazione.slice(0, posizioneNellaPila + 1);

          this.scrollApp(this.posizioniScroll[this.historyUltimaChiave] || 0);

        } finally {
          requestAnimationFrame(() => {
            this.historyRipristino = false;
          });
        }
      });
    },

    // Porta l'app alla schermata descritta da uno stato di navigazione: usato
    // dal gesto/tasto indietro del browser e dal "Torna a..." dentro l'app.
    async applicaStatoNavigazione(stato) {
      if (stato.view === 'scheda' && stato.clienteId) {
        await this.apriScheda(stato.clienteId);
        return;
      }

      if (stato.view === 'economia') {
        await this.apriEconomia(stato.modalitaEconomia || 'vendita');
        return;
      }

      if (['lista', 'admin'].includes(stato.view)) {
        await this.vaiHome();
        return;
      }

      this.view = stato.view || (this.isAdmin ? 'admin' : 'lista');

      if (stato.view === 'agenda') {
        this.agendaVista = stato.agendaVista === 'programma' ? 'programma' : 'dafare';
      }

      if (stato.view === 'registro') {
        this.caricaRegistroQuote(); // in sottofondo: intanto si vede l'elenco gia' caricato
      }

      if (stato.view === 'pipeline') {
        this.pipelineIndice =
          Number(stato.pipelineIndice) || 0;
      }

      if (stato.view === 'rete') {
        this.reteFocusId = stato.reteFocusId || null;
        if (!this.reteNodi.length) await this.caricaRete();
        // Tornando su una scheda dalla history si ricaricano anche i suoi clienti.
        if ((stato.reteSchedaId || null) !== this.reteSchedaId) {
          if (stato.reteSchedaId) await this.apriSchedaVenditore(stato.reteSchedaId);
          else this.chiudiSchedaVenditore();
        }
      }
    },

    // La schermata da cui si e arrivati: la penultima della pila. Dopo un tocco
    // sulla barra in basso la pila riparte da una sola voce, quindi non c'e e
    // "indietro" porta alla Home.
    statoPrecedenteNavigazione() {
      const pila = this.pilaNavigazione || [];
      if (pila.length < 2) return null;

      try {
        const stato = JSON.parse(pila[pila.length - 2]);
        return stato?.le && !['nuovo', 'login'].includes(stato.view) ? stato : null;
      } catch (errore) {
        return null;
      }
    },

    etichettaIndietro() {
      const prec = this.statoPrecedenteNavigazione();
      if (!prec) return this.isAdmin ? 'Torna alla dashboard' : 'Torna alla home';

      if (prec.view === 'rete') {
        const nodo = prec.reteFocusId && this.reteAlbero().perId[prec.reteFocusId];
        return nodo ? `Torna a ${nodo.nome}` : 'Torna a Rete vendita';
      }

      return {
        lista: 'Torna alla home',
        admin: 'Torna alla dashboard',
        clienti: 'Torna ai clienti',
        scheda: 'Torna al cliente',
        agenda: 'Torna all’agenda',
        pipeline: 'Torna alla pipeline',
        ricerca: 'Torna alla ricerca',
        assistente: 'Torna all’assistente',
        profilo: 'Torna al profilo',
        cestino: 'Torna al cestino',
        fatturato: 'Torna al fatturato',
        incassato: 'Torna all’incassato',
        quote: 'Torna alle quote',
        registro: 'Torna al registro',
        obiettivi: 'Torna agli obiettivi',
        economia: prec.modalitaEconomia === 'incasso' ? 'Torna all’incasso' : 'Torna alla vendita'
      }[prec.view] || (this.isAdmin ? 'Torna alla dashboard' : 'Torna alla home');
    },

    async tornaIndietro() {
      const prec = this.statoPrecedenteNavigazione();

      if (!prec) {
        return this.isAdmin ? this.tornaAllaDashboard() : this.vaiHome();
      }

      if (!(await this.confermaUscitaFormCliente())) return;

      // Consuma davvero il passo corrente della history: applicare direttamente
      // la vista precedente ne creerebbe una copia e farebbe rimbalzare indietro.
      if (this.historyPronta && history.state?.le) {
        history.back();
        return;
      }

      // Fallback per ambienti senza History API (test o browser molto vecchi).
      if (['lista', 'admin'].includes(prec.view)) return this.vaiHome();
      await this.applicaStatoNavigazione(prec);
    },

    mostraToast(tipo, titolo, testo = '') {
      const id = ++this._toastId;
      this.toasts.push({ id, tipo, titolo, testo, uscita: false });
      window.setTimeout(() => this.chiudiToast(id), 3200);
    },

    chiudiToast(id) {
      const toast = this.toasts.find(t => t.id === id);
      if (!toast || toast.uscita) return;
      toast.uscita = true;
      window.setTimeout(() => {
        this.toasts = this.toasts.filter(t => t.id !== id);
      }, 200);
    },

    chiediConferma(messaggio, testoConferma = 'Conferma') {
      return new Promise(risolvi => {
        this.confermaGenerica = {
          aperto: true,
          messaggio,
          testoConferma,
          _risolvi: risolvi
        };
      });
    },

    rispondiConferma(esito) {
      const risolvi = this.confermaGenerica._risolvi;
      this.confermaGenerica = {
        aperto: false,
        messaggio: '',
        testoConferma: 'Conferma',
        _risolvi: null
      };
      if (risolvi) risolvi(esito);
    },

    async init() {
      if (window.__leAppInitDone) return;
      window.__leAppInitDone = true;

      this.applicaTema(this.temaPreferenza);
      this.avviaCapsulaNav();

      this.$watch('view', () => { this.clienteHomeAperto = null; });

      if (window.caches && caches.keys) {
        caches.keys().then((chiavi) => {
          const shell = chiavi.filter((k) => k.startsWith('venditori-le-shell-v')).sort((a, b) => parseInt(a.split('-v').pop(), 10) - parseInt(b.split('-v').pop(), 10)).pop();
          this.versioneApp = shell ? shell.split('-').pop() : '';
        }).catch(() => {});
      }

      this._temaMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this._temaMediaHandler = () => {
        if (this.temaPreferenza === 'system') {
          this.applicaTema('system');
        }
      };
      this._temaMediaQuery.addEventListener?.('change', this._temaMediaHandler);

      window.setTimeout(() => { this.avvioVisibile = false; }, 700);
      window.setTimeout(() => { if (!this.view) this.avvioLento = true; }, 12000);

      window.addEventListener('le:aggiornamento-pronto', () => {
        this.aggiornamentoDisponibile = true;
        this.aggiornamentoStato = 'disponibile';
      });

      window.addEventListener('le:aggiornamento-nessuno', () => {
        if (!this.aggiornamentoDisponibile) {
          this.aggiornamentoStato = 'aggiornato';
        }
      });

      window.addEventListener('le:aggiornamento-errore', () => {
        if (!this.aggiornamentoDisponibile) {
          this.aggiornamentoStato = 'errore';
        }
      });

      this.avviaGesti();

      // Riaperta dal background l'app teneva i dati di prima: gli incassi
      // registrati nel frattempo da un altro restavano "da registrare".
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.aggiornaAlRientro();
      });

      window.addEventListener('beforeunload', event => {
        if (
          !this.clienteFormModificato() &&
          !this.economiaFormModificato()
        ) return;

        event.preventDefault();
        event.returnValue = '';
      });

      window.addEventListener('keydown', event => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          if (!this.cmdkDesktop()) return;
          event.preventDefault();
          this.cmdkAperta ? this.chiudiCmdk() : this.apriCmdk();
          return;
        }

        if (!this.cmdkAperta) return;

        if (event.key === 'Escape') {
          this.chiudiCmdk();
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          this.muoviCmdk(1);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          this.muoviCmdk(-1);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          this.confermaCmdk();
        }
      });

      window.AccountSessions.getClient('personale').auth.onAuthStateChange((event, session) => {
        if (event !== 'PASSWORD_RECOVERY') return;
        this.emailRecupero = emailDaSessione(session);
        this.modalitaAccesso = 'nuova-password';
        this.view = 'login';
        this.sessione = null;
        this.erroreLogin = '';
        this.messaggioAccesso = '';
      });

      // Link email già usato o scaduto (es. aperto dall'anteprima di WhatsApp):
      // lo dico sul login invece di mostrarlo vuoto, e ripulisco l'indirizzo.
      const erroreLink = window.AccountSessions.erroreLink?.() || erroreDaUrl(window.location);
      if (erroreLink) {
        console.error('[auth] link email non valido:', erroreLink);
        this.erroreLogin = erroreLink;
        history.replaceState(null, '', window.location.pathname);
      }

      if (
        window.AccountSessions.isPasswordRecovery?.() ||
        urlRecuperoPassword(window.location)
      ) {
        this.modalitaAccesso = 'nuova-password';
        this.view = 'login';
        // L'evento PASSWORD_RECOVERY può partire prima che l'app lo ascolti:
        // leggo l'email direttamente dalla sessione creata dal link.
        window.AccountSessions.getClient('personale').auth.getSession()
          .then(({ data }) => {
            if (!this.emailRecupero) this.emailRecupero = emailDaSessione(data.session);
          })
          .catch(err => console.error('Lettura sessione di recupero non riuscita:', err));
        return;
      }

      this.sessione = await getSessioneCorrente();

      if (sessioneRecuperoPassword(this.sessione)) {
        this.emailRecupero = emailDaSessione(this.sessione);
        this.modalitaAccesso = 'nuova-password';
        this.view = 'login';
        this.sessione = null;
        return;
      }

      this.accountSlot = window.AccountSessions.getActiveSlot();
      await this.aggiornaStatoAccountSwitcher();

      if (this.sessione) {
        await this.dopoLogin();
        this.inizializzaHistoryNavigazione();
      } else {
        this.view = 'login';
      }
    },

    aggiornaApp() {
      this.aggiornamentoDisponibile = false;
      this.aggiornamentoStato = 'controllo';

      try {
        window.leAggiornaApp();
      } catch (err) {
        this.aggiornamentoStato = 'errore';
        console.error('Aggiornamento app non riuscito:', err);
      }
    },

    temaRisolto(preferenza = this.temaPreferenza) {
      if (preferenza === 'dark') return 'dark';
      if (preferenza === 'light') return 'light';

      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    },

    applicaTema(preferenza = this.temaPreferenza) {
      const valore = ['system', 'light', 'dark'].includes(preferenza)
        ? preferenza
        : 'system';

      this.temaPreferenza = valore;
      globalThis.localStorage?.setItem?.('le-theme', valore);

      const tema = this.temaRisolto(valore);

      document.documentElement.dataset.theme = tema;
      document.documentElement.dataset.themePreference = valore;
      document.documentElement.style.colorScheme = tema;

      const meta = document.getElementById('app-theme-color');
      if (meta) {
        meta.setAttribute(
          'content',
          tema === 'dark' ? '#111310' : '#F4F1EA'
        );
      }
    },

    impostaTema(preferenza) {
      this.applicaTema(preferenza);
    },

    async controllaAggiornamenti() {
      if (this.aggiornamentoDisponibile) {
        this.aggiornaApp();
        return;
      }

      this.aggiornamentoStato = 'controllo';

      try {
        await window.leControllaAggiornamenti();
      } catch {
        this.aggiornamentoStato = 'errore';
      }
    },

    etichettaAggiornamento() {
      if (this.aggiornamentoDisponibile || this.aggiornamentoStato === 'disponibile') {
        return 'Aggiornamento disponibile';
      }

      if (this.aggiornamentoStato === 'controllo') return 'Controllo...';
      if (this.aggiornamentoStato === 'errore') return 'Riprova';

      return 'App aggiornata';
    },

    mostraRecuperoPassword() {
      this.modalitaAccesso = 'recupero';
      this.erroreLogin = '';
      this.messaggioAccesso = '';
    },

    async tornaAlLogin() {
      if (this.modalitaAccesso === 'nuova-password') {
        history.replaceState(null, '', window.location.pathname);
        try {
          await window.AccountSessions.getClient('personale').auth.signOut({ scope: 'local' });
        } catch (err) {
          console.error('[auth] chiusura recupero password non riuscita', err);
        }
      }
      this.modalitaAccesso = 'login';
      this.erroreLogin = '';
    },

    async richiediRecuperoPassword() {
      if (this.recuperoInCorso) return;
      this.recuperoInCorso = true;
      this.erroreLogin = '';
      this.messaggioAccesso = '';

      try {
        await inviaRecuperoPassword(this.emailInput);
        this.messaggioAccesso = 'Se l’indirizzo è registrato, riceverai un link per scegliere una nuova password.';
      } catch (err) {
        console.error('[auth] invio recupero password non riuscito', err);
        this.erroreLogin = messaggioErroreAuth(err);
      } finally {
        this.recuperoInCorso = false;
      }
    },

    async salvaNuovaPassword() {
      this.erroreLogin = '';

      if (this.nuovaPasswordInput.length < 8) {
        this.erroreLogin = 'La password deve avere almeno 8 caratteri.';
        return;
      }
      if (this.nuovaPasswordInput !== this.confermaPasswordInput) {
        this.erroreLogin = 'Le password non coincidono.';
        return;
      }

      this.recuperoInCorso = true;
      try {
        await aggiornaPassword(this.nuovaPasswordInput);
        history.replaceState(null, '', window.location.pathname);
        this.nuovaPasswordInput = '';
        this.confermaPasswordInput = '';
        // Precompila l'email nel login, così si entra subito con la nuova password
        if (this.emailRecupero) this.emailInput = this.emailRecupero;
        this.modalitaAccesso = 'login';
        this.messaggioAccesso = 'Password aggiornata. Ora puoi accedere.';
      } catch (err) {
        console.error('[auth] salvataggio nuova password non riuscito', err);
        this.erroreLogin = messaggioErroreAuth(err);
      } finally {
        this.recuperoInCorso = false;
      }
    },

    async fareLogin() {
      if (this.accedendo) return;
      this.accedendo = true;
      this.erroreLogin = '';
      this.messaggioAccesso = '';
      try {
        this.sessione = await login(this.emailInput, this.passwordInput);
        await this.dopoLogin();
      } catch (err) {
        this.erroreLogin = err.message;
      } finally {
        this.accedendo = false;
      }
    },

    async dopoLogin() {
      this.accountSlot = window.AccountSessions.getActiveSlot();

      const { data: profilo } = await window.supabaseClient
        .from('profili').select('nome,ruolo,ruolo_economico,username,avatar_url,codice_referente').eq('id', this.sessione.user.id).single();
      this.profilo = {
        nome: profilo?.nome || '',
        ruolo: profilo?.ruolo || 'venditore',
        ruolo_economico: profilo?.ruolo_economico || null,
        username: profilo?.username || '',
        avatar_url: profilo?.avatar_url || '',
        codice_referente: profilo?.codice_referente || ''
      };
      if (this.accountSlot === 'personale') {
        this.profiloPersonale = { ...this.profilo, email: this.sessione.user.email || '' };
      }
      this.profiloForm.username = this.profilo.username;
      this.avatarPosizione = posizioneAvatarDaUrl(this.profilo.avatar_url);
      this.avatarErrore = false;
      this.isAdmin = profilo?.ruolo === 'admin';
      this.filtroTesto = '';
      this.filtroStato = '';
      this.filtroSoloRitardo = false;

      if (this.isAdmin) {
        await this.caricaDashboardAdmin();
        await this.caricaClienti();
        this.caricaObiettiviAdmin();
        this.view = 'admin';
      } else {
        await this.caricaVenditoriTeam();
        await this.caricaClienti();
        await this.caricaStatisticheVenditore();
        this.view = 'lista';
      }
      await this.caricaQuoteAperte();

      // se il browser ha gia' una subscription da un login precedente sullo
      // stesso device, aggiornaStatoPush() la ritrova subito (getSubscription)
      // senza richiedere di nuovo il permesso.
      await this.aggiornaStatoAccountSwitcher();
      await this.aggiornaStatoPush();
    },

    async aggiornaStatoPush() {
      this.pushStato = await window.WebPush.statoAttuale();
      this.invitoRinvio = this.leggiRinvioInvito();
      this.pushVerificato = true;
    },

    chiaveRinvioInvito() {
      return 'invito-notifiche:' + this.sessione.user.id;
    },

    leggiRinvioInvito() {
      return JSON.parse(window.localStorage.getItem(this.chiaveRinvioInvito()) || 'null');
    },

    tipoInvito() {
      if (this.invitoRiuscito) return 'ok';
      if (!this.pushVerificato) return null;
      return tipoInvitoNotifiche({
        verificato: this.pushVerificato,
        personale: !window.AccountSessions || window.AccountSessions.getActiveSlot() === 'personale',
        pushStato: this.pushStato,
        iosDaInstallare: window.WebPush.isIOS() && !window.WebPush.isStandalone(),
        rinvio: this.invitoRinvio,
        adesso: Date.now()
      });
    },

    rimandaInvito() {
      const volte = (this.invitoRinvio?.volte || 0) + 1;
      this.invitoRinvio = { volte, quando: Date.now() };
      this.pushErrore = '';
      window.localStorage.setItem(this.chiaveRinvioInvito(), JSON.stringify(this.invitoRinvio));
    },

    async attivaDaInvito() {
      await this.attivaPush();
      if (this.pushStato !== 'attivo') return;
      this.invitoRiuscito = true;
      setTimeout(() => { this.invitoRiuscito = false; }, 2500);
    },

    async attivaPush() {
      if (this.pushInCorso || this.pushStato === 'attivo') return;
      this.pushInCorso = true;
      this.pushErrore = '';
      try {
        const esito = await window.WebPush.attiva();
        if (esito === 'denied') this.pushStato = 'bloccato';
        else if (esito === 'granted') this.pushStato = 'attivo';
        else await this.aggiornaStatoPush();
      } catch (err) {
        this.pushErrore = err.message;
        await this.aggiornaStatoPush();
      } finally {
        this.pushInCorso = false;
      }
    },

    async togglePush() {
      if (this.pushInCorso) return;

      if (this.pushStato !== 'attivo') {
        await this.attivaPush();
        return;
      }

      this.pushInCorso = true;
      this.pushErrore = '';

      try {
        await window.WebPush.disattivaSottoscrizioneCorrente();
        this.pushStato = 'inattivo';
      } catch (err) {
        this.pushErrore = err.message;
        await this.aggiornaStatoPush();
      } finally {
        this.pushInCorso = false;
      }
    },

    etichettaPush() {
      if (this.pushStato === 'non-supportato') return 'Notifiche non supportate';
      if (this.pushStato === 'bloccato') return 'Notifiche bloccate';
      if (this.pushStato === 'attivo') return 'Notifiche attive';
      return 'Attiva notifiche';
    },

    scrollInAlto() {
      const appEl = document.getElementById('app');
      if (!appEl) return;
      const ridotto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      appEl.scrollTo({ top: 0, behavior: ridotto ? 'auto' : 'smooth' });
    },

    async vaiHome() {
      if (!(await this.confermaUscitaFormCliente())) return;

      const giaInHome = this.view === (this.isAdmin ? 'admin' : 'lista');
      this.view = this.isAdmin ? 'admin' : 'lista';
      if (giaInHome) this.scrollInAlto();

      /*
       * La schermata cambia subito con i dati gia in memoria; il DB viene
       * riletto dopo, senza far aspettare chi tocca Home o torna indietro.
       */
      this.aggiornaHomeInBackground();
    },

    async aggiornaHomeInBackground() {
      try {
        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
          await this.caricaClienti();
          await this.caricaObiettiviAdmin();
        } else {
          await this.caricaClienti();
          await this.caricaStatisticheVenditore();
        }
        await this.caricaQuoteAperte();
        this.aggiornaBadgeApp();
      } catch (errore) {
        console.error('Aggiornamento Home in background fallito', errore);
      }
    },

    // Solo da Home e Agenda: non deve toccare moduli o schede in uso.
    async aggiornaAlRientro() {
      if (!this.sessione || !['admin', 'lista', 'agenda'].includes(this.view)) return;
      if (this._rientroInCorso || Date.now() - (this._ultimoRientro || 0) < 15000) return;
      this._rientroInCorso = true;
      try {
        await this.aggiornaHomeInBackground();
      } finally {
        this._ultimoRientro = Date.now();
        this._rientroInCorso = false;
      }
    },

    async vaiNuovoCliente() {
      if (this.isAdmin || !(await this.confermaUscitaFormCliente())) return;
      this.apriNuovoCliente();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    async apriAgenda() {
      if (!(await this.confermaUscitaFormCliente())) return;
      this.agendaVista = 'dafare';
      this.view = 'agenda';
      await this.caricaTrasferimentiDaConfermare();
      await this.caricaQuoteReteDaConfermare();
      this.aggiornaAlRientro();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    async apriQuote() {
      if (!(await this.confermaUscitaFormCliente())) return;
      this.view = 'quote';
      this.quoteScheda = null;
      this.quoteAperta = null;
      this.selezioneQuote = { attiva: false, chiavi: [] };
      await this.caricaQuoteAperte();
      await this.caricaQuoteConfermateRecenti();
      this.quoteScheda ||= !this.righeDaRicevere().length && this.righeDaDare().length ? 'dare' : 'ric';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    async apriPipeline(stato) {
      if (!(await this.confermaUscitaFormCliente())) return;
      const indice = stato ? this.statiPipeline().findIndex(s => s.valore === stato) : 0;
      this.pipelineIndice = indice >= 0 ? indice : 0;
      this.view = 'pipeline';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    apriClienti() {
      this.clientiReset();
      this.paginaClienti = 1;
      this.view = 'clienti';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      this.caricaAlberoClienti();
      if (this.isAdmin && this.filtroVenditoreId) {
        this.filtroVenditoreId = '';
        this.filtroVenditoreNome = '';
        this.caricaClienti();
      }
    },

    apriRicerca() {
      if (this.view !== 'ricerca') this.viewPrecedenteRicerca = this.view;
      this.ricercaGlobale = '';
      this.erroreRicerca = '';
      this.view = 'ricerca';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    tornaDaRicerca() {
      this.view = this.viewPrecedenteRicerca === 'clienti' ? 'clienti' : 'lista';
    },

    apriAssistente() {
      this.assistenteDomanda = '';
      this.view = 'assistente';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    domandeAssistente() {
      return globalThis.AssistenteLanding?.faq || [];
    },

    categorieAssistente() {
      return this.domandeAssistente().reduce((categorie, voce) => {
        let categoria = categorie.find(gruppo => gruppo.nome === voce.categoria);
        if (!categoria) {
          categoria = { nome: voce.categoria, voci: [] };
          categorie.push(categoria);
        }
        categoria.voci.push(voce);
        return categorie;
      }, []);
    },

    inviaDomandaAssistente(domanda = this.assistenteDomanda) {
      const testo = domanda.trim();
      if (!testo) return;

      this.assistenteMessaggi.push(
        { ruolo: 'utente', testo },
        { ruolo: 'bot', testo: globalThis.AssistenteLanding.rispondi(testo) }
      );
      this.assistenteDomanda = '';
      this.$nextTick(() => {
        const container = document.getElementById('app');
        container.scrollTop = container.scrollHeight;
      });
    },

    selezionaOperazioneIncasso(tipo) {
      if (tipo === 'previsto') {
        this.venditaEconomicaForm.statoIncasso = 'previsto';
        this.venditaEconomicaForm.importoIncassato = 0;
        this.venditaEconomicaForm.dataScadenza = '';
        this.pagamentoPrevistoId = null;
        return;
      }

      this.venditaEconomicaForm.statoIncasso = 'incassato';
      this.venditaEconomicaForm.dataPagamento =
        this.dataISOOggi();

      if (
        !(Number(this.venditaEconomicaForm.importoIncassato) > 0)
      ) {
        this.venditaEconomicaForm.importoIncassato =
          this.residuoCliente();
      }
    },

    usaResiduoIncasso() {
      this.venditaEconomicaForm.statoIncasso = 'incassato';
      this.venditaEconomicaForm.importoIncassato =
        this.residuoCliente();
    },

    async incassaRataPrevista(pagamento) {
      if (!pagamento?.id || !this.clienteEconomiaSelezionato) {
        return;
      }

      await this.apriPagamentoCliente(
        this.clienteEconomiaSelezionato,
        pagamento
      );
    },

    async apriPagamentoCliente(
      cliente = this.clienteSelezionato(),
      pagamentoPrevisto = null
    ) {
      if (!cliente?.id) return;

      await this.apriEconomia('incasso');

      this.clienteEconomiaSelezionato = cliente;
      this.pagamentoPrevistoId = pagamentoPrevisto?.id || null;

      this.venditeClienteIncasso = [];
      this.venditaIncassoSelezionataId = null;
      this.venditaEconomicaAttiva = null;
      this.venditaClienteAttiva = null;
      this.pagamentiCliente = [];
      this.costiVenditaRiferimento = [];
      this.caricandoVenditeIncasso = true;
      this.erroreEconomia = '';

      try {
        const { data, error } = await window.supabaseClient
          .from('vendite')
          .select(
            'id,cliente_id,venditore_id,servizio,importo_vendita,data_vendita,creato_il,applica_bonus_venditore'
          )
          .eq('cliente_id', cliente.id)
          .eq('stato', 'attiva')
          .order('data_vendita', { ascending: false })
          .order('creato_il', { ascending: false });

        if (error) {
          this.erroreEconomia =
            'Vendite non disponibili: ' + error.message;
          return;
        }

        this.venditeClienteIncasso = data || [];

        if (!this.venditeClienteIncasso.length) {
          this.erroreEconomia =
            'Nessuna vendita attiva per questo cliente.';
          return;
        }

        let venditaDaAprireId =
          pagamentoPrevisto?.vendita_id || null;

        // Alcuni ingressi legacy passano solo l'id della rata.
        if (!venditaDaAprireId && pagamentoPrevisto?.id) {
          const {
            data: pagamentoSalvato,
            error: errorePagamento
          } = await window.supabaseClient
            .from('pagamenti')
            .select('vendita_id')
            .eq('id', pagamentoPrevisto.id)
            .maybeSingle();

          if (errorePagamento) {
            this.erroreEconomia =
              'Rata prevista non disponibile: ' +
              errorePagamento.message;
            return;
          }

          venditaDaAprireId =
            pagamentoSalvato?.vendita_id || null;
        }

        // Una sola vendita: selezione automatica.
        if (
          !venditaDaAprireId &&
          this.venditeClienteIncasso.length === 1
        ) {
          venditaDaAprireId =
            this.venditeClienteIncasso[0].id;
        }

        // Più vendite: nessuna scelta arbitraria.
        if (venditaDaAprireId) {
          const esiste =
            this.venditeClienteIncasso.some(
              vendita => vendita.id === venditaDaAprireId
            );

          if (!esiste) {
            this.erroreEconomia =
              'La vendita collegata al pagamento non è più disponibile.';
            return;
          }

          await this.selezionaVenditaIncasso(
            venditaDaAprireId,
            pagamentoPrevisto
          );
        }
      } finally {
        this.caricandoVenditeIncasso = false;
      }

      this.view = 'economia';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    async selezionaVenditaIncasso(
      venditaId,
      pagamentoPrevisto = null
    ) {
      if (!venditaId) return;

      const vendita =
        this.venditeClienteIncasso.find(
          voce => voce.id === venditaId
        );

      if (!vendita) {
        this.erroreEconomia =
          'Vendita selezionata non disponibile.';
        return;
      }

      this.erroreEconomia = '';
      this.successoEconomia = '';

      this.venditaIncassoSelezionataId = vendita.id;
      this.venditaEconomicaAttiva = vendita;
      this.venditaClienteAttiva = vendita;

      /*
       * Stato operativo della singola rata:
       * non deve mai passare da una vendita all'altra.
       */
      this.venditaEconomicaForm.statoIncasso = 'incassato';
      this.venditaEconomicaForm.incassatoDa =
        pagamentoPrevisto?.incassato_da || vendita.venditore_id || null;
      this.venditaEconomicaForm.costiRata = [];
      this.venditaEconomicaForm.costoRataDescrizione = '';
      this.venditaEconomicaForm.costoRataImporto = null;
      this.venditaEconomicaForm.metodoPagamento = '';
      this.venditaEconomicaForm.notePagamento =
        pagamentoPrevisto?.note || '';
      this.venditaEconomicaForm.dataScadenza =
        pagamentoPrevisto?.data_scadenza || '';

      // Condizione economica consolidata alla registrazione della vendita:
      // non è un default del form, deve restare identica per ogni pagamento
      // di questa vendita.
      this.venditaEconomicaForm.applicaBonusVenditore =
        vendita.applica_bonus_venditore !== false;

      this.pagamentoPrevistoId =
        pagamentoPrevisto?.id || null;

      const [
        partecipantiResult,
        costiResult
      ] = await Promise.all([
        window.supabaseClient
          .from('vendita_partecipanti')
          .select(
            'profilo_id,ruolo,fa_fattura,modalita_fatturazione,importo_fatturato,quota_calcolata,quota_effettiva,quota_finale,quota_override,note_quota,saldato,data_saldo'
          )
          .eq('vendita_id', vendita.id),

        window.supabaseClient
          .from('costi_vendita')
          .select('descrizione,importo')
          .eq('vendita_id', vendita.id)
      ]);

      if (partecipantiResult.error) {
        this.erroreEconomia =
          'Partecipanti economici non disponibili: ' +
          partecipantiResult.error.message;
        return;
      }

      if (costiResult.error) {
        this.erroreEconomia =
          'Costi della vendita non disponibili: ' +
          costiResult.error.message;
        return;
      }

      await this.caricaMappaNomiVenditori();

      const snapshotPartecipanti =
        partecipantiResult.data || [];

      this.costiVenditaRiferimento =
        (costiResult.data || []).map(costo => ({
          descrizione: costo.descrizione || 'Costo',
          importo: Number(costo.importo) || 0
        }));

      // I costi storici restano solo riferimento.
      this.venditaEconomicaForm.costi = [];

      this.venditaEconomicaForm.partecipanti =
        snapshotPartecipanti.map(partecipante => ({
          id: partecipante.profilo_id,

          nome:
            partecipante.ruolo === 'referente'
              ? 'Alessandro'
              : partecipante.ruolo === 'produzione'
                ? 'Tomas'
                : (this.nomeVenditorePerId(partecipante.profilo_id) || 'Venditore'),

          ruolo: partecipante.ruolo,

          modalitaFatturazione:
            partecipante.modalita_fatturazione ||
            (partecipante.fa_fattura ? 'totale' : 'nessuna'),

          importoFatturato:
            Number(partecipante.importo_fatturato) || 0,

          faFattura:
            partecipante.modalita_fatturazione === 'totale' ||
            !!partecipante.fa_fattura,

          haVenduto:
            partecipante.profilo_id === vendita.venditore_id,

          quotaOverride: !!partecipante.quota_override,

          quotaEffettiva:
            partecipante.quota_effettiva != null
              ? Number(partecipante.quota_effettiva)
              : Number(partecipante.quota_finale) || 0,

          quotaCalcolata:
            partecipante.quota_calcolata != null
              ? Number(partecipante.quota_calcolata)
              : Number(partecipante.quota_finale) || 0,

          noteQuota: partecipante.note_quota || '',
          saldato: !!partecipante.saldato,
          dataSaldo: partecipante.data_saldo || null,
          bloccato: true
        }));

      const referenteSnapshot =
        snapshotPartecipanti.find(
          partecipante =>
            partecipante.ruolo === 'referente'
        );

      if (referenteSnapshot) {
        this.venditaEconomicaForm.modalitaFatturazioneAdmin =
          referenteSnapshot.modalita_fatturazione ||
          (referenteSnapshot.fa_fattura ? 'totale' : 'nessuna');

        this.venditaEconomicaForm.importoFatturatoAdmin =
          Number(referenteSnapshot.importo_fatturato) || 0;
        this.calcolaPercentualeFatturataDaImporto();
      }

      this.venditaEconomicaForm.clienteId =
        vendita.cliente_id;

      this.azzeraRicercaClienteEconomia();

      this.venditaEconomicaForm.servizio =
        vendita.servizio || '';

      this.venditaEconomicaForm.importoVendita =
        Number(vendita.importo_vendita) || 0;

      await this.caricaPagamentiCliente(
        vendita.cliente_id,
        vendita.id
      );

      this.venditaEconomicaForm.importoIncassato =
        pagamentoPrevisto
          ? Number(pagamentoPrevisto.importo) || 0
          : this.residuoCliente();

      this.venditaEconomicaForm.dataPagamento =
        this.dataISOOggi();

      this.venditaEconomicaForm.dataScadenza =
        pagamentoPrevisto?.data_scadenza || '';

      this.venditaEconomicaForm.notePagamento =
        pagamentoPrevisto?.note || '';

      this.aggiornaSnapshotEconomia();
      this.scorriEconomiaA('.payment-entry-panel');
    },

    apriIncasso() {
      return this.apriEconomia('incasso');
    },

    utenteCorrenteETomas() {
      const valori = [
        this.profilo.nome,
        this.profilo.username,
        this.sessione?.user?.email
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return valori.includes('tomas');
    },

    profiloEconomicoETomas(profilo) {
      return [profilo?.nome, profilo?.username]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes('tomas');
    },

    // Deriva la configurazione economica di una rata dalla configurazione
    // CONSOLIDATA della vendita (modalità di fatturazione, importo fatturato,
    // quota override), scalando gli importi assoluti nella stessa proporzione
    // importoRata/importoVendita. Non permette di ridefinire chi fattura o
    // le quote per il singolo pagamento: quelle restano decise alla
    // registrazione della vendita (vedi PROBLEMA 2 - Incassa non deve
    // modificare la configurazione economica della vendita).
    derivaPartecipantiRataDaConsolidato(
      partecipantiConsolidati,
      importoRata,
      importoVenditaTotale
    ) {
      const engine = economicEngineApi();
      const arrotonda = engine?.arrotonda ||
        (n => Math.round((Number(n) || 0) * 100) / 100);

      const fattore = importoVenditaTotale > 0
        ? importoRata / importoVenditaTotale
        : 0;

      return (partecipantiConsolidati || []).map(partecipante => {
        const referente = partecipante.ruolo === 'referente';

        const modalita =
          ['totale', 'mista', 'nessuna'].includes(
            partecipante.modalitaFatturazione
          )
            ? partecipante.modalitaFatturazione
            : 'nessuna';

        // Per i collaboratori l'importo fatturato al referente in modalità
        // "mista" è calcolato in automatico dal motore economico: qui serve
        // solo per il referente, che fattura davvero il cliente e la cui
        // parte fatturata va scalata sulla singola rata.
        let importoFatturato = 0;

        if (modalita === 'totale') {
          importoFatturato = importoRata;
        } else if (modalita === 'mista' && referente) {
          importoFatturato = arrotonda(
            (Number(partecipante.importoFatturato) || 0) * fattore
          );
        }

        return {
          ...partecipante,
          modalitaFatturazione: modalita,
          importoFatturato,

          quotaOverride:
            referente ? false : !!partecipante.quotaOverride,

          quotaEffettiva:
            referente || !partecipante.quotaOverride
              ? null
              : arrotonda(
                  (Number(partecipante.quotaEffettiva) || 0) * fattore
                )
        };
      });
    },

costiPerMotoreRataEconomia(
  costiVendita = this.costiVenditaRiferimento
) {
  const importoVendita =
    Number(this.venditaEconomicaForm.importoVendita) || 0;
  const importoRata =
    Number(this.venditaEconomicaForm.importoIncassato) || 0;
  const fattore = importoVendita > 0
    ? Math.min(1, importoRata / importoVendita)
    : 0;

  const proporzionali = (costiVendita || [])
    .map(costo => ({
      descrizione:
        (costo.descrizione || '').trim() || 'Costo vendita',
      importo:
        Math.round(
          Math.max(0, Number(costo.importo) || 0) * fattore * 100
        ) / 100
    }));

  return [
    ...proporzionali,
    ...(this.venditaEconomicaForm.costiRata || [])
  ]
    .map(costo => ({
      descrizione:
        (costo.descrizione || '').trim() || 'Costo',
      importo: Math.max(0, Number(costo.importo) || 0)
    }))
    .filter(costo => costo.importo > 0);
},

    avviaCapsulaNav() {
      const nav = document.querySelector('.mobile-tabbar');
      const capsula = nav && nav.querySelector('.nav-cap');
      if (!capsula) return;

      const sporgenza = 10;
      let ultimaPosizione = '';
      let inAttesa = false;

      const posiziona = () => {
        inAttesa = false;
        if (trascinamento && trascinamento.attivo) return;
        const attivo = [...nav.querySelectorAll('button.on:not(.mobile-tabbar-add)')].find(b => b.offsetWidth > 0);
        if (!attivo) {
          nav.classList.remove('nav-cap-on', 'nav-cap-pronta');
          ultimaPosizione = '';
          return;
        }

        const larghezza = attivo.offsetWidth + sporgenza;
        const sinistra = attivo.offsetLeft - sporgenza / 2;
        const chiave = sinistra + '|' + larghezza;
        if (chiave === ultimaPosizione) return;

        const primaVolta = !nav.classList.contains('nav-cap-on');
        capsula.style.left = sinistra + 'px';
        capsula.style.width = larghezza + 'px';
        ultimaPosizione = chiave;

        if (primaVolta) {
          nav.classList.add('nav-cap-on');
          void nav.offsetWidth;
          nav.classList.add('nav-cap-pronta');
          return;
        }

        capsula.classList.add('nav-cap-mv');
        clearTimeout(this._capsulaNavTimer);
        this._capsulaNavTimer = setTimeout(() => capsula.classList.remove('nav-cap-mv'), 380);
      };

      const pianifica = () => {
        if (inAttesa) return;
        inAttesa = true;
        requestAnimationFrame(posiziona);
      };

      let trascinamento = null;
      let soppressaClick = false;

      const vociNav = () => [...nav.querySelectorAll(':scope > button:not(.mobile-tabbar-add)')].filter(b => b.offsetWidth > 0);

      const voceVicina = (x) => {
        let migliore = null;
        let distanza = Infinity;
        vociNav().forEach(b => {
          const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - x);
          if (d < distanza) { distanza = d; migliore = b; }
        });
        return migliore;
      };

      const finisciTrascinamento = (conferma) => {
        const t = trascinamento;
        trascinamento = null;
        if (!t) return;
        if (t.attivo) {
          try { nav.releasePointerCapture(t.id); } catch (errore) { /* gia rilasciato */ }
          nav.classList.remove('nav-cap-drag');
          nav.querySelectorAll('.nav-drag-sel').forEach(b => b.classList.remove('nav-drag-sel'));
          const scelta = conferma ? t.scelta : null;
          const attivo = vociNav().find(b => b.classList.contains('on'));
          const arrivo = scelta || attivo;
          if (arrivo) {
            capsula.style.left = (arrivo.offsetLeft - sporgenza / 2) + 'px';
            capsula.style.width = (arrivo.offsetWidth + sporgenza) + 'px';
          } else {
            nav.classList.remove('nav-cap-on', 'nav-cap-pronta');
          }
          if (scelta && scelta !== attivo) scelta.click();
          soppressaClick = true;
          setTimeout(() => { soppressaClick = false; }, 350);
          clearTimeout(this._capsulaNavRiallinea);
          this._capsulaNavRiallinea = setTimeout(() => { ultimaPosizione = ''; pianifica(); }, 450);
        }
      };

      nav.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        trascinamento = { id: e.pointerId, x: e.clientX, y: e.clientY, attivo: false, scelta: null };
      });

      nav.addEventListener('pointermove', (e) => {
        const t = trascinamento;
        if (!t || e.pointerId !== t.id) return;
        const dx = e.clientX - t.x;
        const dy = e.clientY - t.y;

        if (!t.attivo) {
          if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
          if (!nav.classList.contains('nav-cap-on')) {
            const partenza = voceVicina(t.x - nav.getBoundingClientRect().left);
            if (!partenza) { trascinamento = null; return; }
            capsula.style.left = (partenza.offsetLeft - sporgenza / 2) + 'px';
            capsula.style.width = (partenza.offsetWidth + sporgenza) + 'px';
            nav.classList.add('nav-cap-on');
          }
          t.attivo = true;
          this.terminaPressioneProfilo();
          nav.setPointerCapture(t.id);
          nav.classList.add('nav-cap-drag');
        }

        const x = e.clientX - nav.getBoundingClientRect().left;
        const voci = vociNav();
        const primo = voci[0];
        const ultimo = voci[voci.length - 1];
        if (!primo) return;
        const larghezza = parseFloat(capsula.style.width) || primo.offsetWidth + sporgenza;
        const min = primo.offsetLeft - sporgenza / 2;
        const max = ultimo.offsetLeft + ultimo.offsetWidth + sporgenza / 2 - larghezza;
        capsula.style.left = Math.max(min, Math.min(max, x - larghezza / 2)) + 'px';

        const scelta = voceVicina(x);
        if (scelta !== t.scelta) {
          nav.querySelectorAll('.nav-drag-sel').forEach(b => b.classList.remove('nav-drag-sel'));
          if (scelta) scelta.classList.add('nav-drag-sel');
          t.scelta = scelta;
        }
      });

      nav.addEventListener('pointerup', () => finisciTrascinamento(true));
      nav.addEventListener('pointercancel', () => finisciTrascinamento(false));
      nav.addEventListener('click', (e) => {
        if (!soppressaClick) return;
        e.stopPropagation();
        e.preventDefault();
      }, true);

      new MutationObserver(pianifica).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
      if (window.ResizeObserver) new ResizeObserver(pianifica).observe(nav);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(pianifica);
      pianifica();
    },

    navVisibile() {
      return !!this.sessione && [
        'lista',
        'clienti',
        'admin',
        'nuovo',
        'profilo',
        'agenda',
        'pipeline',
        'ricerca',
        'assistente',
        'economia',
        'scheda',
        'quote',
        'registro',
        'obiettivi',
        'rete',
        'cestino',
        'fatturato',
        'incassato'
      ].includes(this.view);
    },

    swipeStart(event) {
      if (event.touches?.length !== 1) return;

      // Con un popup aperto (anagrafica cliente, azioni rapide +, conferma eliminazione)
      // lo swipe-back non deve intercettare il tocco: bloccava scroll, tap e chiusura del popup.
      if (
        this.anagraficaEconomiaAperta ||
        this.dettaglioVenditaAperto ||
        this.menuAzioneAperto ||
        this.clienteAzioniRapideId ||
        this.confermaEliminazione ||
        this.foglioPagine?.aperto
      ) return;

      // Registra vendita dal passo 2 in poi: lo swipe orizzontale cambia passo
      // (vedi fineSwipePassoVendita), non torna alla schermata precedente.
      if (this.view === 'economia' && this.modalitaEconomia === 'vendita' && this.passoVendita > 1) return;

      const target = event.target;
      if (target.closest(
        '.economy-modal-overlay, .quick-action-overlay, .plus-overlay, .modal-overlay, .mobile-tabbar, input, textarea, select, [contenteditable="true"]'
      )) return;

      const touch = event.touches[0];
      const isBackView = this.vistaSupportaSwipeIndietro();
      const isForwardView = this.vistaSupportaSwipeAvanti();
      if (isForwardView && this.gestoRigaInCorso(target)) return;

      // Lo swipe-back parte dal bordo sinistro, come nelle app native. La fascia e' larga 90px:
      // 42px erano troppo stretti e il gesto non partiva quasi mai. Le righe che scorrono in
      // orizzontale (chip, filtri) restano libere di scorrere.
      if (isBackView && touch.clientX > 90) return;
      if (isBackView && this.dentroScorrimentoOrizzontale(target)) return;

      // Home -> Profilo può partire dalla parte destra dello schermo.
      if (isForwardView && touch.clientX < window.innerWidth * 0.55) return;

      this.swipeStartX = touch.clientX;
      this.swipeStartY = touch.clientY;
      this.swipeLastX = touch.clientX;
      this.swipeStartedAt = performance.now();
      this.swipeTracking = true;
      this.swipeDirection = null;
      this.swipeElement = target.closest('.app-main-view');

      if (this.swipeElement) {
        this.swipeElement.classList.add('gesture-dragging');
      }
    },

    dentroScorrimentoOrizzontale(elemento) {
      for (let nodo = elemento; nodo && nodo !== document.body; nodo = nodo.parentElement) {
        if (nodo.scrollWidth <= nodo.clientWidth + 1) continue;
        const overflowX = getComputedStyle(nodo).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') return true;
      }
      return false;
    },

    swipeMove(event) {
      if (!this.swipeTracking || this.swipeStartX == null || this.swipeStartY == null) return;
      const touch = event.touches?.[0];
      if (!touch) return;

      const dx = touch.clientX - this.swipeStartX;
      const dy = touch.clientY - this.swipeStartY;

      if (!this.swipeDirection) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;

        if (Math.abs(dy) > Math.abs(dx)) {
          this.resetSwipeGesture();
          return;
        }

        this.swipeDirection = dx >= 0 ? 'right' : 'left';

        const allowedRight = this.vistaSupportaSwipeIndietro();
        const allowedLeft = this.vistaSupportaSwipeAvanti();

        if (
          (this.swipeDirection === 'right' && !allowedRight) ||
          (this.swipeDirection === 'left' && !allowedLeft)
        ) {
          this.resetSwipeGesture();
          return;
        }
      }

      event.preventDefault();
      this.swipeLastX = touch.clientX;

      if (!this.swipeElement) return;

      let movement = dx;

      if (this.swipeDirection === 'right') {
        movement = Math.max(0, dx);
      } else {
        movement = Math.min(0, dx);
      }

      const max = window.innerWidth;
      const translated = Math.max(-max, Math.min(max, movement));
      const progress = Math.min(1, Math.abs(translated) / max);

      this.swipeElement.style.transition = 'none';
      this.swipeElement.style.transform = `translate3d(${translated}px,0,0)`;
      this.swipeElement.style.boxShadow =
        this.swipeDirection === 'right'
          ? `-12px 0 28px rgba(0,0,0,${0.05 + progress * 0.13})`
          : `12px 0 28px rgba(0,0,0,${0.05 + progress * 0.13})`;
    },

    swipeEnd(event) {
      if (!this.swipeTracking || this.swipeStartX == null) {
        this.resetSwipeGesture();
        return;
      }

      const touch = event.changedTouches?.[0];
      const endX = touch?.clientX ?? this.swipeLastX ?? this.swipeStartX;
      const dx = endX - this.swipeStartX;
      const elapsed = Math.max(1, performance.now() - this.swipeStartedAt);
      const velocity = Math.abs(dx) / elapsed;

      const complete =
        Math.abs(dx) >= Math.min(120, window.innerWidth * 0.28) ||
        (Math.abs(dx) > 55 && velocity > 0.55);

      if (!complete || !this.swipeDirection) {
        this.animateSwipeBack();
        return;
      }

      this.completeSwipeGesture(this.swipeDirection);
    },

    swipeCancel() {
      this.animateSwipeBack();
    },

    animateSwipeBack() {
      const el = this.swipeElement;

      if (!el) {
        this.resetSwipeGesture();
        return;
      }

      el.style.transition = 'transform 220ms cubic-bezier(.22,.61,.36,1), box-shadow 220ms ease';
      el.style.transform = 'translate3d(0,0,0)';
      el.style.boxShadow = 'none';

      window.setTimeout(() => this.resetSwipeGesture(), 230);
    },

    completeSwipeGesture(direction) {
      const el = this.swipeElement;
      const targetX = direction === 'right' ? window.innerWidth : -window.innerWidth;

      if (!el) {
        this.eseguiNavigazioneGesture(direction);
        this.resetSwipeGesture();
        return;
      }

      el.style.transition = 'transform 180ms cubic-bezier(.22,.61,.36,1), box-shadow 180ms ease';
      el.style.transform = `translate3d(${targetX}px,0,0)`;
      el.style.boxShadow = 'none';

      window.setTimeout(() => {
        this.eseguiNavigazioneGesture(direction);
        this.resetSwipeGesture();
        window.scrollTo({ top: 0, behavior: 'auto' });
      }, 170);
    },

    vistaSupportaSwipeIndietro() {
      return [
        'profilo', 'cestino', 'scheda', 'nuovo', 'agenda',
        'pipeline', 'ricerca', 'assistente', 'clienti', 'economia',
        'rete', 'incassato', 'quote', 'registro', 'fatturato', 'obiettivi'
      ].includes(this.view) || (
        this.view === 'lista' && this.isAdmin && this.filtroVenditoreId
      );
    },

    vistaSupportaSwipeAvanti() {
      return this.view === 'admin' || (
        this.view === 'lista' && !(this.isAdmin && this.filtroVenditoreId)
      );
    },

    eseguiNavigazioneGesture(direction) {
      if (direction === 'left') {
        this.apriProfilo();
        return;
      }

      if (this.view === 'lista' && this.isAdmin && this.filtroVenditoreId) {
        this.tornaAllaDashboard();
      } else if ([
        'profilo', 'economia', 'cestino', 'agenda', 'pipeline', 'clienti',
        'assistente', 'rete', 'incassato', 'quote', 'registro', 'fatturato', 'obiettivi'
      ].includes(this.view)) {
        this.tornaIndietro();
      } else if (this.view === 'ricerca') {
        this.tornaDaRicerca();
      } else if (this.view === 'scheda') {
        this.tornaDaScheda();
      } else if (this.view === 'nuovo') {
        this.annullaFormCliente();
      }
    },

    resetSwipeGesture() {
      if (this.swipeElement) {
        this.swipeElement.classList.remove('gesture-dragging');
        this.swipeElement.style.transition = '';
        this.swipeElement.style.transform = '';
        this.swipeElement.style.boxShadow = '';
      }

      this.swipeStartX = null;
      this.swipeStartY = null;
      this.swipeLastX = null;
      this.swipeStartedAt = 0;
      this.swipeTracking = false;
      this.swipeDirection = null;
      this.swipeElement = null;
    },

    async apriProfilo() {
      if (!(await this.confermaUscitaFormCliente())) return;
      this.profiloErrore = '';
      this.profiloForm.username = this.profilo.username || '';
      this.view = 'profilo';
      await this.caricaTrasferimentiDaConfermare();
      await this.caricaQuoteReteDaConfermare();
    },

    iniziaPressioneProfilo() {
      this.pressioneProfiloLunga = false;
      clearTimeout(this.pressioneProfiloTimer);
      this.pressioneProfiloTimer = setTimeout(async () => {
        this.pressioneProfiloLunga = true;
        await this.apriAccountSwitcher();
      }, 500);
    },

    terminaPressioneProfilo() {
      clearTimeout(this.pressioneProfiloTimer);
      this.pressioneProfiloTimer = null;
    },

    apriProfiloDaNav() {
      if (this.pressioneProfiloLunga) {
        this.pressioneProfiloLunga = false;
        return;
      }
      this.apriProfilo();
    },

    tornaDaProfilo() {
      return this.tornaIndietro();
    },

    inizialeProfilo() {
      const s = this.profilo.username || this.profilo.nome || this.sessione?.user?.email || '?';
      return s.trim().charAt(0).toUpperCase();
    },

    avatarStile(posizione = this.avatarPosizione) {
      const x = Number.isFinite(Number(posizione.x)) ? Number(posizione.x) : 50;
      const y = Number.isFinite(Number(posizione.y)) ? Number(posizione.y) : 50;
      const zoom = Number(posizione.zoom) || 1;

      return [
        'width:100%',
        'height:100%',
        'object-fit:cover',
        `object-position:${x}% ${y}%`,
        `transform:scale(${zoom})`,
        `transform-origin:${x}% ${y}%`
      ].join(';');
    },

    avatarPersonaleStile() {
      return this.avatarStile(posizioneAvatarDaUrl(this.profiloPersonale.avatar_url));
    },

    avatarCustomProps(posizione = this.avatarPosizione) {
      const x = Number.isFinite(Number(posizione.x)) ? Number(posizione.x) : 50;
      const y = Number.isFinite(Number(posizione.y)) ? Number(posizione.y) : 50;
      const zoom = Number(posizione.zoom) || 1;
      return `--avatar-x:${x}%;--avatar-y:${y}%;--avatar-zoom:${zoom}`;
    },

    avatarPersonaleCustomProps() {
      return this.avatarCustomProps(posizioneAvatarDaUrl(this.profiloPersonale.avatar_url));
    },

    inizialeProfiloPersonale() {
      const s = this.profiloPersonale.username || this.profiloPersonale.nome || 'Personale';
      return s.trim().charAt(0).toUpperCase();
    },

    iniziaRitaglioAvatar(event) {
      event.currentTarget.setPointerCapture(event.pointerId);
      this.avatarTrascinamento = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        x: this.avatarPosizione.x,
        y: this.avatarPosizione.y
      };
    },

    spostaRitaglioAvatar(event) {
      const start = this.avatarTrascinamento;
      if (!start || start.pointerId !== event.pointerId) return;
      const rect = event.currentTarget.getBoundingClientRect();
      this.avatarPosizione.x = Math.max(0, Math.min(100, start.x - ((event.clientX - start.clientX) / rect.width * 100)));
      this.avatarPosizione.y = Math.max(0, Math.min(100, start.y - ((event.clientY - start.clientY) / rect.height * 100)));
    },

    terminaRitaglioAvatar() {
      this.avatarTrascinamento = null;
    },

    async salvaProfilo() {
      if (this.profiloSalvando) return;
      this.profiloSalvando = true;
      this.profiloErrore = '';
      try {
        const username = (this.profiloForm.username || '').trim();
        if (username && username.length < 3) {
          this.profiloErrore = "L'username deve avere almeno 3 caratteri.";
          return;
        }
        const avatarUrl = avatarUrlConPosizione(
          this.profilo.avatar_url,
          this.avatarPosizione.x,
          this.avatarPosizione.y,
          this.avatarPosizione.zoom
        );
        const { error } = await window.supabaseClient.rpc('update_my_profile', {
          p_username: username || null,
          p_avatar_url: avatarUrl || null
        });
        if (error) {
          this.profiloErrore = error.message.includes('duplicate') ? 'Username gia utilizzato.' : 'Profilo non salvato: ' + error.message;
          return;
        }
        this.profilo.username = username;
        this.profilo.avatar_url = avatarUrl;
        this.profiloPersonale = { ...this.profilo, email: this.sessione.user.email || '' };
        this.modificaInquadraturaAperta = false;
        this.modificaProfiloAperta = false;
        this.mostraToast('success', 'Profilo aggiornato');
      } finally {
        this.profiloSalvando = false;
      }
    },

    async caricaAvatar(event) {
      const file = event.target.files?.[0];
      if (!file || this.avatarCaricando) return;
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
        this.profiloErrore = 'Formato immagine non supportato.';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        this.profiloErrore = 'Immagine troppo grande: massimo 5 MB.';
        return;
      }

      this.avatarCaricando = true;
      this.profiloErrore = '';
      try {
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `${this.sessione.user.id}/avatar.${ext}`;
        const { error: uploadError } = await window.supabaseClient.storage
          .from('profile-avatars')
          .upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
        if (uploadError) {
          this.profiloErrore = 'Foto non caricata: ' + uploadError.message;
          return;
        }
        const { data } = window.supabaseClient.storage.from('profile-avatars').getPublicUrl(path);
        this.avatarPosizione = { x: 50, y: 50, zoom: 1 };
        const avatarUrl = avatarUrlConPosizione(`${data.publicUrl}?v=${Date.now()}`);
        const { error: saveError } = await window.supabaseClient.rpc('update_my_profile', {
          p_username: (this.profiloForm.username || '').trim() || null,
          p_avatar_url: avatarUrl
        });
        if (saveError) {
          this.profiloErrore = 'Profilo non aggiornato: ' + saveError.message;
          return;
        }
        this.profilo.avatar_url = avatarUrl;
        this.profilo.username = (this.profiloForm.username || '').trim();
        this.profiloPersonale = { ...this.profilo, email: this.sessione.user.email || '' };
        this.avatarErrore = false;
        this.modificaInquadraturaAperta = true;
      } finally {
        this.avatarCaricando = false;
        event.target.value = '';
      }
    },

    async rimuoviAvatar() {
      if (!this.profilo.avatar_url || this.profiloSalvando) return;
      this.profiloSalvando = true;
      this.profiloErrore = '';
      try {
        const { error } = await window.supabaseClient.rpc('update_my_profile', {
          p_username: (this.profiloForm.username || '').trim() || null,
          p_avatar_url: null
        });
        if (error) {
          this.profiloErrore = 'Foto non rimossa: ' + error.message;
          return;
        }
        this.profilo.avatar_url = '';
        this.profiloPersonale = { ...this.profilo, email: this.sessione.user.email || '' };
        this.avatarPosizione = { x: 50, y: 50, zoom: 1 };
        this.modificaInquadraturaAperta = false;
        this.avatarErrore = false;
      } finally {
        this.profiloSalvando = false;
      }
    },

    async aggiornaStatoAccountSwitcher() {
      const [personale, admin] = await Promise.all([
        sessioneAccount('personale'),
        sessioneAccount('admin')
      ]);

      this.personaleSessioneDisponibile = Boolean(personale);
      this.adminSessioneDisponibile = Boolean(admin);

      if (personale) {
        const { data } = await window.AccountSessions.getClient('personale')
          .from('profili')
          .select('nome,ruolo,username,avatar_url')
          .eq('id', personale.user.id)
          .single();
        if (data) this.profiloPersonale = { ...data, email: personale.user.email || '' };
      }
    },

    // L'accesso admin esiste solo per Tomas (developer) e Alessandro (referente).
    // Per tutti gli altri venditori il cambio account non compare proprio.
    puoAccedereAdmin() {
      if (this.accountSlot === 'admin') return true;
      return profiloHaAccessoGlobaleClienti(this.profilo);
    },

    async apriAccountSwitcher() {
      if (!this.puoAccedereAdmin()) return;
      this.adminLoginErrore = '';
      this.adminPasswordInput = '';
      this.mostraLoginAdmin = false;
      await this.aggiornaStatoAccountSwitcher();
      this.accountSwitcherAperto = true;
    },

    chiudiAccountSwitcher() {
      if (this.accountSwitchInCorso || this.adminLoginInCorso) return;
      this.accountSwitcherAperto = false;
      this.adminPasswordInput = '';
      this.adminLoginErrore = '';
      this.mostraLoginAdmin = false;
    },

    resetStatoCambioAccount() {
      this.clienti = [];
      this.cestino = [];
      this.note = [];
      this.venditaClienteAttiva = null;
      this.pagamentiCliente = [];
      this.scadenzePagamentoPerCliente = {};
      this.venditori = [];
      this.indiceNoteRicerca = [];
      this.clienteSelezionatoId = null;
      this.filtroVenditoreId = '';
      this.filtroVenditoreNome = '';
      this.venditoriTeam = [];
      this.filtroVenditoreTeamId = '';
      this.filtroTesto = '';
      this.filtroStato = '';
      this.filtroSoloRitardo = false;
      this.erroreClienti = '';
      this.erroreAdmin = '';
      this.erroreScheda = '';
      this.pushErrore = '';
      this.pushVerificato = false;
      this.invitoPassiAperti = false;
      this.invitoRiuscito = false;
    },

    async validaAccountAdmin(sessione) {
      if (!sessione?.user) {
        throw new Error('Sessione admin non valida.');
      }

      if (
        String(sessione.user.email || '').toLowerCase()
        !== this.adminEmail.toLowerCase()
      ) {
        throw new Error(
          'Questo accesso non corrisponde all’account admin Landing Evolution.'
        );
      }

      const clientAdmin = window.AccountSessions.getClient('admin');
      const { data: profilo, error } = await clientAdmin
        .from('profili')
        .select('ruolo')
        .eq('id', sessione.user.id)
        .single();

      if (error) throw error;

      if (profilo?.ruolo !== 'admin') {
        throw new Error(
          'L’account info@landingevolution.it non risulta configurato come admin.'
        );
      }
    },

    async collegaAccountAdmin() {
      if (this.adminLoginInCorso) return;

      this.adminLoginErrore = '';

      if (!this.adminPasswordInput) {
        this.adminLoginErrore = 'Inserisci la password dell’account admin.';
        return;
      }

      this.adminLoginInCorso = true;

      try {
        const sessione = await loginAccount(
          'admin',
          this.adminEmail,
          this.adminPasswordInput
        );

        try {
          await this.validaAccountAdmin(sessione);
        } catch (error) {
          await logoutAccount('admin');
          throw error;
        }

        this.adminSessioneDisponibile = true;
        this.adminPasswordInput = '';

        await this.cambiaAccountRapido('admin');
      } catch (error) {
        this.adminLoginErrore = error.message;
      } finally {
        this.adminLoginInCorso = false;
      }
    },

    async cambiaAccountRapido(slot) {
      if (this.accountSwitchInCorso) return;
      if (slot === 'admin' && !this.puoAccedereAdmin()) return;
      if (!(await this.confermaUscitaFormCliente())) return;

      if (slot === this.accountSlot) {
        this.accountSwitcherAperto = false;
        return;
      }

      this.accountSwitchInCorso = true;
      this.adminLoginErrore = '';

      try {
        const sessione = await cambiaAccount(slot);

        if (!sessione) {
          this.adminLoginErrore =
            slot === 'admin'
              ? 'Accedi una volta all’account admin per abilitarne lo switch rapido.'
              : 'La sessione personale non è più disponibile.';
          return;
        }

        if (slot === 'admin') {
          await this.validaAccountAdmin(sessione);
        }

        this.resetStatoCambioAccount();
        this.sessione = sessione;
        this.accountSlot = slot;
        this.accountSwitcherAperto = false;

        await this.dopoLogin();
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch (error) {
        this.adminLoginErrore = error.message;
      } finally {
        this.accountSwitchInCorso = false;
        await this.aggiornaStatoAccountSwitcher();
      }
    },

    async fareLogout() {
      if (!(await this.confermaUscitaFormCliente())) return;
      const slotUscente = this.accountSlot;

      if (slotUscente === 'personale') {
        try {
          await window.WebPush.disattivaSottoscrizioneCorrente();
        } catch (err) {
          console.warn(
            'Disattivazione notifiche push fallita al logout:',
            err
          );
        }
      }

      await logoutAccount(slotUscente);
      await this.aggiornaStatoAccountSwitcher();

      const altroSlot = slotUscente === 'admin' ? 'personale' : 'admin';
      const altraSessione = await cambiaAccount(altroSlot);

      if (altraSessione) {
        this.resetStatoCambioAccount();
        this.sessione = altraSessione;
        this.accountSlot = altroSlot;
        await this.dopoLogin();
        return;
      }

      this.sessione = null;
      this.accountSlot = 'personale';
      window.AccountSessions.setActiveSlot('personale');
      this.view = 'login';
    },

    async caricaVenditoriTeam() {
      const { data, error } = await window.supabaseClient
        .rpc('venditori_team_corrente');

      this.venditoriTeam = ordinaTeamEconomico(
        error || !data?.length
          ? [{ id: this.sessione.user.id, nome: this.profilo.nome, livello: 0 }]
          : data
      );
      this.filtroVenditoreTeamId = filtroVenditoreTeamIniziale(
        this.venditoriTeam,
        this.sessione.user.id,
        profiloVedeTuttiPerDefault(this.profilo)
      );
    },

    async caricaClienti() {
      this.erroreClienti = '';
      this.caricandoClienti = true;
      let query = window.supabaseClient.from('clienti').select('*')
        .is('cancellato_il', null)
        .order('prossimo_contatto', { ascending: true, nullsFirst: false })
        .order('creato_il', { ascending: false });
      const venditoreId = filtroVenditoreClienti(
        this.isAdmin,
        this.filtroVenditoreId
      );
      const usaAttribuzioneCondivisa = venditoreId &&
        Object.prototype.hasOwnProperty.call(this.adminClientiPerVenditore, venditoreId);
      if (venditoreId && !usaAttribuzioneCondivisa) {
        query = query.eq('venditore_id', venditoreId);
      }
      const { data, error } = await query;
      if (error) {
        this.erroreClienti = 'Errore nel caricare i clienti: ' + error.message;
        this.caricandoClienti = false;
        return;
      }
      const idsAttribuiti = new Set(this.adminClientiPerVenditore[venditoreId] || []);
      const clientiCaricati = usaAttribuzioneCondivisa
        ? data.filter(cliente => idsAttribuiti.has(cliente.id))
        : data;
      let venditeAttive = [];
      if (clientiCaricati.length) {
        const { data: vendite, error: erroreVendite } = await window.supabaseClient
          .from('vendite')
          .select('cliente_id,venditore_id')
          .eq('stato', 'attiva')
          .in('cliente_id', clientiCaricati.map(cliente => cliente.id));
        if (erroreVendite) {
          this.erroreClienti = 'Errore nel caricare i venditori delle vendite: ' + erroreVendite.message;
          this.caricandoClienti = false;
          return;
        }
        venditeAttive = vendite || [];
      }
      this.clienti = clientiConVenditoreDellaVendita(clientiCaricati, venditeAttive);
      this.caricandoClienti = false;
      await Promise.all([
        this.caricaIndiceNoteRicerca(),
        this.caricaScadenzePagamentoClienti()
      ]);
    },

    async caricaIndiceNoteRicerca() {
      this.indiceNoteRicerca = [];
      if (!this.clienti.length) return;

      const ids = this.clienti.map(c => c.id);
      const { data, error } = await window.supabaseClient
        .from('note')
        .select('cliente_id,testo')
        .in('cliente_id', ids);

      if (error) {
        console.warn('Indice ricerca note non disponibile:', error.message);
        return;
      }

      this.indiceNoteRicerca = data || [];
    },

    async caricaScadenzePagamentoClienti() {
      this.scadenzePagamentoPerCliente = {};
      // Scope sempre uguale a this.clienti (lista venditore o lista filtrata
      // dall'admin su UN venditore) - va mantenuta separata dalla mappa
      // admin-wide costruita in caricaDashboardAdmin, altrimenti aprire
      // "Registra" su una riga mancante dalla dashboard admin restringe la
      // copertura a un solo venditore e genera falsi mancanti su tutti gli
      // altri clienti al ritorno in agenda.
      this.mesiCopertiPerVenditaVenditore = {};
      this.incassiLiberiPerVenditaVenditore = {};
      this.mesiPrevistiPerVenditaVenditore = {};
      this.riepilogoPagamentiPerCliente = {};
      this.pacchettoVenditaPerCliente = {};
      this.venditeAttivePerCliente = {};
      // pacchettoVenditaPerCliente (quindi il venditaId di un cliente) viene
      // popolato prima della query su pagamenti: se quella query fallisce o
      // viene saltata, mesiCopertiPerVenditaVenditore resta vuota ma il
      // venditaId si risolve comunque - senza questo flag, "non ho potuto
      // caricare i pagamenti" si leggerebbe come "nessun pagamento mai
      // fatto", un falso mancante su ogni mese di ogni cliente.
      this.coperturaPagamentiAffidabile = false;

      const clienteIds = this.clienti.map(cliente => cliente.id).filter(Boolean);
      if (!clienteIds.length) return;

      const { data: vendite, error: venditeError } = await window.supabaseClient
        .from('vendite')
        .select('id,cliente_id,importo_vendita,servizio,configurazione_commerciale,data_vendita,creato_il,stato_produzione')
        .in('cliente_id', clienteIds)
        .eq('stato', 'attiva')
        .order('data_vendita', { ascending: true, nullsFirst: true })
        .order('creato_il', { ascending: true });

      if (venditeError) {
        console.warn('Scadenze pagamento non disponibili:', venditeError.message);
        return;
      }

      const venditePerId = Object.fromEntries(
        (vendite || []).map(vendita => [vendita.id, vendita])
      );

      const clientiConVenditaAttiva = new Set(
        (vendite || []).map(vendita => vendita.cliente_id)
      );

      // La vendita attiva e' la fonte di verita' commerciale piu' recente:
      // un cliente creato "al volo" prima di registrare la vendita non ha
      // mai nome_pacchetto/periodicita_contratto valorizzati sulla sua riga.
      // Ordine crescente per data: con piu vendite attive sullo stesso cliente
      // vince l'ultima (la piu recente), in modo deterministico.
      // Le vendite di sole pagine prodotto sono un'aggiunta, non un contratto:
      // niente rinnovo proprio e non diventano "il pacchetto" del cliente.
      const venditeContratto = (vendite || []).filter(
        vendita => vendita.configurazione_commerciale?.tipo !== 'pagine_prodotto'
      );

      this.venditeAttivePerCliente = {};
      venditeContratto.forEach(vendita => {
        (this.venditeAttivePerCliente[vendita.cliente_id] ||= []).push(vendita);
      });

      this.pacchettoVenditaPerCliente = Object.fromEntries(
        venditeContratto.map(vendita => [
          vendita.cliente_id,
          {
            venditaId: vendita.id,
            nomeVendita: (vendita.configurazione_commerciale?.nome_vendita || '').trim() || null,
            nomePacchetto:
              (vendita.servizio || '').trim() || null,
            configurazioneCommerciale:
              vendita.configurazione_commerciale &&
              typeof vendita.configurazione_commerciale === 'object'
                ? vendita.configurazione_commerciale
                : null,
            importoVendita: Number(vendita.importo_vendita) || 0,
            periodicitaContratto:
              vendita.configurazione_commerciale?.periodicita_contratto ||
              vendita.configurazione_commerciale?.formula ||
              null,
            durataContrattoAnni:
              Number(
                vendita.configurazione_commerciale
                  ?.durata_contratto_anni
              ) || null,
            dataVendita:
              this.normalizzaDataAgenda(
                vendita.data_vendita || vendita.creato_il
              )
          }
        ])
      );

      this.clienti = this.clienti.map(cliente => ({
        ...cliente,
        haVenditaAttiva: clientiConVenditaAttiva.has(cliente.id)
      }));

      const riepiloghi = {};

      (vendite || []).forEach(vendita => {
        const clienteId = vendita.cliente_id;
        if (!clienteId) return;

        const riepilogo = riepiloghi[clienteId] ||= {
          numeroVendite: 0,
          totaleVendite: 0,
          incassato: 0,
          rateIncassate: 0,
          ratePreviste: 0,
          percentualeIncassata: 0
        };

        riepilogo.numeroVendite += 1;
        riepilogo.totaleVendite +=
          Number(vendita.importo_vendita) || 0;
      });

      const venditaIds = Object.keys(venditePerId);

      if (!venditaIds.length) {
        this.riepilogoPagamentiPerCliente = riepiloghi;
        return;
      }

      const { data: pagamenti, error: pagamentiError } =
        await window.supabaseClient
          .from('pagamenti')
          .select(
            'id,vendita_id,importo,stato,data_scadenza,data_pagamento'
          )
          .in('vendita_id', venditaIds);

      if (pagamentiError) {
        console.warn(
          'Pagamenti clienti non disponibili:',
          pagamentiError.message
        );
        this.riepilogoPagamentiPerCliente = riepiloghi;
        return;
      }

      const prossime = {};
      // Serve all'agenda per non segnalare come mancante un canone già
      // coperto da una rata o da un incasso.
      const copertura = this.indicizzaPagamentiAgenda(pagamenti);

      (pagamenti || []).forEach(pagamento => {
        const vendita = venditePerId[pagamento.vendita_id];
        const clienteId = vendita?.cliente_id;

        if (!clienteId) return;

        const riepilogo = riepiloghi[clienteId];
        if (!riepilogo) return;

        if (pagamento.stato === 'incassato') {
          riepilogo.incassato += Number(pagamento.importo) || 0;
          riepilogo.rateIncassate += 1;
          return;
        }

        if (pagamento.stato !== 'previsto') return;

        riepilogo.ratePreviste += 1;

        const data =
          this.normalizzaDataAgenda(pagamento.data_scadenza);

        if (!data) return;

        (prossime[clienteId] ||= []).push({
          id: pagamento.id,
          tipo: 'rata',
          label: 'Rata',
          data,
          importo: Number(pagamento.importo) || 0
        });
      });

      Object.values(riepiloghi).forEach(riepilogo => {
        riepilogo.percentualeIncassata =
          riepilogo.totaleVendite > 0
            ? Math.max(
                0,
                Math.min(
                  100,
                  riepilogo.incassato /
                    riepilogo.totaleVendite *
                    100
                )
              )
            : 0;
      });

      Object.values(prossime).forEach(rate => {
        rate.sort((a, b) => a.data.localeCompare(b.data));
      });

      this.scadenzePagamentoPerCliente = prossime;
      this.mesiCopertiPerVenditaVenditore = copertura.mesiCoperti;
      this.incassiLiberiPerVenditaVenditore = copertura.incassiLiberi;
      this.mesiPrevistiPerVenditaVenditore = copertura.mesiPrevisti;
      this.coperturaPagamentiAffidabile = true;
      this.riepilogoPagamentiPerCliente = riepiloghi;
    },

    riepilogoContrattoCliente(cliente) {
      const vendita =
        this.pacchettoVenditaPerCliente[cliente?.id] || null;

      const durataVendita =
        Number(vendita?.durataContrattoAnni) || 0;

      const durataCliente =
        Number(cliente?.durata_contratto_anni) || 0;

      const durataContrattoAnni =
        durataVendita > 0
          ? durataVendita
          : durataCliente > 0
            ? durataCliente
            : null;

      const periodicitaContratto =
        vendita?.periodicitaContratto ||
        cliente?.periodicita_contratto ||
        null;

      const importoVendita =
        Number(vendita?.importoVendita) || 0;

      /*
       * importo_vendita e' un importo congelato al momento della vendita:
       * l'RPC aggiorna_servizi_cliente lo lascia intatto quando si modifica
       * il prezzo di un cliente gia' venduto (per non alterare pagamenti/
       * quote gia' registrati - vedi salvaCliente in app-cliente.js), quindi
       * dopo una modifica di canone/periodicita' resterebbe disallineato.
       * Il valore live su clienti.importo_abbonamento/periodicita_contratto
       * e' invece sempre aggiornato ad ogni salvataggio: ha priorita' quando
       * disponibile (>0), altrimenti si ricade sull'importo_vendita storico
       * (vendite senza abbonamento ricorrente, es. progetti una tantum).
       */
      const valoreAnnualeVivo = valoreAnnualeCliente(cliente);

      const valoreAnnuale =
        valoreAnnualeVivo > 0
          ? valoreAnnualeVivo
          : importoVendita > 0
            ? importoVendita /
              Math.max(1, durataContrattoAnni || 1)
            : 0;

      return {
        venditaId: vendita?.venditaId || null,
        valoreAnnuale,
        periodicitaContratto,
        durataContrattoAnni,
        dataVendita:
          vendita?.dataVendita ||
          this.normalizzaDataAgenda(cliente?.data_attivazione) ||
          this.normalizzaDataAgenda(cliente?.creato_il)
      };
    },

    rinnovoCalcolatoCliente(
      cliente,
      oggiIso = this.dataISOOggi()
    ) {
      const esplicito =
        this.normalizzaDataAgenda(cliente?.data_rinnovo);

      /*
       * Una scadenza salvata esplicitamente resta prioritaria:
       * preserva storico e compatibilità legacy.
       */
      if (esplicito) return esplicito;

      const contratto =
        this.riepilogoContrattoCliente(cliente);

      const periodicita =
        contratto.periodicitaContratto;

      if (
        !['mensile', 'annuale'].includes(periodicita)
      ) {
        return null;
      }

      const dataBase =
        this.normalizzaDataAgenda(cliente?.data_attivazione) ||
        contratto.dataVendita ||
        this.normalizzaDataAgenda(cliente?.creato_il);

      if (!dataBase) return null;

      return this.calcolaProssimoRinnovo(
        dataBase,
        periodicita,
        oggiIso
      );
    },

    riepilogoPagamentoListaCliente(cliente) {
      const riepilogo = this.riepilogoPagamentiPerCliente[cliente?.id] || {
        numeroVendite: 0,
        totaleVendite: 0,
        incassato: 0,
        rateIncassate: 0,
        ratePreviste: 0,
        percentualeIncassata: 0
      };
      /*
       * Il valore annuale serve solo alla label VALORE ANNUALE.
       * L'avanzamento incassi deve invece usare il valore complessivo
       * della vendita attiva, altrimenti un contratto pluriennale
       * risulterebbe saldato troppo presto.
       */
      const vendita =
        this.pacchettoVenditaPerCliente[
          cliente?.id
        ] || null;

      // Con piu' vendite attive riepilogo.totaleVendite e' la somma di TUTTE
      // (stessa base di "incassato"): non deve ricadere sull'importo della
      // sola ultima vendita. Con 0 o 1 vendita resta il comportamento storico.
      const totaleTutteLeVendite =
        Number(riepilogo.totaleVendite) || 0;

      const totaleVenditaAttiva =
        Number(vendita?.importoVendita) || 0;

      const totaleAnnualeLegacy =
        Number(
          this.riepilogoContrattoCliente(cliente)
            .valoreAnnuale
        ) || 0;

      const totaleVendite =
        (Number(riepilogo.numeroVendite) > 1 && totaleTutteLeVendite) ||
        totaleVenditaAttiva ||
        totaleAnnualeLegacy ||
        totaleTutteLeVendite ||
        0;

      return {
        ...riepilogo,
        totaleVendite,
        percentualeIncassata: totaleVendite > 0
          ? Math.max(0, Math.min(100, riepilogo.incassato / totaleVendite * 100))
          : 0
      };
    },

    etichettaDurataContrattoCliente(cliente) {
      const durata =
        Number(
          this.riepilogoContrattoCliente(cliente)
            .durataContrattoAnni
        );

      if (!(durata > 0)) return '-';

      return durata === 1
        ? '1 anno'
        : `${durata} anni`;
    },

    etichettaPeriodicitaContrattoCliente(cliente) {
      const periodicita =
        this.riepilogoContrattoCliente(cliente)
          .periodicitaContratto;

      if (periodicita === 'mensile') {
        return 'Mensile';
      }

      if (periodicita === 'annuale') {
        return 'Annuale';
      }

      return 'Non indicata';
    },

    // La vendita attiva e' la fonte piu' recente: un cliente creato "al
    // volo" prima di registrare la vendita non ha mai nome_pacchetto
    // valorizzato sulla sua riga, solo sulla vendita collegata.
    etichettaPacchettoCliente(cliente) {
      const vendita =
        this.pacchettoVenditaPerCliente[
          cliente?.id
        ] || null;

      const fallbackVendita =
        String(vendita?.nomePacchetto || '').trim();

      const fallbackCliente =
        String(cliente?.nome_pacchetto || '').trim();

      const fallback =
        fallbackVendita ||
        fallbackCliente ||
        'Pacchetto non specificato';

      if (
        vendita?.configurazioneCommerciale &&
        typeof this.descrizioneConfigurazioneCommerciale ===
          'function'
      ) {
        return (
          this.descrizioneConfigurazioneCommerciale(
            vendita.configurazioneCommerciale,
            fallback,
            true
          ) ||
          fallback
        );
      }

      return fallback;
    },

    etichettaProssimaScadenzaCard(cliente) {
      const scadenza = this.prossimaScadenzaCliente(cliente);

      if (!scadenza) return 'Nessuna';

      if (
        scadenza.tipo === 'rata' &&
        Number(scadenza.importo) > 0
      ) {
        return `Rata ${this.formattaNumeroEuro(scadenza.importo)}`;
      }

      return scadenza.label || 'Scadenza';
    },

    prossimaScadenzaCliente(
      cliente,
      oggiIso = this.dataISOOggi()
    ) {
      if (!cliente?.id) return null;

      const scadenze = [];

      const rinnovo =
        this.rinnovoDaPagareCliente(
          cliente,
          this.rinnovoCalcolatoCliente(cliente, oggiIso)
        );

      if (rinnovo) {
        scadenze.push({
          tipo: 'rinnovo',
          label: 'Rinnovo',
          data: rinnovo,
          importo: null
        });
      }

      const rata =
        this.scadenzePagamentoPerCliente[cliente.id]?.[0];

      if (rata?.data) {
        scadenze.push(rata);
      }

      const contatto =
        this.normalizzaDataAgenda(cliente.prossimo_contatto);

      if (contatto) {
        scadenze.push({
          tipo: 'contatto',
          label: 'Contatto',
          data: contatto,
          importo: null
        });
      }

      if (!scadenze.length) return null;

      return scadenze
        .sort((a, b) => a.data.localeCompare(b.data))[0];
    },

    formattaDataCompleta(value) {
      const iso = this.normalizzaDataAgenda(value);
      if (!iso) return '-';

      const [anno, mese, giorno] = iso.split('-').map(Number);
      return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }).format(new Date(Date.UTC(anno, mese - 1, giorno)));
    },

    schedaClienteCompleta(cliente) {
      const c = cliente || {};

      const contratto =
        this.riepilogoContrattoCliente(c);

      const pagamento =
        this.riepilogoPagamentoListaCliente(c);

      const prossima =
        this.prossimaScadenzaCliente(c);

      const valoreAnnuale =
        Number(contratto?.valoreAnnuale) || 0;

      const durata =
        Number(contratto?.durataContrattoAnni) || 0;

      const periodicita =
        contratto?.periodicitaContratto || null;

      const totalePagamento =
        Number(pagamento?.totaleVendite) || 0;

      const incassato =
        Number(pagamento?.incassato) || 0;

      const percentualeIncassata =
        totalePagamento > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Number(
                  pagamento?.percentualeIncassata
                ) || 0
              )
            )
          : 0;

      const validators = validatorsApi();

      return {
        id: c.id || null,

        nome:
          String(c.nome || '').trim() ||
          'Cliente senza nome',

        stato:
          c.stato || null,

        statoLabel:
          validators.formattaStato(c.stato),

        statoClasse:
          validators.classeStato(c.stato),

        pacchetto:
          this.etichettaPacchettoCliente(c),

        valoreAnnuale,

        valoreAnnualeLabel:
          valoreAnnuale > 0
            ? `${this.formattaNumeroEuro(
                valoreAnnuale
              )}/anno`
            : '-',

        durataContrattoAnni:
          durata || null,

        durataContrattoLabel:
          durata > 0
            ? (
                durata === 1
                  ? '1 anno'
                  : `${durata} anni`
              )
            : '-',

        periodicitaContratto:
          periodicita,

        periodicitaContrattoLabel:
          periodicita === 'mensile'
            ? 'Mensile'
            : periodicita === 'annuale'
              ? 'Annuale'
              : 'Non indicata',

        prossimaScadenza:
          prossima || null,

        prossimaScadenzaLabel:
          prossima
            ? (
                prossima.tipo === 'rata' &&
                Number(prossima.importo) > 0
                  ? `Rata ${this.formattaNumeroEuro(
                      prossima.importo
                    )}`
                  : prossima.label || 'Scadenza'
              )
            : 'Nessuna',

        prossimaScadenzaDataLabel:
          prossima?.data
            ? this.formattaDataCompleta(
                prossima.data
              )
            : 'Nessuna scadenza',

        prossimaScadenzaInRitardo:
          Boolean(
            prossima?.data &&
            validators.classeUrgenza(prossima.data) === 'ritardo'
          ),

        haVenditaAttiva:
          Boolean(c.haVenditaAttiva),

        dataVendita:
          this.pacchettoVenditaPerCliente[c.id]?.dataVendita || null,

        incassato,

        totalePagamento,

        incassatoLabel:
          totalePagamento > 0
            ? this.formattaNumeroEuro(incassato)
            : '-',

        totalePagamentoLabel:
          totalePagamento > 0
            ? this.formattaNumeroEuro(
                totalePagamento
              )
            : '-',

        percentualeIncassata,

        percentualeIncassataLabel:
          totalePagamento > 0
            ? `${Math.round(
                percentualeIncassata
              )}% pagato`
            : 'Importo non indicato',

        prossimoContatto:
          c.prossimo_contatto || null,

        contattoInRitardo:
          Boolean(
            c.prossimo_contatto &&
            classeUrgenza(
              c.prossimo_contatto
            ) === 'ritardo'
          ),

        prossimoContattoLabel:
          c.prossimo_contatto
            ? this.formattaDataCompleta(
                c.prossimo_contatto
              )
            : '-'
      };
    },

    vedeTotaleLanding() {
      return profiloHaAccessoGlobaleClienti(this.profilo);
    },

    // Chi realizza i siti (ruolo economico produzione, es. Nicola) vede come
    // numero principale il valore dei siti che ha fatto; la sua quota resta
    // sotto, come per Tomas ("Generato Landing" + "La tua quota maturata").
    vedeGeneratoSiti() {
      return !this.vedeTotaleLanding() && this.profilo?.ruolo_economico === 'produzione';
    },

    clientiDiretti() {
      return clientiHomeProfilo(
        this.clienti,
        this.sessione?.user?.id || '',
        profiloVedeTuttiPerDefault(this.profilo)
      );
    },

    venditoriFiltroClienti() {
      return this.venditoriTeam.filter(venditore => !this.profiloEconomicoETomas(venditore));
    },

    clientiFiltroVenditore() {
      return filtraClientiVenditore(
        this.clienti,
        this.filtroVenditoreTeamId,
        profiloHaAccessoGlobaleClienti(this.profilo)
          ? []
          : this.venditoriTeam.map(venditore => venditore.id)
      );
    },

    nomeVenditoreCliente(cliente) {
      return nomeVenditoreCliente(cliente, this.venditoriTeam);
    },

    // Clienti attivi: i mancati stanno a parte (Clienti > Mancati) e non si contano in Home.
    clientiAttiviDiretti() {
      return this.clientiDiretti().filter(c => c.stato !== 'perso');
    },

    clientiRecenti() {
      const clienti = this.clientiAttiviDiretti();
      return ultimiClienti(clienti, this.mostraTuttiClientiHome ? clienti.length : 5);
    },

    clientiFiltrati() {
      const testo = this.filtroTesto.trim().toLowerCase();
      const risultato = this.clientiFiltroVenditore().filter(c => {
        if (this.filtroStato && c.stato !== this.filtroStato) return false;
        if (this.filtroSoloRitardo && classeUrgenza(c.prossimo_contatto) !== 'ritardo') return false;
        if (!testo) return true;
        return (c.nome || '').toLowerCase().includes(testo)
          || (c.referente || '').toLowerCase().includes(testo);
      });
      return this.ordinaClienti(risultato);
    },

    cmdkDesktop() {
      return window.matchMedia('(min-width:721px)').matches;
    },

    apriCmdk() {
      if (!this.cmdkDesktop()) return;
      this.cmdkAperta = true;
      this.cmdkTesto = '';
      this.cmdkIndiceAttivo = 0;
      this.$nextTick(() => {
        document.getElementById('cmdkInput')?.focus();
      });
    },

    chiudiCmdk() {
      this.cmdkAperta = false;
    },

    risultatiCmdk() {
      const testo = this.cmdkTesto.trim().toLowerCase();
      const clientiDisponibili = this.view === 'clienti'
        ? this.clientiNelPerimetro()
        : this.clientiDiretti();
      const lista = clientiDisponibili.filter(c => {
        if (!testo) return true;
        return (c.nome || '').toLowerCase().includes(testo)
          || (c.referente || '').toLowerCase().includes(testo);
      });
      return lista.slice(0, 8);
    },

    etichettaStatoCmdk(cliente) {
      const stato = this.statiPipeline().find(s => s.valore === cliente.stato);
      return stato ? stato.label : '-';
    },

    muoviCmdk(delta) {
      const risultati = this.risultatiCmdk();
      if (!risultati.length) return;
      this.cmdkIndiceAttivo = Math.max(
        0,
        Math.min(risultati.length - 1, this.cmdkIndiceAttivo + delta)
      );
      this.$nextTick(() => {
        document.querySelectorAll('.cmdk-row')[this.cmdkIndiceAttivo]
          ?.scrollIntoView({ block: 'nearest' });
      });
    },

    selezionaCmdk(cliente) {
      if (!cliente) return;
      this.chiudiCmdk();
      this.apriScheda(cliente.id);
    },

    confermaCmdk() {
      const risultati = this.risultatiCmdk();
      this.selezionaCmdk(risultati[this.cmdkIndiceAttivo]);
    },

    clientiPagina() {
      const inizio = (this.paginaClienti - 1) * this.clientiPerPagina;
      return this.clientiFiltrati().slice(inizio, inizio + this.clientiPerPagina);
    },

    totalePagineClienti() {
      return Math.max(1, Math.ceil(this.clientiFiltrati().length / this.clientiPerPagina));
    },

    cambiaPaginaClienti(delta) {
      this.paginaClienti = Math.max(1, Math.min(this.totalePagineClienti(), this.paginaClienti + delta));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    clientiInRitardo() {
      const clienti = this.view === 'clienti'
        ? this.clientiFiltroVenditore()
        : this.clientiDiretti();
      return clienti.filter(c => classeUrgenza(c.prossimo_contatto) === 'ritardo');
    },

    async caricaStatisticheVenditore() {
      this.caricandoStatistiche = true;
      this.statisticheVenditore = {
        generato: 0,
        incassato: 0,
        venduto: 0,
        mediaVendita: 0,
        numeroVendite: 0
      };
      this.trendDatiVenditore = [];
      this.trendSerieGuadagnoVenditore = [];
      this.trendSerieIncassatoVenditore = [];
      this.incassatoTotaleVenditore = 0;
      this.ricevutoTotaleVenditore = 0;
      this.daRicevereTeamVenditore = 0;
      this.valoreContrattiVenditore = 0;
      this.valoreContrattiLanding = 0;
      this.venditeProprieObiettivi = [];
      // In parallelo: non allunga il caricamento dei numeri personali.
      this.caricaVendutoReteHome();
      this.caricaObiettivi();

      // Tomas e Alessandro hanno visibilità globale anche nel trend aziendale.
      const accessoGlobale = profiloHaAccessoGlobaleClienti(this.profilo);

      try {
        const partecipazioni = await window.supabaseClient
          .from('vendita_partecipanti')
          .select('vendita_id,quota_finale')
          .eq('profilo_id', this.sessione.user.id);

        if (partecipazioni.error) {
          console.warn('Statistiche economiche non disponibili:', partecipazioni.error.message);
          return;
        }

        const quotePerVendita = {};
        (partecipazioni.data || []).forEach(p => {
          quotePerVendita[p.vendita_id] = (quotePerVendita[p.vendita_id] || 0) + (Number(p.quota_finale) || 0);
        });

        const ids = Object.keys(quotePerVendita);
        if (!ids.length && !accessoGlobale) return;

        const clientiPerId = Object.fromEntries(this.clienti.map(cliente => [cliente.id, cliente]));

        if (ids.length) {
          const [vendite, pagamenti, quotePagamenti] = await Promise.all([
            window.supabaseClient
              .from('vendite')
              .select('id,cliente_id,importo_vendita,stato,venditore_id,data_vendita,pagamenti(importo,stato)')
              .in('id', ids),
            window.supabaseClient
              .from('pagamenti')
              .select('vendita_id,importo,stato')
              .in('vendita_id', ids),
            // Incassato reale per vendita: somma di quota_effettiva (motore
            // economico con tasse/riduzioni/bonus admin), non un'approssimazione
            // proporzionale - unica fonte affidabile per "quanto ho gia' ricevuto".
            window.supabaseClient
              .from('pagamento_partecipanti')
              .select('quota_effettiva,ricevuta_il,pagamenti!inner(vendita_id,stato,data_pagamento)')
              .eq('profilo_id', this.sessione.user.id)
              .eq('pagamenti.stato', 'incassato')
              .in('pagamenti.vendita_id', ids)
          ]);

          if (vendite.error || pagamenti.error || quotePagamenti.error) {
            console.warn('Statistiche economiche non disponibili:', (vendite.error || pagamenti.error || quotePagamenti.error).message);
            return;
          }

          const incassatoPerVendita = incassatoPerVenditaAnnoCorrente(
            quotePagamenti.data || [],
            new Date().getFullYear()
          );

          this.statisticheVenditore = calcolaStatisticheVenditore(
            vendite.data || [],
            pagamenti.data || [],
            quotePerVendita,
            this.sessione.user.id,
            clientiPerId,
            incassatoPerVendita
          );

          this.incassatoTotaleVenditore = sommaQuoteIncassate(quotePagamenti.data || []);
          const ricevute = dividiQuoteRicevute(quotePagamenti.data || []);
          this.ricevutoTotaleVenditore = ricevute.ricevuto;
          this.daRicevereTeamVenditore = ricevute.daRicevereTeam;
          this.valoreContrattiVenditore = sommaValoreContratti(vendite.data || [], clientiPerId);
          this.venditeProprieObiettivi = vendite.data || [];
          this.trendSerieGuadagnoVenditore = serieMensileDaRighe(
            (vendite.data || [])
              .filter(v => v.stato === 'attiva' && v.data_vendita)
              .map(v => ({ data: v.data_vendita, valore: quotePerVendita[v.id] }))
          );
          this.trendSerieIncassatoVenditore = serieMensileDaRighe(
            (quotePagamenti.data || []).map(r => ({ data: r.pagamenti?.data_pagamento, valore: r.quota_effettiva }))
          );

          if (!accessoGlobale) {
            this.trendDatiVenditore = serieMensileValore(
              vendite.data || [],
              clientiPerId,
              this.sessione.user.id
            );
          }
        }

        if (accessoGlobale) {
          const venditeGenerali = await window.supabaseClient
            .from('vendite')
            .select('id,cliente_id,importo_vendita,stato,venditore_id,data_vendita,pagamenti(importo,stato)');

          if (venditeGenerali.error) {
            console.warn('Statistiche economiche non disponibili:', venditeGenerali.error.message);
            return;
          }

          this.valoreContrattiLanding = sommaValoreContratti(venditeGenerali.data || [], clientiPerId);
          this.trendDatiVenditore = serieMensileValore(
            venditeGenerali.data || [],
            clientiPerId,
            null
          );
        }
      } finally {
        this.caricandoStatistiche = false;
      }
    },

    clientiPipeline(stato) {
      return this.clientiDiretti()
        .filter(c => c.stato === stato)
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    },

    clientiProduzione(stato) {
      return this.clientiAttiviDiretti().filter(c => c.stato_produzione === stato);
    },

    statiPipeline() {
      return [
        { valore: 'contattato', label: 'Contattato' },
        { valore: 'acquisito', label: 'Acquisito' },
        { valore: 'brief_mandato', label: 'Mandato brief' },
        { valore: 'vinto', label: 'Convertito' },
        { valore: 'completato', label: 'Completato' },
        { valore: 'perso', label: 'Mancato' }
      ];
    },

    statiProduzione() {
      return [
        { valore: 'da_avviare', label: 'Da iniziare' },
        { valore: 'in_lavorazione', label: 'In lavorazione' },
        { valore: 'pubblicato', label: 'Pubblicato' }
      ];
    },

    formattaStatoProduzione(stato) {
      return this.statiProduzione().find(s => s.valore === stato)?.label || '-';
    },

    // Le barre confrontano i volumi correnti, non fingono conversioni tra
    // gruppi che non sono coorti storiche dello stesso periodo.
    funnelPipeline() {
      const stadi = this.statiPipeline().map(stato => ({
        ...stato,
        count: this.clientiPipeline(stato.valore).length
      }));
      const max = Math.max(1, ...stadi.map(s => s.count));
      return stadi.map(stadio => ({
        ...stadio,
        larghezza: Math.round((stadio.count / max) * 100)
      }));
    },

    aggiornaPipelineIndice(event) {
      const el = event.currentTarget;
      if (!el) return;

      const larghezza = el.clientWidth || 1;
      const indice = Math.round(el.scrollLeft / larghezza);

      this.pipelineIndice = Math.max(
        0,
        Math.min(this.statiPipeline().length - 1, indice)
      );
    },

    vaiAStatoPipeline(indice) {
      const container = document.querySelector('.pipeline-scroll-v2');
      if (!container) return;

      const target = Math.max(
        0,
        Math.min(this.statiPipeline().length - 1, Number(indice) || 0)
      );

      this.pipelineIndice = target;

      container.scrollTo({
        left: container.clientWidth * target,
        behavior: 'smooth'
      });
    },

    async impostaStatoCliente(clienteId, stato) {
      const consentiti = ['contattato', 'acquisito', 'brief_mandato', 'vinto', 'completato', 'perso'];
      if (!clienteId || !consentiti.includes(stato)) {
        return 'Stato non valido';
      }

      try {
        const { error } = await window.supabaseClient
          .rpc('imposta_stato_cliente', {
            p_cliente_id: clienteId,
            p_stato: stato
          });

        return error ? error.message : '';
      } catch (err) {
        console.error('Errore impostaStatoCliente:', err);
        return 'Errore di connessione.';
      }
    },

    async impostaStatoProduzione(clienteId, stato) {
      if (!clienteId || !this.statiProduzione().some(s => s.valore === stato)) {
        return 'Stato produzione non valido';
      }
      try {
        const { error } = await window.supabaseClient.rpc(
          'imposta_stato_produzione',
          { p_cliente_id: clienteId, p_stato: stato }
        );
        return error ? error.message : '';
      } catch (err) {
        console.error('Errore impostaStatoProduzione:', err);
        return 'Errore di connessione.';
      }
    },

    async cambiaStatoProduzione(stato) {
      if (this.cambiandoStatoProduzione) return;
      this.cambiandoStatoProduzione = true;
      this.erroreScheda = '';

      try {
        const errore = await this.impostaStatoProduzione(this.clienteSelezionatoId, stato);
        if (errore) {
          this.erroreScheda = 'Produzione non aggiornata: ' + errore;
          return;
        }
        await Promise.all([
          this.caricaClienti(),
          this.caricaAttivitaCliente(this.clienteSelezionatoId)
        ]);
        this.mostraToast('success', 'Produzione aggiornata');
      } finally {
        this.cambiandoStatoProduzione = false;
      }
    },

    async cambiaStatoDaPipeline(clienteId, stato) {
      this.erroreClienti = '';
      this.retryClienti = null;

      const errore = await this.impostaStatoCliente(clienteId, stato);

      if (errore) {
        this.erroreClienti = 'Stato non aggiornato: ' + errore;
        // "Stato non valido" e' un errore di validazione lato client (stato
        // non tra quelli consentiti): riprovare non cambierebbe l'esito,
        // quindi niente bottone Riprova su questo caso specifico.
        if (errore !== 'Stato non valido') {
          this.retryClienti = { fn: () => this.cambiaStatoDaPipeline(clienteId, stato) };
        }
        return;
      }

      await this.caricaClienti();
      this.mostraToast('success', 'Stato aggiornato');
    },

    async completaContattoAgenda(evento) {
      if (
        !evento ||
        evento.tipo !== 'contatto' ||
        !evento.clienteId ||
        this.completandoEventoAgendaId === evento.id
      ) return;

      this.completandoEventoAgendaId = evento.id;
      this.erroreClienti = '';

      try {
        // Un contatto con data si chiude con la funzione dedicata; "Brief da
        // inviare" fatto significa che il cliente passa a "Brief mandato".
        if (!evento.brief) {
          const { error } = await window.supabaseClient
            .rpc('completa_contatto_cliente', {
              p_cliente_id: evento.clienteId,
              p_data: evento.dataOra || null
            });

          if (error) {
            console.error('Errore completamento contatto:', error);
            this.erroreClienti =
              'Contatto non completato: ' + error.message;
            return;
          }
        }

        if (evento.brief) {
          const erroreStato = await this.impostaStatoCliente(evento.clienteId, 'brief_mandato');
          if (erroreStato) {
            this.erroreClienti = 'Brief non segnato come mandato: ' + erroreStato;
            return;
          }
        }

        if (this.isAdmin) {
          await this.caricaDashboardAdmin();
        } else {
          await this.caricaClienti();
        }

        if (this.clienteSelezionatoId === evento.clienteId) {
          await this.caricaAttivitaCliente(evento.clienteId);
        }

      } finally {
        this.completandoEventoAgendaId = null;
      }
    },

    risultatiRicercaGlobale() {
      const q = this.ricercaGlobale.trim().toLowerCase();
      if (q.length < 2) return [];

      const campi = [
        ['nome', 'Nome'],
        ['referente', 'Referente'],
        ['telefono', 'Telefono'],
        ['email', 'Email'],
        ['piva', 'P.IVA'],
        ['sito_url', 'Sito'],
        ['nome_pacchetto', 'Pacchetto']
      ];

      const risultati = [];

      this.clienti.forEach(cliente => {
        let motivo = null;
        let estratto = '';

        for (const [campo, label] of campi) {
          const valore = String(cliente[campo] || '');
          if (valore.toLowerCase().includes(q)) {
            motivo = label;
            estratto = valore;
            break;
          }
        }

        if (!motivo) {
          const nota = this.indiceNoteRicerca.find(n =>
            n.cliente_id === cliente.id &&
            String(n.testo || '').toLowerCase().includes(q)
          );

          if (nota) {
            motivo = 'Nota';
            estratto = nota.testo;
          }
        }

        if (motivo) {
          risultati.push({
            cliente,
            motivo,
            estratto: estratto.length > 90
              ? estratto.slice(0, 87) + '...'
              : estratto
          });
        }
      });

      return risultati.slice(0, 30);
    },

    prezzoRicorrenteScontato() {
      return prezzoRicorrenteDaForm(
        this.prezzoLordoRicorrente(),
        this.nuovoClienteForm
      );
    },

    /* Extra = una tantum + dominio ed email del primo anno (come nella vendita). */
    totaleExtra() {
      return this.totaleUnaTantum() + this.totaleAnnualiSeparati();
    },

    valoreTotaleContrattoStimato() {
      return totaleContrattoDaForm(
        this.valoreCanoneContratto(),
        this.totaleExtra(),
        this.nuovoClienteForm
      );
    },

    toggleFiltroSoloRitardo() {
      this.filtroSoloRitardo = !this.filtroSoloRitardo;
      this.paginaClienti = 1;
    },

    numeroFiltriClientiAttivi() {
      return Number(Boolean(this.filtroStato)) +
        Number(Boolean(this.filtroSoloRitardo)) +
        Number(this.venditoriTeam.length > 1 && this.filtroVenditoreTeamId !== this.filtroVenditoreTeamDefault());
    },

    filtroVenditoreTeamDefault() {
      return filtroVenditoreTeamIniziale(
        this.venditoriTeam,
        this.sessione?.user?.id || '',
        profiloVedeTuttiPerDefault(this.profilo)
      );
    },

    azzeraFiltriClienti() {
      this.filtroStato = '';
      this.filtroVenditoreTeamId = this.filtroVenditoreTeamDefault();
      this.filtroSoloRitardo = false;
      this.paginaClienti = 1;
    },

    ordinaClienti(elenco) {
      const campo = this.ordinamento;
      const segno = this.ordinamentoDesc ? -1 : 1;
      const valore = c => {
        if (campo === 'nome') return (c.nome || '').toLowerCase();
        if (campo === 'importo') return c.importo_abbonamento == null ? null : Number(c.importo_abbonamento);
        if (campo === 'prossimo_contatto') return c.prossimo_contatto || null;
        return c.creato_il || null;
      };
      return [...elenco].sort((a, b) => {
        const va = valore(a), vb = valore(b);
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        if (va < vb) return -1 * segno;
        if (va > vb) return 1 * segno;
        return 0;
      });
    },

    impostaOrdinamento(campo) {
      this.paginaClienti = 1;
      if (this.ordinamento === campo) {
        this.ordinamentoDesc = !this.ordinamentoDesc;
      } else {
        this.ordinamento = campo;
        this.ordinamentoDesc = campo === 'importo' || campo === 'creato_il';
      }
    },

    // --- statistiche venditore (home) ---
    clientiPubblicati() {
      return this.clientiDiretti().filter(c => c.stato_produzione === 'pubblicato');
    },

    // --- Home "Il tuo lavoro": numeri del cruscotto ---
    // Ogni numero coincide con il filtro che si apre in Clienti
    // (Pubblicati = tappa 5, In lavorazione = produzione, Da iniziare = convertito con il sito non ancora avviato).
    // Un sito = un contratto attivo del cliente (le aggiunte di pagine prodotto non contano).
    // Ogni sito ha il suo stato; se manca (dati vecchi) vale quello del cliente.
    statiSitiDelCliente(cliente) {
      const dalCliente = cliente.stato === 'completato' || cliente.stato_produzione === 'pubblicato'
        ? 'pubblicato'
        : (cliente.stato_produzione === 'in_lavorazione' ? 'in_lavorazione' : 'da_avviare');
      const siti = this.venditeAttivePerCliente[cliente.id] || [];
      return siti.length
        ? siti.map(sito => sito.stato_produzione || dalCliente)
        : [dalCliente];
    },

    conteggiLavoro() {
      const conteggi = { totale: 0, pubblicati: 0, lavorazione: 0, daIniziare: 0 };
      this.clientiAttiviDiretti()
        .filter(c => c.stato === 'vinto' || c.stato === 'completato')
        .forEach(cliente => {
          this.statiSitiDelCliente(cliente).forEach(stato => {
            conteggi.totale += 1;
            if (stato === 'pubblicato') conteggi.pubblicati += 1;
            else if (stato === 'in_lavorazione') conteggi.lavorazione += 1;
            else conteggi.daIniziare += 1;
          });
        });
      return conteggi;
    },

    daRicevereVenditore() {
      return Math.max(0, (Number(this.statisticheVenditore.generato) || 0) - this.incassatoTotaleVenditore);
    },

    ancoraDaRicevereVenditore() {
      return Math.max(0, (Number(this.statisticheVenditore.generato) || 0) - (Number(this.ricevutoTotaleVenditore) || 0));
    },

    vendutoObiettivo(obiettivo) {
      const clientiPerId = Object.fromEntries(this.clienti.map(c => [c.id, c]));
      return vendutoNelPeriodo(
        this.venditeProprieObiettivi,
        clientiPerId,
        this.sessione?.user?.id,
        obiettivo.data_inizio,
        obiettivo.data_fine
      );
    },

    vendutoBarraHome() {
      return this.vendutoReteHome?.haTeam ? this.vendutoReteHome.diretto : this.statisticheVenditore.venduto;
    },

    vedeBarraVendutoGenerato() {
      return !this.vedeTotaleLanding() && !this.vedeGeneratoSiti() && this.profilo?.ruolo !== 'developer' &&
        Number(this.valoreContrattiVenditore) > 0;
    },

    percentualeVendutoGeneratoHome() {
      return percentualeVendutoGenerato(this.vendutoBarraHome(), this.valoreContrattiVenditore);
    },

    percentualiIncassoVenditore() {
      return percentualiIncassoVenditore(
        this.ricevutoTotaleVenditore,
        this.daRicevereTeamVenditore,
        this.daRicevereVenditore()
      );
    },

    percentualeIncassataVenditore() {
      const generato = Number(this.statisticheVenditore.generato) || 0;
      if (generato <= 0) return 0;
      return Math.min(100, Math.round(this.incassatoTotaleVenditore / generato * 100));
    },

    metricheTrendVenditore() {
      const tutte = [
        { valore: 'venduto', label: 'Venduto' },
        { valore: 'guadagno', label: 'Generato' }
      ];
      return tutte;
    },

    trendMetricaEffettivaVenditore() {
      const scelte = this.metricheTrendVenditore();
      return scelte.some(m => m.valore === this.trendMetricaVenditore)
        ? this.trendMetricaVenditore
        : scelte[0].valore;
    },

    trendSerieVenditoreAttiva() {
      const metrica = this.trendMetricaEffettivaVenditore();
      if (metrica === 'guadagno') return this.trendSerieGuadagnoVenditore;
      if (metrica === 'incassato') return this.trendSerieIncassatoVenditore;
      return this.trendDatiVenditore;
    },

    trendRiepilogoVenditore() {
      return confrontoPeriodoTrend(this.trendSerieVenditoreAttiva(), this.trendRangeVenditore);
    },

    trendVuotoVenditore() {
      return !this.trendSerieVenditoreAttiva().some(p => p.valore > 0);
    },

    impostaMetricaTrendVenditore(metrica) {
      this.trendMetricaVenditore = metrica;
      this.trendHoverVenditore = null;
    },

    impostaPeriodoTrendVenditore(mesi) {
      this.trendRangeVenditore = mesi;
      this.trendHoverVenditore = null;
    },

    mostraReteVendita() {
      return Boolean(this.vendutoReteHome?.haTeam) || this.profilo.ruolo === 'developer';
    },

    conteggiPerStato() {
      const conteggi = { contattato: 0, acquisito: 0, brief_mandato: 0, vinto: 0, completato: 0, perso: 0 };
      for (const c of this.clientiFiltroVenditore()) {
        if (conteggi[c.stato] !== undefined) conteggi[c.stato] += 1;
      }
      return conteggi;
    },

    totaleGenerato() {
      return this.clientiPubblicati().reduce((s, c) => s + (Number(c.importo_abbonamento) || 0), 0);
    },

    andamentoMensile() {
      const mesi = {};
      for (const c of this.clientiPubblicati()) {
        if (!c.pubblicato_il) continue;
        const d = new Date(c.pubblicato_il);
        const chiave = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        if (!mesi[chiave]) {
          mesi[chiave] = { chiave, etichetta: formattaMese(d), conteggio: 0, totale: 0 };
        }
        mesi[chiave].conteggio += 1;
        mesi[chiave].totale += Number(c.importo_abbonamento) || 0;
      }
      return Object.values(mesi).sort((a, b) => b.chiave.localeCompare(a.chiave));
    },

    catalogoPrezzi() { return window.CATALOGO_PREZZI_LE; },
    selezionaFormulaPrezzo(formula) {
      this.selezionePrezzo.modalita = 'catalogo';
      this.selezionePrezzo.formula = formula;
      this.nuovoClienteForm.periodicita_contratto = formula === 'annuale' ? 'annuale' : 'mensile';
      this.aggiornaPrezzoCliente();
      this.aggiornaPreviewRinnovo();
    },
    toggleUpgradePrezzo(id) {
      this.selezionePrezzo.modalita = 'catalogo';
      const a = this.selezionePrezzo.upgrade;
      this.selezionePrezzo.upgrade = a.includes(id) ? a.filter(x => x !== id) : [...a, id];
      this.aggiornaPrezzoCliente();
    },
    setQuantitaExtra(campo, delta, max) {
      const corrente = Number(this.nuovoClienteForm[campo]) || 0;
      this.nuovoClienteForm[campo] = Math.max(0, Math.min(max, corrente + delta));
      this.aggiornaPrezzoCliente();
    },

    normalizzaQuantitaExtra(campo, max) {
      this.nuovoClienteForm[campo] = Math.max(0, Math.min(max, Number(this.nuovoClienteForm[campo]) || 0));
      this.aggiornaPrezzoCliente();
    },

    prezzoUpgradeMensile() {
      const c = this.catalogoPrezzi();
      const toggle = c.upgrade.filter(u => this.selezionePrezzo.upgrade.includes(u.id)).reduce((s,u) => s + u.prezzoMensile, 0);
      return toggle
        + ((Number(this.nuovoClienteForm.pagine_extra) || 0) * c.paginaExtra.prezzoMensile)
        + ((Number(this.nuovoClienteForm.lingue_extra) || 0) * c.multilingua.prezzoMensilePerLingua);
    },

    scontoRicorrente(importo) {
      return Math.max(
        0,
        Number(importo) - prezzoRicorrenteDaForm(importo, this.nuovoClienteForm)
      );
    },

    setDurataContratto(anni) {
      const durata = Math.max(1, Math.min(4, Number(anni) || 1));
      this.nuovoClienteForm.durata_contratto_anni = durata;
      this.applicaScontoAutomaticoDurata(this.nuovoClienteForm, durata);

      const durataSconto = this.nuovoClienteForm.sconto_durata_anni;
      if (durataSconto != null && Number(durataSconto) > durata) {
        this.nuovoClienteForm.sconto_durata_anni = durata;
      }

      this.aggiornaPrezzoCliente();
    },

    setDurataSconto(anni) {
      if (anni == null || anni === '') {
        this.nuovoClienteForm.sconto_durata_anni = null;
      } else {
        const durataContratto = Math.max(
          1,
          Math.min(4, Number(this.nuovoClienteForm.durata_contratto_anni) || 1)
        );
        this.nuovoClienteForm.sconto_durata_anni = Math.max(
          1,
          Math.min(durataContratto, Number(anni) || 1)
        );
      }
      this.aggiornaPrezzoCliente();
    },

    anniScontoEffettivi() {
      if (!this.nuovoClienteForm.sconto_tipo || Number(this.nuovoClienteForm.sconto_valore) <= 0) {
        return 0;
      }
      const durata = Math.max(
        1,
        Math.min(4, Number(this.nuovoClienteForm.durata_contratto_anni) || 1)
      );
      if (this.nuovoClienteForm.sconto_durata_anni == null) return durata;
      return Math.max(
        1,
        Math.min(durata, Number(this.nuovoClienteForm.sconto_durata_anni) || 1)
      );
    },

    etichettaDurataSconto() {
      return etichettaDurataScontoForm(this.nuovoClienteForm);
    },

    valoreCanoneContratto() {
      const durata = Math.max(
        1,
        Math.min(4, Number(this.nuovoClienteForm.durata_contratto_anni) || 1)
      );
      const lordoPeriodo = this.prezzoLordoRicorrente();
      const nettoPeriodo = prezzoRicorrenteDaForm(
        lordoPeriodo,
        this.nuovoClienteForm
      );
      const anniScontati = this.anniScontoEffettivi();
      const periodiPerAnno = this.nuovoClienteForm.periodicita_contratto === 'annuale' ? 1 : 12;

      return (
        nettoPeriodo * periodiPerAnno * anniScontati
        + lordoPeriodo * periodiPerAnno * (durata - anniScontati)
      );
    },

    prezzoLordoRicorrente() {
      const c = this.catalogoPrezzi();
      const f = c.formule[this.selezionePrezzo.formula] || c.formule.mensile;
      const up = this.prezzoUpgradeMensile();
      return f.id === 'annuale' ? f.prezzoBase + (up * 12) : f.prezzoBase + up;
    },

    totaleAnnualiSeparati() {
      if (this.nuovoClienteForm.cliente_ha_dominio !== false) return 0;
      const a = this.catalogoPrezzi().annuali;
      return (Number(this.nuovoClienteForm.dominio_it) || 0) * a.dominioIt.prezzo
        + (Number(this.nuovoClienteForm.dominio_com) || 0) * a.dominioCom.prezzo
        + (Number(this.nuovoClienteForm.email_5_caselle) || 0) * a.email5.prezzo;
    },

    totaleUnaTantum() {
      const c = this.catalogoPrezzi();
      const f = c.formule[this.selezionePrezzo.formula] || c.formule.mensile;
      return f.setup + (this.nuovoClienteForm.pacchetto_sicurezza ? c.sicurezza.prezzo : 0);
    },

    aggiornaPrezzoCliente() {
      const c = this.catalogoPrezzi();
      const f = c.formule[this.selezionePrezzo.formula] || c.formule.mensile;
      this.nuovoClienteForm.periodicita_contratto = f.id === 'annuale' ? 'annuale' : 'mensile';

      const lordo = this.prezzoLordoRicorrente();
      this.nuovoClienteForm.importo_abbonamento =
        prezzoRicorrenteDaForm(lordo, this.nuovoClienteForm);
      this.nuovoClienteForm.nome_pacchetto = f.nome;

      const d = c.upgrade.filter(u => this.selezionePrezzo.upgrade.includes(u.id)).map(u => `${u.nome} (+${u.prezzoMensile} €/mese)`);
      const pagine = Number(this.nuovoClienteForm.pagine_extra) || 0;
      const lingue = Number(this.nuovoClienteForm.lingue_extra) || 0;
      if (pagine > 0) d.push(`${pagine} ${pagine === 1 ? 'pagina extra' : 'pagine extra'} (+${pagine * c.paginaExtra.prezzoMensile} €/mese)`);
      if (lingue > 0) d.push(`${lingue} lingue extra (+${lingue * c.multilingua.prezzoMensilePerLingua} €/mese)`);
      if (this.nuovoClienteForm.sconto_tipo && Number(this.nuovoClienteForm.sconto_valore) > 0) {
        const descrizioneSconto =
          this.nuovoClienteForm.sconto_tipo === 'prezzo_fisso'
            ? `Prezzo fisso ${this.formattaNumeroEuro(this.nuovoClienteForm.sconto_valore)}`
            : this.nuovoClienteForm.sconto_tipo === 'percentuale'
              ? `Sconto ${Number(this.nuovoClienteForm.sconto_valore)}%`
              : `Sconto ${this.formattaNumeroEuro(this.nuovoClienteForm.sconto_valore)}`;
        d.push(`${descrizioneSconto} ${this.etichettaDurataSconto()}`);
      }

      const durataContratto = Math.max(
        1,
        Math.min(4, Number(this.nuovoClienteForm.durata_contratto_anni) || 1)
      );
      d.push(`Durata contratto: ${durataContratto} ${durataContratto === 1 ? 'anno' : 'anni'}`);
      if (this.nuovoClienteForm.cliente_ha_dominio === false) {
        const annuali = [];
        const qtaIt = Number(this.nuovoClienteForm.dominio_it) || 0;
        const qtaCom = Number(this.nuovoClienteForm.dominio_com) || 0;
        const qtaEmail = Number(this.nuovoClienteForm.email_5_caselle) || 0;
        if (qtaIt > 0) annuali.push(`Dominio .it${qtaIt > 1 ? ` x${qtaIt}` : ''}`);
        if (qtaCom > 0) annuali.push(`Dominio .com${qtaCom > 1 ? ` x${qtaCom}` : ''}`);
        if (qtaEmail > 0) annuali.push(`Email 5 caselle${qtaEmail > 1 ? ` x${qtaEmail}` : ''}`);
        if (annuali.length) d.push(`Annuali: ${annuali.join(', ')}`);
      }
      if (this.nuovoClienteForm.pacchetto_sicurezza) d.push('Pacchetto sicurezza 100 € una tantum');
      d.unshift(f.id === 'annuale' ? 'Setup incluso' : 'Setup: 150 € una tantum');
      this.nuovoClienteForm.note_prezzo = d.join(' · ');
    },

    riepilogoSetupPrezzo() { return this.selezionePrezzo.formula==='annuale'?'Setup incluso':'Setup: 150 € una tantum'; },
    riepilogoUpgradePrezzo() { const m=this.prezzoUpgradeMensile(); if(!m)return ''; return this.selezionePrezzo.formula==='annuale'?`Upgrade: +${this.formattaNumeroEuro(m*12)}/anno`:`Upgrade: +${this.formattaNumeroEuro(m)}/mese`; },
    formattaNumeroEuro(v) { return new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(Number(v)||0); },
    calcolaProssimoRinnovo(
      dataAttivazione,
      periodicita,
      oggiIso = this.dataISOOggi()
    ) {
      if (
        !dataAttivazione ||
        !['mensile','annuale'].includes(periodicita)
      ) return null;

      const parti = dataAttivazione.split('-').map(Number);
      if (
        parti.length !== 3 ||
        parti.some(Number.isNaN)
      ) return null;

      const [annoBase, meseBase, giornoBase] = parti;

      const oggiParti =
        String(oggiIso || '')
          .split('-')
          .map(Number);

      if (
        oggiParti.length !== 3 ||
        oggiParti.some(Number.isNaN)
      ) return null;

      const oggiUTC = Date.UTC(
        oggiParti[0],
        oggiParti[1] - 1,
        oggiParti[2]
      );

      for (let n = 1; n <= 2400; n += 1) {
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
        const candidato = Date.UTC(anno, mese - 1, giorno);

        if (candidato >= oggiUTC) {
          return `${anno}-${String(mese).padStart(2,'0')}-${String(giorno).padStart(2,'0')}`;
        }
      }

      return null;
    },

    aggiornaPreviewRinnovo() {
      if (this.selezionePrezzo.modalita !== 'catalogo') return;
      this.nuovoClienteForm.data_rinnovo = this.calcolaProssimoRinnovo(
        this.nuovoClienteForm.data_attivazione,
        this.nuovoClienteForm.periodicita_contratto
      );
    },

    etichettaPreavviso(giorni) {
      const n = Number(giorni);
      if (n === 30) return '1 mese prima';
      if (n === 7) return '1 settimana prima';
      if (n === 2) return '2 giorni prima';
      return '1 giorno prima';
    },

    setModalitaNotificaRinnovo(modalita) {
      const annuale = this.nuovoClienteForm.periodicita_contratto === 'annuale';

      const consentite = annuale
        ? ['nessuna', 'annuale']
        : ['nessuna', 'mensile', 'annuale', 'entrambe'];

      this.nuovoClienteForm.modalita_notifica_rinnovo =
        consentite.includes(modalita) ? modalita : 'nessuna';
    },

    notificheRinnovoAttive() {
      return (
        this.nuovoClienteForm.modalita_notifica_rinnovo &&
        this.nuovoClienteForm.modalita_notifica_rinnovo !== 'nessuna'
      );
    },

    prossimoAnniversarioContratto() {
      return this.calcolaProssimoRinnovo(
        this.nuovoClienteForm.data_attivazione,
        'annuale'
      );
    },

    ripristinaSelezionePrezzo(c) {
      const vendita =
        this.pacchettoVenditaPerCliente?.[c.id] || null;

      const cfg =
        vendita?.configurazioneCommerciale &&
        typeof vendita.configurazioneCommerciale === 'object'
          ? vendita.configurazioneCommerciale
          : {};

      const periodicita =
        cfg.formula ||
        cfg.periodicita_contratto ||
        c.periodicita_contratto ||
        '';

      const pacchetto =
        String(
          vendita?.nomePacchetto ||
          c.nome_pacchetto ||
          ''
        ).trim();

      const formula =
        periodicita === 'annuale'
          ? 'annuale'
          : periodicita === 'mensile'
            ? 'mensile'
            : pacchetto.toLowerCase().includes('annuale')
              ? 'annuale'
              : pacchetto.toLowerCase().includes('mensile')
                ? 'mensile'
                : '';

      if (!formula) {
        this.selezionePrezzo = {
          modalita: 'legacy',
          formula: 'mensile',
          upgrade: []
        };
        return;
      }

      let upgrade =
        Array.isArray(cfg.upgrade)
          ? [...cfg.upgrade]
          : [];

      /*
       * Fallback solo per legacy che non hanno ancora uno snapshot:
       * appena salvati, la vendita attiva diventa la fonte canonica.
       */
      if (!upgrade.length && !Object.prototype.hasOwnProperty.call(cfg, 'upgrade')) {
        const testoStorico = [
          vendita?.nomePacchetto,
          c.nome_pacchetto,
          c.note_prezzo
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        upgrade = this.catalogoPrezzi().upgrade
          .filter(item =>
            testoStorico.includes(
              String(item.nome || '').toLowerCase()
            )
          )
          .map(item => item.id);
      }

      this.selezionePrezzo = {
        modalita: 'catalogo',
        formula,
        upgrade
      };

      this.nuovoClienteForm.pagine_extra =
        cfg.pagine_extra != null
          ? Number(cfg.pagine_extra) || 0
          : Number(c.pagine_extra) || 0;

      this.nuovoClienteForm.lingue_extra =
        cfg.lingue_extra != null
          ? Number(cfg.lingue_extra) || 0
          : Number(c.lingue_extra) || 0;
    },

    passaAlCatalogoPrezzi() {
      this.selezionePrezzo = {
        modalita: 'catalogo',
        formula: 'mensile',
        upgrade: []
      };
      this.nuovoClienteForm.pagine_extra = 0;
      this.nuovoClienteForm.lingue_extra = 0;
      this.nuovoClienteForm.periodicita_contratto = 'mensile';
      this.aggiornaPrezzoCliente();
      this.aggiornaPreviewRinnovo();
    },

    tornaAllaDashboard() {
      this.filtroVenditoreId = '';
      this.filtroVenditoreNome = '';
      this.filtroTestoAdmin = '';
      this.view = 'admin';
    }
  }, appEconomiaMixinApi(), appVenditaMixinApi(), appClienteMixinApi(), appAdminMixinApi(), appFatturatoMixinApi(), appReteMixinApi(), appClientiMixinApi(), appGraficiMixinApi(), appAgendaMixinApi(), appPdfRiepilogoMixinApi(), appObiettiviMixinApi(), appGestiMixinApi(), appRegistroMixinApi());
}

if (typeof module !== 'undefined') {
  module.exports = {
    tipoInvitoNotifiche,
    filtroVenditoreClienti,
    ultimiClienti,
    filtraClientiVenditore,
    filtroVenditoreTeamIniziale,
    profiloVedeTuttiPerDefault,
    profiloHaAccessoGlobaleClienti,
    clientiHomeProfilo,
    nomeVenditoreCliente,
    clientiConVenditoreDellaVendita,
    normalizzaClientePerSalvataggio,
    prezzoRicorrenteDaForm,
    etichettaDurataScontoForm,
    totaleContrattoDaForm,
    costiGestioneCliente,
    percentualeTasseEconomia,
    formVenditaEconomicaVuoto,
    appState,
    calcolaStatisticheVenditore,
    vendutoNelPeriodo,
    incassatoPerVenditaAnnoCorrente,
    serieMensileDaRighe,
    serieMensileValore,
    sommaQuoteIncassate,
    dividiQuoteRicevute,
    percentualeVendutoGenerato,
    percentualiIncassoVenditore,
    sommaValoreContratti,
    confrontoPeriodoTrend,
    valoreContrattoVendita,
    sommaVenditeInAttesa,
    valoreAnnualeCliente,
    clientiAttribuitiAlProfilo,
    clientiDelVenditoreRiferimento,
    ordinaClassificaVenditori,
    ordinaTeamEconomico,
    posizioneAvatarDaUrl,
    avatarUrlConPosizione,
    serieMensileAnno,
    serieIncassatoAnno,
    meseInizialeIncassato,
    totaliPerAnno,
    anniDisponibiliFatturato
  };
}
