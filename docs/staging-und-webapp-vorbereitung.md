# Staging-Befund und Vorbereitung der Webapp-Integration

Stand der lokalen Repository-Prüfung: 17. Dezember 2026. Die Angaben zum Betrieb
sind Dokumentations- und Konfigurationsbefunde, keine aktuelle Live-Prüfung.
Es wurden keine Zugangsdaten gelesen, Dienste verändert oder Deployments gestartet.

## Vorhandene Staging-Bausteine

| Komponente | Nachgewiesener lokaler Stand | Für den Release-Nachweis noch offen |
| --- | --- | --- |
| Webapp | `EduNewsletter-Webapp/wrangler.jsonc` definiert `staging` mit eigenem Worker-Namen, `workers_dev: false`, n8n-Backend und einem Validierungs-Gateway. `npm run preview` bietet einen lokalen workerd-Lauf. | Die Dokumentation `docs/cloudflare-data-gateway.md` berichtet, dass ein echtes Deployment, eine Access-geschützte Route, Wrangler-Authentifizierung und das Gateway-Secret noch fehlten. Aktueller Cloudflare-Status wurde nicht geprüft. |
| n8n | Ein isolierter CAS-Validierungsworkflow und eine Test-Collection wurden laut `EduNewsletter/Data-Gateway-v3.md` am 27. Juli 2026 für einen lokalen workerd-Durchlauf benutzt. | Laut Bericht wurden Workflow und Collection danach deaktiviert bzw. gelöscht. Der Bericht belegt keinen vollständigen Release-Artefakt-Workflow und keinen aktuell verfügbaren isolierten Staging-Pfad. |
| Ghost | Der Publisher dieses Repositorys erlaubt derzeit ausschließlich die produktive Origin `https://edunewsletter.de`. | Eine separate Ghost-Staging-Instanz oder isolierte Credentials sind in den geprüften Repository-Dokumenten nicht nachgewiesen. Der Publisher kann derzeit keine andere Origin ansprechen. Kein produktiver Entwurf als Ersatz für einen Staging-Nachweis. |

Die n8n-URL in der Webapp-Konfiguration allein belegt weder, dass der Testpfad
noch aktiv ist, noch, dass alle von ihm verwendeten Daten und Credentials
isoliert sind. Für Staging müssen Webapp, alle Gateway- und
Automationsworkflows, Datenbank, Callback-Ziel, Artefaktziele, Secret-Speicher
und Ghost gemeinsam als isolierter Ablauf geprüft werden. `n8n-integration.md`
behält die Produktionssperre bei.

## Ausgangslage des Webapp-Vertrags

Geprüfter Webapp-Stand: Commit `7572fd3`; der lokale Checkout war zum Zeitpunkt
der Prüfung unverändert. Die Referenzen unten beziehen sich auf dieses Repo.

- `src/app/api/issues/[newsletterNo]/release/route.ts` übergibt derzeit
  `payload: { version }`; `payload.issue` fehlt.
- `src/lib/issue-content.ts` hasht eine Auswahl aus Newsletternummer, Titel,
  Einleitung und sortierten Artikeldaten. Das ist nicht der Hash des
  vollständigen Publishing-JSON aus `edunewsletter`.
- `src/lib/versioning.ts`, `src/lib/automation.ts`, Social-Synchronisierung und
  Callbacks verwenden den bestehenden `contentHash` für Identität und
  Konsistenz. Ein isolierter Austausch der Hashfunktion würde bestehende
  Versionen und Social-Status beeinflussen.
- `src/lib/issue-domain.ts` speichert für Ausgaben und Einträge nur einen Teil
  des Publishing-Vertrags. `src/lib/selections.ts` normalisiert Auswahlzeilen auf
  UUID, Titel, URL, Nummer und Freigabe. Artikelansichten enthalten zwar weitere
  Metadaten, diese werden aber nicht vollständig in die Version übernommen.
- Die Webapp-Sektionen `im-fokus`, `kurz-notiert`, `materialien` entsprechen
  nicht den Publishing-Sektionen. Eine automatische 1:1-Zuordnung wäre geraten.

## Vorbereitete Änderungen

