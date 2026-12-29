"""Guida all'app (dicembre): 21 pagine da screenshot veri con dati finti.
Uso: python3 tools/build_guida_v2.py  ->  guida-app.html + ~/Downloads/App-Sellers-Guide-V2.pdf
Regola: niente box-shadow/filter/rotate (vedi base.css)."""
import os, subprocess, html
from PIL import Image

QUI = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(QUI, '..'))
IMG = os.path.join(ROOT, 'img-v2')
WEB = os.path.join(IMG, 'web')
OUT_PDF = os.path.expanduser('~/Downloads/App-Sellers-Guide-V2.pdf')
BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'


def leggero(nome, y0, y1):
    os.makedirs(WEB, exist_ok=True)
    im = Image.open(os.path.join(IMG, nome + '.png')).convert('RGB')
    s = im.width / 390
    im = im.crop((0, round(y0 * s), im.width, round(y1 * s)))
    im = im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS)
    dst = '%s-%d-%d.jpg' % (nome, y0, y1)
    im.save(os.path.join(WEB, dst), quality=88)
    return 'img-v2/web/' + dst


def S(img, pins=(), y0=0, y1=844, foglio=False):
    """Schermata: pallini in pixel CSS dello schermo 390x844, ritaglio y0..y1."""
    return dict(img=img, pins=pins, y0=y0, y1=y1, foglio=foglio)


PAGINE = []


def pagina(sezione, titolo, intro, schermate, passi, note=()):
    PAGINE.append(dict(sezione=sezione, titolo=titolo, intro=intro, schermate=schermate, passi=passi, note=note))


pagina('Per cominciare', "Entra nell'app",
  "L'app si apre da un link, come un sito. Dopo il primo accesso resti collegato.",
  [S('login', [(130, 401), (150, 483), (174, 580), (42, 632)])],
  [("Email", "L'email con cui Alessandro ti ha creato l'accesso."),
   ("Password", "L'occhio a destra ti fa vedere cosa stai scrivendo."),
   ("Password dimenticata?", "Da qui ne scegli una nuova."),
   ("Entra", "Si apre la tua Home.")],
  [("Installala sul telefono", "iPhone: apri il link in Safari, tocca Condividi, poi «Aggiungi alla schermata Home». Android: in Chrome apri il menu e scegli «Installa app» o «Aggiungi a schermata Home»."),
   ("Il link", "https://tomas-coro.github.io/landing-sellers/")])

pagina('Per cominciare', "Muoversi nell'app",
  "La barra in basso ti porta ovunque. Il tasto + raccoglie le tre azioni più usate.",
  [S('nav-menu', [(20, 768), (66, 610), (143, 764)]), S('ricerca', [(372, 140)])],
  [("Barra", "Home, Agenda, Clienti e Profilo sono sempre a portata di dito."),
   ("Tasto +", "Nuovo cliente, Registra vendita, Registra incasso."),
   ("Numeri rossi e verdi", "Ti avvisano di attività da fare e clienti in ritardo."),
   ("Ricerca", "La lente in Home cerca clienti, telefono, email, P.IVA e note.")],
  [("Gesti sul telefono", "In Home e Agenda scorri una riga verso sinistra per azioni come Chiama, WhatsApp e Incassa. Tira giù per aggiornare i dati.")])

pagina('Ogni giorno', "La Home",
  "Quanto hai venduto, quanto è arrivato, cosa devi fare e a che punto sono i siti.",
  [S('home', [(218, 187), (368, 275), (110, 334), (272, 334), (372, 562)]), S('home-siti', [(372, 350)])],
  [("Da fare", "Compare quando hai attività in sospeso e ti dice quante. Apre l'Agenda."),
   ("Venduto da te", "Il valore dei contratti venduti. «Dettaglio» apre il riepilogo."),
   ("Incassato", "La tua parte che ti è già arrivata."),
   ("Da incassare", "La tua parte che deve ancora arrivare. Toccalo per vedere i clienti."),
   ("Quote", "Compare quando hai quote da confermare o da dare. «Apri Quote» le apre."),
   ("Stato dei siti", "Pubblicati, In lavorazione e Da iniziare. Tocca per vedere quei clienti.")],
  [("Cifre d'esempio", "Nomi e importi di questa guida sono inventati: servono solo a mostrare dove guardare.")])

