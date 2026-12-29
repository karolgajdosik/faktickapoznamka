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
