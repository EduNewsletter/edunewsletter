# Isoliertes lokales Staging

Der am 17. Dezember 2026 verwendete Aufbau liegt unter `/private/tmp/edu-stage`:
ein MongoDB-Replikat nur auf `127.0.0.1`, n8n 2.50.15 mit eigener SQLite-Datenbank
und Ghost 6.84.1 auf `127.0.0.1:2378` mit eigener SQLite-Datenbank. Ghost nutzt
ein erfundenes lokales Admin-Konto und SMTP auf `127.0.0.1:9`. Es gibt keine
produktiven Zugangsdaten, Callbacks oder Versandziele. Die Umgebung ist temporär
und hängt von den laufenden lokalen Prozessen ab; sie überlebt keinen Neustart
zuverlässig. Das Ghost-Testskript leitete ausschließlich lokal um und konnte
dadurch keinen produktiven Ghost-Server erreichen.

## Transaktionsprüfung wiederholen

Voraussetzungen sind Node.js ab Version 22, `npm ci` und ein eigenes lokales
MongoDB-Replikat. Die URI ohne Zugangsdaten steht in einer privaten Datei; der
Host muss `127.0.0.1` sein. Jede Prüfung legt eine zufällige Testdatenbank an.

```sh
node scripts/n8n/build-staging-code.mjs /private/tmp/atomic-code.js
node scripts/n8n/verify-atomic-staging.mjs /private/tmp/edu-stage/mongodb-uri
node scripts/n8n/verify-code-staging.mjs /private/tmp/atomic-code.js /private/tmp/edu-stage/mongodb-uri
node scripts/n8n/prepare-staging.mjs /private/tmp/edu-stage/mongodb-uri /private/tmp/atomic-code.js /private/tmp/edu-fixtures-neu
```

Der letzte Befehl erzeugt für jedes Profil eine eigene Datenbank sowie einen
inaktiven n8n-Testworkflow und eine Datei mit dem Datenbanknamen. Das
Ausgabeverzeichnis muss neu sein; die Datenbanken bleiben für den manuellen
n8n-Test bestehen. Die anderen beiden Prüfungen löschen ausschließlich ihre
jeweils zufällig erzeugte Testdatenbank.

Die erzeugten Workflows dürfen nur in eine **eigene lokale n8n-Instanz**
importiert werden. Deren Codeknoten benötigt das lokal installierte Paket
`mongodb`, `NODE_FUNCTION_ALLOW_EXTERNAL=mongodb`,
`NODE_FUNCTION_ALLOW_BUILTIN=crypto` und `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`.
Für die Ausführung müssen `EDU_STAGING_MONGODB_URI` auf die lokale URI und
`EDU_STAGING_DATABASE_NAME` auf den Inhalt der passenden `db-edu`- bzw.
`db-material`-Datei gesetzt werden. Der Knoten verweigert andere Hosts und
Datenbanknamen. Diese gelockerten Codeknoten-Rechte sind ausschließlich für
das isolierte Test-n8n bestimmt und dürfen nicht auf der gemeinsamen oder
produktiven Instanz gesetzt werden.

Die Testworkflows enthalten synthetische Eingaben und prüfen die atomare
Lifecycle-Speicherung, nicht den vollständigen Gateway- und Webapp-Aufruf.
Der bestehende Ghost-Publisher erzwingt die produktive Origin; der lokale
Ghost-Test verwendete daher eine auf localhost begrenzte Fetch-Testinjektion.
Eine ausdrücklich konfigurierte sichere Staging-Origin und ein vollständiger
End-to-End-Test fehlen weiterhin. Ghost verändert importiertes HTML, weshalb
der bestehende strenge Wiederverwendungsvergleich beide lokalen Entwürfe
vorsorglich abgelehnt hat.