pagina('Ogni giorno', "I tuoi obiettivi",
  "Ti dai un traguardo di vendita e vedi quanto manca. Ci arrivi scorrendo la Home.",
  [S('obiettivi', [(372, 176), (320, 299), (372, 552), (372, 647)], y1=828)],
  [("Avanzamento", "Quanto hai venduto rispetto al traguardo e quanti giorni restano."),
   ("Modifica ed Elimina", "Correggi l'importo o togli l'obiettivo."),
   ("Nuovo obiettivo", "Scegli mese, trimestre, semestre, anno o date libere. Quello del mese può ripetersi."),
   ("Resoconto", "I periodi chiusi restano qui sotto, con il risultato.")])

pagina('Ogni giorno', "L'agenda",
  "Tutto quello che devi fare: richiami, rate, rinnovi e quote.",
  [S('agenda', [(188, 165), (372, 232), (30, 376), (368, 403)])],
  [("Da fare e In programma", "La prima vista ha ritardi e cose di oggi, la seconda quello che arriva."),
   ("I contatori", "Quante attività sono scadute, quante di oggi e il totale."),
   ("Una riga", "Dice cosa fare, per chi e da quanto è in ritardo."),
   ("Fatto", "Toccalo quando hai finito.")],
  [("Un'abitudine che paga", "Apri l'Agenda ogni mattina: è il modo più veloce per non dimenticare un richiamo.")])

pagina('Ogni giorno', "Notifiche e rinnovi",
  "Il telefono ti avvisa prima che scada il contratto di un tuo cliente. Servono due passaggi.",
  [S('notifiche', [(203, 247), (284, 267)]), S('promemoria', [(343, 380), (343, 485), (372, 720)])],
  [("Attiva le notifiche", "Dalla Home, una volta per ogni telefono. Poi consenti quando il telefono lo chiede."),
   ("Non ora", "L'invito torna dopo 14 giorni. Al secondo rifiuto resta solo in Profilo."),
   ("Scegli l'avviso", "Sul cliente: scheda, menu ⋯, Modifica cliente, «Promemoria rinnovo»."),
   ("Quanto prima", "30, 7, 2 oppure 1 giorno prima della scadenza."),
   ("Salva modifiche", "Senza salvare, l'avviso non parte.")],
  [("Un cliente alla volta", "L'avviso si accende su ogni cliente. Se resta «Nessun avviso» o non hai scelto, non ricevi niente."),
   ("Su iPhone", "Prima aggiungi l'app alla schermata Home: in Safari tocca Condividi, poi «Aggiungi alla schermata Home». Apri l'app dalla nuova icona e attiva.")])

pagina('Clienti', "I tuoi clienti",
  "Sono ordinati per urgenza: prima quelli in ritardo, poi la settimana, poi il resto.",
  [S('clienti', [(372, 172), (372, 228), (370, 320), (370, 411)]), S('mancati', [(215, 219)])],
  [("Cerca", "Scrivi il nome per trovarlo subito."),
   ("Filtri", "Tutti, In ritardo, Contattato e le altre fasi. Scorri di lato per vederle."),
   ("In ritardo", "In rosso chi aspetta un tuo passo."),
   ("I trattini", "A che tappa è il cliente, su cinque."),
   ("Clienti mancati", "Sono fuori dall'elenco: li apri dalla riga in fondo alla lista.")],
  [("Cestino", "Un cliente eliminato resta 30 giorni in Profilo, voce Cestino: lì lo puoi ripristinare.")])

pagina('Clienti', "Aggiungi un cliente",
  "Da tasto +, voce Nuovo cliente. Il resto lo completi dopo, dalla scheda.",
  [S('nuovo-cliente', [(120, 222), (372, 289), (372, 525)])],
  [("Nome", "È l'unico campo obbligatorio."),
   ("Altri dati", "Referente, telefono, email, P.IVA, IBAN e sito. Referente serve per il PDF di riepilogo."),
   ("Salva cliente", "Dopo il salvataggio si apre la sua scheda.")],
  [("Cerca prima", "Prima di crearne uno nuovo cerca il nome in Clienti: un doppione va poi sistemato a mano.")])

