const { test } = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
require('../js/catalogo-prezzi.js');
const { jsPDF } = require('../js/vendor/jspdf-4.2.1.umd.min.js');
require('../js/vendor/montserrat-pdf.js');
const api = require('../js/pdf-riepilogo.js');
const venditaMixin = require('../js/app-vendita.js');
const { prezzoRicorrenteDaForm, totaleContrattoDaForm } = require('../js/app.js');

const catalogo = window.CATALOGO_PREZZI_LE;
const cliente = { nome: 'Panificio Rossi', referente: 'Mario Verdi' };

const cfgMockup = {
  formula: 'annuale',
  durata_contratto_anni: 3,
  pagine_extra: 2,
  sconto_tipo: 'percentuale',
  sconto_valore: 10,
  sconto_durata_anni: null,
  pacchetto_sicurezza: true,
  cliente_ha_dominio: false,
  dominio_it: 1
};

function costruisci(configurazione, c = cliente) {
  return api.costruisciRiepilogo({
    cliente: c,
    configurazione,
    catalogo,
    dataVendita: '2026-12-08'
  });
}

function totaleDelMotore(cfg) {
  const stato = {
    ...venditaMixin,
    venditaEconomicaForm: { configurazioneCommerciale: { upgrade: [], lingue_extra: 0, dominio_com: 0, email_5_caselle: 0, periodicita_contratto: cfg.formula, ...cfg } },
    catalogoPrezzi: () => catalogo
  };
  return stato.valoreTotaleContrattoStimatoVendita();
}

test('il riepilogo del mockup 34 torna: 612 lordo, 550,80 x 3, totale 1.782,40', () => {
  const r = costruisci(cfgMockup);
  assert.deepEqual(r.mancanti, []);
  assert.equal(r.titolo, 'Il tuo sito Start annuale');
  assert.equal(r.durata, '3 anni');
  assert.equal(r.data, '08/12/2026');
  assert.deepEqual(r.scelte.map(s => [s.nome, s.importo]), [
    ['Start annuale', 468],
    ['Pagine extra x2', 144],
    ['Pacchetto sicurezza', 100],
    ['Dominio .it', 30]
  ]);
  assert.equal(r.canone[0].importo, 612);
  assert.equal(r.canone[1].etichetta, '-10%');
  assert.ok(Math.abs(r.canone[1].importo + 61.2) < 1e-9);
  assert.equal(r.canone[2].nota, '550,80 € x 3 anni');
  assert.ok(Math.abs(r.canone[2].importo - 1652.4) < 1e-9);
  assert.ok(Math.abs(r.totale - 1782.4) < 1e-9);
});

test('il totale del PDF coincide con quello del motore di vendita in piu casi', () => {
  const casi = [
    cfgMockup,
    { formula: 'mensile', durata_contratto_anni: 1 },
    {
      formula: 'mensile', durata_contratto_anni: 2,
      upgrade: ['modulo_dinamico', 'chatbot_ai', 'menu_digitale'],
      pagine_extra: 3, lingue_extra: 2, sconto_tipo: 'percentuale', sconto_valore: 5,
      sconto_durata_anni: 1, pacchetto_sicurezza: true, cliente_ha_dominio: false,
      dominio_it: 1, dominio_com: 1, email_5_caselle: 2
    },
    { formula: 'annuale', durata_contratto_anni: 4, sconto_tipo: 'fisso', sconto_valore: 50, upgrade: ['gallery_dinamica'] },
    { formula: 'mensile', durata_contratto_anni: 3, sconto_tipo: 'prezzo_fisso', sconto_valore: 29, pacchetto_sicurezza: true },
    { formula: 'annuale', durata_contratto_anni: 2, sconto_tipo: 'percentuale', sconto_valore: 5, sconto_durata_anni: 1, cliente_ha_dominio: true, dominio_it: 3 }
  ];
  for (const cfg of casi) {
    const r = costruisci(cfg);
    assert.ok(
      Math.abs(r.totale - totaleDelMotore(cfg)) < 1e-6,
      `totale diverso per ${JSON.stringify(cfg)}: pdf ${r.totale} motore ${totaleDelMotore(cfg)}`
    );
  }
});

