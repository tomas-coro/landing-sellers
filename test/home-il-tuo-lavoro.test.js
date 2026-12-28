const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  serieMensileDaRighe,
  sommaQuoteIncassate,
  sommaValoreContratti,
  confrontoPeriodoTrend
} = require('../js/app.js');

function meseCorrente(offset = 0) {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - offset, 15);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-15';
}

test('serieMensileDaRighe somma per mese sugli ultimi 12 mesi', () => {
  const serie = serieMensileDaRighe([
    { data: meseCorrente(0), valore: 100 },
    { data: meseCorrente(0), valore: 50 },
    { data: meseCorrente(2), valore: 30 }
  ]);

  assert.equal(serie.length, 12);
  assert.equal(serie[11].valore, 150);
  assert.equal(serie[9].valore, 30);
  assert.equal(serie[10].valore, 0);
});

test('serieMensileDaRighe ignora date fuori finestra, vuote e valori non numerici', () => {
  const serie = serieMensileDaRighe([
    { data: '2001-01-10', valore: 999 },
    { data: null, valore: 10 },
    { data: meseCorrente(1), valore: undefined }
  ]);

  assert.equal(serie.reduce((t, p) => t + p.valore, 0), 0);
});

test('sommaQuoteIncassate somma la quota effettiva di tutti gli anni', () => {
  assert.equal(sommaQuoteIncassate([
    { quota_effettiva: 200 },
    { quota_effettiva: '135.5' },
    { quota_effettiva: null }
  ]), 335.5);
  assert.equal(sommaQuoteIncassate(), 0);
});

test('confrontoPeriodoTrend confronta gli ultimi mesi con i mesi precedenti', () => {
  const serie = Array.from({ length: 12 }, (_, i) => ({ valore: i < 6 ? 100 : 150 }));
  const r = confrontoPeriodoTrend(serie, 6);

  assert.equal(r.totale, 900);
  assert.equal(r.precedente, 600);
  assert.equal(r.percento, 50);
});

test('confrontoPeriodoTrend con 12 mesi non ha un periodo precedente', () => {
  const serie = Array.from({ length: 12 }, () => ({ valore: 10 }));
  const r = confrontoPeriodoTrend(serie, 12);

  assert.equal(r.totale, 120);
  assert.equal(r.precedente, null);
  assert.equal(r.percento, null);
});

test('confrontoPeriodoTrend senza dati prima non inventa una percentuale', () => {
  const serie = Array.from({ length: 12 }, (_, i) => ({ valore: i < 6 ? 0 : 80 }));
  const r = confrontoPeriodoTrend(serie, 6);

  assert.equal(r.totale, 480);
  assert.equal(r.percento, null);
});

const { __puri } = require('../js/app-clienti.js');
const { rigaCliente, filtraRighe, sezioniPerFiltro } = __puri;

const OGGI = '2026-12-11';

function riga(cliente, scheda) {
  return rigaCliente({ id: 'c', nome: 'Cliente', stato: 'vinto', ...cliente }, { haVenditaAttiva: true, ...scheda }, OGGI);
}

test('vendita senza incassi e sito non online: in attesa da N giorni, residuo = totale', () => {
  const r = riga({ stato_produzione: 'da_avviare' }, { totalePagamento: 450, incassato: 0, dataVendita: '2026-11-29' });

  assert.equal(r.inAttesa, true);
  assert.equal(r.residuo, 450);
  assert.equal(r.giorniAttesa, 12);
});

test('con un incasso parziale il cliente non e in attesa ma ha un residuo', () => {
  const r = riga({ stato_produzione: 'in_lavorazione' }, { totalePagamento: 900, incassato: 300, dataVendita: '2026-10-01' });

  assert.equal(r.inAttesa, false);
  assert.equal(r.residuo, 600);
});

test('sito pubblicato: non e in attesa anche se non ha incassato nulla', () => {
  const r = riga({ stato_produzione: 'pubblicato' }, { totalePagamento: 300, incassato: 0, dataVendita: '2026-12-01' });

  assert.equal(r.inAttesa, false);
  assert.equal(r.residuo, 300);
});

test('solo i clienti convertiti sono in attesa: brief mandato con residuo no', () => {
  const brief = riga({ stato: 'brief_mandato', stato_produzione: 'da_avviare' }, { totalePagamento: 450, incassato: 0, dataVendita: '2026-11-29' });
  const acquisito = riga({ stato: 'acquisito' }, { totalePagamento: 450, incassato: 0, dataVendita: '2026-11-29' });

  assert.equal(brief.inAttesa, false);
  assert.equal(brief.residuo, 450);
  assert.equal(acquisito.inAttesa, false);
});

