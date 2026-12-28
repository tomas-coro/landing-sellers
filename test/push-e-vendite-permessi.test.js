const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const leggi = (f) => fs.readFileSync(path.join(__dirname, '../supabase', f), 'utf8');
const push = leggi('migrations/20261228113213_push_solo_servizi_noti.sql');
const vendite = leggi('migrations/20261228113220_vendite_solo_clienti_visibili.sql');

const regexDb = new RegExp(push.match(/check \(endpoint ~ '(.+)'\);/)[1]);

test('endpoint push: passano solo i servizi noti', () => {
  for (const ok of [
    'https://web.push.apple.com/abc',
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc'
  ]) assert.match(ok, regexDb);
  for (const no of [
    'http://web.push.apple.com/abc',
    'https://esempio.it/abc',
    'https://fcm.googleapis.com.esempio.it/abc',
    'https://esempio.it/https://web.push.apple.com/',
    'https://web.push.apple.com@esempio.it/abc',
    'https://web.push.apple.com:8443/abc',
    'https://evilpush.apple.com/abc'
  ]) assert.doesNotMatch(no, regexDb);
});

test('la RPC usa la stessa regola del vincolo', () => {
  assert.equal(push.split(regexDb.source.replaceAll('\\/', '/')).length - 1, 2);
});

test('il controllo sul cliente visibile sta prima dell\'insert', () => {
  const controllo = vendite.indexOf('Puoi registrare vendite solo sui clienti che vedi');
  assert.ok(controllo > 0);
  assert.ok(controllo < vendite.indexOf('insert into public.vendite'));
});