pagina('Clienti', "La scheda cliente",
  "Tocca un cliente e hai tutto: a che punto è, cosa fare, i soldi e il contratto.",
  [S('scheda', [(262, 199), (375, 291), (370, 369), (370, 651), (370, 718)]), S('scheda-contratto', [(375, 383), (370, 457)])],
  [("Tappa", "Lo stato del cliente nel percorso."),
   ("Da fare", "Il prossimo richiamo. «Sposta» cambia giorno."),
   ("Situazione", "Tappa, soldi, pacchetto e ultima attività: tocca un riquadro per il dettaglio."),
   ("Incassa", "Compare in primo piano se resta qualcosa da incassare."),
   ("Nuova vendita", "Un cliente può avere più vendite, ognuna col suo contratto."),
   ("Genera PDF", "Nel foglio Contratto, per ogni vendita."),
   ("Aggiungi pagine prodotto", "Per le pagine aggiunte dopo la vendita.")])

pagina('Vendita', "Vendita: cliente e pacchetto",
  "Tasto +, voce Registra vendita. Si va avanti un passo alla volta.",
  [S('vendita-1', [(372, 257), (372, 310)]), S('vendita-pacchetto', [(179, 99), (372, 536), (194, 746), (372, 714)])],
  [("Scegli il cliente", "Cercalo per nome, referente, telefono o email."),
   ("Nuovo cliente", "Se non c'è, lo crei senza uscire dalla vendita."),
   ("I passi", "Cliente, Vendita, Costi e i successivi. La spunta indica un passo completato."),
   ("Pacchetto", "Scegli la formula, mensile o annuale."),
   ("Totale", "Si aggiorna a ogni scelta. «Vedi dettagli» mostra da cosa è composto."),
   ("Avanti", "Al passo successivo. La freccia a sinistra torna indietro.")])

pagina('Vendita', "Vendita: extra e chiusura",
  "Ogni voce si apre toccandola. L'incasso al momento della vendita è facoltativo.",
  [S('vendita-sconto-giu', [(372, 241), (372, 327), (372, 393), (372, 460)]), S('vendita-5', [(380, 299), (380, 566)])],
  [("Extra", "Servizi aggiuntivi, pagine extra, lingue e pagine prodotto."),
   ("Contratto", "Durata, data di inizio e scadenza. La data è già su oggi."),
   ("Dominio e posta", "Indica se il cliente li ha già."),
   ("Sconto", "In percentuale o in euro."),
   ("Incasso", "Pagamento unico o a rate (fino a 3 incassi entro 6 mesi)."),
   ("Metodo", "Importo, data e metodo, se il cliente ha già pagato.")],
  [("I passi dopo", "In Costi le voci sono già compilate. In Ripartizione indica chi ha fatto la vendita e come si fattura. Nel riepilogo controlla totale e quota, poi «Registra vendita».")])

pagina('Vendita', "PDF di riepilogo",
  "Un documento da mandare al cliente con le scelte, i costi e il totale con IVA.",
  [S('pdf', [(372, 631), (193, 671), (372, 671), (260, 752)]), S('pdf-foglio', foglio=True)],
  [("Il file", "Due pagine: riepilogo e condizioni del servizio."),
   ("Scarica", "Lo salva sul telefono."),
   ("Condividi", "Lo manda con le app del telefono."),
   ("Rigenera", "Lo rifà dopo una modifica.")],
  [("Dove lo trovi", "Subito dopo aver registrato la vendita, oppure nella scheda del cliente, foglio Contratto. Se manca un dato, l'app ti dice quale compilare."),
   ("Non è una fattura", "È un riepilogo di quanto scelto.")])

pagina('Vendita', "Pagine prodotto",
  "Si vendono col sito (voce Extra) o si aggiungono dopo: scheda cliente, Contratto, «Aggiungi pagine prodotto».",
  [S('foglio-pagine', [(372, 170), (335, 295), (375, 389), (372, 554), (250, 687)], y0=90, y1=727)],
  [("Già presenti", "Quante pagine prodotto ha già il cliente."),
   ("Quante aggiungerne", "Usa + e -, oppure tocca il numero e scrivilo."),
   ("Il calcolo", "Prezzo per pagina al mese, per 12 mesi."),
   ("Sconto", "Percentuale, in euro o prezzo finale: per questo acquisto o per tutto il contratto."),
   ("Totale", "Si pagano subito 12 mesi.")],
  [("Prezzo per pagina al mese", "Dalla 1ª alla 25ª: 1 €. Dalla 26ª alla 50ª: 0,75 €. Dalla 51ª: 0,50 €. Contano anche le pagine già presenti."),
   ("Pagamento e incasso", "Scorrendo il foglio scegli cash, misto o fattura e se è già incassato."),
   ("Esempio e rinnovo", "Con 20 pagine, aggiungerne 10 costa 105 € (5 a 1 € e 5 a 0,75 €, per 12 mesi). Al rinnovo si pagano solo i mesi passati dalla creazione.")])