test('senza vendita attiva o con cliente perso non c e residuo ne attesa', () => {
  const senzaVendita = rigaCliente({ id: 'c', stato: 'brief_mandato' }, { haVenditaAttiva: false, totalePagamento: 0, incassato: 0 }, OGGI);
  const perso = riga({ stato: 'perso' }, { totalePagamento: 500, incassato: 0, dataVendita: '2026-11-01' });

  assert.equal(senzaVendita.inAttesa, false);
  assert.equal(senzaVendita.residuo, 0);
  assert.equal(perso.inAttesa, false);
  assert.equal(perso.residuo, 0);
});

test('saldato: nessun residuo', () => {
  const r = riga({}, { totalePagamento: 400, incassato: 400, dataVendita: '2026-09-01' });

  assert.equal(r.residuo, 0);
  assert.equal(r.inAttesa, false);
});

test('filtri attesa e incassare e ordine degli elenchi', () => {
  const righe = [
    riga({ id: 'a', nome: 'A', stato_produzione: 'da_avviare' }, { totalePagamento: 320, incassato: 0, dataVendita: '2026-12-07' }),
    riga({ id: 'b', nome: 'B', stato_produzione: 'da_avviare' }, { totalePagamento: 450, incassato: 0, dataVendita: '2026-11-29' }),
    riga({ id: 'c', nome: 'C', stato_produzione: 'in_lavorazione' }, { totalePagamento: 900, incassato: 300, dataVendita: '2026-10-01' }),
    riga({ id: 'd', nome: 'D', stato_produzione: 'pubblicato' }, { totalePagamento: 200, incassato: 200, dataVendita: '2026-09-01' })
  ];

  assert.deepEqual(filtraRighe(righe, 'attesa').map(r => r.nome), ['A', 'B']);
  assert.deepEqual(filtraRighe(righe, 'incassare').map(r => r.nome), ['A', 'B', 'C']);

  const attesa = sezioniPerFiltro(filtraRighe(righe, 'attesa'), 'attesa');
  assert.deepEqual(attesa[0].righe.map(r => r.nome), ['B', 'A']);
  assert.equal(attesa[0].righe[0].azione, 'In attesa da 12 giorni');
  assert.equal(attesa[0].righe[0].valore, 450);

  const incassare = sezioniPerFiltro(filtraRighe(righe, 'incassare'), 'incassare');
  assert.deepEqual(incassare[0].righe.map(r => r.nome), ['C', 'B', 'A']);
  assert.equal(incassare[0].righe[0].azione, 'Residuo da incassare');

  assert.equal(sezioniPerFiltro(righe, 'tutti'), null);
  assert.deepEqual(sezioniPerFiltro([], 'attesa'), []);
});

test('sommaValoreContratti somma il contratto intero delle sole vendite attive', () => {
  assert.equal(sommaValoreContratti([
    { id: 'a', stato: 'attiva', importo_vendita: '1000' },
    { id: 'b', stato: 'annullata', importo_vendita: '500' },
    { id: 'c', stato: 'attiva', importo_vendita: 250 }
  ]), 1250);
  assert.equal(sommaValoreContratti(), 0);
});

test('il totale di Landing lo vedono solo developer e referente, non un venditore normale', () => {
  const { profiloHaAccessoGlobaleClienti } = require('../js/app.js');

  assert.equal(profiloHaAccessoGlobaleClienti({ ruolo: 'developer' }), true);
  assert.equal(profiloHaAccessoGlobaleClienti({ ruolo: 'venditore', ruolo_economico: 'referente' }), true);
  assert.equal(profiloHaAccessoGlobaleClienti({ ruolo: 'venditore', ruolo_economico: 'venditore' }), false);
  assert.equal(profiloHaAccessoGlobaleClienti({ ruolo: 'venditore' }), false);
});

test('somma dei contratti di tutta Landing conta solo le vendite attive', () => {
  const { sommaValoreContratti } = require('../js/app.js');
  const vendite = [
    { id: 'v1', cliente_id: 'c1', importo_vendita: 3000, stato: 'attiva' },
    { id: 'v2', cliente_id: 'c2', importo_vendita: 5000, stato: 'attiva' },
    { id: 'v3', cliente_id: 'c3', importo_vendita: 9999, stato: 'annullata' }
  ];

  assert.equal(sommaValoreContratti(vendite, {}), 8000);
});

test('dividiQuoteRicevute separa le quote ricevute da quelle ancora dal team (caso Nicola)', () => {
  const { dividiQuoteRicevute } = require('../js/app.js');
  const righe = [
    { quota_effettiva: 50, ricevuta_il: '2026-08-15' },
    { quota_effettiva: 30, ricevuta_il: '2026-08-28' },
    { quota_effettiva: 30, ricevuta_il: '2026-08-28' },
    { quota_effettiva: 30, ricevuta_il: '2026-10-08' },
    { quota_effettiva: 37.33, ricevuta_il: '2026-11-06' },
    { quota_effettiva: 37.33, ricevuta_il: null },
    { quota_effettiva: 30, ricevuta_il: '2026-11-27' },
    { quota_effettiva: 122.35, ricevuta_il: null },
    { quota_effettiva: 124, ricevuta_il: null }
  ];
  const r = dividiQuoteRicevute(righe);
  assert.equal(r.ricevuto.toFixed(2), '207.33');
  assert.equal(r.daRicevereTeam.toFixed(2), '283.68');
});

