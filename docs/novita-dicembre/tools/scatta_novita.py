"""Screenshot delle novita di dicembre dall'app VERA con dati finti.
Nessun server: i file di landing-sellers vengono serviti da Playwright direttamente dal disco
e le chiamate a Supabase sono intercettate (fixtures della guida di novembre, nessun dato reale).
Per ogni scena salva anche i punti dei pallini numerati (img/pins.json), calcolati sugli elementi veri.
Uso: python3 scatta_novita.py [nome ...]"""
import sys, os, copy, json, mimetypes
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'docs', 'materiale-venditori', 'tools'))
from playwright.sync_api import sync_playwright
from scatta import apri
from fixtures import FIXTURES, cid, vid, gg

OUT = os.path.join(HERE, '..', 'img')
PINS = os.path.join(OUT, 'pins.json')
D = "Alpine.$data(document.getElementById('app'))"
W, H = 390, 844

OGGI = '2026-12-11'
RINNOVO = '2027-03-11'


def fixtures_novita(ventina=False):
    """ventina=False: Pizzeria Da Rosa ha 10 pagine create oggi (rinnovo tra 3 mesi: 30 euro).
    ventina=True: ha gia' 20 pagine, per l'esempio 20 + 10 = 105 euro."""
    f = copy.deepcopy(FIXTURES)
    for c in f['tabelle']['clienti']:
        if c['id'] == cid(1):
            c['data_rinnovo'] = RINNOVO
    for v in f['tabelle']['vendite']:
        if v['id'] == vid(1):
            cfg = {'nome_vendita': 'Sito Start + dominio'}
            if ventina:
                cfg['pagine_prodotto_lotti'] = [
                    {'data': '2026-10-25', 'pagine': 20, 'segmenti': [{'pagine': 20, 'prezzoMensile': 1}]}
                ]
            v['configurazione_commerciale'] = cfg
    if not ventina:
        f['tabelle']['vendite'].append({
            'id': vid(9), 'cliente_id': cid(1), 'venditore_id': FIXTURES['tabelle']['vendite'][0]['venditore_id'],
            'servizio': 'Pagine prodotto', 'importo_vendita': 120, 'stato': 'attiva',
            'creato_il': OGGI + 'T10:00:00+00:00', 'data_vendita': OGGI,
            'configurazione_commerciale': {
                'tipo': 'pagine_prodotto',
                'pagine_prodotto_lotti': [
                    {'data': OGGI, 'pagine': 10, 'segmenti': [{'pagine': 10, 'prezzoMensile': 1}]}
                ]
            }
        })
    return f


def serve_dal_disco(route):
    url = route.request.url
    percorso = url.split('localhost:8878/', 1)[1].split('?', 1)[0] or 'index.html'
    file = os.path.join(ROOT, percorso)
    if not os.path.isfile(file):
        return route.fulfill(status=404, body='')
    tipo = mimetypes.guess_type(file)[0] or 'application/octet-stream'
    route.fulfill(status=200, content_type=tipo, body=open(file, 'rb').read())


def pronta(p, ventina=False):
    b, pg, log, errs = apri(p, fixtures_novita(ventina))
    pg.context.route('http://localhost:8878/**', serve_dal_disco)
    pg.goto('http://localhost:8878/index.html')
    pg.wait_for_timeout(3500)
    return b, pg, errs


def js(pg, codice, attesa=1500):
    pg.evaluate("async()=>{const d=%s; %s}" % (D, codice))
    pg.wait_for_timeout(attesa)


def porta_in_vista(pg, testo):
    pg.locator('text=' + testo).filter(visible=True).first.evaluate(
        "e=>e.scrollIntoView({block:'center'})")
    pg.wait_for_timeout(700)


def punto(pg, testo, dove='left', nth='first', dx=0, dy=0):
    """Centro del pallino (frazioni 0-1 dello schermo) accanto all'elemento che contiene `testo`."""
    loc = pg.locator('text=' + testo).filter(visible=True)
    el = loc.first if nth == 'first' else loc.last
    box = el.bounding_box()
    if dove == 'frac':
        return [dx, dy]
    if dove == 'left':
        x, y = box['x'] - 16, box['y'] + box['height'] / 2
    elif dove == 'right':
        x, y = box['x'] + box['width'] + 16, box['y'] + box['height'] / 2
    elif dove == 'above':
        x, y = box['x'] + box['width'] / 2, box['y'] - 4
    else:
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    return [round((x + dx) / W, 4), round((y + dy) / H, 4)]


def scatta(pg, nome, pallini=()):
    pg.screenshot(path=os.path.join(OUT, nome + '.png'))
    punti = [punto(pg, testo, **opz) for testo, opz in pallini]
    dati = json.load(open(PINS)) if os.path.exists(PINS) else {}
    dati[nome] = punti
    json.dump(dati, open(PINS, 'w'), indent=1)
    print('ok', nome, punti)


SCENE = {}


def scena(nome):
    def deco(f):
        SCENE[nome] = f
        return f
    return deco