pagina('Soldi', "Segna un incasso",
  "Tasto +, voce Registra incasso, oppure «Incassa» dalla scheda del cliente.",
  [S('incasso', [(360, 165)], y0=0, y1=626), S('incasso-cliente', [(200, 107), (200, 180), (200, 244), (372, 411), (372, 626)], y0=34, y1=660)],
  [("Scegli il cliente", "Dalla scheda è già scelto. Se ha più rate o vendite, scegli quella giusta."),
   ("Incassa ora o Pianifica rata", "La prima per soldi già ricevuti, la seconda per quelli che aspetti."),
   ("Residuo", "Quanto manca. «Usa tutto il residuo» lo copia nell'importo."),
   ("Importo e data", "Quanto e quando."),
   ("Metodo", "Decide se l'incasso è fatturato o cash."),
   ("Conferma", "Controlla i dettagli, poi tocca «Incassa» in fondo.")],
  [("Fatturato o cash", "Se Alessandro fattura al cliente, bonifico, carta, PayPal e assegno sono fatturato. I contanti sono sempre cash.")])

pagina('Soldi', "Le tue quote",
  "Le quote ricevute e quelle da dare. Ci arrivi da Profilo, voce Quote, oppure dalla Home, tasto Apri Quote.",
  [S('quote', [(197, 176), (279, 114), (50, 448), (302, 296), (305, 435)])],
  [("I totali", "Da confermare e Da dare, divisi tra fatturato e cash."),
   ("Registro", "Lo storico: quando, per quale vendita e quanto."),
   ("Il contratto", "Quanto il cliente ha già pagato sul totale e quanto manca."),
   ("Seleziona", "Per confermare più quote insieme, con le spunte."),
   ("Conferma", "Toccalo solo quando la quota ti è arrivata davvero.")])

pagina('Soldi', "Incassi e Registro",
  "I tuoi incassi nel tempo e la storia di ogni quota.",
  [S('incassi', [(300, 256), (368, 373), (368, 534)]), S('registro', [(372, 171), (366, 236), (240, 630)])],
  [("La tua quota incassata", "La tua parte sui soldi pagati dai clienti, anche se non ti è ancora arrivata."),
   ("Periodo", "Da 1 giorno a tutto. La pagina si apre anche dalla Home, toccando «Incassato»."),
   ("Grafico", "Trascina il dito per leggere data e importo."),
   ("Cerca", "Nel Registro cerchi per persona o cliente."),
   ("Quattro totali", "Ricevute, Da ricevere, Date da te, Da dare. Toccandoli filtri l'elenco."),
   ("Una riga", "Cliente, quota, fatturato o cash, chi la manda e lo stato. Toccala per aprire la vendita.")])

pagina('Se hai una rete', "La tua rete",
  "Solo per chi ha venditori sotto di sé. Si apre dalla Home, tasto Rete vendita.",
  [S('rete', [(372, 163), (372, 304), (14, 600)]), S('rete-quote', [(372, 200), (354, 362)])],
  [("Aggiungi venditore", "Crea un venditore nella tua rete, se il tuo livello lo permette."),
   ("Venduto di rete", "Il totale, diviso tra il tuo diretto e il team."),
   ("Albero e Scheda", "Tocca un nome per i suoi numeri, «Scheda» per clienti e incassi."),
   ("Da dare", "Le quote che devi girare ad altri: compaiono a chi ha incassato dal cliente."),
   ("Paga", "Registri il passaggio; chi riceve poi conferma.")])

