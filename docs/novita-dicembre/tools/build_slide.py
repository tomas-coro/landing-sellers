"""Costruisce novita-slide.html (14 slide 1920x1080) dal modello base-slide.html:
sostituisce i telefoni "schema illustrativo" con gli screenshot veri e i pallini numerati veri (img/pins.json).
Uso: python3 build_slide.py"""
import os, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.join(HERE, '..', 'base-slide.html')
OUT = os.path.join(HERE, '..', 'novita-slide.html')
PINS = json.load(open(os.path.join(HERE, '..', 'img', 'pins.json')))

CSS = """
.phone{width:auto;max-height:none;padding:9px}
.screen{width:auto;height:100%;aspect-ratio:1170/2532;flex:none;overflow:visible;display:block;background:transparent}
.screen img{position:static;width:auto;height:100%;object-fit:fill;border-radius:32px;display:block}
.pin{position:absolute;z-index:4;transform:translate(-50%,-50%);width:32px;height:32px;border-radius:50%;background:var(--lime);color:#111;border:3px solid #111;font-weight:800;font-size:17px;line-height:1;display:flex;align-items:center;justify-content:center}
.phone-area.due{gap:40px}
.overview .card:last-child{grid-column:auto}
.phone-area .phone-caption{white-space:nowrap}
.split.largo{grid-template-columns:minmax(0,1fr) 660px}
.split.largo.left{grid-template-columns:660px minmax(0,1fr)}
"""


LATI = {
    'n1-nav-menu': 'lrr', 'n2-cliente': 'll', 'n2b-cliente-nuovo': 'l', 'n5-contratto': 'lll',
    'n4-sconto': 'lrl', 'n8-incassi': 'll', 'n9-quote': 'll', 'n6-scheda-pagine': 'llr', 'n6b-scheda-admin': 'lrl', 'n7-aggiungi-pagine': 'lll', 'n10-registro': 'lll', 'n11-scorri': 'l',
}


def telefono(img, alt, chiave):
    lati = LATI.get(chiave, '')
    pallini = ''.join(
        '<span class="pin" style="left:%d%%;top:%.2f%%">%d</span>' % (100 if lati[i] == 'r' else 0, y * 100, i + 1)
        for i, (x, y) in enumerate(PINS.get(chiave, [])))
    return ('<div class="phone"><div class="screen"><img src="img/%s.png" alt="%s">%s</div></div>'
            % (img, alt, pallini))


def area(blocchi, didascalia, due=False):
    return ('<div class="phone-area%s">%s<div class="phone-caption">%s</div></div>'
            % (' due' if due else '', ''.join(blocchi), didascalia))


def pin_offset(chiave, offset):
    """Per le slide a due telefoni il pallino 3 sta sul secondo: rinumera."""
    return chiave


s = open(BASE, encoding='utf-8').read()
s = s.replace('</style>', CSS + '</style>', 1)

PHONE = re.compile(r'<div class="phone-area">.*?<div class="phone-caption">.*?</div></div>', re.S)

n2b = telefono('n2b-cliente-nuovo', 'Cliente nuovo, senza vendite', 'n2b-cliente-nuovo').replace('>1</span>', '>3</span>')

sostituzioni = [
    area([telefono('n1-nav-menu', 'Menu del tasto più', 'n1-nav-menu')],
         'Barra in vetro e menu +'),
    area([telefono('n2-cliente', 'Passo Cliente con vendite attive', 'n2-cliente'), n2b],
         'Con vendite attive · Cliente nuovo', due=True),
    area([telefono('n5-contratto', 'Sezione Contratto', 'n5-contratto')],
         'Registra vendita · Contratto'),
    area([telefono('n4-sconto', 'Sezione Sconto', 'n4-sconto')],
         'Registra vendita · Sconto'),
    area([telefono('n3-extra-pagine', 'Riga Pagine prodotto con 30 pagine', 'n3-extra-pagine')],
         '30 pagine: 25 a 1,00 € + 5 a 0,75 €'),
    None,
    area([telefono('n6-scheda-pagine', 'Scheda cliente, riepilogo pagine prodotto', 'n6-scheda-pagine')],
         'Scheda cliente · Contratto'),
    area([telefono('n6b-scheda-admin', 'Scheda cliente vista da admin', 'n6b-scheda-admin')],
         'Scheda cliente vista da admin'),
]

