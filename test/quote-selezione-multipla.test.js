const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { appState } = require('../js/app.js');

globalThis.formattaEuro = n => String(n);

function quota(pagamentoId, clienteId, clienteNome, importo) {
  return {
    id: 'q-' + pagamentoId,
    pagamento_id: pagamentoId,
    clienteId,
    clienteNome,
    quota_effettiva: importo,
    pagamenti: { incassato_da: 'alessandro' }
  };
}

function stato({ conferma = true, erroreSu = null } = {}) {
  const chiamate = [];
  globalThis.window = {
    supabaseClient: {
      rpc: async (nome, args) => {
        chiamate.push([nome, args.p_pagamento_id]);
        return { error: args.p_pagamento_id === erroreSu ? { message: 'rifiutato' } : null };
      }
    }
  };
  const toast = [];
  const s = {
    ...appState(),
    trasferimentiDaConfermare: [
      quota('p1', 'c1', 'Cobiat', 37.33),
      quota('p2', 'c2', 'Manin', 46.92),
      quota('p3', 'c3', 'Spazio52', 79.2),
      quota('p4', 'c3', 'Spazio52', 10)
    ],
    mostraToast: (...a) => toast.push(a),
    chiediConferma: async () => conferma,
    caricaTrasferimentiDaConfermare: async () => {},
    caricaQuoteConfermateRecenti: async () => {}
  };
  return { s, chiamate, toast };
}

test('si scelgono 3 righe di clienti diversi e il totale e la somma', () => {
  const { s } = stato();
  s.attivaSelezioneQuote();
  const righe = s.trasferimentiDaConfermareRaggruppati();
  s.scegliQuota(righe[0]);
  s.scegliQuota(righe[1]);
  s.scegliQuota(righe[2]);
  assert.equal(s.quoteScelte().length, 3);
  assert.equal(Math.round(s.totaleQuoteScelte() * 100) / 100, 173.45 + 0);
});

test('toccare due volte una riga la toglie dalla scelta', () => {
  const { s } = stato();
  s.attivaSelezioneQuote();
  const r = s.trasferimentiDaConfermareRaggruppati()[0];
  s.scegliQuota(r);
  s.scegliQuota(r);
  assert.equal(s.quoteScelte().length, 0);
});

test('una sola conferma salva tutti gli incassi scelti, compresi quelli raggruppati', async () => {
  const { s, chiamate, toast } = stato();
  s.attivaSelezioneQuote();
  const righe = s.trasferimentiDaConfermareRaggruppati();
  righe.forEach(r => s.scegliQuota(r));
  await s.confermaQuoteScelte();
  assert.deepEqual(chiamate.map(c => c[1]).sort(), ['p1', 'p2', 'p3', 'p4']);
  assert.ok(chiamate.every(c => c[0] === 'conferma_quota_pagamento'));
  assert.equal(toast.length, 1);
  assert.equal(toast[0][0], 'success');
  assert.equal(s.selezioneQuote.attiva, false);
  assert.equal(s.confermandoTrasferimentoId, null);
});

test('se l utente annulla la domanda non si conferma nulla', async () => {
  const { s, chiamate } = stato({ conferma: false });
  s.attivaSelezioneQuote();
  s.scegliQuota(s.trasferimentiDaConfermareRaggruppati()[0]);
  await s.confermaQuoteScelte();
  assert.equal(chiamate.length, 0);
});

test('al primo errore si ferma e lo dice, senza fingere che sia andato tutto bene', async () => {
  const { s, chiamate, toast } = stato({ erroreSu: 'p2' });
  s.attivaSelezioneQuote();
  s.trasferimentiDaConfermareRaggruppati().forEach(r => s.scegliQuota(r));
  await s.confermaQuoteScelte();
  assert.equal(chiamate.length, 2);
  assert.equal(toast.length, 1);
  assert.equal(toast[0][0], 'error');
  assert.match(toast[0][2], /1 incassi su 4/);
});

test('la pagina Quote ha il tasto Seleziona e la barra di conferma', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /attivaSelezioneQuote\(\)/);
  assert.match(html, /confermaQuoteScelte\(\)/);
});
