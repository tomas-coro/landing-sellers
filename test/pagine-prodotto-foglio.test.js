const test = require('node:test');
const assert = require('node:assert/strict');

const mixin = require('../js/app-vendita.js');

function creaApp({ partecipanti, disponibili = [], esistenti = 20, quantita = 5 }) {
  const app = {
    ...mixin,
    venditaEconomicaForm: {
      partecipanti,
      venditoriDisponibili: disponibili,
      incassatoDa: null,
      importoVendita: 60,
      modalitaFatturazioneAdmin: 'nessuna',
      importoFatturatoAdmin: 0
    },
    modalitaEconomia: 'vendita',
    foglioPagine: { quantita, esistenti },
    riepilogoPagineProdottoCliente: () => ({ totale: esistenti })
  };
  app.aggiungiVenditoreTerzoEconomia = function (id) {
    const profilo = this.venditaEconomicaForm.venditoriDisponibili.find(p => p.id === id);
    if (!profilo) return;
    this.venditaEconomicaForm.partecipanti.push({
      id, nome: profilo.nome, ruolo: 'venditore', haVenduto: false,
      modalitaFatturazione: 'nessuna', faFattura: false
    });
  };
  app.impostaVenditoreEconomia = function (p) {
    this.venditaEconomicaForm.partecipanti.forEach(x => { x.haVenduto = x.id === p.id; });
    this.venditaEconomicaForm.incassatoDa = p.id;
  };
  return app;
}

const persona = (id, ruolo) => ({
  id, nome: id, ruolo, haVenduto: false, modalitaFatturazione: 'nessuna', faFattura: false
});

test('premuto da Alessandro su un cliente di Selim: il venditore resta Selim', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione')],
    disponibili: [{ id: 'selim', nome: 'Selim' }]
  });
  app.venditaEconomicaForm.partecipanti[0].haVenduto = true;

  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'selim' }), true);

  const venditori = app.venditaEconomicaForm.partecipanti.filter(p => p.haVenduto);
  assert.deepEqual(venditori.map(p => p.id), ['selim']);
  assert.equal(app.venditaEconomicaForm.incassatoDa, 'selim');
});

test('cliente di un venditore gia tra i partecipanti: nessun doppione', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), persona('selim', 'venditore')]
  });
  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'selim' }), true);
  assert.equal(app.venditaEconomicaForm.partecipanti.length, 3);
  assert.equal(app.venditaEconomicaForm.partecipanti.find(p => p.haVenduto).id, 'selim');
});

test('venditore del cliente sconosciuto: ritorna false, nessun fallback ad Alessandro', () => {
  const app = creaApp({ partecipanti: [persona('alessandro', 'referente')] });
  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'fantasma' }), false);
  assert.equal(app.venditaEconomicaForm.partecipanti.some(p => p.haVenduto), false);
});

test('Fattura: Alessandro fattura tutto e ogni collaboratore fattura ad Alessandro', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), persona('selim', 'venditore')]
  });
  app.impostaFatturazionePagine(true);

  const form = app.venditaEconomicaForm;
  assert.equal(form.modalitaFatturazioneAdmin, 'totale');
  assert.equal(form.importoFatturatoAdmin, 60);
  const collaboratori = form.partecipanti.filter(p => p.ruolo !== 'referente');
  assert.ok(collaboratori.every(p => p.modalitaFatturazione === 'totale' && p.faFattura === true));
});

test('Cash: nessuna fattura a nessun livello, anche dopo un Fattura', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('selim', 'venditore')]
  });
  app.impostaFatturazionePagine(true);
  app.impostaFatturazionePagine(false);

  const form = app.venditaEconomicaForm;
  assert.equal(form.modalitaFatturazioneAdmin, 'nessuna');
  assert.equal(form.importoFatturatoAdmin, 0);
  assert.ok(form.partecipanti.every(p => p.modalitaFatturazione === 'nessuna' && !p.faFattura));
});

test('totale del foglio: 20 esistenti + 5 nuove = 5 a 1 euro per 12 mesi = 60 euro', () => {
  const app = creaApp({ partecipanti: [], esistenti: 20, quantita: 5 });
  assert.equal(app.totaleFoglioPagine(), 60);
});

test('totale del foglio a cavallo di due fasce: 24 esistenti + 5 = 1 a 1 + 4 a 0,75 = 48 euro', () => {
  const app = creaApp({ partecipanti: [], esistenti: 24, quantita: 5 });
  assert.equal(app.totaleFoglioPagine(), 48);
});