# slide con telefono, nell'ordine in cui compaiono: 3,4,5,6,7,9,10 (la 8 si costruisce a parte)
ordine = [sostituzioni[i] for i in (0, 1, 2, 3, 4, 6, 7)]
it = iter(ordine)
s = PHONE.sub(lambda m: next(it), s)

s = s.replace('<div class="split">', '<div class="split largo">', 1) if False else s
s = s.replace(
    '<section class="light" aria-label="Slide 4: Prima scegli il cliente"><div class="head"><span class="brand">Landing Evolution</span><span class="meta">02 / Registra vendita</span></div><div class="title"><h2>Prima scegli il cliente</h2><p class="sub">Il passo Cliente mostra più informazioni prima di configurare l’offerta.</p></div><div class="body"><div class="split">',
    '<section class="light" aria-label="Slide 4: Prima scegli il cliente"><div class="head"><span class="brand">Landing Evolution</span><span class="meta">02 / Registra vendita</span></div><div class="title"><h2>Prima scegli il cliente</h2><p class="sub">Il passo Cliente mostra più informazioni prima di configurare l’offerta.</p></div><div class="body"><div class="split largo">')

# slide 8: da tre carte a telefono + tre punti
inizio = s.index('<section class="dark" aria-label="Slide 8')
fine = s.index('</section>', inizio) + len('</section>')
slide8 = s[inizio:fine]
corpo_nuovo = (
    '<div class="body"><div class="split"><div class="points">'
    '<div class="point"><span class="number">1</span><div><h3>Ne aggiungi altre 10</h3>'
    '<p>Il cliente ne ha già 20. Le prime 5 arrivano a quota 25, le successive 5 entrano nella seconda fascia.</p></div></div>'
    '<div class="point"><span class="number">2</span><div><h3>Il calcolo dei 12 mesi</h3>'
    '<p>5 pagine a 1,00 € al mese: 5 × 12 € = 60 €. 5 pagine a 0,75 € al mese: 5 × 9 € = 45 €.</p></div></div>'
    '<div class="point"><span class="number">3</span><div><h3>Da pagare subito: 105 €</h3>'
    '<p>60 € + 45 €. Paghi le 10 nuove pagine per 12 mesi, usando entrambe le fasce.</p></div></div>'
    '</div>' + area([telefono('n7-aggiungi-pagine', 'Aggiunta di 10 pagine prodotto', 'n7-aggiungi-pagine')],
                    'Aggiungi pagine prodotto · 20 + 10') + '</div></div>')
a = slide8.index('<div class="body">')
b = slide8.index('<div class="why">')
slide8_nuova = slide8[:a] + corpo_nuovo + slide8[b:]
s = s[:inizio] + slide8_nuova + s[fine:]


# ---- aggiornamento 23/12: incassi fatturato/cash, quote, bonus spento per tutti ----
sezioni = re.findall(r'<section.*?</section>', s, re.S)
assert len(sezioni) == 14


def slide_con_telefono(classe, meta, titolo, sub, punti, img, alt, chiave, didascalia, perche):
    pts = ''.join(
        '<div class="point"><span class="number">%d</span><div><h3>%s</h3><p>%s</p></div></div>' % (i + 1, t, d)
        for i, (t, d) in enumerate(punti))
    return ('<section class="%s" aria-label="Slide 0: %s"><div class="head"><span class="brand">Landing Evolution</span>'
            '<span class="meta">%s</span></div><div class="title"><h2>%s</h2><p class="sub">%s</p></div>'
            '<div class="body"><div class="split left"><div class="points">%s</div>%s</div></div>'
            '<div class="why"><b>Perché ti serve</b><p>%s</p></div>'
            '<footer class="foot"><span>Area venditori / Dicembre 2026</span><span class="num">00 / 00</span></footer></section>'
            % (classe, titolo, meta, titolo, sub, pts,
               area([telefono(img, alt, chiave)], didascalia), perche))


nuova_incassi = slide_con_telefono(
    'dark', '04 / Quote', 'Come incassi: fatturato o cash',
    'Il metodo di pagamento decide il colore dell’incasso. Niente più percentuali miste.',
    [('Bonifico, carta, PayPal, assegno', 'L’incasso è tutto FATTURATO, anche se la vendita è fatturata solo in parte.'),
     ('Contanti', 'L’incasso è tutto CASH. Lo vedi nell’etichetta nera accanto all’importo.')],
    'n8-incassi', 'Storico incassi con etichette fatturato e cash', 'n8-incassi',
    'Soldi · Storico della vendita',
    'Vedi a colpo d’occhio come è stato incassato ogni pagamento, senza leggere percentuali.')

