# Archivierung und Versandabgleich

Dieser Ablauf gilt für beide Newsletter-Profile. Er ergänzt die redaktionelle
[Prüfliste](publishing-workflow.md). Der automatisierte Release-Pfad bleibt bis
zur Erfüllung seiner [Produktionssperre](n8n-integration.md) gesperrt.

## Verantwortung

Für jede Ausgabe benennt das Redaktionsteam vor dem Versand intern eine
verantwortliche Person. Sie koordiniert Quellenprüfung, Freigabe und
Versandabgleich; die einzelnen Schritte können von anderen Personen ausgeführt
werden. Zuständigkeiten und interne Nachweise werden außerhalb des öffentlichen
Repositorys festgehalten. Ins öffentliche Protokoll gehören Rollen und
Prüfergebnisse, keine privaten Kontaktdaten oder Abonnenteninformationen.

## Vom Entwurf zum Versand

1. Ausgabe validieren und HTML sowie eine **vorläufige** Markdown-Fassung mit
   `scripts/render-issue.mjs` außerhalb des Archivs erzeugen. Das Markdown bildet
   nur den angelieferten Datenstand ab.
2. Entwurf in Ghost öffnen; Inhalte, Quellen, Lizenz und Bilder anhand der
   redaktionellen Prüfliste prüfen. Web-, Mobil- und E-Mail-Vorschau kontrollieren.
3. Testmail manuell aus Ghost senden und Darstellung und Links prüfen. Nach jeder
   inhaltlichen Änderung erneut prüfen und bei Bedarf eine weitere Testmail senden.
   Testmails selbst und Empfängerangaben nicht im Repository speichern.
4. Die zuständige Redaktion gibt den endgültigen Inhalt frei. In Ghost Newsletter,
   Zielgruppe und Veröffentlichungsmodus kontrollieren und den Versand manuell
   auslösen. Im internen Nachweis Freigabe und Ergebnis festhalten.
5. Erst nach bestätigtem Versand archivieren. Bei unbestätigtem oder fehlgeschlagenem
   Versand keinen Eintrag als versendet kennzeichnen.

## Versandfassung ermitteln und abgleichen

1. Eine autorisierte Person öffnet den tatsächlichen Versandnachweis bzw. die
   empfangene Ausgabe in Ghost oder in einem dafür vorgesehenen Postfach. Der
   aktuelle Web-Post oder ein später bearbeiteter Ghost-Entwurf allein belegt
   den ursprünglichen E-Mail-Inhalt nicht. Wenn die versendete Fassung dort nicht
   zuverlässig einsehbar ist, gilt der Abgleich als **offen**; keine Übereinstimmung
   behaupten und keine Abonnentendaten exportieren.
2. Die versendeten redaktionellen Inhalte einschließlich Betreff, Reihenfolge,
   Texten, Quellenlinks, Bildern und Bildunterschriften mit dem vorläufigen
   Markdown vergleichen. Das Markdown bei Abweichungen anhand der versendeten
   Fassung überarbeiten. Ein erneutes Rendern aus unverändertem JSON übernimmt
   spätere Ghost-Änderungen nicht. Nicht darstellbare oder nicht überprüfbare
   Inhalte im Protokoll benennen.
3. Das Ergebnis erneut gegen die Versandfassung prüfen. Eine zweite Person kann
   den Abgleich übernehmen; die verantwortliche Redaktion bestätigt ihn. Erst
   dann den Status **abgeglichen** im Protokoll setzen. Bei offenen Abweichungen
   oder fehlender Versandfassung **offen** belassen und das Archiv nicht als
   geprüfte Versandfassung ausgeben.
4. Das Markdown dokumentiert die redaktionellen Inhalte und ihre Links, nicht
   die bytegenaue E-Mail, individuelle Anreden, Tracking- oder Abmeldelinks,
   technische Header oder Empfänger. Betreff und gegebenenfalls relevante
   Abweichungen zum E-Mail-Layout im Protokoll erfassen. Keine personenbezogenen
   Daten, Zugangsdaten, privaten Nachweise oder personalisierten URLs übernehmen.

## Ablage und Versionen

- Profil `edu`: `archive/edu/`; Profil `material`: `archive/material/`.
- Name der geprüften Erstfassung: `YYYY-MM-DD-ausgabe-NNNN.md`. Das Datum ist
  das tatsächliche Versanddatum; `NNNN` ist die Ausgabennummer mit mindestens
  vier Stellen, etwa `2026-07-21-ausgabe-0001.md`. Die Profilverzeichnisse
  trennen gleiche Nummern.
- Daneben liegt `YYYY-MM-DD-ausgabe-NNNN.protokoll.md`, ausgefüllt anhand der
  [Vorlage](vorlagen/archivprotokoll.md). Das Protokoll benennt Status,
  Prüfgrundlage, Betreff, Abweichungen und gegebenenfalls Korrekturen. Interne
  Belege bleiben im dafür vorgesehenen geschützten System.
- Archivdatei und Protokoll gemeinsam prüfen, dann `npm run check:public`
  ausführen. Erst nach erfolgreichem Check dürfen sie öffentlich eingecheckt
  werden. Der Check ersetzt keine manuelle Prüfung auf sensible Daten.

## Korrekturen nach Versand

Die geprüfte Erstfassung bleibt als Dokumentation des versendeten Inhalts
unverändert. Für eine redaktionelle Korrektur eine Kopie als
`YYYY-MM-DD-ausgabe-NNNN-korrektur-01.md` ablegen, weitere fortlaufend `-02`
benennen. Oben in der Kopie Korrekturdatum, Grund und den Hinweis ergänzen,
dass die ursprüngliche E-Mail unverändert bleibt. Im Protokoll auf jede
Korrektur, die betroffenen Stellen und gegebenenfalls eine separate öffentliche
Richtigstellung verweisen. Nie behaupten, eine Korrekturdatei sei die
ursprünglich versendete Fassung. Wenn die Erstfassung selbst falsch archiviert
wurde, den Fehler und die Korrektur nachvollziehbar im Protokoll und in der
Versionshistorie dokumentieren; keine stille Überschreibung.

## Probe ohne Versand

Die [Archivprobe](../examples/archivprobe/README.md) demonstriert den Abgleich
an Beispieldaten einschließlich einer simulierten Änderung in Ghost. Sie ist
kein Nachweis eines echten Versands oder einer Ghost-Integration.