test('la quantita resta tra 1 e 500', () => {
  const app = creaApp({ partecipanti: [], quantita: 1 });
  app.cambiaQuantitaFoglioPagine(-1);
  assert.equal(app.foglioPagine.quantita, 1);
  app.foglioPagine.quantita = 500;
  app.cambiaQuantitaFoglioPagine(1);
  assert.equal(app.foglioPagine.quantita, 500);
});

test('il totale usa le pagine che il cliente ha gia, anche se non registrate', () => {
  const app = creaApp({ partecipanti: [], esistenti: 0, quantita: 30 });
  app.foglioPagine.esistenti = 20;
  assert.equal(app.totaleFoglioPagine(), 285);
  assert.deepEqual(
    app.dettaglioFoglioPagine().map(r => [r.da, r.a, r.prezzoMensile, r.importo]),
    [[21, 25, 1, 60], [26, 50, 0.75, 225]]
  );
});

test('le pagine gia presenti non vanno sotto zero ne sopra 500', () => {
  const app = creaApp({ partecipanti: [], esistenti: 0, quantita: 1 });
  app.cambiaEsistentiFoglioPagine(-1);
  assert.equal(app.foglioPagine.esistenti, 0);
  app.foglioPagine.esistenti = 500;
  app.cambiaEsistentiFoglioPagine(1);
  assert.equal(app.foglioPagine.esistenti, 500);
});

// In browser queste funzioni sono globali di js/app.js.
globalThis.totaleContrattoDaForm = (canone, extra) => Number(canone) + Number(extra);

function creaAppFoglio({ cliente = { id: 'c1', venditore_id: 'selim' }, utente = 'selim' } = {}) {
  const cfg = {
    tipo: 'vendita', pagine_prodotto: 0, pagine_prodotto_lotti: [],
    sconto_pagine_tipo: '', sconto_pagine_valore: 0, sconto_pagine_rinnovi: false, sconto_pagine_fino_al: '',
    cliente_ha_dominio: true
  };
  const chiamate = [];
  const app = {
    ...mixin,
    chiamate,
    clienti: [cliente],
    clienteSelezionatoId: cliente.id,
    venditeClienteElenco: [{ id: 'v1', configurazione_commerciale: { data_attivazione: '2026-03-12', durata_contratto_anni: 1 } }],
    venditaEconomicaForm: null,
    configurazioneVendita: () => cfg,
    dataISOOggi: () => '2026-12-17',
    riepilogoPagineProdottoCliente: () => ({ totale: 20 }),
    bloccaScrollApp: valore => chiamate.push(valore),
    mostraToast: (...args) => chiamate.push(['toast', ...args]),
    mostraErroreEconomia: messaggio => { app.erroreEconomia = messaggio; },
    preparaFormEconomia: async () => {
      app.venditaEconomicaForm = {
        partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), persona('selim', 'venditore')],
        venditoriDisponibili: [],
        incassatoDa: null,
        importoVendita: 0,
        modalitaFatturazioneAdmin: 'nessuna',
        importoFatturatoAdmin: 0,
        percentualeFatturataAdmin: 0,
        importoIncassato: null,
        statoIncasso: 'incassato',
        dataPagamento: '',
        metodoPagamento: '',
        costi: [],
        servizio: '',
        modalitaPagamentoVendita: 'unico'
      };
    },
    selezionaClienteEconomia: async () => {},
    impostaVenditoreEconomia(p) {
      this.venditaEconomicaForm.partecipanti.forEach(x => { x.haVenduto = x.id === p.id; });
      this.venditaEconomicaForm.incassatoDa = p.id;
    },
    aggiungiVenditoreTerzoEconomia() {},
    calcolaImportoFatturatoDaPercentuale() {
      const f = this.venditaEconomicaForm;
      f.importoFatturatoAdmin = Math.round(f.importoVendita * f.percentualeFatturataAdmin) / 100;
    },
    modalitaFatturazioneAdminEconomia() {
      return this.venditaEconomicaForm.modalitaFatturazioneAdmin;
    }
  };
  return app;
}

test('con il foglio aperto lo scroll dell app e bloccato, alla chiusura si sblocca', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, true);
  assert.equal(app.foglioPagine.caricando, false);
  app.chiudiFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, false);
  assert.deepEqual(app.chiamate.filter(c => typeof c === 'boolean'), [true, false]);
});

test('apertura: form pronto senza cambiare schermata, importo a listino e incasso da registrare', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  const form = app.venditaEconomicaForm;
  assert.equal(form.importoVendita, 60);
  assert.equal(form.importoIncassato, null);
  assert.equal(form.partecipanti.find(p => p.haVenduto).id, 'selim');
  assert.equal(app.foglioPagine.scadenzaBase, '2027-03-12');
});

