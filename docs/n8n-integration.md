# n8n-Übergabevertrag

Dieses öffentliche Repository ist die fachliche Quelle für Validierung,
Rendering und Ghost-Draft-Erzeugung. Ein n8n-Workflow darf davon keine zweite,
abweichende Ausgabestruktur ableiten.

## Artefaktjob

`create_release_artifacts` erhält einen unveränderlichen Job-Umschlag:

```json
{
  "schemaVersion": 1,
  "jobId": "uuid",
  "action": "create_release_artifacts",
  "newsletterNo": 1,
  "versionNo": 1,
  "contentHash": "sha256",
  "idempotencyKey": "1:1:create_release_artifacts:sha256",
  "callbackToken": "one-time-secret",
  "payload": {
    "issue": {},
    "version": {}
  }
}
```

Dabei gilt:

- `payload.issue` erfüllt vollständig `schemas/newsletter-issue.schema.json`;
- Newsletter- und Versionsnummer sowie `contentHash` stimmen im Umschlag und
  in `payload.version` überein;
- der Idempotenzschlüssel wird ausschließlich aus Nummern, Aktion und Hash
  gebildet;
- eine frei übergebene Callback-URL ist nicht Teil des Vertrags;
- Zugangsdaten, Ziel-Origins und Repository-Ziele kommen ausschließlich aus
  der n8n-Laufzeitkonfiguration;
- der lokale Release-Pfad verwendet einen dauerhaften Zustand für Wiederholungen;
  sein Betrieb und die Anbindung an n8n müssen vor Produktion nachgewiesen werden.

Vor einem Staging-Lauf:

```bash
npm run validate:automation -- /path/to/release-job.json
```

## Inhaltshash (Integrationsvorschlag)

`contentHash` ist der kleingeschriebene SHA-256-Hexwert der UTF-8-Kodierung des
kanonisierten vollständigen `payload.issue`, ohne Jobumschlag oder `version`.
JSON-Objektschlüssel werden rekursiv nach UTF-16-Codeeinheiten sortiert; Arrays
behalten ihre Reihenfolge. Schlüssel und primitive Werte werden wie durch
JavaScript `JSON.stringify` serialisiert, ohne zusätzliche Leerzeichen oder
Unicode-Normalisierung. Es gelten JSON-Zahlen als JavaScript-Zahlen. Beispiel:
`{"b":2,"a":1}` wird zu `{"a":1,"b":2}` und ergibt
`43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777`.
Der Validator berechnet den Hash selbst und vergleicht ihn mit dem Umschlag und
der Version. Dieses Verfahren ist eine Schnittstellenvorgabe dieses Repositorys;
Kompatibilität mit der Webapp und n8n ist noch abzustimmen und zu testen.

## Lokaler Release-Pfad und Wiederholungen

`scripts/create-release-draft.mjs <release-job.json>` validiert den Job und
verwendet `GHOST_ADMIN_API_URL`, `GHOST_ADMIN_API_KEY` und den absoluten Pfad
`RELEASE_STATE_DIR`. Der Pfad muss außerhalb des öffentlichen Repositorys auf
einem dauerhaften, zugriffsbeschränkten Dateisystem liegen. Alle beteiligten
Worker müssen denselben Zustand sehen und atomare Verzeichniserstellung und
Umbenennung unterstützen; getrennte oder flüchtige Zustände bieten keinen
systemweiten Schutz. Ausschließlich dieser Pfad darf für denselben Release
verwendet werden. Der ältere `create-ghost-draft.mjs` ist ein manueller
Einzelaufruf ohne Wiederholungsschutz und darf nicht parallel dazu eingesetzt
werden.

Ein atomar angelegtes Verzeichnis pro Inhaltshash verhindert parallele POSTs;
nach bestätigtem Erfolg speichert es Hash und Ghost-ID. Gleicher Inhalt wird
auch bei anderer Versionsnummer wiederverwendet. Der Zustand enthält keine
Zugangsdaten oder Callback-Tokens. Ein gesperrter, unvollständiger Zustand kann
auch nach einem erfolgreichen Ghost-POST auftreten: Er wird nicht automatisch
freigegeben. Eine verantwortliche Person muss zunächst Ghost und den
Prozesszustand abgleichen und den Vorfall dokumentieren, bevor ein kontrollierter
neuer Versuch erfolgen kann. Zustand nicht während laufender Arbeit entfernen.

Bei Wiederholung liest der Release-Pfad den Ghost-Entwurf anhand der gespeicherten
ID erneut. Er gibt ihn nur bei Status `draft` und exakt übereinstimmenden
HTML-, Titel-, Betreff-, Auszugs-, Tag- und E-Mail-Feldern sowie gegebenenfalls
Slug zurück. Fehler, fehlende Felder oder Abweichungen sperren die automatische
Wiederverwendung und erfordern einen manuellen Abgleich. Der Vergleich ist
bewusst streng: Wenn Ghost HTML beim Import umformt, kann auch ein inhaltlich
identischer Entwurf zurückgewiesen werden. Das tatsächliche Verhalten muss im
Staging geprüft werden. Der Lesezeitpunkt verhindert keine anschließende
Änderung in Ghost; eine redaktionelle Prüfung bleibt erforderlich.