test('percentualiIncassoVenditore somma sempre 100 e regge lo zero', () => {
  const { percentualiIncassoVenditore } = require('../js/app.js');
  const p = percentualiIncassoVenditore(207.33, 283.68, 102.99);
  assert.equal(p.ricevuto + p.team + p.clienti, 100);
  assert.deepEqual(percentualiIncassoVenditore(0, 0, 0), { ricevuto: 0, team: 0, clienti: 0 });
  assert.deepEqual(percentualiIncassoVenditore(100, 0, 0), { ricevuto: 100, team: 0, clienti: 0 });
});

test('Home: riquadri Incassato e Da incassare (caso Nicola: 594 - 207,33)', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('<span>Incassato</span>'));
  assert.ok(html.includes('<span>Da incassare</span>'));
  assert.ok(html.includes('VENDUTO DA TE'));
  assert.ok(!html.includes('<span>Già incassato</span>'));
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /ancoraDaRicevereVenditore\(\) \{/);
  const calcolo = new Function('s', 'return Math.max(0, (Number(s.statisticheVenditore.generato) || 0) - (Number(s.ricevutoTotaleVenditore) || 0));');
  assert.equal(calcolo({ statisticheVenditore: { generato: 594 }, ricevutoTotaleVenditore: 207.33 }).toFixed(2), '386.67');
});

test('Home: i clienti mancati non entrano nei conteggi ne negli ultimi clienti', () => {
  const { appState } = require('../js/app.js');
  const stato = appState();
  stato.sessione = { user: { id: 'u1' } };
  stato.profilo = { ruolo: 'venditore' };
  stato.clienti = [
    { id: 'a', nome: 'Attivo', stato: 'vinto', venditore_id: 'u1', stato_produzione: 'in_lavorazione', creato_il: '2026-12-02' },
    { id: 'b', nome: 'Perso', stato: 'perso', venditore_id: 'u1', stato_produzione: 'in_lavorazione', creato_il: '2026-12-03' }
  ];
  stato.riepilogoPagamentiLavoro = () => ({ attesa: 0, daIncassareClienti: 0, daIncassareTotale: 0 });
  assert.equal(stato.conteggiLavoro().totale, 1);
  assert.equal(stato.conteggiLavoro().lavorazione, 1);
  assert.deepEqual(stato.clientiRecenti().map(c => c.id), ['a']);
});

test('Home: Da iniziare = convertiti con il sito non avviato, a prescindere dai pagamenti', () => {
  const { appState } = require('../js/app.js');
  const stato = appState();
  stato.sessione = { user: { id: 'u1' } };
  stato.profilo = { ruolo: 'venditore' };
  const base = { venditore_id: 'u1', creato_il: '2026-12-02' };
  stato.clienti = [
    { ...base, id: 'a', nome: 'Da fare', stato: 'vinto', stato_produzione: null },
    { ...base, id: 'b', nome: 'In corso', stato: 'vinto', stato_produzione: 'in_lavorazione' },
    { ...base, id: 'c', nome: 'Online', stato: 'vinto', stato_produzione: 'pubblicato' },
    { ...base, id: 'd', nome: 'Brief', stato: 'brief_mandato', stato_produzione: null }
  ];
  const n = stato.conteggiLavoro();
  assert.deepEqual([n.pubblicati, n.lavorazione, n.daIniziare], [1, 1, 1]);
});

test('barra Venduto/Generato: percentuale tra 0 e 100, generato zero = 0', () => {
  const { percentualeVendutoGenerato } = require('../js/app.js');
  assert.equal(percentualeVendutoGenerato(2150, 2905), 74);
  assert.equal(percentualeVendutoGenerato(3000, 2905), 100);
  assert.equal(percentualeVendutoGenerato(100, 0), 0);
  assert.equal(percentualeVendutoGenerato(undefined, 500), 0);
});

test('i due riquadri sotto il venduto: Incassato apre gli incassi, Da incassare i clienti che devono pagare', () => {
  const pagina = require('node:fs').readFileSync('index.html', 'utf8');
  const riquadri = pagina.slice(pagina.indexOf('class="hl-split"'), pagina.indexOf('class="hl-track hl-track-3"'));
  assert.deepEqual(
    [...riquadri.matchAll(/class="hl-box" @click="([^"]+)"/g)].map(m => m[1]),
    ['apriIncassato()', "clientiApriFiltrati('incassare')"]
  );
});