pagina('Per finire', "Profilo e notifiche",
  "Qui regoli l'app e trovi Quote e Cestino. Tocca Profilo nella barra in basso.",
  [S('profilo-giu', [(130, 186), (375, 417), (375, 474), (375, 531), (375, 588)], y0=158)],
  [("Tema", "Sistema, Chiaro o Scuro."),
   ("Notifiche", "Si attivano anche da qui. Come funzionano: pagina Notifiche e rinnovi."),
   ("Aggiornamenti", "Se l'app sembra vecchia, controlla qui."),
   ("Quote", "Ti dice quante ne hai da confermare."),
   ("Cestino", "Clienti eliminati negli ultimi 30 giorni.")],
  [("I cinque gesti", "Agenda ogni mattina. Cliente nuovo da +. Vendita chiusa: Registra vendita. Soldi ricevuti: Incassa. Quota arrivata: Conferma. Se ti blocchi, scrivi ad Alessandro.")])

NOVITA = [
  ("Barra in basso e tasto +", "Nuova barra, numeri di avviso, ricerca e gesti sulle righe.", ["Muoversi nell'app"]),
  ("Home rifatta", "Venduto, Incassato, quote da fare e stato dei siti. «Da incassare» apre i clienti.", ["La Home"]),
  ("Obiettivi", "Ora puoi darti un traguardo di vendita.", ["I tuoi obiettivi"]),
  ("Agenda e Clienti", "Da fare e In programma. I clienti mancati stanno a parte.", ["L'agenda", "I tuoi clienti"]),
  ("Notifiche e rinnovi", "Invito in Home e avviso prima delle scadenze.", ["Notifiche e rinnovi"]),
  ("Registra vendita", "Passi più chiari, sconto anche in euro, più vendite per cliente.", ["Vendita: cliente e pacchetto", "Vendita: extra e chiusura"]),
  ("PDF e pagine prodotto", "Riepilogo per il cliente e pagine aggiunte dopo la vendita.", ["PDF di riepilogo", "Pagine prodotto"]),
  ("Quote e incassi", "Incassato sul totale, fatturato o cash, conferme multiple.", ["Le tue quote", "Incassi e Registro"]),
]


def numero(titolo):
    return next(i for i, p in enumerate(PAGINE) if p['titolo'] == titolo) + 4


def pagine_di(titoli):
    n = [str(numero(t)) for t in titoli]
    return ('Pagina %s.' % n[0]) if len(n) == 1 else ('Pagine %s e %s.' % (n[0], n[1]))


def testata(sezione):
    return '<div class="run"><span><i class="dot"></i>Guida all\'app</span><span>%s</span></div>' % html.escape(sezione)


def piede(n):
    return '<div class="foot"><span><b>Landing Evolution</b> · Guida all\'app</span><span>%d</span></div>' % n


def blocco(n, p):
    k = 0
    shots = []
    due = len(p['schermate']) > 1
    for s in p['schermate']:
        if s['foglio']:
            src = leggero(s['img'], 0, round(Image.open(os.path.join(IMG, s['img'] + '.png')).height * 390 / Image.open(os.path.join(IMG, s['img'] + '.png')).width))
        else:
            src = leggero(s['img'], s['y0'], s['y1'])
        pins = ''
        for x, y in s['pins']:
            k += 1
            pins += '<span class="pin" style="left:%.2f%%;top:%.2f%%">%d</span>' % (x / 3.9, (y - s['y0']) / (s['y1'] - s['y0']) * 100, k)
        shots.append('<div class="shot%s"><img src="%s" alt="">%s</div>' % (' foglio' if s['foglio'] else '', src, pins))
    passi = ''.join('<li><div><b>%s</b>%s</div></li>' % (html.escape(t), html.escape(d)) for t, d in p['passi'])
    note = ''.join('<div class="box tip"><b class="k">%s</b>%s</div>' % (html.escape(t), html.escape(d)) for t, d in p['note'])
    if due:
        corpo = '<div class="screens two">%s</div><ol class="steps cols">%s</ol>' % (''.join(shots), passi)
    else:
        corpo = '<div class="body-one"><div class="screens one">%s</div><ol class="steps">%s</ol></div>' % (shots[0], passi)
    classe = 'page' + (' con-note' if p['note'] else '') + (' due-note' if len(p['note']) > 1 else '')
    if p['titolo'] == 'Notifiche e rinnovi':
        classe += ' compatta'
    return '<section class="%s">%s<div class="eyebrow">%s</div><h1 class="title">%s</h1><p class="lead">%s</p>%s<div class="notes">%s</div>%s</section>' % (
        classe, testata(p['sezione']), html.escape(p['sezione']), html.escape(p['titolo']), html.escape(p['intro']), corpo, note, piede(n))