## Ghost-Grenze

n8n darf ausschließlich einen Ghost-Entwurf erstellen oder einen bereits
vorhandenen, hashgleichen Entwurf wiederverwenden. Der Payload muss mindestens
`status: draft`, `email_only: false`, `email_subject`, `custom_excerpt` und den
internen Profil-Tag enthalten. Veröffentlichung, Zielgruppenwahl, Testmail und
Versand bleiben manuell.

## Produktionssperre

Der Release-Pfad darf erst aktiviert werden, wenn die Webapp den vollständigen
`payload.issue` erzeugt. Ein Snapshot nur aus Titel, Einleitung, URL,
Abschnitt und Zusammenfassung reicht nicht: Quelle, Veröffentlichungsdatum,
Profil, Betreff, Schluss, Relevanz und Tags sind Pflichtfelder des öffentlichen
Publishing-Vertrags.

## Integrationsstand: 17. Dezember 2026

Die Webapp erfasst den Publishing-Snapshot im Composer und übergibt ihn im
MongoDB-Releasepfad zusammen mit dem Publishing-Hash. Ihr n8n-Pfad bleibt bis
zur vollständigen Gateway- und Lifecycle-Anpassung gesperrt.

Der **inaktive Entwurf** des n8n-Workflows `EduNewsletter - Data Gateway v4
Lifecycle` wurde über MCP angepasst: `issue.updateHeader` prüft den vollständigen
Snapshot anhand des Publishing-Schemas und zusätzlicher Pflichtregeln und
übernimmt ihn in den revisionierten Command. Der MongoDB-Ausdruck setzt ihn nur
bei erfolgreichem Revisions- und Idempotenzabgleich. `issue.release` bleibt im
Gateway explizit gesperrt. Der Workflow wurde nicht veröffentlicht oder aktiviert.
Die n8n-MCP-Runtime-Validierung meldete keine Fehler; Codeknoten wurden für beide
Profile lokal mit gültigen und ungültigen Daten geprüft.

Der bestehende entfernte Lifecycle-Workflow schreibt weiterhin in zwei MongoDB-
Operationen und ist nicht umgestellt. Die neue Implementierung in
`scripts/n8n/atomic-release.cjs` speichert Ausgabe und Version gemeinsam in
einer Transaktion; ein eindeutiger Versionsindex ist Voraussetzung. Ein lokal
erzeugter Lifecycle-Testworkflow führte den Knoten mit echtem n8n und einem
isolierten MongoDB-Replikat für beide Profile aus. Commit, Wiederholung,
Revisionskonflikt, Rollback und parallele Aufrufe wurden geprüft. Die lokale
Adapterkonfiguration ist absichtlich auf localhost und Testdatenbanken begrenzt;
sie ist keine Konfiguration für den entfernten Workflow. Dessen sichere
Credential- und Treiberanbindung sowie die Einbindung in seinen Graphen fehlen.
Die Release-Sperre bleibt bestehen.

Als Vorbereitung existiert ein dedizierter n8n-Knoten in
`scripts/n8n/secure-release-node.cjs`, der das n8n-Credential `mongoDb` direkt
verwendet und Treiberfehler ohne Connection String ausgibt. Mit
`node scripts/n8n/build-secure-node.mjs <neues-verzeichnis>` lässt sich das
Knotenpaket samt Schema-Validator bauen; der festgelegte MongoDB-Treiber ist im
Paket zu installieren. Der Knoten unterstützt aktuell nur Credentials vom Typ
Connection String ohne separate TLS-Zertifikatsfelder. In einer lokalen
n8n-Instanz mit eigenem Credential und MongoDB wurde die idempotente Wiederholung
erfolgreich ausgeführt. Er ist auf dem entfernten Server weder installiert noch
mit dem dortigen Lifecycle-Graphen verbunden. Der verfügbare n8n-MCP stellt
keine Installation von Serverpaketen bereit. Die tatsächliche Credential-Form,
TLS-Konfiguration und ein vollständiger Test auf der Zielinstanz sind offen.

Ein lokales Ghost-Staging erstellte für beide Profile Entwürfe. Ghost formt das
HTML beim Import um; der derzeitige strenge Vergleich lehnt deshalb ihre
automatische Wiederverwendung ab. Die Prüfung schlägt geschlossen fehl. Ein
vollständiger Webapp–n8n–Ghost-Lauf ist damit noch nicht nachgewiesen. Aufbau und
Grenzen der temporären Umgebung stehen in `docs/lokales-staging.md`.