1. **Redaktionelles Datenmodell und UI:** In `issue-domain.ts`, den zugehörigen
   Update-Schemas und Composer-Formularen Profil, Betreff, Schluss,
   Veröffentlichungsdatum und zulässige Publishing-Sektion erfassen. Pro Eintrag
   Quelle, Veröffentlichungsdatum, Relevanz, Tags und gegebenenfalls Bilddaten
   persistieren. Für `material` zusätzlich Fach, Stufe, Materialtyp, Lizenz,
   Zugang und Anmeldung erfassen. Quelle und Rechte redaktionell prüfen; fehlende
   Werte nicht aus Platzhaltern, Autorennamen oder geratenen Lizenzen ableiten.
   Für bereits vorhandene Artikel können verfügbare Metadaten als Vorschlag
   dienen, müssen aber vor Freigabe vollständig und gültig sein.
2. **Beide Datenpfade:** MongoDB-Dokumente, Gateway-Commands und
   Gateway-Responses für die neuen Felder gemeinsam erweitern, inklusive
   Revision und Idempotenz. Die v4-Lifecycle-Persistenz und ihre n8n-Verträge
   müssen denselben Snapshot unverändert speichern. Änderungen am Gateway und
   den n8n-Workflows gehören zum dort ausgewiesenen Verantwortungsbereich.
3. **Snapshot und Hash:** Vor dem Erzeugen einer Version ein vollständiges,
   validiertes `payload.issue` aufbauen und unveränderlich in der Version
   speichern. Den Publishing-Hash genau nach `docs/n8n-integration.md` aus diesem
   Snapshot berechnen. Bestehende Versionen und ihre Hashes nicht still
   umschreiben. Vor Implementierung verbindlich entscheiden, ob ein separater
   Publishing-Hash eingeführt wird oder der bestehende Hash versioniert
   migriert wird; alle Job-, Callback-, Artefakt- und Social-Vergleiche müssen
   dieselbe Versionierung verstehen. Rückwärtskompatibilität und Migration der
   Bestandsdaten explizit testen.
4. **Release-Route:** Vollständigkeit und Publishing-Schema **vor**
   `releaseNewsletterVersion` und vor jedem seiteneffektbehafteten Dispatch
   prüfen. Den eingefrorenen Snapshot zusammen mit der passenden Version
   übergeben: `payload: { issue: publishingIssue, version }`. Job-Hash,
   Versionshash und Hash des Snapshots müssen entsprechend der abgestimmten
   Hashversion übereinstimmen. Fehlen Felder, mit feldbezogenen Fehlern
   abbrechen und die Ausgabe im Entwurfszustand belassen.
5. **Vertragstests:** Die beiden Jobbeispiele unter
   `examples/automation-contract/` als gemeinsame Testvektoren verwenden.
   Für beide Profile Schema und Hash in Webapp und Publisher unabhängig prüfen;
   zusätzlich fehlende Felder, ungültige Sektionen, Materialmetadaten,
   veränderten Inhalt, Unicode und Reihenfolge, Wiederholungen, Konflikte und
   bereits gespeicherte alte Versionen testen. Den Webapp-Gate `npm run verify`
   im Webapp-Repository ausführen.
6. **Staging:** Vor Live-Tests eine getrennte Ghost-Instanz und isolierte
   Endpunkte nachweisen. Der Publisher muss für Staging eine ausdrücklich
   konfigurierte, vertrauenswürdige HTTPS-Origin erlauben, ohne die produktive
   Origin-Prüfung zu lockern oder eine URL aus dem Job zu akzeptieren. Erst nach
   isolierten Vertrags- und Wiederholungstests beide Profile end-to-end prüfen;
   Veröffentlichung und Versand bleiben manuell und sind nicht Bestandteil des
   Tests.

## Entscheidungspunkte

- Verantwortliche für Webapp, Gateway und n8n bestätigen Feldherkunft,
  Sektionen und das Migrationsverfahren. Die `AGENTS.md` der Webapp weist
  Gateway-, Versions- und n8n-Dateien ausdrücklich einem anderen Zuständigkeits-
  bereich zu.
- Betreiber bestätigen anhand aktueller Infrastruktur, ob eine geschützte
  Cloudflare-Route, isoliertes n8n und Ghost-Staging existieren oder eingerichtet
  werden müssen. Die alten lokalen Nachweise ersetzen diese Bestätigung nicht.
- Bis diese Punkte gelöst und zwei integrierte Staging-Läufe dokumentiert sind,
  keinen Release-Schalter aktivieren und keine Produktionsdaten als Testdaten
  verwenden.