def scegli(pg, nome):
    js(pg, "d.apriEconomia('vendita')")
    js(pg, "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === '%s'), {senzaAvviso:true})" % nome, 1800)


@scena('n1-nav-menu')
def _(pg):
    js(pg, "d.vaiHome(); d.menuAzioneAperto = true")
    scatta(pg, 'n1-nav-menu', [
        ('Home', {'dove': 'above', 'nth': 'last', 'dy': -34}),
        ('Registra vendita', {'dove': 'right'}),
        ('9+', {'dove': 'right', 'dx': 4}),
    ])


@scena('n2-cliente')
def _(pg):
    js(pg, "d.apriEconomia('vendita')")
    js(pg, "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === 'Pizzeria Da Rosa'), {senzaAvviso:true, restaNelPasso:true})", 1800)
    scatta(pg, 'n2-cliente', [
        ('Da Rosa', {'dove': 'frac', 'dx': 0.455, 'dy': 0.275}),
        ('VENDITE ATTIVE', {'dove': 'frac', 'dx': 0.50, 'dy': 0.371}),
    ])


@scena('n2b-cliente-nuovo')
def _(pg):
    js(pg, "d.apriEconomia('vendita')")
    js(pg, "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === 'Dentista Sorrisi'), {senzaAvviso:true, restaNelPasso:true})", 1800)
    scatta(pg, 'n2b-cliente-nuovo', [
        ('Nessuna vendita attiva', {'dove': 'left'}),
    ])


@scena('n3-extra-pagine')
def _(pg):
    scegli(pg, 'Officina Verdi')
    js(pg, "d.apriSezioneVendita('extra')", 800)
    js(pg, "d.setQuantitaExtraVendita('pagine_prodotto', 30, 500)", 800)
    porta_in_vista(pg, 'Pagine prodotto')
    scatta(pg, 'n3-extra-pagine')


@scena('n4-sconto')
def _(pg):
    scegli(pg, 'Officina Verdi')
    js(pg, "d.setDurataContrattoVendita(2); d.apriSezioneVendita('sconto')", 1000)
    porta_in_vista(pg, 'Sul contratto')
    scatta(pg, 'n4-sconto', [
        ('Sul contratto', {'dove': 'left', 'dx': 4}),
        ('€/mese', {'dove': 'left', 'dx': -4}),
        ('2 anni', {'dove': 'frac', 'dx': 0.38, 'dy': 0.1695}),
    ])


@scena('n5-contratto')
def _(pg):
    scegli(pg, 'Officina Verdi')
    js(pg, "d.apriSezioneVendita('contratto')", 800)
    porta_in_vista(pg, 'Scade il')
    scatta(pg, 'n5-contratto', [
        ('Data inizio', {'dove': 'left'}),
        ('Scade il', {'dove': 'left', 'dx': 4}),
        ('Nome vendita', {'dove': 'left'}),
    ])


@scena('n6-scheda-pagine')
def _(pg):
    js(pg, "d.apriScheda('%s')" % cid(1), 1800)
    js(pg, "d.apriFoglioScheda('contratto')", 1000)
    porta_in_vista(pg, 'Pagine prodotto')
    scatta(pg, 'n6-scheda-pagine', [
        ('10 pagine', {'dove': 'left', 'dx': 10}),
        ('Al rinnovo del', {'dove': 'left', 'dx': 10}),
        ('3 mesi', {'dove': 'left'}),
    ])


@scena('n6b-scheda-admin')
def _(pg):
    js(pg, "d.isAdmin = true")
    js(pg, "d.apriScheda('%s')" % cid(1), 1800)
    js(pg, "d.apriFoglioScheda('contratto')", 1000)
    porta_in_vista(pg, 'Aggiungi pagine prodotto')
    scatta(pg, 'n6b-scheda-admin', [
        ('Aggiungi pagine prodotto', {'dove': 'frac', 'dx': 0.09, 'dy': 0.621}),
        ('Annulla aggiunta', {'dove': 'left'}),
        ('10 pagine', {'dove': 'left', 'dx': 10}),
    ])


@scena('n7-aggiungi-pagine')
def _(pg):
    js(pg, "d.apriScheda('%s')" % cid(1), 1800)
    js(pg, "await d.iniziaAggiuntaPagineProdotto()", 1800)
    js(pg, "d.setQuantitaExtraVendita('pagine_prodotto', 9, 500)", 1000)
    scatta(pg, 'n7-aggiungi-pagine', [
        ('Quante pagine', {'dove': 'left'}),
        ('al mese =', {'dove': 'left'}),
        ('TOTALE', {'dove': 'left', 'dx': 8}),
    ])


