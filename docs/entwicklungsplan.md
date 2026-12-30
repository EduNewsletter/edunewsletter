# Entwicklungsplan

Stand: 17. Dezember 2026. Dieser Plan beschreibt den anhand des Repositorys
sichtbaren Stand; die Umsetzung und der Betrieb externer Systeme sind nicht
geprüft. Prioritäten sind eine Empfehlung, keine zugesagten Termine.

## Ziel und Grenzen

Zwei Newsletter-Profile sollen aus strukturierten Daten zuverlässig validiert,
gerendert und als Ghost-Entwurf für die redaktionelle Prüfung bereitgestellt
werden. Veröffentlichung, Verteilerwahl, Testmail und Versand bleiben manuell.
Die Archivierung soll die tatsächlich versendete Ausgabe dokumentieren.

## Ausgangslage

- Schema, Beispiele, profilabhängige HTML- und Markdown-Renderer sowie ein
  Ghost-Draft-Publisher sind vorhanden.
- Ein Validator prüft den n8n-Jobumschlag. Der Vertrag beschreibt Idempotenz;
  der lokale Ghost-Publisher legt jedoch bei jedem Aufruf einen Entwurf an.
- `npm run verify` prüft Beispiele, ausgewählte Fehlerfälle, Renderer,
  Draft-Payload und öffentliche Sicherheit und lief zum Planungsstand erfolgreich.
- Der Validator ist separat vom JSON-Schema implementiert. Die Prüfung in
  `verify` kontrolliert lediglich die Schema-Version, nicht die vollständige
  Übereinstimmung von Schema und Implementierung.
- Ein vollständiger n8n-Workflow, eine Webapp und deren Betriebszustand sind in
  diesem Repository nicht nachweisbar. Der Übergabevertrag sperrt den
  Produktionspfad, bis die Webapp vollständige Ausgaben liefert.

## Prioritäten und Meilensteine

### 1. Datenvertrag und Validierung absichern — hoch

- Schema und Validator auf Abweichungen prüfen und eine verbindliche Quelle
  für strukturelle Regeln festlegen; profilspezifische Regeln ergänzend prüfen.
- Ungültige Datentypen und verschachtelte Felder kontrolliert ablehnen, statt
  bei der Validierung oder beim Rendering abzubrechen. Kalenderdaten und
  optionale Felder einschließlich Bildern und Tags prüfen.
- Positiv- und Negativfälle für beide Profile, Dubletten und Grenzwerte
  ergänzen; Schema und Laufzeitvalidierung mit denselben Beispielen abgleichen.

**Abnahme:** Ungültige Eingaben liefern nachvollziehbare Fehler; gültige
Beispiele bestehen Schema- und Laufzeitprüfung. Beide Prüfungen sind Teil von
`npm run verify`.

### 2. Rendering und redaktionelle Qualität — hoch

- HTML und Markdown für beide Profile anhand repräsentativer Ausgaben prüfen:
  Reihenfolge, Sonderzeichen, Links, Bilder und Materialmetadaten.
- Klären, welche Felder im Archiv erscheinen müssen, insbesondere Relevanz,
  Quellen- und Bildangaben; Renderer und Vertrag entsprechend angleichen.
- Eine kurze redaktionelle Prüfliste für Quellen, Aussagen, Lizenzen und
  Darstellung in Ghost dokumentieren. Automatische Validierung ersetzt keine
  inhaltliche Quellenprüfung.

**Abnahme:** Beispiele decken die vereinbarte Ausgabe ab; Abweichungen zwischen
HTML, Archiv und Vertrag sind dokumentiert oder behoben.

### 3. Automatisierungsgrenze und Ghost-Entwürfe — hoch

- Mit den Verantwortlichen der Webapp und von n8n das vollständige
  `payload.issue` und die Zuständigkeit für den Release-Ablauf festlegen.
- Kanonisierung und Berechnung des Inhaltshashes spezifizieren und prüfen;
  der vorhandene Validator vergleicht bislang die übergebenen Werte, berechnet
  aber keinen Hash aus dem Inhalt.
- Persistente Idempotenz und Wiederverwendung hashgleicher Entwürfe im
  zuständigen System umsetzen und bei Wiederholungen und Fehlern testen.
- Ghost-Anfragen mit einem Testserver prüfen: ausschließlich Draft-Payload,
  Fehlerbehandlung und keine Preisgabe von Zugangsdaten. Vorhandene
  Ziel-URL-Prüfung einschließlich HTTPS überprüfen.
- Erst danach einen abgestimmten Staging-Lauf mit beiden Profilen durchführen;
  Produktionssperre bis zur vollständigen Übergabe beibehalten.

**Abnahme:** Wiederholte identische Jobs erzeugen im integrierten Ablauf keinen
zweiten Entwurf; geänderte Inhalte und Fehlerfälle sind nachvollziehbar. Der
Staging-Nachweis zeigt ausschließlich Entwürfe und enthält keine Geheimnisse.

### 4. Archivierung und Betriebsablauf — mittel

- Den manuellen Ablauf für Vorschau, Testmail, Freigabe und Versand konkretisieren.
- Festlegen, wie die tatsächlich versendete Fassung einschließlich nachträglicher
  Ghost-Änderungen für das Markdown-Archiv erfasst und geprüft wird.
- Dateinamen, Versionierung, Verantwortlichkeit und Umgang mit Korrekturen
  dokumentieren; keine Abonnentendaten archivieren.

**Abnahme:** Eine Probeausgabe kann vom Entwurf bis zum geprüften Archiv anhand
der Anleitung nachvollzogen werden; Abweichungen zur versendeten Fassung sind
erkennbar.

### 5. Wiederholbare Qualitätssicherung — mittel

- Automatische Repository-Prüfung für unterstützte Node-Versionen einrichten:
  mindestens `npm run verify` und den öffentlichen Sicherheitscheck.
- Prüffehler für Datenvertrag, Rendering und Integrationsgrenze so ausgeben,
  dass sie einzeln zugeordnet werden können.
- Betriebsanleitung um Voraussetzungen, Fehlerdiagnose und sichere Behandlung
  von Zugangsdaten ergänzen.

**Abnahme:** Änderungen werden durch reproduzierbare Checks geprüft; ein
fehlgeschlagener Check ist vor einer Zusammenführung sichtbar.

## Abhängigkeiten und Entscheidungen

1. Vertrag und Tests zuerst stabilisieren; darauf bauen die Integrationstests auf.
2. Webapp- und n8n-Zustand sowie Verantwortlichkeiten müssen extern geklärt
   werden, bevor der integrierte Produktionspfad freigegeben werden kann.
3. Archivtreue hängt davon ab, wie die endgültige Ghost-Fassung nach manuellen
   Änderungen zugänglich gemacht wird.
4. Ein automatisierter Versandadapter ist nicht Bestandteil dieses Plans. Eine
   spätere Entscheidung darüber benötigt einen eigenen Entwurf und Tests.
