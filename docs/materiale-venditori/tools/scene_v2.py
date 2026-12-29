"""Tutte le schermate della guida di dicembre. Uso: python3 tools/scene_v2.py [scena ...]"""
import sys, os, json
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scatta_v2 as S
from scatta_v2 import dati, js, serve_dal_disco, QUOTE, D, OUT
from fixtures import FIXTURES, BOSS, UID, S1, S2, cid, vid, pid
from scatta import apri
from playwright.sync_api import sync_playwright
from datetime import date

oggi = date.today()
ADMIN = '00000000-0000-4000-8000-0000000000aa'


def completi(rete=False, da_conf=True, senza_rata=False, pdf=False):
    f = dati(rete, da_conf)
    t = f['tabelle']
    if pdf:
        t['vendite'][0]['importo_vendita'] = 498
        t['clienti'][0]['importo_abbonamento'] = 0
        for x in t['pagamenti']:
            if x['id'] in (pid(1), pid(2)):
                x['importo'] = 249
    base = t['clienti'][0]
    def cliente(n, nome, ref, stato, venditore=UID, **kw):
        c = dict(base, id=cid(n), nome=nome, referente=ref, stato=stato, venditore_id=venditore, data_rinnovo=None, prossimo_contatto=None)
        c.update(kw); t['clienti'].append(c)
    t['vendite'][0]['configurazione_commerciale'] = {'formula': 'annuale', 'durata_contratto_anni': 1, 'cliente_ha_dominio': False,
        'dominio_it': 1, 'periodicita_contratto': 'annuale', 'upgrade': [], 'lingue_extra': 0, 'pagine_extra': 0, 'dominio_com': 0, 'email_5_caselle': 0}
    cliente(7, 'Palestra Nord', 'Ivo Sala', 'perso')
    t['obiettivi_venditore'] = [
        {'id': 'o1', 'profilo_id': UID, 'importo': 4000, 'tipo': 'mese', 'data_inizio': oggi.replace(day=1).isoformat(), 'data_fine': oggi.replace(day=31).isoformat(), 'ricorrente_id': None},
        {'id': 'o2', 'profilo_id': UID, 'importo': 20000, 'tipo': 'anno', 'data_inizio': '%d-01-01' % oggi.year, 'data_fine': '%d-12-31' % oggi.year, 'ricorrente_id': None}]
    t['obiettivi_ricorrenti'] = []
    if senza_rata:
        t['pagamenti'] = [x for x in t['pagamenti'] if x['id'] != pid(2)]
        t['clienti'][0]['importo_abbonamento'] = 0
    if rete:
        f['rpc']['rete_vendita_albero'] = [dict(n, livello=n['livello'] - 1, responsabile_id=None if n['id'] == UID else n['responsabile_id'])
                                           for n in f['rpc']['rete_vendita_albero'] if n['id'] != BOSS]
        f['rpc']['rete_vendita_incassi'] = [
            {'vendita_id': vid(2), 'profilo_id': UID, 'quota_effettiva': 420, 'data_pagamento': t['pagamenti'][2]['data_pagamento']},
            {'vendita_id': vid(8), 'profilo_id': S1, 'quota_effettiva': 200, 'data_pagamento': oggi.isoformat()}]
        for n, nome, ref, chi, imp in ((8, 'Gelateria Sole', 'Ada Riva', S1, 1200), (9, 'Studio Foto Luce', 'Leo Fonti', S2, 900), (10, 'Panificio Spiga', 'Nino Bo', S1, 1400)):
            cliente(n, nome, ref, 'vinto', chi)
            t['vendite'].append(dict(t['vendite'][0], id=vid(n), cliente_id=cid(n), venditore_id=chi, creato_da=chi, importo_vendita=imp,
                                     data_vendita=t['vendite'][0]['data_vendita'], pagamenti=[{'importo': imp / 2, 'stato': 'incassato'}]))
    return f


def sel(nome):
    return ["d.apriEconomia('vendita')", "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === '%s'), {senzaAvviso:true})" % nome]