test('senza sconto il blocco canone ha due righe e mostra il canone per la durata', () => {
  const r = costruisci({ formula: 'mensile', durata_contratto_anni: 1 });
  assert.equal(r.canone.length, 2);
  assert.equal(r.canone[1].nome, 'Canone per 1 anno');
  assert.equal(r.canone[1].nota, '39,00 € x 12 mesi');
  assert.equal(r.totale, 39 * 12 + 150);
});

test('mancano dati: il riepilogo non viene creato e dice cosa compilare', () => {
  const senzaReferente = costruisci(cfgMockup, { nome: 'Panificio Rossi', referente: '  ' });
  assert.deepEqual(senzaReferente.mancanti, ['Referente del cliente']);
  assert.equal(senzaReferente.totale, undefined);

  const senzaNome = costruisci(cfgMockup, { nome: '', referente: 'Mario' });
  assert.deepEqual(senzaNome.mancanti, ['Nome del cliente']);

  const senzaConfig = costruisci(null);
  assert.equal(senzaConfig.mancanti.length, 1);
  assert.match(senzaConfig.mancanti[0], /Scelte della vendita/);
});

test('nome file senza accenti e senza caratteri strani', () => {
  assert.equal(api.nomeFilePdf('Panificio Rossi'), 'riepilogo-panificio-rossi.pdf');
  assert.equal(api.nomeFilePdf('Caffè  D\'Angelo & Figli!'), 'riepilogo-caffe-d-angelo-figli.pdf');
  assert.equal(api.nomeFilePdf('???'), 'riepilogo-cliente.pdf');
});

test('IVA 22%: imponibile, IVA e totale IVA inclusa tornano sul mockup 34', () => {
  const r = costruisci(cfgMockup);
  assert.equal(r.aliquotaIva, 22);
  assert.equal(r.imponibile, r.totale);
  assert.equal(r.iva, 392.13);
  assert.equal(r.totaleIvato, 2174.53);
  assert.match(r.condizioni.join(' '), /IVA esclusa/);
  assert.match(r.condizioni.join(' '), /3 anni dall'attivazione/);
});

test('formato euro all italiana', () => {
  assert.equal(api.euro(1782.4), '1.782,40 €');
  assert.equal(api.euro(-61.2), '-61,20 €');
  assert.equal(api.euro(0), '0,00 €');
  assert.equal(api.euro(1234567.891), '1.234.567,89 €');
});

test('il PDF viene generato davvero: due pagine (riepilogo e condizioni), intestazione %PDF, font Montserrat incorporato', () => {
  const r = costruisci(cfgMockup);
  const doc = api.disegnaPdf(jsPDF, r, window.MONTSERRAT_PDF);
  assert.equal(doc.getNumberOfPages(), 2);
  const bytes = Buffer.from(doc.output('arraybuffer'));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.ok(bytes.length > 20000, 'PDF troppo piccolo, il font non e incorporato?');
});

test('con tutti gli extra il riepilogo resta in una pagina e le condizioni in una seconda pagina', () => {
  const r = costruisci({
    formula: 'mensile', durata_contratto_anni: 2,
    upgrade: ['modulo_dinamico', 'gallery_dinamica', 'chatbot_ai', 'menu_digitale', 'assistenza_extra'],
    pagine_extra: 3, lingue_extra: 2, sconto_tipo: 'percentuale', sconto_valore: 5,
    sconto_durata_anni: 1, pacchetto_sicurezza: true, cliente_ha_dominio: false,
    dominio_it: 1, dominio_com: 1, email_5_caselle: 2
  });
  assert.equal(r.scelte.length, 13);
  assert.equal(api.disegnaPdf(jsPDF, r, window.MONTSERRAT_PDF).getNumberOfPages(), 2);
});

test('index.html: il tasto Genera PDF e il foglio pdf sono collegati', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /<script src="js\/pdf-riepilogo\.js" defer><\/script>/);
  assert.match(html, /schedaFoglio === 'pdf'/);
  assert.match(html, /apriPdfRiepilogo\(v\)/);
  assert.match(html, /feedback\.fase === 'popup'/);
  assert.match(html, /venditeClienteElenco\.length > 1/);
  assert.match(html, /generaPdfRiepilogo\(\)/);
});
