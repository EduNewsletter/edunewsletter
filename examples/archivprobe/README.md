# Archivprobe ohne Versand

Diese Probe verwendet ausschließlich Beispieldaten. Sie dokumentiert keinen
Ghost-Entwurf, keine Testmail, Freigabe oder tatsächlichen Versand.

1. `node scripts/validate-issue.mjs examples/edu-example.json` prüft die
   Ausgangsdaten. `01-render.md` entsteht mit
   `node scripts/render-issue.mjs examples/edu-example.json --markdown /tmp/edu-archivprobe.md`;
   der Inhalt muss der temporären Datei entsprechen.
2. `02-versandfassung-simulation.md` stellt eine hypothetische Versandfassung
   dar. Ihre Einleitung wurde nach dem Rendering geändert; alle anderen Inhalte
   bleiben gleich. Sie steht hier nur stellvertretend für einen zuverlässigen
   manuellen Abgleich gegen eine tatsächlich empfangene Ausgabe.
3. `diff -u examples/archivprobe/01-render.md examples/archivprobe/02-versandfassung-simulation.md`
   zeigt die geänderte Einleitung. `diff` gibt wegen der erwarteten Abweichung
   Exit-Code 1 zurück. Der ursprüngliche Renderstand wäre kein korrektes Archiv
   dieser simulierten Versandfassung.
4. Im echten Ablauf würde die Redaktion das Markdown anhand der versendeten
   Fassung berichtigen, erneut abgleichen und zusammen mit dem Protokoll unter
   dem vorgesehenen Archivnamen ablegen. Die Probe bleibt unter `examples/`;
   im Archiv liegt keine Ausgabe als tatsächlich versendet.
