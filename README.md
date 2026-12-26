# Gesundheitskalender für Hunde

Atemfrequenz, Symptome, Medikamente und Termine deines Hundes in einem Kalender. Die App läuft im Browser, lässt sich auf den Home-Bildschirm legen und funktioniert offline. Alle Daten bleiben auf deinem Gerät, außer du richtest den gemeinsamen Kalender für mehrere Handys ein.

Umgebaut aus [bplog](https://github.com/dynaum/bplog) von Elber Ribeiro (MIT-Lizenz).

## Funktionen

- **Kalender:** Monatsansicht mit Atemfrequenz, Husten-Tagen, Terminen und abgehakten Gaben. Antippen öffnet den Tag.
- **Tageseintrag:** Atemzüge pro Minute, Symptome zum Antippen, Ja/Nein-Fragen und Notiz. „Nicht beantwortet“ ist ein eigener Zustand und zählt nie als Nein.
- **Medikamente:** Name, Dosis, Uhrzeiten, Start und Ende. Jedes Abhaken und jedes Zurücknehmen wird als eigener Eintrag mit Datum gespeichert.
- **Verlauf:** Diagramm der Atemfrequenz und Auswertung der Fragen.
- **Tierarztbericht:** zum Drucken oder als PDF, mit wählbarem Zeitraum.
- **Apple-Kalender:** Termine und Medikamente als `.ics` mit Alarm.
- **Gemeinsamer Kalender (optional):** Mehrere Handys gleichen sich automatisch ab, auch nach Offline-Zeiten.
- **Backup:** alle Daten als Datei speichern und wieder laden.

Die App bewertet keine Messwerte und enthält keine medizinischen Grenzwerte. Einen Warnwert trägst du selbst ein. Sie ersetzt keinen Tierarztbesuch.

## Gut zu wissen

- **Speicherort ohne Anmeldung:** nur die IndexedDB des Browsers (Datenbank `hundekalender`). Umziehen geht per Backup.
- **Speicherort mit gemeinsamem Kalender:** zusätzlich Google Firebase. Die Einträge liegen am gewählten Standort (empfohlen: Frankfurt), die Anmeldung mit E-Mail und IP-Adresse verarbeitet Google in den USA. Die Einträge sind nicht Ende-zu-Ende-verschlüsselt.
- **Auf iPhone und iPad:** Lege die App über „Teilen“ → „Zum Home-Bildschirm“ ab und trage nur dort ein. Safari kann Daten von Websites löschen, die länger nicht geöffnet wurden.
- **`.ics` ist eine Momentaufnahme.** Spätere Änderungen landen nicht von selbst im Apple-Kalender. Importiere in einen eigenen Kalender, den du vor einem neuen Import leeren kannst.
- **Externe Anfrage:** Die Schriften kommen von Google Fonts. Dabei wird deine IP-Adresse übertragen, aber keine Einträge.

## Gemeinsamer Kalender

### So verhält er sich

- **Verschiedene Felder** desselben Tages stören sich nicht. Ändern zwei Handys dasselbe Feld, gilt die Änderung, die zuletzt beim Server ankommt. Medikamente und Termine werden dabei als Ganzes übernommen.
- **Doppelte Gabe:** Haken zwei Handys dieselbe Gabe ab, ohne voneinander zu wissen, bleiben beide Einträge erhalten und die App warnt. Offline kann sie das erst nach dem Abgleich erkennen.
- **Ältere Einträge:** Live verfolgt werden die letzten 90 Tage. Älteres lädt die App beim Öffnen und weist darauf hin, falls etwas fehlt.
- **Alles löschen** und **Backup ersetzen** gibt es nur ohne Anmeldung.

### Einrichten

Der kostenlose Tarif „Spark“ reicht, eine Kreditkarte ist nicht nötig. Die Menünamen können leicht abweichen.

1. In der [Firebase-Konsole](https://console.firebase.google.com) ein Projekt anlegen, Google Analytics ausschalten.
2. Unter **Firestore** eine Datenbank im Produktionsmodus erstellen, Standort `europe-west3` (Frankfurt). Der Standort lässt sich später nicht ändern.
3. Dort unter **Regeln** den Inhalt von [`firestore.rules`](firestore.rules) einfügen und veröffentlichen.
4. Unter **Authentication → Sign-in method** „E-Mail/Passwort“ aktivieren. Unter **Settings → User actions** das Erstellen und Löschen von Konten durch Nutzer ausschalten.
5. Unter **Authentication → Users** die Zugänge anlegen, einen gemeinsamen oder einen pro Person.
6. In Firestore die Sammlung `mitglieder` anlegen. Pro Zugang ein Dokument, dessen ID die **User UID** des Zugangs ist, mit einem beliebigen Feld, z. B. `name`. Wer hier fehlt, hat keinen Zugriff.
7. In den Projekteinstellungen eine Web-App hinzufügen und die angezeigten Werte in [`src/firebaseConfig.ts`](src/firebaseConfig.ts) bei `projectConfig` eintragen. Sie sind nicht geheim, den Zugriff regeln Schritt 3 und 6.

Danach meldet sich jedes Handy unter **Mehr → Gemeinsamer Kalender** an. Zuerst das Handy mit den meisten Einträgen.

## Lokal starten

Benötigt Node.js 24 oder neuer.

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests
npm run test:sync # Tests des gemeinsamen Kalenders im Firebase-Emulator (benötigt Java 25)
npm run build    # fertige Version in dist/
```

## Auf GitHub Pages veröffentlichen

1. Ein öffentliches Repository anlegen und diesen Code auf den Branch `main` pushen.
2. Im Repository unter **Settings → Pages → Source** „GitHub Actions“ wählen.
3. Jeder Push auf `main` testet, baut und veröffentlicht die App unter `https://<benutzername>.github.io/<repository>/`.

Schlägt der erste Lauf fehl, weil Pages noch nicht aktiv war, starte ihn unter **Actions** erneut.

## Aufbau

React, TypeScript und Vite mit MUI. Die Logik liegt ohne Oberfläche in `src/lib` und ist mit Tests abgedeckt, die Screens liegen in `src/screens`.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