@scena('n8-incassi')
def _(pg):
    js(pg, "d.apriScheda('%s')" % cid(1), 1800)
    js(pg, """const b = d.pagamentiCliente.find(p => p.stato === 'incassato') || d.pagamentiCliente[0];
      d.pagamentiCliente = [
        {...b, id:'demo-1', importo:400, metodo:'Bonifico', stato:'incassato', data_pagamento:'2026-12-21', quote_trasferimento:[]},
        {...b, id:'demo-2', importo:300, metodo:'Contanti', stato:'incassato', data_pagamento:'2026-12-22', quote_trasferimento:[]}
      ]""", 600)
    js(pg, "d.apriFoglioScheda('soldi')", 1000)
    porta_in_vista(pg, 'Storico')
    scatta(pg, 'n8-incassi', [
        ('FATTURATO', {'dove': 'left', 'dx': -6}),
        ('CASH', {'dove': 'left', 'dx': -6}),
    ])


@scena('n9-quote')
def _(pg):
    js(pg, "await d.apriQuote()", 1500)
    js(pg, """const riga = (n, cli, imp, pct) => ({id:'q'+n, pagamento_id:'p'+n, quota_effettiva:imp, ricevuta_il:null, consegnata_il:null,
        clienteId:'c'+n, clienteNome:cli, controparteNome:'Alessandro', importoIncasso:imp, percentualeFatturata:pct,
        pagamenti:{incassato_da:'x'}});
      d.consegneInArrivo = [];
      d.trasferimentiDaConfermare = [riga(1,'Studio Bianchi',46.92,0), riga(2,'Officina Verdi',79.2,100), riga(3,'Pizzeria Da Rosa',79.24,100), riga(4,'Dentista Sorrisi',37.33,100)]
      d.quoteDaTrasferire = []; d.consegneInviate = []""", 1200)
    scatta(pg, 'n9-quote', [
        ('Registro quote', {'dove': 'frac', 'dx': 0.04, 'dy': 0.654}),
        ('Registro quote', {'dove': 'frac', 'dx': 0.04, 'dy': 0.787}),
    ])


@scena('n10-registro')
def _(pg):
    js(pg, "await d.apriQuote()", 1500)
    js(pg, "await d.apriRegistro()", 1500)
    js(pg, """const io = d.sessione.user.id, boss = '00000000-0000-4000-8000-0000000000aa', t = '00000000-0000-4000-8000-0000000000bb';
      const riga = (id, da, a, imp, cli, serv, pagato, consegnata, ricevuta) => ({id, profilo_id:a, quota_effettiva:imp,
        pagamento_id:'p'+id, consegnata_il:consegnata, ricevuta_il:ricevuta,
        pagamenti:{incassato_da:da, data_pagamento:pagato, vendite:{cliente_id:'c'+id, stato:'attiva', servizio:serv, clienti:{nome:cli}}}});
      d.registroErrore = '';
      d.registroMovimenti = d._registroPuri.componiMovimenti([
        riga(1, boss, io, 245, 'Officina Verdi', 'Sito Start', '2026-12-21', null, null),
        riga(2, io, t, 79.2, 'Pizzeria Da Rosa', 'Sito Start + dominio', '2026-12-18', null, null),
        riga(3, boss, io, 420, 'Fitness Box', 'Sito Start annuale', '2026-12-10', '2026-12-12T10:00:00Z', '2026-12-13T10:00:00Z'),
        riga(4, io, boss, 315, 'Bar Centrale', 'Sito Pro + 4 pagine', '2026-11-25', '2026-11-27T10:00:00Z', '2026-11-28T10:00:00Z')])""", 1200)
    scatta(pg, 'n10-registro', [
        ('Registro quote', {'dove': 'frac', 'dx': 0.03, 'dy': 0.2026}),
        ('Ricevute', {'dove': 'left', 'dx': 4}),
        ('Registro quote', {'dove': 'frac', 'dx': 0.03, 'dy': 0.625}),
    ])


@scena('n11-scorri')
def _(pg):
    js(pg, "d.view = 'agenda'", 4000)
    riga = pg.locator('[data-scorri="evento"]').filter(visible=True).filter(has_text='Rata').first
    riga.evaluate("e=>e.scrollIntoView({block:'center'})")
    pg.wait_for_timeout(700)
    b = riga.bounding_box()
    x, y = b['x'] + b['width'] * .8, b['y'] + b['height'] / 2
    cdp = pg.context.new_cdp_session(pg)
    tocco = lambda tipo, px: cdp.send('Input.dispatchTouchEvent', {'type': tipo, 'touchPoints': [] if px is None else [{'x': px, 'y': y}]})
    tocco('touchStart', x)
    for i in range(1, 13):
        tocco('touchMove', x - i * 14)
        pg.wait_for_timeout(20)
    tocco('touchEnd', None)
    pg.wait_for_timeout(900)
    scatta(pg, 'n11-scorri', [
        ('Chiama', {'dove': 'frac', 'dx': 0.08, 'dy': 0.50}),
    ])


VENTINA = {'n7-aggiungi-pagine'}

if __name__ == '__main__':
    voluti = sys.argv[1:] or list(SCENE)
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        for n in voluti:
            b, pg, errs = pronta(p, ventina=n in VENTINA)
            try:
                SCENE[n](pg)
            except Exception as e:
                print('ERR', n, str(e)[:300])
            b.close()
