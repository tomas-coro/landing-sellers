const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const {
  periodoCalendario, nomePeriodo, statoObiettivo, mesiMancantiRegola, validaNuovoObiettivo
} = require('../js/app-obiettivi.js');
const { vendutoNelPeriodo, appState } = require('../js/app.js');

test('periodi di calendario: mese, trimestre, semestre, anno', () => {
  assert.deepEqual(periodoCalendario('mese', '2026-02-10'), { inizio: '2026-02-01', fine: '2026-02-28' });
  assert.deepEqual(periodoCalendario('trimestre', '2026-12-18'), { inizio: '2026-10-01', fine: '2026-12-31' });
  assert.deepEqual(periodoCalendario('semestre', '2026-06-30'), { inizio: '2026-01-01', fine: '2026-06-30' });
  assert.deepEqual(periodoCalendario('anno', '2026-12-18'), { inizio: '2026-01-01', fine: '2026-12-31' });
  assert.equal(periodoCalendario('date', '2026-12-18'), null);
});

test('nome del periodo leggibile', () => {
  assert.equal(nomePeriodo('mese', '2026-12-01', '2026-12-31'), 'Dicembre 2026');
  assert.equal(nomePeriodo('trimestre', '2026-10-01', '2026-12-31'), '4° trimestre 2026');
  assert.equal(nomePeriodo('date', '2026-12-18', '2027-01-31'), 'Dal 18/12/2026 al 31/01/2027');
});

test('stato: in corso, raggiunto con periodo aperto, chiuso raggiunto/non raggiunto, programmato', () => {
  const ob = { importo: 1000, data_inizio: '2026-12-01', data_fine: '2026-12-31' };
  assert.equal(statoObiettivo(ob, 640, '2026-12-18').stato, 'in_corso');
  assert.equal(statoObiettivo(ob, 640, '2026-12-18').percentuale, 64);
  assert.equal(statoObiettivo(ob, 640, '2026-12-18').giorniResidui, 13);
  const hit = statoObiettivo(ob, 1200, '2026-12-18');
  assert.equal(hit.stato, 'in_corso');
  assert.equal(hit.raggiunto, true);
  assert.equal(hit.barra, 100);
  assert.equal(statoObiettivo(ob, 1000, '2027-01-01').stato, 'raggiunto');
  assert.equal(statoObiettivo(ob, 999, '2027-01-01').stato, 'non_raggiunto');
  assert.equal(statoObiettivo(ob, 0, '2026-11-20').stato, 'programmato');
});

test('ricorrenza: crea i mesi mancanti fino a oggi, senza duplicare', () => {
  const regola = { id: 'r1', attiva: true, dal: '2026-10-01' };
  const esistenti = [{ ricorrente_id: 'r1', data_inizio: '2026-10-01' }];
  const mancanti = mesiMancantiRegola(regola, esistenti, '2026-12-18');
  assert.deepEqual(mancanti.map(m => m.inizio), ['2026-11-01', '2026-12-01']);
  assert.equal(mancanti[1].fine, '2026-12-31');
  assert.deepEqual(mesiMancantiRegola({ ...regola, attiva: false }, [], '2026-12-18'), []);
});

test('ricorrenza: recupera al massimo 12 mesi', () => {
  const mancanti = mesiMancantiRegola({ id: 'r1', attiva: true, dal: '2020-01-01' }, [], '2026-12-18');
  assert.equal(mancanti.length, 12);
  assert.equal(mancanti[0].inizio, '2026-01-01');
});

test('validazione nuovo obiettivo', () => {
  const oggi = '2026-12-18';
  assert.ok(validaNuovoObiettivo({ importo: '', tipo: 'mese' }, oggi).errore);
  assert.ok(validaNuovoObiettivo({ importo: '0', tipo: 'mese' }, oggi).errore);
  assert.ok(validaNuovoObiettivo({ importo: '500', tipo: 'date', inizio: '2026-12-20', fine: '2026-12-10' }, oggi).errore);
  const ok = validaNuovoObiettivo({ importo: '1000,5', tipo: 'mese', ripeti: true }, oggi);
  assert.equal(ok.importo, 1000.5);
  assert.equal(ok.ricorrente, true);
  assert.equal(ok.inizio, '2026-12-01');
  const trim = validaNuovoObiettivo({ importo: '4500', tipo: 'trimestre', ripeti: true }, oggi);
  assert.equal(trim.ricorrente, false);
});

