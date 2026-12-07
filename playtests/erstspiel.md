# Erstspiel: Sortieren auf dem Handy

**Für die beobachtende Person.** Fünf Personen spielen einzeln, die SCS Play noch nicht kennen. Zeige ihnen diesen Bogen nicht. Pro Person etwa fünf Minuten. Keine Namen, keine Aufnahme nötig.

## Aufbau

Der lokale Produktionsbuild läuft auf dem Rechner unter `http://127.0.0.1:4173/`. Für jede Person eine neue Testadresse auf dem USB-Handy öffnen: im Projektordner `.\scripts\start-first-play.ps1` ausführen. Die Adresse bleibt für die Dauer ihres Tests gleich. Kein Zurücksetzen des Handys oder des regulären Spielstands nötig.

Nach einem Rechnerneustart den Server bei Bedarf im Projektordner mit `python -m http.server 4173 --bind 127.0.0.1 --directory docs` starten und das Fenster offen lassen. Fehlt `docs/`, vorher `npm run build:prod` ausführen.

## Ablauf

1. **Frei spielen lassen.** Das Handy mit sichtbarer Startseite übergeben. Nur sagen: **„Probier das Spiel aus. Du kannst jederzeit aufhören.“** Keine Geste vormachen. Bei der ersten Sortierrunde die erste *versuchte* Eingabe notieren: Wisch, Tipp, andere oder keine. Gesondert festhalten, ob diese Eingabe einen Treffer erzielt hat. Ein erfolgreicher Tipp ist gültige Bedienung, aber kein Nachweis für das Verständnis der Wischgeste.
2. **Am ersten Ergebnis warten.** Nichts sagen, bis die Person eine Aktion wählt, aufhört oder 15 Sekunden vergangen sind. Erste Aktion wörtlich festhalten (z. B. „Nochmal“, „Stein üben“, „zurück“, „keine“). Auch notieren, wenn sie erst übt und dann innerhalb der 15 Sekunden selbstständig „Nochmal“ wählt. Wenn keine Ergebnisseite erreicht wurde, „nicht beobachtet“ eintragen.
3. **Regelwechsel ansehen.** Wenn die Person noch keinen Mix gespielt hat und weitermachen möchte, erst jetzt sagen: **„Probier bitte Farbe × Form.“** Den Wechsel nicht erwähnen. Beim fünften Stein notieren: Formziel, Farbziel, anderes Ziel oder keine Eingabe. Bei der nächsten natürlichen Pause fragen: **„Wie hast du entschieden, wohin der Stein gehört?“** Eine passende Antwort und die Erklärung getrennt erfassen: Ein Treffer allein kann Zufall sein. Wenn die Person vor dem fünften Stein aufhört, „nicht beobachtet“ notieren.
4. **Übung nach Fehlgriff.** Nur wenn im freien Spiel ein echter Fehlgriff vorkam: Hat die Person die Übung selbst entdeckt? Wenn sie danach gezielt dazu aufgefordert wird, dies als „mit Hinweis“ notieren. Es ist kein Fehler, eine fehlerfreie Runde zu spielen.

## Beobachtungen

Ein Strich ist ein leerer Eintrag. Erst nach einer Sitzung ausfüllen; Hilfestellungen ausdrücklich kennzeichnen.

| Person | Erste Eingabe / Treffer? | Erste Ergebnisaktion / freiwillig wiederholt? | 5. Mix-Stein / Erklärung in eigenen Worten | Fehlgriff geübt? / Hilfe |
|---|---|---|---|---|
| 1 | — | — | — | — |
| 2 | — | — | — | — |
| 3 | — | — | — | — |
| 4 | — | — | — | — |
| 5 | — | — | — | — |

## Auswertung

- **Steuerung:** Wie viele trafen beim ersten Versuch ohne Hilfe? Wisch und Tipp getrennt zählen. Wenn Wischer wiederholt dieselbe Richtung verfehlen, genau diese Geste auf dem Gerät nachstellen.
- **Mix:** Wie viele der Personen, die den fünften Stein sahen, trafen das Formziel **und** konnten den Wechsel erklären? Bei wiederholten Farbantworten zuerst die Regelanzeige überarbeiten.
- **Wiederholung:** Wie viele der Personen, die das erste Ergebnis sahen, wählten ohne Aufforderung „Nochmal“? „Erst geübt“ getrennt von direkter Wiederholung ausweisen.
- Immer Zähler **und beobachteten Nenner** berichten (z. B. „2 von 3“, nicht „2 von 5“, wenn zwei nie bis zum Ergebnis kamen). Fünf Sitzungen helfen beim Finden konkreter Stolperstellen; sie sind keine belastbare Retentionsmessung.