nuova_quote = slide_con_telefono(
    'light', '04 / Quote', 'Quote più chiare',
    'La lista da confermare resta ferma e le righe con un solo incasso portano alla vendita.',
    [('Etichetta su ogni quota', 'FATTURATO o CASH accanto all’importo, per sapere subito da che incasso arriva.'),
     ('Tocca la riga, vai alla vendita', 'Si apre il cliente sul foglio Soldi, già sull’incasso. Il tasto Conferma resta separato.')],
    'n9-quote', 'Quote da ricevere con etichette e tasto Conferma', 'n9-quote',
    'Quote · Da ricevere',
    'Controlli da dove arriva una quota prima di confermarla, senza uscire a cercare il cliente.')

slide_tomas = re.sub(
    r'<h2>Quando registra Tomas</h2><p class="sub">.*?</p>',
    '<h2>Bonus +12%: spento di base</h2><p class="sub">Il bonus di chi ha venduto non si accende più da solo: lo scegli tu.</p>',
    sezioni[10], flags=re.S)
slide_tomas = slide_tomas.replace('<span class="label">Per tutti gli altri</span><div class="big smallbig">Nessun cambio</div><p>Gli altri venditori continuano a registrare le vendite con le impostazioni abituali.</p>',
    '<span class="label">Per tutti gli altri</span><div class="big smallbig">Spento di base</div><p>Il bonus +12% non si attiva più da solo. Se serve, lo accendi con “Sì” nel passo Venditore.</p>')
slide_tomas = slide_tomas.replace('Eviti di impostare ogni volta il venditore e il bonus quando è Tomas a registrare.',
    'Il bonus lo applichi solo quando vuoi, senza sorprese sulle quote.')
slide_tomas = slide_tomas.replace('04 / Regole di vendita', '05 / Regole di vendita')

ovw = sezioni[1].replace(
    'Cinque aree, un’app più chiara', 'Cinque aree, un’app più chiara')
ovw = ovw.replace('<h3>Regole di vendita</h3><p>Impostazioni specifiche quando registra Tomas.</p></div></div>',
    '<h3>Quote più chiare</h3><p>Lista ferma e righe che aprono la vendita.</p></div></div>'
    '')
ovw = ovw.replace('<span class="index">05</span><div><h3>Correzioni e aggiornamento', '<span class="index">05</span><div><h3>Correzioni e aggiornamento')
ovw = ovw.replace('<span class="index">04</span><div><h3>Incassi', '<span class="index">04</span><div><h3>Incassi')

chiusura = sezioni[13].replace('regole di registrazione e correzioni.', 'quote più chiare e correzioni.')
corr1 = sezioni[11]
corr2 = sezioni[12]

nuove = sezioni[:1] + [ovw] + sezioni[2:10] + [nuova_quote, corr1, corr2, chiusura]
tot = len(nuove)
# ---- aggiornamento 24/12: righe da scorrere, Registro quote, scadenze ----
gesti = slide_con_telefono(
    'dark', '01 / Navigazione', 'Scorri, tira, fatto',
    'Dal telefono fai le cose più frequenti senza aprire la scheda.',
    [('Scorri la riga verso sinistra', 'In Home e Agenda escono azioni come Chiama, WhatsApp e&nbsp;Incassa.'),
     ('Tira giù per aggiornare', 'Ricarichi i dati di Home, Agenda, Clienti, Quote e Registro.'),
     ('Il numero sull’icona', 'Conta le cose da fare oggi o in ritardo. Serve l’app installata (su iPhone, con&nbsp;le&nbsp;notifiche&nbsp;attive).')],
    'n11-scorri', 'Agenda con una riga scorsa: Chiama, WhatsApp, Incassa', 'n11-scorri',
    'Agenda · riga di una rata',
    'Chiami il cliente o apri l’incasso senza passare dalla&nbsp;scheda.')

