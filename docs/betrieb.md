# Betrieb und Qualitätssicherung

## Voraussetzungen und Installation

Node.js ab Version 22 und npm werden benötigt. Die CI prüft die Hauptversionen
22, 24 und 26; andere Versionen ab 22 sind nicht durch diese Matrix nachgewiesen.
Im Repository installiert `npm ci` anhand der Lockdatei die Abhängigkeiten. Ein
Netzzugang zur Paketregistrierung oder ein entsprechend gefüllter npm-Cache ist
dafür erforderlich.

```bash
npm ci
npm run verify
npm run check:public
```

Die GitHub-Actions-Datei `.github/workflows/verify.yml` führt diese Befehle bei
Pushes und Pull Requests für jede Version aus. Die Tests verwenden simulierte
Ghost-Antworten und benötigen keine Ghost-Zugangsdaten. Ein grüner Lauf belegt
keine Verbindung zu Ghost, keine Freigabe und keinen Versand. Damit ein
fehlgeschlagener Lauf eine Zusammenführung tatsächlich blockiert, müssen die
jeweiligen Checks in den GitHub-Branch-Regeln als erforderlich eingerichtet
werden; die Workflow-Datei allein erzwingt das nicht.

## Prüffehler zuordnen

`npm run verify` führt diese Gruppen nacheinander aus und stoppt beim ersten
Fehler. Für die gezielte Diagnose lässt sich jede Gruppe einzeln starten:

| Befehl | Gegenstand |
| --- | --- |
| `npm run test:validation` | Schema, Profile, Eingaben und Datenvertrag |
| `npm run test:rendering` | HTML, Markdown, Reihenfolge und Sonderzeichen |
| `npm run test:release` | Inhaltshash, Draft-Payload, Wiederholungen und simulierte Ghost-Fehler |
| `npm run test:smoke` | Beispielausgaben, Zusammenwirken der Module und Public-Safety-Scan |
| `npm run check:public` | gesonderter Scan auf erkannte sensible Inhalte |

Die Testausgabe nennt den fehlgeschlagenen Fall. Bei einem Schemafehler den
angegebenen Feldpfad und den [Agentenvertrag](agent-contract.md) prüfen; beim
Rendering Eingabe und Vorlagen vergleichen. Bei Fehlern an der Integrationsgrenze
zuerst Hash, vollständiges `payload.issue` und Jobidentität anhand des
[n8n-Vertrags](n8n-integration.md) kontrollieren. Der Public-Safety-Check nennt
Datei, Zeile und Regel, nicht den gefundenen Wert. Befunde manuell bewerten und
vor einer Veröffentlichung beheben.

## Ghost und Zugangsdaten

Der manuelle Einzelaufruf `scripts/create-ghost-draft.mjs` erwartet
`GHOST_ADMIN_API_URL` und `GHOST_ADMIN_API_KEY` als Prozessvariablen. Die einzige
zulässige Ziel-Origin ist `https://edunewsletter.de`. Der Aufruf erstellt bei
jedem erfolgreichen Aufruf einen neuen Entwurf und hat keinen
Wiederholungsschutz. Er veröffentlicht nicht und versendet keine E-Mail.

Der getrennte Release-Pfad benötigt zusätzlich `RELEASE_STATE_DIR`. Voraussetzungen,
Produktionssperre, gemeinsame dauerhafte Speicherung und Umgang mit unklarem
Ergebnis stehen im [n8n-Vertrag](n8n-integration.md). Bei Netzwerkfehlern,
unerwarteten Ghost-Antworten oder gesperrtem Zustand zuerst den Ghost-Stand und
den laufenden Prozess prüfen; nicht blind erneut ausführen oder den Zustand
löschen. Die Ausgabe des Werkzeugs enthält keine Ghost-Fehlerdetails; Diagnose
gegebenenfalls im zugriffsgeschützten Ghost-Betrieb durchführen.

Zugangsdaten ausschließlich über einen geeigneten geheimen Konfigurationskanal
als Prozessvariablen bereitstellen, nicht in Skripte, Versionsverwaltung,
Jobdateien, Testdaten oder CI-Ausgaben schreiben. Keine echten Schlüssel in
Pull Requests oder Fehlermeldungen kopieren. Ein kompromittierter Schlüssel muss
widerrufen und ersetzt werden; siehe [SECURITY.md](../SECURITY.md).
Die öffentliche Sicherheitsprüfung ersetzt keine sorgfältige Sichtprüfung.
