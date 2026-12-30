# Publishing-Workflow

## Zielzustand

```text
KI-Agenten
  -> strukturierte JSON-Ausgabe
  -> Validierung und Deduplizierung
  -> Ghost-HTML und Markdown-Archiv
  -> Ghost-Entwurf
  -> redaktionelle Prüfung
  -> Ghost-Vorschau und Test-E-Mail
  -> manuelle Veröffentlichung und Versand
  -> Archivierung
```

## Warum der Versand manuell bleibt

Der aktuell eingesetzte Ghost-MCP kann Posts als Entwurf anlegen und aktualisieren. Seine Post-Werkzeuge unterstützen aber keinen `newsletter`-Parameter. Ghost benötigt diesen Parameter, um beim Veröffentlichen den richtigen Newsletter-Verteiler auszuwählen.

Bis ein eigener, getesteter Versandadapter existiert, gilt deshalb:

- Automatisierung endet beim Ghost-Entwurf.
- Der Entwurf wird in Ghost auf Web-, Mobil- und E-Mail-Darstellung geprüft.
- Eine Test-E-Mail wird manuell versendet.
- Newsletter, Zielgruppe und Veröffentlichungsmodus werden manuell ausgewählt.
- Erst danach wird veröffentlicht und versendet.

## Redaktionelle Prüfliste

Vor Freigabe und Versand prüft eine Person für jeden Beitrag:

- Originalquelle und Link öffnen; Quelle, Datum und Aussagen in Zusammenfassung
  und Relevanz mit dem Original abgleichen.
- Auswahl, Aktualität, verständliche Sprache und möglichen Personenbezug prüfen.
- Bei Materialien Fach, Stufe, Materialtyp, Lizenz, Kosten und Anmeldung anhand
  der Quelle prüfen; Unklarheiten kennzeichnen statt Angaben zu erfinden.
- Bildrechte, Bildquelle, Alternativtext und Bildunterschrift prüfen.
- Ghost-Entwurf in Web-, Mobil- und E-Mail-Vorschau sowie per manueller Testmail
  auf Reihenfolge, Links, Bilder, Sonderzeichen und Lesbarkeit prüfen.
- Newsletter, Zielgruppe und Veröffentlichungsmodus vor dem manuellen Versand
  kontrollieren. Technische Validierung belegt weder Quellen noch Rechte.

## Ghost-Zuordnung

| Profil | Ghost-Newsletter | geplanter Slug | Veröffentlichung |
| --- | --- | --- | --- |
| `edu` | EduNewsletter | `edu-newsletter` | Website und E-Mail |
| `material` | MaterialNewsletter | `material-newsletter` | Website und E-Mail |

## Sicherheitsregeln

- Der lokale Publisher erzwingt `status: draft`.
- Ghost-Zugangsdaten werden nicht in Dateien, Logs oder Repository-Artefakte geschrieben.
- Mitglieder- und Abonnentendaten werden niemals in Repository-Artefakte eingelesen oder exportiert.
- Vor jedem öffentlichen Commit muss `npm run check:public` erfolgreich sein.
- Vor jeder Aktualisierung wird der aktuelle Ghost-Stand erneut gelesen.
- Versand ist niemals eine implizite Folge des Renderings.
- Nach bestätigtem Versand werden die redaktionellen Inhalte mit der versendeten
  E-Mail abgeglichen und als Markdown archiviert; Details und Grenzen stehen im
  [Archivierungsablauf](archivierung.md).