registro = slide_con_telefono(
    'dark', '04 / Quote', 'Il Registro delle tue quote',
    'Lo apri dalla pagina Quote: quando, per quale vendita e quanto.',
    [('Cerca persona o cliente', 'Scrivi un nome e l’elenco mostra solo le quote che lo riguardano.'),
     ('Quattro totali, che filtrano', 'Ricevute, Da ricevere, Date da te, Da dare. Toccane uno per vedere solo quelle.'),
     ('Dalla riga alla vendita', 'Tocca una quota per aprire il cliente sul foglio Soldi. Vedi solo le tue quote.')],
    'n10-registro', 'Registro quote con ricerca, totali ed elenco', 'n10-registro',
    'Quote · Registro quote',
    'Ritrovi subito una quota di mesi fa, senza chiedere a nessuno.')

scadenze = sezioni[11]
a = scadenze.index('<div class="title">')
testi = re.findall(r'<h2>.*?</h2>|<p class="sub">.*?</p>', scadenze)
scadenze = scadenze.replace(testi[0], '<h2>Scadenze più affidabili</h2>').replace(
    testi[1], '<p class="sub">Agenda e Home rispecchiano meglio cosa è davvero da incassare.</p>')
for vecchio, nuovo in [
        ('01 / Sconto', '01 / Ritardi'), ('Testo dello sconto fisso', 'Scaduto vuol dire in ritardo'),
        ('Il testo che causava un errore è stato corretto.', 'Rate e rinnovi scaduti non risultano più&nbsp;“oggi”.'),
        ('Ora puoi gestire lo sconto fisso senza quell’errore.', 'Capisci subito cosa è arretrato.'),
        ('02 / Riepilogo', '02 / Canoni'), ('Riepilogo cliente', 'L’incasso chiude il canone'),
        ('Le informazioni che si sovrapponevano sono state sistemate.', 'Un canone pagato, anche in ritardo o in anticipo, non resta da incassare.'),
        ('Leggi i dati senza elementi che si coprono.', 'Non richiedi soldi già pagati.'),
        ('03 / Anagrafica', '03 / Rientro'), ('Nome cliente', 'Dati aggiornati'),
        ('Il nome che veniva troncato ora viene mostrato per intero.', 'Riaprendo l’app, Home e Agenda si&nbsp;ricaricano.'),
        ('Riconosci subito il cliente corretto.', 'Vedi anche gli incassi degli&nbsp;altri.'),
        ('Riduci gli errori di lettura e hai meno interruzioni durante la vendita.', 'Guardi l’Agenda e sai chi devi davvero sentire oggi.')]:
    assert vecchio in scadenze, vecchio
    scadenze = scadenze.replace(vecchio, nuovo)

i = nuove.index(nuova_quote)
nuove[i + 1:i + 1] = [registro]
nuove[3:3] = [gesti]
nuove.insert(len(nuove) - 1, scadenze)
for vecchio, nuovo in [
        ('Barra inferiore, menu + e avvisi.', 'Barra, menu +, righe da scorrere e avvisi.'),
        ('Lista ferma e righe che aprono la vendita.', 'Registro quote e righe che aprono la vendita.'),
        ('Testi, riepiloghi e date più leggibili.', 'Scadenze, canoni, testi e date.')]:
    assert vecchio in nuove[1], vecchio
    nuove[1] = nuove[1].replace(vecchio, nuovo)
assert 'quote più chiare e correzioni.' in nuove[-1]
nuove[-1] = nuove[-1].replace('quote più chiare e correzioni.', 'Registro quote e&nbsp;scadenze&nbsp;più&nbsp;affidabili.')
tot = len(nuove)
fine_nuove = []
for i, sez in enumerate(nuove, 1):
    sez = re.sub(r'aria-label="Slide \d+:', 'aria-label="Slide %d:' % i, sez)
    sez = re.sub(r'<span class="num">\d+ / \d+</span>', '<span class="num">%02d / %02d</span>' % (i, tot), sez)
    fine_nuove.append(sez)
inizio_tutte = s.index(sezioni[0])
fine_tutte = s.index(sezioni[-1]) + len(sezioni[-1])
s = s[:inizio_tutte] + '\n'.join(fine_nuove) + s[fine_tutte:]
s = s.replace('alle funzioni aggiornate, alle nuove regole di vendita e alle correzioni dell’app.', 'alle funzioni aggiornate e alle correzioni dell’app.')

s = s.replace('<title>Landing Evolution | Le novità di dicembre</title>',
              '<title>Landing Evolution | Le novità di dicembre</title>')
open(OUT, 'w', encoding='utf-8').write(s)
print('scritto', OUT, len(s))