test('cliente senza venditore: il foglio non si apre e lo scroll resta libero', async () => {
  const app = creaAppFoglio({ cliente: { id: 'c1', venditore_id: null } });
  await app.apriFoglioPagineProdotto();
  assert.equal(app.foglioPagine, undefined);
  assert.equal(app.chiamate.some(c => c === true), false);
});

test('prezzo finale 45 nel foglio: importo vendita 45 e sconto 15', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.foglioPagine.scontoTipo = 'prezzo_fisso';
  app.foglioPagine.scontoValore = 45;
  app.aggiornaFoglioPagine();
  assert.equal(app.venditaEconomicaForm.importoVendita, 45);
  assert.equal(app.scontoFoglioPagine(), 15);
});

test('cambio tipo di sconto: lo sconto resta lo stesso espresso nel nuovo modo', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.scegliScontoPercentualeFoglio(10);
  assert.equal(app.venditaEconomicaForm.importoVendita, 54);
  app.cambiaTipoScontoFoglio('fisso');
  assert.equal(app.foglioPagine.scontoValore, 6);
  app.cambiaTipoScontoFoglio('prezzo_fisso');
  assert.equal(app.foglioPagine.scontoValore, 54);
  app.cambiaTipoScontoFoglio('percentuale');
  assert.equal(app.foglioPagine.scontoValore, 10);
  assert.equal(app.venditaEconomicaForm.importoVendita, 54);
});

test('sconto sui rinnovi: salvato nel lotto, legato al contratto base e con la sua scadenza di oggi', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.foglioPagine.scontoRinnovi = true;
  app.scegliScontoPercentualeFoglio(10);
  const lotto = app.configurazioneVendita().pagine_prodotto_lotti[0];
  assert.deepEqual(lotto.scontoRinnovi, {
    percentuale: 10, fino_al: '2027-03-12', vendita_base_id: 'v1'
  });
});

test('sconto sui rinnovi, contratto base senza scadenza: resta legato al contratto, senza data', async () => {
  const app = creaAppFoglio();
  app.venditeClienteElenco = [{ id: 'v1', configurazione_commerciale: {} }];
  await app.apriFoglioPagineProdotto();
  app.foglioPagine.scontoRinnovi = true;
  app.scegliScontoPercentualeFoglio(10);
  assert.equal(app.configurazioneVendita().sconto_pagine_rinnovi, true);
  assert.deepEqual(app.configurazioneVendita().pagine_prodotto_lotti[0].scontoRinnovi, {
    percentuale: 10, vendita_base_id: 'v1'
  });
});

test('sconto solo su questo acquisto: il lotto non ricorda nessuno sconto sui rinnovi', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.scegliScontoPercentualeFoglio(10);
  assert.equal(app.configurazioneVendita().sconto_pagine_rinnovi, false);
  assert.equal(app.configurazioneVendita().pagine_prodotto_lotti[0].scontoRinnovi, undefined);
  assert.equal(app.configurazioneVendita().vendita_base_id, 'v1');
});

test('Incassato: importo incassato = totale scontato, data oggi, metodo da scegliere (nessun default)', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.scegliScontoPercentualeFoglio(10);
  app.impostaIncassatoFoglio(true);
  const form = app.venditaEconomicaForm;
  assert.equal(form.importoIncassato, 54);
  assert.equal(form.dataPagamento, '2026-12-17');
  assert.equal(form.metodoPagamento, '');
  assert.equal(form.incassatoDa, 'selim');
  app.scegliScontoPercentualeFoglio(0);
  assert.equal(form.importoIncassato, 60);
  app.impostaIncassatoFoglio(false);
  assert.equal(form.importoIncassato, null);
});

test('fattura tutto: se cambia lo sconto il fatturato segue il nuovo totale', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.impostaFatturazionePagine('totale');
  app.scegliScontoPercentualeFoglio(10);
  assert.equal(app.venditaEconomicaForm.importoFatturatoAdmin, 54);
});

test('fattura mista: resta la percentuale e l importo segue il totale scontato', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.impostaFatturazionePagine('mista');
  const form = app.venditaEconomicaForm;
  assert.equal(form.percentualeFatturataAdmin, 50);
  assert.equal(form.importoFatturatoAdmin, 30);
  app.scegliScontoPercentualeFoglio(10);
  assert.equal(form.importoFatturatoAdmin, 27);
  assert.ok(form.partecipanti.filter(p => p.ruolo !== 'referente').every(p => p.modalitaFatturazione === 'mista' && p.faFattura === false));
});

