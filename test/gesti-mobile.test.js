const { test } = require('node:test');
const assert = require('node:assert/strict');

const { appState } = require('../js/app.js');

const cliente = { id: 'c1', nome: 'Bar', telefono: '333 1234567' };
function stato(evento, extra = {}) {
  const s = appState();
  s.clienti = [cliente];
  s.adminClienti = [];
  s.eventiAgenda = () => evento ? [{ id: 'e1', clienteId: 'c1', clienteNome: 'Bar', ...evento }] : [];
  return Object.assign(s, extra);
}
const testi = azioni => azioni.map(a => a.testo);

test('ogni riga offre le azioni giuste, la principale per ultima', () => {
  assert.deepEqual(testi(stato({ tipo: 'contatto' }).azioniScorri('evento', 'e1')), ['Chiama', 'Domani', 'Fatto']);
  assert.deepEqual(testi(stato({ tipo: 'contatto', brief: true }).azioniScorri('evento', 'e1')), ['Chiama', 'Fatto']);
  assert.deepEqual(testi(stato({ tipo: 'rata' }).azioniScorri('evento', 'e1')), ['Chiama', 'WhatsApp', 'Incassa']);
  assert.deepEqual(testi(stato({ tipo: 'mancante' }).azioniScorri('evento', 'e1')), ['Chiama', 'WhatsApp', 'Registra']);
  assert.deepEqual(testi(stato({ tipo: 'rinnovo' }).azioniScorri('evento', 'e1')), ['Chiama', 'WhatsApp']);
  assert.deepEqual(testi(stato().azioniScorri('cliente', 'c1')), ['Altro', 'Chiama', 'WhatsApp']);
  assert.deepEqual(stato().azioniScorri('evento', 'sparito'), []);
});

test('senza telefono restano solo le azioni possibili', () => {
  const senza = { clienti: [{ id: 'c1', nome: 'Bar' }] };
  assert.deepEqual(testi(stato({ tipo: 'rata' }, senza).azioniScorri('evento', 'e1')), ['Incassa']);
  assert.deepEqual(stato({ tipo: 'rinnovo' }, senza).azioniScorri('evento', 'e1'), []);
});

test('lo scorrimento lungo vale solo per Incassa e Registra', () => {
  const { esitoScorrimento } = appState()._gestiPuri;
  const lungo = { pos: -300, base: 0, largo: 234, larghezzaRiga: 340 };
  assert.equal(esitoScorrimento({ ...lungo, lungoConsentito: true }), 'esegui');
  assert.equal(esitoScorrimento({ ...lungo, lungoConsentito: false }), 'apri');
  assert.equal(esitoScorrimento({ ...lungo, pos: -40, lungoConsentito: true }), 'chiudi');
  const lunghe = tipo => testi(stato({ tipo }).azioniScorri('evento', 'e1').filter(a => a.lungo));
  assert.deepEqual([lunghe('contatto'), lunghe('rinnovo'), lunghe('rata'), lunghe('mancante')], [[], [], ['Incassa'], ['Registra']]);
  assert.ok(stato().azioniScorri('cliente', 'c1').every(a => !a.lungo));
});

test('Domani tiene l ora del contatto, le 9 se manca, e avvisa se fallisce', async () => {
  const s = stato({ tipo: 'contatto' });
  const adesso = new Date(2026, 11, 31, 18, 0);
  const d = s.dataContattoDomani(new Date(2026, 11, 20, 15, 30).toISOString(), adesso);
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [2027, 0, 1, 15, 30]);
  assert.equal(s.dataContattoDomani(null, adesso).getHours(), 9);

  const avvisi = [];
  let ricaricati = 0;
  s.mostraToast = tipo => avvisi.push(tipo);
  s.caricaClienti = async () => { ricaricati += 1; };
  const prima = global.window;
  global.window = { supabaseClient: { rpc: async () => ({ error: { message: 'no' } }) } };
  await s.rimandaContattoDomani({ clienteId: 'c1' });
  global.window = { supabaseClient: { rpc: async () => ({ error: null }) } };
  await s.rimandaContattoDomani({ clienteId: 'c1' });
  global.window = prima;
  assert.deepEqual(avvisi, ['error', 'success']);
  assert.equal(ricaricati, 1);
});
