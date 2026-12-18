const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const sql = fs.readFileSync('supabase/migrations/20261218100000_stato_produzione_per_sito.sql', 'utf8');

test('la colonna stato produzione sui siti accetta solo i tre stati', () => {
  assert.match(sql, /add column if not exists stato_produzione text/);
  assert.match(sql, /'da_avviare', 'in_lavorazione', 'pubblicato'/);
});

test('le aggiunte di pagine prodotto non diventano mai siti', () => {
  const occorrenze = sql.match(/<> 'pagine_prodotto'/g) || [];
  assert.ok(occorrenze.length >= 6, 'ogni scrittura sui siti esclude le pagine_prodotto');
});

test('i nuovi contratti partono da "da avviare" con un trigger', () => {
  assert.match(sql, /before insert on public\.vendite/);
  assert.match(sql, /new\.stato_produzione := 'da_avviare'/);
});

test('la modifica di un contratto fa ereditare lo stato al nuovo', () => {
  const corpo = sql.slice(sql.indexOf('create or replace function public.sostituisci_vendita'));
  assert.match(corpo, /v\.stato_produzione\s*\n\s*into v_vendita_id, v_cliente_id, v_stato_produzione/);
  assert.match(corpo, /set stato_produzione = v_stato_produzione/);
});

test('lo stato del cliente si ricalcola dai siti e non e richiamabile dall app', () => {
  assert.match(sql, /revoke all on function public\.ricalcola_stato_cliente_da_siti\(uuid\)\s*\nfrom public, anon, authenticated/);
  assert.match(sql, /when v_pubblicati = v_totale then 'completato'/);
});

test('cambiare lo stato di un sito e permesso solo a chi gestisce il cliente', () => {
  const corpo = sql.slice(
    sql.indexOf('create or replace function public.imposta_stato_produzione_vendita'),
    sql.indexOf('create or replace function public.elenca_siti_cliente')
  );
  assert.match(corpo, /auth\.uid\(\) is null/);
  assert.match(corpo, /public\.is_admin\(\)/);
  assert.match(corpo, /'referente', 'produzione'/);
  assert.match(corpo, /for update of v/);
});

test('l elenco siti per lo script e riservato ad admin, referente e produzione', () => {
  const corpo = sql.slice(sql.indexOf('create or replace function public.elenca_siti_cliente'));
  assert.match(corpo, /Elenco siti non consentito/);
  assert.match(corpo, /c\.cancellato_il is null/);
});