test('importo fatturato digitato a mano non viene ricalcolato se il totale non cambia', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.impostaFatturazionePagine('mista');
  app.venditaEconomicaForm.importoFatturatoAdmin = 40;
  app.aggiornaFoglioPagine();
  assert.equal(app.venditaEconomicaForm.importoFatturatoAdmin, 40);
});

test('salvataggio riuscito: il foglio si chiude e lo scroll si sblocca', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.salvaVenditaEconomica = async () => { app.erroreEconomia = ''; app.successoEconomia = 'Vendita registrata correttamente.'; };
  await app.salvaFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, false);
  assert.equal(app.foglioPagine.salvando, false);
  assert.deepEqual(app.chiamate.filter(c => typeof c === 'boolean'), [true, false]);
});

test('salvataggio con errore: il foglio resta aperto con le scelte fatte', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.scegliScontoPercentualeFoglio(10);
  app.salvaVenditaEconomica = async () => { app.erroreEconomia = 'Seleziona il metodo di pagamento.'; app.successoEconomia = ''; };
  await app.salvaFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, true);
  assert.equal(app.foglioPagine.salvando, false);
  assert.equal(app.foglioPagine.scontoValore, 10);
  assert.deepEqual(app.chiamate.filter(c => typeof c === 'boolean'), [true]);
});

test('salvataggio senza ricaricare il form: le scelte non vengono azzerate', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  let preparazioni = 0;
  app.preparaFormEconomia = async () => { preparazioni += 1; };
  app.scegliScontoPercentualeFoglio(10);
  app.salvaVenditaEconomica = async () => {};
  await app.salvaFoglioPagineProdotto();
  assert.equal(preparazioni, 0);
  assert.equal(app.venditaEconomicaForm.importoVendita, 54);
});

test('La tua quota: assente se chi guarda non e tra i partecipanti', async () => {
  const app = creaAppFoglio();
  await app.apriFoglioPagineProdotto();
  app.partecipanteUtenteCorrenteEconomia = () => null;
  assert.equal(app.quotaFoglioPagine(), null);
  app.partecipanteUtenteCorrenteEconomia = () => app.venditaEconomicaForm.partecipanti[2];
  app.quotaUtenteCorrenteEconomia = () => 24;
  app.riduzioneNoFatturaPartecipanteEconomia = () => 2;
  assert.deepEqual(app.quotaFoglioPagine(), { nome: 'selim', quota: 24, riduzione: 2 });
});

test('con il foglio aperto lo swipe di navigazione e disattivato', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /this\.confermaEliminazione \|\|\s+this\.foglioPagine\?\.aperto\s+\) return;/);
});

function appConConfigurazione(cfg) {
  return { ...mixin, configurazioneVendita: () => cfg };
}

const cfgPagine = (extra = {}) => ({
  tipo: 'pagine_prodotto',
  pagine_prodotto: 5,
  pagine_prodotto_esistenti: 20,
  sconto_pagine_tipo: '',
  sconto_pagine_valore: 0,
  ...extra
});

test('pagine senza sconto: importo a listino (5 pagine dalla 21: 60 euro)', () => {
  const app = appConConfigurazione(cfgPagine());
  assert.equal(app.listinoPagineProdottoVendita(), 60);
  assert.equal(app.costoPagineProdottoVendita(), 60);
  assert.equal(app.totaleUnaTantumVendita(), 60);
  assert.equal(app.scontoPagineProdottoVendita(), 0);
});

test('prezzo finale 45 su 60: il totale della vendita e 45, non 60', () => {
  const app = appConConfigurazione(cfgPagine({ sconto_pagine_tipo: 'prezzo_fisso', sconto_pagine_valore: 45 }));
  assert.equal(app.scontoPagineProdottoVendita(), 15);
  assert.equal(app.costoPagineProdottoVendita(), 45);
  assert.equal(app.totaleUnaTantumVendita(), 45);
});

test('sconto 10% e sconto in euro sulle pagine', () => {
  assert.equal(appConConfigurazione(cfgPagine({ sconto_pagine_tipo: 'percentuale', sconto_pagine_valore: 10 })).costoPagineProdottoVendita(), 54);
  assert.equal(appConConfigurazione(cfgPagine({ sconto_pagine_tipo: 'fisso', sconto_pagine_valore: 20 })).costoPagineProdottoVendita(), 40);
});