def indice():
    voci = ''.join('<li><span>%s</span><b>%d</b></li>' % (html.escape(t), i) for i, t in
                   [(3, 'Cosa è cambiato')] + [(i + 4, p['titolo']) for i, p in enumerate(PAGINE)])
    return ('<section class="page">%s<div class="eyebrow">Indice</div>'
            '<h1 class="title grande">Cosa trovi qui</h1><p class="lead">Le schermate vere dell\'app, una funzione per pagina.</p>'
            '<ol class="indice">%s</ol>%s</section>') % (testata('Indice'), voci, piede(2))


def cosa_cambia():
    voci = ''.join('<li><div><b>%s</b>%s <em>%s</em></div></li>' % (html.escape(t), html.escape(d), pagine_di(p)) for t, d, p in NOVITA)
    return ('<section class="page">%s<div class="eyebrow">Se usavi già l\'app</div><h1 class="title">Cosa è cambiato</h1>'
            '<p class="lead">Rispetto alla guida di novembre. Vai alla pagina che ti interessa.</p><ol class="steps larghi">%s</ol>'
            '<div class="notes"><div class="box tip"><b class="k">Aggiorna l\'app</b>Chiudila e riaprila. In Profilo, voce Aggiornamenti, controlli di avere l\'ultima versione.</div></div>%s</section>') % (
        testata('Novità'), voci, piede(3))


STILE = """<style>
.screens.one .shot{width:92mm}
.page.con-note .screens.one .shot{width:84mm}
.page.due-note .screens.one .shot{width:72mm}
.page.con-note .screens.two .shot{width:61mm}
.screens.two .shot{width:66mm}
.page.due-note .screens.two .shot{width:58mm}
.page.compatta.due-note .screens.two .shot{width:50mm}
.page.compatta .steps.cols li{margin-bottom:3mm}
.screens.two .shot.foglio{border-width:.4mm;border-radius:2mm}
.steps li{margin-bottom:5.5mm}
.lead,.title{text-wrap:balance}
.steps li,.box{text-wrap:pretty}
.steps.cols{margin-top:6mm}
.steps.cols li{margin-bottom:3.6mm}
.notes{margin-top:auto;display:flex;flex-direction:column;gap:3mm;padding-bottom:4mm}
.notes .box{margin:0}
.title.grande{font-size:30pt}
.indice{list-style:none;margin:4mm 0 0;padding:0}
.indice li{display:flex;justify-content:space-between;border-bottom:.3mm solid #D8D4CB;padding:2.5mm 0;font-size:11pt}
.indice b{font-weight:800}
.steps.larghi li{margin-bottom:5.5mm;font-size:10.5pt}
.steps.larghi li b{font-size:12pt}
</style>"""


def copertina():
    return ('<section class="page cover"><div class="stripe"></div><div class="inner">'
            '<div class="brand"><i></i>LANDING EVOLUTION</div><div class="kicker">Guida all\'app venditori</div>'
            '<h1>La tua app, <em>passo dopo passo.</em></h1>'
            '<p class="tagline">Clienti, vendite, incassi e quote. Con le schermate vere dell\'app.</p>'
            '<div class="meta"><span>Dicembre 2026</span><span>Per i venditori</span></div>'
            '<div class="shot peek"><img src="%s" alt=""></div></div></section>') % leggero('home', 0, 844)


def main():
    corpo = copertina() + indice() + cosa_cambia() + ''.join(blocco(i + 4, p) for i, p in enumerate(PAGINE))
    doc = ('<!doctype html><html lang="it"><head><meta charset="utf-8"><title>App Sellers Guide - Landing Evolution</title>'
           '<link rel="stylesheet" href="base.css">%s</head><body>%s</body></html>') % (STILE, corpo)
    path = os.path.join(ROOT, 'guida-app.html')
    open(path, 'w').write(doc)
    subprocess.run([BRAVE, '--headless=new', '--no-pdf-header-footer', '--print-to-pdf=' + OUT_PDF, 'file://' + path], check=True, capture_output=True, timeout=180)
    print('ok', OUT_PDF, len(PAGINE) + 3, 'pagine attese')


main()
