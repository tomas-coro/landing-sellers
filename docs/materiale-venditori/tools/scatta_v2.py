"""Screenshot per la guida di dicembre: app vera, dati finti, file serviti dal disco.
Uso: python3 tools/scatta_v2.py [scena ...]"""
import sys, os, copy, re, json
from datetime import date, timedelta
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'docs', 'novita-dicembre', 'tools'))
sys.dont_write_bytecode = True
from playwright.sync_api import sync_playwright
from scatta import apri
from fixtures import FIXTURES, UID, BOSS, cid, pid, oggi
from scatta_novita import serve_dal_disco

OUT = os.path.join(HERE, '..', 'img-v2')
D = "Alpine.$data(document.getElementById('app'))"
SALTO = date.today() - oggi


def sposta(x):
    if isinstance(x, dict):
        return {k: sposta(v) for k, v in x.items()}
    if isinstance(x, list):
        return [sposta(v) for v in x]
    if isinstance(x, str) and re.match(r'^\d{4}-\d{2}-\d{2}', x):
        return (date.fromisoformat(x[:10]) + SALTO).isoformat() + x[10:]
    return x


def dati(rete=False, da_conf=True):
    f = sposta(copy.deepcopy(FIXTURES))
    if not rete:
        f['rpc']['rete_vendita_albero'] = [n for n in f['rpc']['rete_vendita_albero'] if n['id'] in (UID, BOSS)]
    f['tabelle']['profili'][0]['avatar_url'] = AVATAR
    for c in f['tabelle']['clienti']:
        if c['id'] in (cid(1), cid(2)):
            c['stato'] = 'vinto'
    admin = '00000000-0000-4000-8000-0000000000aa'
    da_confermare = {pid(1), pid(4), pid(6)} if da_conf else set()
    for x in f['tabelle']['pagamenti']:
        if x['id'] in da_confermare:
            x['incassato_da'] = admin
    for x in f['tabelle']['pagamento_partecipanti']:
        if x['pagamento_id'] in da_confermare:
            x['ricevuta_il'] = None
            x['saldato'] = False
    return f


def js(pg, codice, attesa=1500):
    pg.evaluate("async()=>{const d=%s; %s}" % (D, codice))
    pg.wait_for_timeout(attesa)


QUOTE = """const r = (n, cli, imp, pct) => ({id:'q'+n, pagamento_id:'p'+n, quota_effettiva:imp, ricevuta_il:null, consegnata_il:null,
    clienteId:'c'+n, clienteNome:cli, controparteNome:'Alessandro', importoIncasso:imp, percentualeFatturata:pct, pagamenti:{incassato_da:'x'}});
  d.consegneInArrivo = []; d.quoteDaTrasferire = []; d.consegneInviate = [];
  d.trasferimentiDaConfermare = [r(1,'Studio Legale Neri',171.5,100), r(2,'Bar Centrale',315,100), r(3,'Pizzeria Da Rosa',245,0)];
  d.quoteReteDaConfermare = [];
  d.statoContratti = {p1:{venditaId:'v1', totale:498, incassato:249, mancaFatturato:249, mancaCash:0}, p2:{venditaId:'v2', totale:630, incassato:525, mancaFatturato:105, mancaCash:0}, p3:{venditaId:'v3', totale:1200, incassato:980, mancaFatturato:0, mancaCash:220}, y1:{venditaId:'v8', totale:1200, incassato:600, mancaFatturato:600, mancaCash:0}}"""

DARE = """d.quoteDaTrasferire = [{id:'x1', pagamento_id:'y1', profilo_id:'z', quota_effettiva:120, clienteId:'c8', clienteNome:'Gelateria Sole', controparteNome:'Sara Conti', profiloNome:'Sara Conti', aChiNome:'Sara Conti', importoIncasso:600, percentualeFatturata:100, pagamenti:{incassato_da:'x'}}]"""

SCENE = {
    'home': ["d.vaiHome()", QUOTE, DARE, "d.pushVerificato = false"],
    'vendita-pacchetto': ["d.apriEconomia('vendita')",
                          "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === 'Officina Verdi'), {senzaAvviso:true})"],
    'quote': ["await d.apriQuote()", QUOTE, DARE],
}

PINS = {
    'home': [('.hl-task', 'l'), ('.hl-hero-top .hl-big', 'r'), ('.hl-split .hl-box >> nth=0', 't'), ('.hl-split .hl-box >> nth=1', 't'), ('.qu strong', 'r')],
    'vendita-pacchetto': [(':text-is("Vendita")', 'su'), ('text=CANONE', 'r'), ('text=Start mensile >> nth=1', 'r'), ('text=Vedi dettagli', 'r'), ('text=Avanti', 't')],
    'quote': [('.quote-strip span', 'r'), ('.quote-sel-toggle:has-text("Registro")', 'l'), ('text=Incassati', 'l'), ('text=Seleziona', 't'), ('button:has-text("Conferma")', 't')],
}

AVATAR = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="96" height="96"%3E%3Crect width="96" height="96" fill="%23111"/%3E%3Ctext x="48" y="62" font-family="Arial" font-size="40" font-weight="700" fill="%23C8FF3D" text-anchor="middle"%3EMF%3C/text%3E%3C/svg%3E'

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        for n in sys.argv[1:] or list(SCENE):
            b, pg, log, errs = apri(p, dati())
            pg.context.route('http://localhost:8878/**', serve_dal_disco)
            pg.on('pageerror', lambda e: print('STACK', (e.stack or '')[:500]) if not globals().get('_visto') and not globals().update(_visto=1) else None)
            pg.goto('http://localhost:8878/index.html')
            pg.wait_for_timeout(3500)
            for passo in SCENE[n]:
                js(pg, passo, 1800)
            pg.screenshot(path=os.path.join(OUT, n + '.png'))
            punti = []
            for sel, lato in PINS.get(n, []):
                bb = pg.locator(sel).filter(visible=True).first.bounding_box(timeout=4000)
                x = bb['x'] + {'l': 0, 'r': bb['width'] + 14, 't': bb['width'] / 2, 'b': bb['width'] / 2, 'su': bb['width'] / 2}[lato]
                y = bb['y'] + {'l': bb['height'] / 2, 'r': bb['height'] / 2, 't': 0, 'b': bb['height'], 'su': -18}[lato]
                punti.append([round(x / 390 * 100, 2), round(y / 844 * 100, 2)])
            pj = os.path.join(OUT, 'pins.json')
            tutti = json.load(open(pj)) if os.path.exists(pj) else {}
            tutti[n] = punti
            json.dump(tutti, open(pj, 'w'), indent=1)
            alta = pg.evaluate("document.documentElement.scrollHeight")
            if alta > 900:
                pg.evaluate("window.scrollTo(0, 560)")
                pg.wait_for_timeout(700)
                pg.screenshot(path=os.path.join(OUT, n + '-giu.png'))
            print('ok', n, alta, errs[:2])
            b.close()
