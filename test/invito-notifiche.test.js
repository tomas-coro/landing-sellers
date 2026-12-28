const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const { tipoInvitoNotifiche } = require('../js/app.js');

const GIORNO = 24 * 60 * 60 * 1000;
const base = {
  verificato: true, personale: true, pushStato: 'inattivo',
  iosDaInstallare: false, rinvio: null, adesso: 100 * GIORNO
};

test('invito: telefono pronto', () => {
  assert.equal(tipoInvitoNotifiche(base), 'attiva');
});

test('invito: iPhone in Safari mostra le istruzioni anche se push risulta non supportato', () => {
  assert.equal(tipoInvitoNotifiche({ ...base, iosDaInstallare: true, pushStato: 'non-supportato' }), 'ios');
});

test('invito: nascosto se attive, bloccate, non supportate, non verificate o account admin', () => {
  for (const modifica of [
    { pushStato: 'attivo' }, { pushStato: 'bloccato' }, { pushStato: 'non-supportato' },
    { verificato: false }, { personale: false }
  ]) {
    assert.equal(tipoInvitoNotifiche({ ...base, ...modifica }), null, JSON.stringify(modifica));
  }
});

test('invito: dopo il primo "Non ora" torna solo passati 14 giorni', () => {
  const rinvio = { volte: 1, quando: base.adesso };
  assert.equal(tipoInvitoNotifiche({ ...base, rinvio, adesso: base.adesso + 14 * GIORNO - 1 }), null);
  assert.equal(tipoInvitoNotifiche({ ...base, rinvio, adesso: base.adesso + 14 * GIORNO }), 'attiva');
});

test('invito: dopo il secondo "Non ora" non torna piu', () => {
  assert.equal(tipoInvitoNotifiche({ ...base, rinvio: { volte: 2, quando: 0 } }), null);
});

test('invito: la card sta nella Home venditore, sopra Il tuo lavoro', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const home = html.indexOf('home-dashboard home-dashboard-v3');
  const invito = html.indexOf('class="inv-push"');
  assert.ok(home > 0 && invito > home && invito < html.indexOf('<section class="hl"'));
});
