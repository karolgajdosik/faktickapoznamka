# UI dictionary, part 11: page titles reworded for search engines keep the translation of the page's former title.
from dict1 import E, R

_OLD = {k: vals for keys, *vals in R for k in keys}
_S = " – faktická poznámka"
for new, old in [
    ("Ako hlasujú poslanci NR SR" + _S, "faktická poznámka – ako hlasuje parlament"),
    ("Poslanci NR SR: zoznam, kluby a účasť" + _S, "Sála" + _S),
    ("Štatistiky poslancov: účasť, rozprava, návrhy" + _S, "Štatistiky" + _S),
    ("Hlasovania v NR SR: ako hlasovali poslanci" + _S, "Hlasovania" + _S),
    ("Zákony a návrhy zákonov v NR SR" + _S, "Zákony a návrhy" + _S),
    ("Zákony v procese: čo prerokúva NR SR" + _S, "Zákony v procese" + _S),
    ("Schôdze NR SR: termíny a hlasovania" + _S, "Schôdze" + _S),
    ("Výbory NR SR: členovia a predsedovia" + _S, "Výbory" + _S),
    ("Poslanci NR SR podľa krajov" + _S, "Poslanci podľa krajov" + _S),
    ("Majetkové priznania poslancov NR SR" + _S, "Majetkové priznania poslancov" + _S),
    ("Zmeny v zložení parlamentu: náhradníci a mandáty" + _S, "Zmeny v zložení parlamentu" + _S),
    ("Môj poslanec: poslanci NR SR podľa obce" + _S, "Môj poslanec" + _S),
]:
    E([new], *_OLD[old])

# Zhrnutia zákonov overené podľa Zbierky zákonov (30. 12. 2026)
E(['Účinnosť od 1. 1. 2027, podľa zákona'], 'In effect from {n}. {n}. {n}, under Act', 'In Kraft ab {n}. {n}. {n}, laut Gesetz', 'Hatályos {n}. {n}. {n} dátumtól, törvény:', 'Obowiązuje od {n}. {n}. {n}, według ustawy')
E(['Prvé ustanovenia sú účinné od 1. 1. 2027, podľa zákona'], 'First provisions in effect from {n}. {n}. {n}, under Act', 'Erste Bestimmungen in Kraft ab {n}. {n}. {n}, laut Gesetz', 'Az első rendelkezések hatályosak {n}. {n}. {n} dátumtól, törvény:', 'Pierwsze przepisy obowiązują od {n}. {n}. {n}, według ustawy')
E(['Zhrnutie vychádza zo schváleného znenia v Zbierke zákonov. Vytvorila ho umelá inteligencia, rozhoduje oficiálny text.'], 'This summary is based on the approved wording in the Collection of Laws. It was created by AI; the official text prevails.', 'Die Zusammenfassung beruht auf der beschlossenen Fassung in der Gesetzessammlung. Sie wurde von KI erstellt, maßgeblich ist der amtliche Text.', 'Az összefoglaló a törvénytárban közzétett, elfogadott szövegen alapul. Mesterséges intelligencia készítette, a hivatalos szöveg az irányadó.', 'Podsumowanie opiera się na uchwalonym brzmieniu ze Zbioru Ustaw. Utworzyła je sztuczna inteligencja, rozstrzyga tekst oficjalny.')
E(['Zhrnutie opisuje pôvodný návrh. Poslanci ho mohli pred schválením zmeniť, napríklad sumy alebo termíny.'], 'The summary describes the original bill. MPs may have changed it before approval, for example amounts or dates.', 'Die Zusammenfassung beschreibt den ursprünglichen Entwurf. Die Abgeordneten konnten ihn vor der Verabschiedung ändern, etwa Beträge oder Termine.', 'Az összefoglaló az eredeti javaslatot írja le. A képviselők az elfogadás előtt módosíthatták, például az összegeket vagy a határidőket.', 'Podsumowanie opisuje pierwotny projekt. Posłowie mogli go zmienić przed uchwaleniem, na przykład kwoty lub terminy.')
E(['Podrobnosti'], 'Details', 'Details', 'Részletek', 'Szczegóły')
