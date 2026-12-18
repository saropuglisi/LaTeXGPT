<div align="center">

# Σ LaTeXGPT

**Modifica il testo di un PDF con ChatGPT. Controlla ogni sostituzione prima di applicarla.**

[Avvio](#avvio-su-macos) · [Come funziona](#come-funziona) · [Archivio e privacy](#archivio-e-privacy) · [Test](#test)

![LaTeXGPT con chat a sinistra e PDF originale a destra, durante la revisione del titolo](docs/review.png)

</div>

## Come funziona

Apri un PDF e scrivi, per esempio, *«Nel titolo sostituisci solo “solare” con “pulita”»*. Nella chat puoi confrontare il testo attuale e quello proposto, selezionare le modifiche e scegliere **Applica** o **Scarta**.

| Modalità | Quando usarla | Risultato |
| --- | --- | --- |
| **Importa PDF** | Per correggere una data, un nome o una frase breve | Sostituzioni sul PDF esistente conservando grafica e immagini |
| **Nuovo documento** | Per partire da una pagina vuota | Sorgente LaTeX modificabile, anteprima automatica e download PDF o .tex |
| **Copia LaTeX** | Per riscrivere, riorganizzare o trascrivere pagine | Nuova chat con una ricostruzione modificabile, separata dall’originale |

### Cosa cambia nel PDF

PyMuPDF estrae i frammenti di testo e assegna a ciascuno un identificatore. Terra 6.1 Medium propone sostituzioni puntuali. Dopo la conferma, il programma rimuove i caratteri selezionati e inserisce il nuovo testo conservando la posizione di partenza. Confronta poi il rendering di tutte le pagine a 72 dpi, escludendo le aree selezionate con un margine di due punti. Se rileva differenze esterne, scarta il risultato.

Il pulsante **Originale** mostra il file importato e permette di scaricarlo intatto. **PDF** torna alla versione corrente. La freccia annulla l’ultima modifica della sessione.

<details>
<summary>Vedi il risultato sul documento di esempio</summary>

![Titolo modificato in Energia pulita, con lo stesso grafico](docs/editor.png)

</details>

### Limiti

- PDF fino a 25 MB e 80 pagine. La chat diretta accetta fino a 300.000 caratteri di testo indicizzato.
- Le correzioni dirette richiedono testo selezionabile orizzontale. Il nuovo testo deve entrare nello spazio disponibile. Il font può essere sostituito o ridotto fino al 22%. Le pagine ruotate, con link, annotazioni o moduli sono escluse dalla modifica diretta.
- L’ordine di estrazione del testo può cambiare. Il controllo visivo non verifica firme digitali, metadati o accessibilità. Conserva una copia dei file importanti.
- Per scansioni e modifiche strutturali usa **Copia LaTeX** su un massimo di 12 pagine. Verifica formule e impaginazione. In questa modalità le figure possono diventare segnaposto.

## Avvio su macOS

Servono Node.js recente (consigliato 24 o superiore), Python 3.11 o superiore, Tectonic e la CLI Codex con accesso ChatGPT al modello `gpt-6.1-terra`. Il programma cerca prima la CLI inclusa nell’app ChatGPT per Mac e poi `codex` nel PATH. Puoi indicare un eseguibile con `CODEX_BIN`.

```sh
git clone https://github.com/saropuglisi/LaTeXGPT.git
cd LaTeXGPT
brew install node python tectonic
./Avvia\ LaTeXGPT.command
```

Dopo l’installazione puoi fare doppio clic su **Avvia LaTeXGPT.command**. Il primo avvio scarica le dipendenze. Apri [127.0.0.1:3210](http://127.0.0.1:3210) e scegli **Collega ChatGPT** se necessario. La disponibilità del modello e i limiti dipendono dall’account e dalla versione della CLI.

<details>
<summary>Installazione manuale</summary>

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm start
```

</details>

## Archivio e privacy

- Le chat, i PDF e le proposte in attesa sono salvati in IndexedDB nel profilo del browser. Puoi cercare ed eliminare le conversazioni da **Archivio**. Cancellare i dati del sito rimuove anche i documenti.
- L’importazione del PDF avviene in locale. Quando invii un messaggio, Codex riceve la richiesta, fino a sei messaggi recenti e il testo indicizzato del PDF o il sorgente LaTeX. La conversione in copia LaTeX invia le immagini delle pagine dopo conferma.
- La compilazione usa Tectonic in modalità `--untrusted` e su macOS applica ulteriori restrizioni di accesso ai file. L’app è pensata per uso personale in locale. Evita documenti non attendibili e non esporre il server in rete.
- Il progetto è indipendente e usa la sessione locale di Codex. Non richiede chiavi API nel repository.

## Test

Con il server attivo, in un secondo terminale esegui

```sh
npx playwright install chromium
npm test
```

Il test genera un PDF di due pagine con un grafico raster, simula la risposta di Terra e verifica modifica, immagine incorporata, seconda pagina, ripristino, archivio, compilazione ed editor mobile. Per usare il modello reale sullo stesso documento sintetico esegui `LIVE=1 npm test`. Questa prova utilizza il piano ChatGPT collegato.

**Tecnologie** · JavaScript · Node.js · PDF.js · PyMuPDF · Tectonic · Codex CLI · Playwright