REGISTRO = """const io = d.sessione.user.id, al = '00000000-0000-4000-8000-0000000000aa';
  const r = (id, da, a, imp, cli, serv, pagato, cons, ric) => ({id, profilo_id:a, quota_effettiva:imp, pagamento_id:'p'+id, consegnata_il:cons, ricevuta_il:ric,
    pagamenti:{incassato_da:da, data_pagamento:pagato, vendite:{cliente_id:'c'+id, stato:'attiva', servizio:serv, clienti:{nome:cli}}}});
  d.registroErrore = '';
  d.registroMovimenti = d._registroPuri.componiMovimenti([
    r(1, al, io, 245, 'Pizzeria Da Rosa', 'Sito Start + dominio', '2026-12-15', '2026-12-16T10:00:00Z', null),
    r(2, al, io, 315, 'Bar Centrale', 'Sito Pro', '2026-12-05', '2026-12-06T10:00:00Z', null),
    r(4, al, io, 171.5, 'Studio Legale Neri', 'Sito Start', '2026-12-14', '2026-12-15T10:00:00Z', null),
    r(3, al, io, 420, 'Fitness Box', 'Sito Start annuale', '2026-11-16', '2026-11-18T10:00:00Z', '2026-11-19T10:00:00Z')].map(x => ({...x, percentualeFatturata: x.id === 1 ? 0 : 100})))"""

SCHEDA = "d.apriScheda('%s')" % cid(1)
SCENE = {
    'nav-menu': ["d.vaiHome()", "d.menuAzioneAperto = true"],
    'ricerca': ["d.vaiHome()", "d.apriRicerca()"],
    'notifiche': ["d.vaiHome()", QUOTE, "window.WebPush.isIOS = () => false; d.invitoRinvio = null; d.pushStato = 'inattivo'; d.pushVerificato = false; await d.$nextTick(); d.pushVerificato = true"],
    'promemoria': ["await d.apriModificaCliente('%s')" % cid(1),
                   "d.nuovoClienteForm.data_attivazione = new Date().toISOString().slice(0,10); d.nuovoClienteForm.periodicita_contratto = 'annuale'; d.setModalitaNotificaRinnovo('annuale'); d.nuovoClienteForm.giorni_preavviso_notifica = 7; d.aggiornaPreviewRinnovo()",
                   "document.querySelector('.renewal-alert-config').scrollIntoView({block:'center'})"],
    'obiettivi': ["await d.apriObiettivi()"],
    'agenda': ["await d.apriAgenda()", "d.trasferimentiDaConfermare = []; d.quoteReteDaConfermare = []; d.consegneInArrivo = []"],
    'clienti': ["d.apriClienti()"],
    'mancati': ["d.apriClienti()", "d.clientiImpostaFiltro('mancati')"],
    'cestino': ["await d.apriCestino()", "d.cestino = [Object.assign({}, d.clienti.find(c => c.nome === 'Palestra Nord'), {cancellato_il: new Date(Date.now() - 3*864e5).toISOString()})]"],
    'nuovo-cliente': ["await d.vaiNuovoCliente()"],
    'scheda': [SCHEDA],
    'scheda-contratto': [SCHEDA, "d.apriFoglioScheda('contratto')"],
    'scheda-soldi': [SCHEDA, "d.apriFoglioScheda('soldi')"],
    'vendita-1': ["d.apriEconomia('vendita')"],
    'vendita-extra': sel('Officina Verdi') + ["d.apriSezioneVendita('extra')"],
    'vendita-sconto': sel('Officina Verdi') + ["d.apriSezioneVendita('sconto')"],
    'vendita-3': sel('Officina Verdi') + ["d.vaiAlPassoVendita(3)"],
    'vendita-5': sel('Officina Verdi') + ["d.vaiAlPassoVendita(5)"],
    'vendita-6': sel('Officina Verdi') + ["d.vaiAlPassoVendita(6)"],
    'pdf': [SCHEDA, "d.apriFoglioScheda('contratto')"],
    'pagine': [SCHEDA, "await d.iniziaAggiuntaPagineProdotto()", "d.setQuantitaExtraVendita('pagine_prodotto', 9, 500)"],
    'incasso': ["d.apriIncasso()"],
    'incasso-cliente': ["d.apriEconomia('incasso')", "d.selezionaClienteEconomia(d.clienti.find(c => c.nome === 'Pizzeria Da Rosa'), {senzaAvviso:true})", "await d.selezionaVenditaIncasso('%s')" % vid(1)],
    'incassi': ["await d.apriIncassato()"],
    'registro': ["await d.apriQuote()", "await d.apriRegistro()", REGISTRO],
    'rete': ["await d.apriRete()"],
    'rete-venditore': ["await d.apriRete()", "await d.apriSchedaVenditore('%s')" % S1],
    'rete-quote': ["await d.apriQuote()", QUOTE + """; d.trasferimentiDaConfermare = [];
        d.quoteDaTrasferire = [{id:'x1', pagamento_id:'y1', profilo_id:'%s', quota_effettiva:120, clienteId:'c8', clienteNome:'Gelateria Sole', controparteNome:'Sara Conti', profiloNome:'Sara Conti', aChiNome:'Sara Conti', importoIncasso:600, percentualeFatturata:100, pagamenti:{incassato_da:'x'}}]""" % S1],
    'home-siti': ["d.vaiHome()", QUOTE],
    'vendita-4': sel('Officina Verdi') + ["d.vaiAlPassoVendita(4)"],
    'foglio-pagine': [SCHEDA, "d.apriFoglioScheda('contratto')"],
    'profilo': ["await d.apriProfilo()", QUOTE + "; d.aggiornamentoStato = 'aggiornato'"],
}
RETE = {'rete', 'rete-venditore', 'rete-quote'}
GIU = {'vendita-4', 'foglio-pagine', 'incasso-cliente', 'profilo', 'scheda-contratto', 'vendita-extra', 'vendita-sconto', 'agenda', 'clienti', 'pagine', 'nuovo-cliente', 'vendita-5', 'vendita-6', 'registro', 'rete', 'incassi'}