test('venduto nel periodo: solo vendite attive proprie con data dentro gli estremi', () => {
  const vendite = [
    { id: 'a', cliente_id: 'c1', importo_vendita: 500, stato: 'attiva', venditore_id: 'me', data_vendita: '2026-12-01' },
    { id: 'b', cliente_id: 'c2', importo_vendita: 300, stato: 'attiva', venditore_id: 'me', data_vendita: '2026-12-31' },
    { id: 'c', cliente_id: 'c3', importo_vendita: 900, stato: 'attiva', venditore_id: 'me', data_vendita: '2026-11-30' },
    { id: 'd', cliente_id: 'c4', importo_vendita: 700, stato: 'annullata', venditore_id: 'me', data_vendita: '2026-12-10' },
    { id: 'e', cliente_id: 'c5', importo_vendita: 400, stato: 'attiva', venditore_id: 'altro', data_vendita: '2026-12-10' }
  ];
  assert.equal(vendutoNelPeriodo(vendite, {}, 'me', '2026-12-01', '2026-12-31'), 800);
  assert.equal(vendutoNelPeriodo(vendite, {}, 'me', '2026-11-01', '2026-11-30'), 900);
});

test('stato dell app: obiettivi attivi e chiusi separati, riepilogo coerente', () => {
  const s = appState();
  s.sessione = { user: { id: 'me' } };
  s.clienti = [];
  s.dataISOOggi = () => '2026-12-18';
  s.venditeProprieObiettivi = [
    { id: 'a', cliente_id: 'c1', importo_vendita: 640, stato: 'attiva', venditore_id: 'me', data_vendita: '2026-12-05' },
    { id: 'b', cliente_id: 'c2', importo_vendita: 1320, stato: 'attiva', venditore_id: 'me', data_vendita: '2026-11-05' }
  ];
  s.obiettivi = [
    { id: '1', importo: 1000, tipo: 'mese', data_inizio: '2026-12-01', data_fine: '2026-12-31', ricorrente_id: 'r' },
    { id: '2', importo: 1000, tipo: 'mese', data_inizio: '2026-11-01', data_fine: '2026-11-30', ricorrente_id: 'r' },
    { id: '3', importo: 5000, tipo: 'mese', data_inizio: '2026-10-01', data_fine: '2026-10-31', ricorrente_id: null }
  ];
  const attivi = s.obiettiviAttivi();
  assert.equal(attivi.length, 1);
  assert.equal(attivi[0].venduto, 640);
  assert.equal(attivi[0].percentuale, 64);
  assert.deepEqual(s.obiettiviChiusi().map(o => o.stato), ['raggiunto', 'non_raggiunto']);
  assert.deepEqual(s.riepilogoObiettivi(), { totale: 2, raggiunti: 1 });
});

test('migrazione: policy solo proprietario, nessun admin, nessun accesso anon', () => {
  const sql = fs.readFileSync('supabase/migrations/20261218140000_obiettivi_venditore.sql', 'utf8');
  assert.ok(/enable row level security/.test(sql));
  assert.ok(!/is_admin|ruolo\s*=\s*'admin'|security definer/i.test(sql.replace(/^--.*$/gm, '')));
  assert.ok(/revoke all on public\.obiettivi_venditore from public, anon/.test(sql));
  assert.equal((sql.match(/profilo_id = \(select auth\.uid\(\)\)/g) || []).length >= 4, true);
});

test('admin: carica le proprie vendite e gli obiettivi senza passare dalle statistiche venditore', async () => {
  const chiamate = [];
  const finto = tabella => {
    const q = {
      select() { return q; },
      eq(campo, valore) { chiamate.push([tabella, campo, valore]); return q; },
      order() { return q; },
      then(ok) {
        const dati = tabella === 'vendite'
          ? [{ id: 'a', cliente_id: 'c', importo_vendita: 800, stato: 'attiva', venditore_id: 'tomas', data_vendita: '2026-12-02' }]
          : [];
        return Promise.resolve({ data: dati, error: null }).then(ok);
      }
    };
    return q;
  };
  global.window = { supabaseClient: { from: finto } };
  try {
    const s = appState();
    s.sessione = { user: { id: 'tomas' } };
    s.profilo = { ruolo: 'admin' };
    s.dataISOOggi = () => '2026-12-18';
    assert.equal(s.venditeObiettiviPronte, false);
    await s.caricaObiettiviAdmin();
    assert.equal(s.venditeObiettiviPronte, true);
    assert.equal(s.venditeProprieObiettivi.length, 1);
    assert.ok(chiamate.some(c => c[0] === 'vendite' && c[1] === 'venditore_id' && c[2] === 'tomas'));
    assert.equal(s.vedeObiettivi(), true);
  } finally {
    delete global.window;
  }
});

test('Home admin: la sezione obiettivi si mostra quando le sue vendite sono pronte', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(/ob-home ob-home-admin"[^>]*x-show="vedeObiettivi\(\) && venditeObiettiviPronte"/.test(html));
});

test('gli obiettivi li vedono tutti, anche chi ha ruolo developer (Tomas)', () => {
  const s = appState();
  s.sessione = { user: { id: 'tomas' } };
  ['developer', 'admin', 'venditore'].forEach(ruolo => {
    s.profilo = { ruolo };
    assert.equal(s.vedeObiettivi(), true, ruolo);
  });
});