test('in una vendita normale le pagine extra non prendono lo sconto delle pagine', () => {
  const cfg = cfgPagine({ tipo: 'vendita', sconto_pagine_tipo: 'percentuale', sconto_pagine_valore: 50 });
  const app = appConConfigurazione(cfg);
  assert.equal(app.costoPagineProdottoVendita(), 60);
  assert.equal(app.scontoPagineDaConfigurazione(cfg), null);
});

test('scadenza del contratto base calcolata da una configurazione salvata', () => {
  const app = appConConfigurazione(cfgPagine());
  assert.equal(app.scadenzaContrattoDaConfigurazione({ data_attivazione: '2026-03-12', durata_contratto_anni: 1 }), '2027-03-12');
  assert.equal(app.scadenzaContrattoDaConfigurazione({ data_attivazione: '2024-02-29', durata_contratto_anni: 1 }), '2025-02-28');
  assert.equal(app.scadenzaContrattoDaConfigurazione({ data_attivazione: '' }), '');
  assert.equal(app.scadenzaContrattoDaConfigurazione(null), '');
});

test('tasti rapidi: si accendono solo se tutti i livelli hanno la stessa modalita', async () => {
  const app = creaAppFoglio();
  app.modalitaFatturazionePartecipanteEconomia = p => p.modalitaFatturazione || 'nessuna';
  await app.apriFoglioPagineProdotto();
  assert.equal(app.fatturazioneTuttiFoglio('nessuna'), true);
  assert.equal(app.fatturazioneTuttiFoglio('totale'), false);

  app.impostaFatturazionePagine('totale');
  assert.equal(app.fatturazioneTuttiFoglio('totale'), true);

  app.impostaFatturazioneAdminPagine('nessuna');
  assert.equal(app.fatturazioneTuttiFoglio('totale'), false);
  assert.equal(app.fatturazioneTuttiFoglio('nessuna'), false);
  assert.equal(app.fatturazioneTuttiFoglio('mista'), false);
});

test('scheda cliente: il rinnovo delle pagine e gia scontato e mostra la scadenza dello sconto', () => {
  const cliente = require('../js/app-cliente.js');
  const lotto = PagineProdottoLib().creaLotto(0, 10, '2026-12-01', {
    tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12'
  });
  const app = {
    ...cliente,
    venditeClienteElenco: [{ id: 'v1', configurazione_commerciale: { pagine_prodotto_lotti: [lotto] } }],
    venditePagineCliente: [],
    clienteSelezionato: () => ({ data_rinnovo: '2027-03-01' }),
    formattaNumeroEuro: n => String(n)
  };
  const r = app.riepilogoPagineProdottoCliente();
  assert.equal(r.rinnovoTotale, 27);
  assert.deepEqual(r.lotti[0].scontoRinnovi, { percentuale: 10, fino_al: '2027-03-12' });
});

function PagineProdottoLib() {
  return require('../js/pagine-prodotto.js');
}

test('chiunque prema il tasto, il venditore e quello del cliente e il bonus venditore e sempre spento', () => {
  const scenari = [
    { chi: 'selim', extra: [] },
    { chi: 'tomas', extra: [] },
    { chi: 'nicholas', extra: [persona('nicholas', 'venditore')] }
  ];
  const esiti = scenari.map(({ extra }) => {
    const app = creaApp({
      partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), ...extra],
      disponibili: [{ id: 'selim', nome: 'Selim' }]
    });
    app.venditaEconomicaForm.applicaBonusVenditore = true;
    app.aggiungiVenditoreTerzoEconomia = function (id) {
      this.venditaEconomicaForm.partecipanti.push(persona(id, 'venditore'));
    };
    assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'selim' }), true);
    const f = app.venditaEconomicaForm;
    return JSON.stringify({
      ids: f.partecipanti.map(p => p.id + ':' + p.ruolo + ':' + p.haVenduto),
      bonus: f.applicaBonusVenditore,
      incassa: f.incassatoDa
    });
  });
  assert.equal(esiti[0], esiti[1]);
  assert.equal(esiti[0], esiti[2]);
  assert.match(esiti[0], /"bonus":false/);
  assert.equal(JSON.parse(esiti[2]).ids.some(x => x.startsWith('nicholas')), false);
});

test('Incassato senza metodo scelto: la vendita non parte (lo ferma la validazione della vendita)', () => {
  const fs = require('node:fs');
  const sorgente = fs.readFileSync('js/app-economia.js', 'utf8');
  assert.match(sorgente, /if \(!this\.venditaEconomicaForm\.metodoPagamento\) \{\s+return 'Seleziona il metodo di pagamento\.';/);
});