if __name__ == '__main__':
    with sync_playwright() as p:
        for n in sys.argv[1:] or list(SCENE):
            b, pg, log, errs = apri(p, completi(n in RETE, n != 'agenda', n.startswith('incasso'), n == 'pdf'))
            pg.context.route('http://localhost:8878/**', serve_dal_disco)
            try:
                pg.goto('http://localhost:8878/index.html')
                pg.wait_for_timeout(3200)
                for passo in SCENE[n]:
                    js(pg, passo, 1600)
                if n == 'pdf':
                    pg.locator('button:has-text("Genera PDF")').filter(visible=True).first.click(); pg.wait_for_timeout(1200)
                    js(pg, "await d.generaPdfRiepilogo()", 2500)
                if n == 'incasso-cliente':
                    print(pg.evaluate("()=>{const d=%s; return JSON.stringify([d.residuoCliente(), d.totaleVenditaCliente(), d.pagamentiCliente.map(p=>[p.stato,p.importo]), d.venditeClienteIncasso.length])}" % D))
                    pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(900)
                if n == 'foglio-pagine':
                    pg.locator('button:has-text("Aggiungi pagine prodotto")').filter(visible=True).first.click(); pg.wait_for_timeout(2500)
                if n == 'incassi':
                    pg.locator('button:text-is("Tutto")').filter(visible=True).first.click(); pg.wait_for_timeout(1500)
                if n == 'home-siti':
                    pg.locator('.hl-clienti').evaluate("e=>e.scrollIntoView({block:'center'})"); pg.wait_for_timeout(900)
                pg.screenshot(path=os.path.join(OUT, n + '.png'))
                if n == 'pdf':
                    with pg.expect_download(timeout=8000) as dl:
                        pg.locator('button:has-text("Scarica")').filter(visible=True).first.click()
                    dl.value.save_as(os.path.join(OUT, 'riepilogo.pdf'))
                if n in GIU:
                    pg.mouse.move(195, 500)
                    cdp = pg.context.new_cdp_session(pg)
                    cdp.send('Input.synthesizeScrollGesture', {'x': 195, 'y': 600, 'yDistance': -480, 'speed': 2000, 'gestureSourceType': 'touch'})
                    pg.wait_for_timeout(900)
                    pg.screenshot(path=os.path.join(OUT, n + '-giu.png'))
                print('ok', n)
            except Exception as e:
                print('ERR', n, str(e).split('\n')[0][:220])
            b.close()
        if not sys.argv[1:] or 'login' in sys.argv[1:]:
            b = p.chromium.launch(executable_path='/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', headless=True)
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True, locale='it-IT')
            ctx.route('**/*.supabase.co/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{}'))
            ctx.route('http://localhost:8878/**', serve_dal_disco)
            pg = ctx.new_page(); pg.goto('http://localhost:8878/index.html'); pg.wait_for_timeout(3000)
            pg.screenshot(path=os.path.join(OUT, 'login.png')); print('ok login'); b.close()
