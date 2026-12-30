# UI dictionary, part 12: "Čo sa mení", the quiz and the path of a bill (30. 12. 2026).
from dict1 import E, R
_have = {k for keys, *v in R for k in keys}
_S = " – faktická poznámka"
for row in [
 ("Čo sa mení od {d}" + _S, "What changes on {d}", "Was sich ab {d} ändert", "Mi változik: {d}", "Co się zmienia od {d}"),
 ("Od {d}", "From {d}", "Ab {d}", "Ettől a naptól: {d}", "Od {d}"),
 ("Čo sa mení od nového roka", "What changes in the new year", "Was sich im neuen Jahr ändert", "Mi változik az új évtől", "Co się zmienia od nowego roku"),
 ("Čo sa mení", "What changes", "Was sich ändert", "Mi változik", "Co się zmienia"),
 ("Nové sumy a pravidlá zo zákonov a kto za ne hlasoval", "New amounts and rules from the laws and who voted for them", "Neue Beträge und Regeln aus den Gesetzen und wer dafür gestimmt hat", "Új összegek és szabályok a törvényekből, és ki szavazott rájuk", "Nowe kwoty i zasady z ustaw oraz kto za nimi głosował"),
 ("Predtým", "Before", "Bisher", "Korábban", "Wcześniej"),
 ("Vyberte zmenu", "Choose a change", "Änderung wählen", "Válasszon változást", "Wybierz zmianę"),
 ("rokov", "years", "Jahre", "év", "lat"),
 ("Príspevok pri narodení dieťaťa", "Childbirth allowance", "Beihilfe bei der Geburt eines Kindes", "Születési támogatás", "Świadczenie z tytułu urodzenia dziecka"),
 ("Narodenie dieťaťa", "Birth of a child", "Geburt eines Kindes", "Gyermek születése", "Narodziny dziecka"),
 ("Platí pre prvé až tretie dieťa. Pri štvrtom a ďalšom stúpne zo {n} na {n} eur.", "Applies to the first three children. For the fourth and later ones it rises from {n} to {n} euros.", "Gilt für das erste bis dritte Kind. Ab dem vierten steigt sie von {n} auf {n} Euro.", "Az első három gyermekre vonatkozik. A negyediktől {n} euróról {n} euróra nő.", "Dotyczy pierwszych trojga dzieci. Od czwartego wzrośnie z {n} do {n} euro."),
 ("Príspevok na pohreb", "Funeral allowance", "Bestattungsbeihilfe", "Temetési támogatás", "Zasiłek pogrzebowy"),
 ("Pohreb", "Funeral", "Bestattung", "Temetés", "Pogrzeb"),
 ("Suma sa zvyšuje o {n} eur.", "The amount rises by {n} euros.", "Der Betrag steigt um {n} Euro.", "Az összeg {n} euróval nő.", "Kwota rośnie o {n} euro."),
 ("Prídavok na dieťa", "Child benefit", "Kindergeld", "Családi pótlék", "Zasiłek na dziecko"),
 ("O rok sa posúva najvyšší vek dieťaťa, na ktoré sa prídavok vypláca.", "The highest age of a child for whom the benefit is paid moves up by one year.", "Das Höchstalter des Kindes, für das Kindergeld gezahlt wird, steigt um ein Jahr.", "Egy évvel nő az a legmagasabb életkor, ameddig a pótlék jár.", "O rok przesuwa się najwyższy wiek dziecka, na które wypłaca się zasiłek."),
 ("Minimálne výživné", "Minimum child support", "Mindestunterhalt", "Legkisebb gyermektartás", "Minimalne alimenty"),
 ("Najnižšie výživné už nebude {n} % zo sumy životného minima na dieťa, ale celá táto suma.", "The lowest child support will no longer be {n}% of the subsistence minimum for a child, but the whole amount.", "Der niedrigste Unterhalt beträgt nicht mehr {n} % des Existenzminimums für ein Kind, sondern den vollen Betrag.", "A legkisebb tartásdíj már nem a gyermekre eső létminimum {n}%-a, hanem a teljes összeg.", "Najniższe alimenty nie będą już wynosić {n}% minimum egzystencji na dziecko, lecz całą tę kwotę."),
 ("Rodičia štyroch a viac detí", "Parents of four or more children", "Eltern von vier und mehr Kindern", "Négy vagy több gyermek szülei", "Rodzice czworga i więcej dzieci"),
 ("Štyri a viac detí", "Four or more children", "Vier und mehr Kinder", "Négy vagy több gyermek", "Czworo i więcej dzieci"),
 ("Nová daňová úľava", "New tax relief", "Neue Steuererleichterung", "Új adókedvezmény", "Nowa ulga podatkowa"),
 ("nová úľava na dani", "new tax relief", "neue Steuererleichterung", "új adókedvezmény", "nowa ulga podatkowa"),
 ("Nezdaniteľná časť základu dane bude {n}-násobok životného minima. Týka sa rodičov, ktorí majú deti v osobnej starostlivosti.", "The tax-free allowance will be {n} times the subsistence minimum. It applies to parents who personally care for the children.", "Der Steuerfreibetrag beträgt das {n}-Fache des Existenzminimums. Er gilt für Eltern, die die Kinder persönlich betreuen.", "Az adómentes rész a létminimum {n}-szorosa lesz. A gyermekeket személyesen gondozó szülőkre vonatkozik.", "Kwota wolna od podatku wyniesie {n}-krotność minimum egzystencji. Dotyczy rodziców sprawujących osobistą opiekę nad dziećmi."),
 ("Voľby zo zahraničia", "Voting from abroad", "Wählen aus dem Ausland", "Szavazás külföldről", "Głosowanie z zagranicy"),
 ("Hlasovanie na ambasáde", "Voting at the embassy", "Wählen in der Botschaft", "Szavazás a nagykövetségen", "Głosowanie w ambasadzie"),
 ("aj na ambasáde", "also at the embassy", "auch in der Botschaft", "a nagykövetségen is", "także w ambasadzie"),
 ("Voliči v zahraničí budú môcť hlasovať na zastupiteľských úradoch. O zápis treba požiadať elektronicky.", "Voters abroad will be able to vote at diplomatic missions. Registration must be requested electronically.", "Wähler im Ausland können in den Vertretungen abstimmen. Die Eintragung ist elektronisch zu beantragen.", "A külföldön élő választók a külképviseleteken szavazhatnak. A felvételt elektronikusan kell kérni.", "Wyborcy za granicą będą mogli głosować w placówkach dyplomatycznych. O wpis trzeba wystąpić elektronicznie."),
 ("Psy a mačky", "Dogs and cats", "Hunde und Katzen", "Kutyák és macskák", "Psy i koty"),
 ("Predaj len z jedného vrhu", "Sale from one litter only", "Verkauf nur aus einem Wurf", "Eladás csak egy alomból", "Sprzedaż tylko z jednego miotu"),
 ("prísnejší predaj", "stricter sale", "strengerer Verkauf", "szigorúbb eladás", "surowsza sprzedaż"),
 ("Bez preukazu o pôvode možno predať mláďatá najviac z jedného vrhu za rok.", "Without a pedigree certificate, the young of at most one litter a year may be sold.", "Ohne Abstammungsnachweis dürfen Jungtiere höchstens eines Wurfs pro Jahr verkauft werden.", "Származási igazolás nélkül évente legfeljebb egy alom kölykei adhatók el.", "Bez rodowodu można sprzedać młode z najwyżej jednego miotu rocznie."),
 ("{n} za", "{n} for", "{n} dafür", "{n} igen", "{n} za"), ("{n} proti", "{n} against", "{n} dagegen", "{n} nem", "{n} przeciw"),
 ("{n} zdržalo sa", "{n} abstained", "{n} enthielten sich", "{n} tartózkodott", "{n} wstrzymało się"), ("{n} nehlasovalo", "{n} did not vote", "{n} stimmten nicht ab", "{n} nem szavazott", "{n} nie głosowało"),
 ("{n} neprítomných", "{n} absent", "{n} abwesend", "{n} távol", "{n} nieobecnych"),
 ("Kto ako hlasoval", "Who voted how", "Wer wie gestimmt hat", "Ki hogyan szavazott", "Kto jak głosował"),
 ("Zákon {n}/{n} Z. z.", "Act {n}/{n} Coll.", "Gesetz {n}/{n}", "{n}/{n}. sz. törvény", "Ustawa {n}/{n}"),
 ("Kedy začnú platiť zákony z roku {n}", "When the laws of {n} take effect", "Wann die Gesetze von {n} in Kraft treten", "Mikor lépnek hatályba a {n}. évi törvények", "Kiedy zaczną obowiązywać ustawy z {n} roku"),
 ("Koľko zákonov zo Zbierky zákonov začne v daný deň platiť, celé alebo sčasti. Kliknutím na deň otvoríte ich zoznam.", "How many laws take effect on a given day, in full or in part. Click a day to open the list.", "Wie viele Gesetze an einem Tag ganz oder teilweise in Kraft treten. Ein Klick auf den Tag öffnet die Liste.", "Hány törvény lép hatályba az adott napon, egészben vagy részben. A napra kattintva megnyílik a lista.", "Ile ustaw zaczyna obowiązywać danego dnia, w całości lub częściowo. Kliknięcie dnia otwiera listę."),
 ("Sumy a dátumy sú z vyhlásených znení v Zbierke zákonov (Slov-Lex), nie z pôvodných návrhov. Hlasovania sú z údajov NR SR. Rozhoduje oficiálne znenie zákona.", "Amounts and dates come from the published laws (Slov-Lex), not from the original bills. Votes are from parliament's data. The official text prevails.", "Beträge und Daten stammen aus den verkündeten Gesetzen (Slov-Lex), nicht aus den Entwürfen. Die Abstimmungen stammen vom Parlament. Maßgeblich ist der amtliche Text.", "Az összegek és dátumok a kihirdetett törvényekből (Slov-Lex) származnak, nem a javaslatokból. A szavazások a parlament adatai. A hivatalos szöveg az irányadó.", "Kwoty i daty pochodzą z ogłoszonych ustaw (Slov-Lex), nie z projektów. Głosowania pochodzą z danych parlamentu. Rozstrzyga tekst oficjalny."),
 # path of a bill
 ("Cesta zákona", "Path of the law", "Weg des Gesetzes", "A törvény útja", "Droga ustawy"),
 ("Podaný", "Submitted", "Eingebracht", "Benyújtva", "Wniesiony"), ("Prvé čítanie", "First reading", "Erste Lesung", "Első olvasat", "Pierwsze czytanie"),
 ("Zastavený v prvom čítaní", "Stopped in first reading", "In erster Lesung gestoppt", "Első olvasatban megállítva", "Zatrzymany w pierwszym czytaniu"),
 ("Schválený", "Passed", "Verabschiedet", "Elfogadva", "Uchwalony"), ("Neschválený", "Rejected", "Abgelehnt", "Elutasítva", "Odrzucony"), ("Schválený znova", "Passed again", "Erneut verabschiedet", "Újra elfogadva", "Uchwalony ponownie"),
 ("Vrátený prezidentom", "Returned by the president", "Vom Präsidenten zurückgegeben", "Az elnök visszaküldte", "Zwrócony przez prezydenta"),
 ("V Zbierke zákonov", "In the Collection of Laws", "In der Gesetzessammlung", "A törvénytárban", "W Zbiorze Ustaw"),
 ("Platí od", "In effect from", "Gilt ab", "Hatályos ettől", "Obowiązuje od"), ("Záverečné hlasovanie", "Final vote", "Schlussabstimmung", "Zárószavazás", "Głosowanie końcowe"),
 ("zatiaľ nie", "not yet", "noch nicht", "még nem", "jeszcze nie"),
 ("Národná rada o ňom hlasovala druhý raz.", "Parliament voted on it a second time.", "Das Parlament stimmte ein zweites Mal darüber ab.", "A parlament másodszor is szavazott róla.", "Parlament głosował nad nią po raz drugi."),
 ("Pôvodný návrh", "Original bill", "Ursprünglicher Entwurf", "Eredeti javaslat", "Pierwotny projekt"), ("Druhé hlasovanie", "Second vote", "Zweite Abstimmung", "Második szavazás", "Drugie głosowanie"),
 ("Podrobnosti hlasovania zatiaľ nemáme.", "We do not have the details of the vote yet.", "Die Einzelheiten der Abstimmung liegen uns noch nicht vor.", "A szavazás részletei még nem állnak rendelkezésünkre.", "Nie mamy jeszcze szczegółów głosowania."),
 ("Tento krok zatiaľ nemáme potvrdený.", "This step is not confirmed yet.", "Dieser Schritt ist noch nicht bestätigt.", "Ez a lépés még nincs megerősítve.", "Ten krok nie jest jeszcze potwierdzony."),
 ("Za {n}, proti {n}, zdržalo sa {n}.", "For {n}, against {n}, abstained {n}.", "Dafür {n}, dagegen {n}, enthalten {n}.", "Igen {n}, nem {n}, tartózkodott {n}.", "Za {n}, przeciw {n}, wstrzymało się {n}."),
 ("Zákon na Slov-Lexe", "The law on Slov-Lex", "Das Gesetz auf Slov-Lex", "A törvény a Slov-Lexen", "Ustawa w Slov-Lex"),
 ("Zákon vyšiel v Zbierke zákonov", "The law was published in the Collection of Laws", "Das Gesetz wurde in der Gesetzessammlung veröffentlicht", "A törvény megjelent a törvénytárban", "Ustawa ukazała się w Zbiorze Ustaw"),
 # quiz
 ("Kvíz o parlamente: rozsvieťte sálu" + _S, "Quiz about parliament: light up the hall", "Quiz über das Parlament: den Saal erleuchten", "Kvíz a parlamentről: világítsa ki a termet", "Quiz o parlamencie: rozświetl salę"),
 ("Kvíz o parlamente", "Quiz about parliament", "Quiz über das Parlament", "Kvíz a parlamentről", "Quiz o parlamencie"), ("Rozsvieťte sálu", "Light up the hall", "Erleuchten Sie den Saal", "Világítsa ki a termet", "Rozświetl salę"),
 ("Šesť otázok o parlamente, za každú správnu odpoveď svieti ďalších {n} kresiel", "Six questions about parliament; each right answer lights {n} more seats", "Sechs Fragen über das Parlament, jede richtige Antwort erleuchtet {n} weitere Sitze", "Hat kérdés a parlamentről, minden jó válasz {n} újabb széket világít ki", "Sześć pytań o parlamencie, każda dobra odpowiedź zapala kolejne {n} foteli"),
 ("Otázka {n} zo {n}", "Question {n} of {n}", "Frage {n} von {n}", "{n}. kérdés, összesen {n}", "Pytanie {n} z {n}"), ("Svieti {n} kresiel", "{n} seats lit", "{n} Sitze leuchten", "{n} szék világít", "Świeci {n} foteli"),
 ("Koľko trvá najviac jedna faktická poznámka?", "How long may one brief remark take at most?", "Wie lange darf eine kurze Bemerkung höchstens dauern?", "Legfeljebb mennyi ideig tarthat egy észrevétel?", "Ile najdłużej może trwać jedna krótka uwaga?"),
 ("{n} minútu", "{n} minute", "{n} Minute", "{n} perc", "{n} minutę"), ("{n} minúty", "{n} minutes", "{n} Minuten", "{n} perc", "{n} minuty"), ("{n} minút", "{n} minutes", "{n} Minuten", "{n} perc", "{n} minut"),
 ("Najviac dve minúty.", "Two minutes at most.", "Höchstens zwei Minuten.", "Legfeljebb két perc.", "Najwyżej dwie minuty."),
 ("Koľko poslancov musí byť prítomných, aby Národná rada mohla hlasovať?", "How many MPs must be present for parliament to vote?", "Wie viele Abgeordnete müssen anwesend sein, damit das Parlament abstimmen kann?", "Hány képviselőnek kell jelen lennie a szavazáshoz?", "Ilu posłów musi być obecnych, aby parlament mógł głosować?"),
 ("Aspoň {n}, teda nadpolovičná väčšina zo {n}.", "At least {n}, more than half of {n}.", "Mindestens {n}, also mehr als die Hälfte von {n}.", "Legalább {n}, vagyis a {n} több mint fele.", "Co najmniej {n}, czyli ponad połowa ze {n}."),
 ("Koľkokrát poslanci hlasovali od októbra {n}?", "How many times have MPs voted since October {n}?", "Wie oft haben die Abgeordneten seit Oktober {n} abgestimmt?", "Hányszor szavaztak a képviselők {n} októbere óta?", "Ile razy posłowie głosowali od października {n}?"),
 ("V tomto volebnom období je to {n} hlasovaní.", "In this term it is {n} votes.", "In dieser Wahlperiode sind es {n} Abstimmungen.", "Ebben a ciklusban {n} szavazás volt.", "W tej kadencji to {n} głosowań."), ("Všetky hlasovania", "All votes", "Alle Abstimmungen", "Minden szavazás", "Wszystkie głosowania"),
 ("Koľko hlasov treba na zmenu ústavy?", "How many votes does it take to change the constitution?", "Wie viele Stimmen braucht eine Verfassungsänderung?", "Hány szavazat kell az alkotmány módosításához?", "Ile głosów trzeba do zmiany konstytucji?"),
 ("Najmenej {n}, teda tri pätiny všetkých poslancov.", "At least {n}, three fifths of all MPs.", "Mindestens {n}, also drei Fünftel aller Abgeordneten.", "Legalább {n}, vagyis az összes képviselő háromötöde.", "Co najmniej {n}, czyli trzy piąte wszystkich posłów."),
 ("O koľko eur stúpne od januára {n} príspevok na pohreb?", "By how many euros does the funeral allowance rise from January {n}?", "Um wie viel Euro steigt die Bestattungsbeihilfe ab Januar {n}?", "Hány euróval nő {n} januárjától a temetési támogatás?", "O ile euro wzrośnie od stycznia {n} zasiłek pogrzebowy?"),
 ("o {n} eur", "by {n} euros", "um {n} Euro", "{n} euróval", "o {n} euro"), ("Z {n} na {n} eur.", "From {n} to {n} euros.", "Von {n} auf {n} Euro.", "{n} euróról {n} euróra.", "Z {n} do {n} euro."),
 ("Koľkými čítaniami prechádza návrh zákona?", "How many readings does a bill go through?", "Wie viele Lesungen durchläuft ein Gesetzentwurf?", "Hány olvasaton megy át egy törvényjavaslat?", "Przez ile czytań przechodzi projekt ustawy?"),
 ("jedným", "one", "eine", "egy", "jedno"), ("dvoma", "two", "zwei", "kettő", "dwa"), ("tromi", "three", "drei", "három", "trzy"),
 ("Tromi. O zákone ako celku sa hlasuje v treťom.", "Three. The vote on the whole bill comes in the third.", "Drei. Über das Gesetz als Ganzes wird in der dritten abgestimmt.", "Három. A törvény egészéről a harmadikban szavaznak.", "Trzy. Nad całością głosuje się w trzecim."),
 ("Od koľkých rokov môže byť niekto zvolený za poslanca?", "From what age can someone be elected an MP?", "Ab welchem Alter kann man als Abgeordneter gewählt werden?", "Hány éves kortól választható valaki képviselővé?", "Od ilu lat można zostać wybranym na posła?"), ("od {n}", "from {n}", "ab {n}", "{n} éves kortól", "od {n}"),
 ("Od {n} rokov, ak má volebné právo a trvalý pobyt na Slovensku.", "From {n}, with the right to vote and permanent residence in Slovakia.", "Ab {n} Jahren, mit Wahlrecht und ständigem Wohnsitz in der Slowakei.", "{n} éves kortól, ha van választójoga és állandó lakhelye Szlovákiában.", "Od {n} lat, z prawem wyborczym i stałym pobytem na Słowacji."),
 ("Koľko poslancov treba na vytvorenie poslaneckého klubu?", "How many MPs are needed to form a parliamentary group?", "Wie viele Abgeordnete braucht man für eine Fraktion?", "Hány képviselő kell egy frakció alakításához?", "Ilu posłów trzeba do utworzenia klubu?"),
 ("Najmenej osem. Keď ich počet klesne pod osem, klub zaniká.", "At least eight. If the number falls below eight, the group ceases to exist.", "Mindestens acht. Sinkt die Zahl darunter, erlischt die Fraktion.", "Legalább nyolc. Ha ez alá csökken, a frakció megszűnik.", "Co najmniej ośmiu. Gdy jest ich mniej, klub przestaje istnieć."),
 ("Koľko podpisov treba, aby občania dosiahli referendum?", "How many signatures do citizens need for a referendum?", "Wie viele Unterschriften brauchen Bürger für ein Referendum?", "Hány aláírás kell a polgároknak a népszavazáshoz?", "Ile podpisów potrzebują obywatele do referendum?"),
 ("Petíciu musí podporiť aspoň {n} občanov.", "At least {n} citizens must support the petition.", "Mindestens {n} Bürger müssen die Petition unterstützen.", "A petíciót legalább {n} polgárnak kell támogatnia.", "Petycję musi poprzeć co najmniej {n} obywateli."),
 ("Koľko hlasov treba, aby prešiel zákon, ktorý vrátil prezident?", "How many votes does a law returned by the president need?", "Wie viele Stimmen braucht ein vom Präsidenten zurückgegebenes Gesetz?", "Hány szavazat kell az elnök által visszaküldött törvényhez?", "Ile głosów potrzebuje ustawa zwrócona przez prezydenta?"),
 ("viac ako polovica prítomných", "more than half of those present", "mehr als die Hälfte der Anwesenden", "a jelenlévők több mint fele", "ponad połowa obecnych"), ("aspoň {n}", "at least {n}", "mindestens {n}", "legalább {n}", "co najmniej {n}"),
 ("Aspoň {n}, teda nadpolovičná väčšina všetkých poslancov, nielen prítomných.", "At least {n}, more than half of all MPs, not only of those present.", "Mindestens {n}, also mehr als die Hälfte aller Abgeordneten, nicht nur der anwesenden.", "Legalább {n}, vagyis az összes képviselő több mint fele, nem csak a jelenlévőké.", "Co najmniej {n}, czyli ponad połowa wszystkich posłów, nie tylko obecnych."),
 ("Aká pokuta hrozí poslancovi, ktorý hlasuje za iného poslanca?", "What fine does an MP face for voting for another MP?", "Welche Geldstrafe droht einem Abgeordneten, der für einen anderen abstimmt?", "Milyen bírság jár a más helyett szavazó képviselőnek?", "Jaka kara grozi posłowi, który głosuje za innego posła?"), ("{n} eur", "{n} euros", "{n} Euro", "{n} euró", "{n} euro"),
 ("Tisíc eur a pokarhanie.", "A thousand euros and a reprimand.", "Tausend Euro und eine Rüge.", "Ezer euró és megrovás.", "Tysiąc euro i nagana."),
 ("V ktorý deň býva v parlamente hodina otázok?", "On which day is question time held?", "An welchem Tag findet die Fragestunde statt?", "Melyik napon van a kérdések órája?", "W jaki dzień odbywa się godzina pytań?"), ("v utorok", "on Tuesday", "am Dienstag", "kedden", "we wtorek"), ("v stredu", "on Wednesday", "am Mittwoch", "szerdán", "w środę"), ("vo štvrtok", "on Thursday", "am Donnerstag", "csütörtökön", "w czwartek"),
 ("Vo štvrtok o {n}. hodine, keď je rokovacím dňom.", "On Thursday at {n}:00, when it is a sitting day.", "Donnerstags um {n} Uhr, wenn es ein Sitzungstag ist.", "Csütörtökön {n} órakor, ha az ülésnap.", "W czwartek o {n}, gdy jest to dzień obrad."),
 ("Ústava SR", "Constitution", "Verfassung", "Alkotmány", "Konstytucja"), ("Zákon o rokovacom poriadku", "Rules of Procedure Act", "Geschäftsordnungsgesetz", "Házszabályról szóló törvény", "Ustawa o regulaminie"),
 ("Váš odhad", "Your estimate", "Ihre Schätzung", "Az Ön becslése", "Twoje oszacowanie"), ("Potvrdiť odhad", "Confirm estimate", "Schätzung bestätigen", "Becslés megerősítése", "Potwierdź"), ("Ďalšia otázka", "Next question", "Nächste Frage", "Következő kérdés", "Następne pytanie"),
 ("Výsledok", "Result", "Ergebnis", "Eredmény", "Wynik"), ("Správne.", "Correct.", "Richtig.", "Helyes.", "Dobrze."), ("Tentoraz nie.", "Not this time.", "Diesmal nicht.", "Most nem.", "Tym razem nie."), ("Hrať znova", "Play again", "Noch einmal spielen", "Újra játszom", "Zagraj ponownie"),
 ("Rozsvietili ste {n} zo {n} kresiel", "You lit {n} of {n} seats", "Sie haben {n} von {n} Sitzen erleuchtet", "{n} széket világított ki a {n}-ből", "Zapalono {n} ze {n} foteli"), ("Správne odpovede: {n} zo {n}", "Right answers: {n} of {n}", "Richtige Antworten: {n} von {n}", "Jó válaszok: {n} / {n}", "Dobre odpowiedzi: {n} z {n}"),
 ("Vedomostný kvíz, nie test názorov", "A knowledge quiz, not a test of opinions", "Ein Wissensquiz, kein Meinungstest", "Tudáskvíz, nem véleményteszt", "Quiz wiedzy, nie test poglądów"),
 ("Otázky sú o pravidlách parlamentu, zákonoch a číslach z nášho webu. Nikoho nepriraďujú k strane a odpovede nikam neposielame. Každá správna odpoveď rozsvieti {n} kresiel, za všetkých šesť svieti celá sála. Pri odhade stačí trafiť sa do {n} %.", "The questions cover the rules of parliament, laws and figures from our site. They match no one with a party and answers are not sent anywhere. Each right answer lights {n} seats; all six light the whole hall. An estimate within {n}% counts.", "Die Fragen betreffen Regeln des Parlaments, Gesetze und Zahlen unserer Website. Sie ordnen niemanden einer Partei zu, Antworten werden nicht gesendet. Jede richtige Antwort erleuchtet {n} Sitze, alle sechs den ganzen Saal. Bei der Schätzung genügen {n} % Genauigkeit.", "A kérdések a parlament szabályairól, törvényekről és oldalunk számairól szólnak. Senkit sem rendelnek párthoz, a válaszokat nem küldjük el. Minden jó válasz {n} széket világít ki, mind a hat az egész termet. A becslésnél {n}% eltérés belefér.", "Pytania dotyczą zasad parlamentu, ustaw i liczb z naszej strony. Nikogo nie przypisują do partii, a odpowiedzi nigdzie nie wysyłamy. Każda dobra odpowiedź zapala {n} foteli, wszystkie sześć całą salę. Przy szacowaniu wystarczy dokładność {n}%."),
 # page headers
 ("Posledný schválený zákon", "Last law passed", "Zuletzt verabschiedetes Gesetz", "Utoljára elfogadott törvény", "Ostatnio uchwalona ustawa"),
 ("Posledné záverečné hlasovanie", "Last final vote", "Letzte Schlussabstimmung", "Legutóbbi zárószavazás", "Ostatnie głosowanie końcowe"),
 ("poslanci s návrhom v procese", "MPs with a bill in progress", "Abgeordnete mit laufendem Entwurf", "folyamatban lévő javaslattal rendelkező képviselők", "posłowie z projektem w toku"),
 ("hovorili na poslednej schôdzi", "spoke at the last session", "sprachen in der letzten Sitzung", "felszólaltak a legutóbbi ülésen", "przemawiali na ostatnim posiedzeniu"),
 ("Hlasovanie na schôdzi", "A vote at the session", "Eine Abstimmung der Sitzung", "Szavazás az ülésen", "Głosowanie na posiedzeniu"),
 ("Posledný týždeň v parlamente", "The last week in parliament", "Die letzte Woche im Parlament", "Az utolsó hét a parlamentben", "Ostatni tydzień w parlamencie"),
 ("Záverečné hlasovanie v tomto týždni", "A final vote of this week", "Eine Schlussabstimmung dieser Woche", "A hét egyik zárószavazása", "Głosowanie końcowe w tym tygodniu"),
 ("Hlasovanie v tomto týždni", "A vote of this week", "Eine Abstimmung dieser Woche", "A hét egyik szavazása", "Głosowanie w tym tygodniu"),
 ("predsedovia výborov", "committee chairs", "Ausschussvorsitzende", "bizottsági elnökök", "przewodniczący komisji"),
 ("Svietia členovia výboru", "The committee members are lit", "Die Ausschussmitglieder leuchten", "A bizottság tagjai világítanak", "Świecą członkowie komisji"),
 ("iné príjmy uviedlo {n} z {n}", "{n} of {n} declared other income", "{n} von {n} gaben weitere Einkünfte an", "{n} / {n} képviselő jelölt meg egyéb jövedelmet", "inne dochody podało {n} z {n}"),
 ("koneční užívatelia výhod", "beneficial owners", "wirtschaftliche Eigentümer", "tényleges tulajdonosok", "beneficjenci rzeczywiści"),
 ("podali interpeláciu", "submitted an interpellation", "stellten eine Interpellation", "interpellációt nyújtottak be", "złożyli interpelację"),
 ("najvyššia účasť {n} %", "highest attendance {n}%", "höchste Anwesenheit {n} %", "legmagasabb részvétel {n}%", "najwyższa frekwencja {n}%"),
 ("najnižšia účasť {n} %", "lowest attendance {n}%", "niedrigste Anwesenheit {n} %", "legalacsonyabb részvétel {n}%", "najniższa frekwencja {n}%"),
 ("prišli ako náhradníci", "came in as substitutes", "kamen als Ersatz", "pótképviselőként érkeztek", "weszli jako zastępcy"),
 ("dnešní poslanci, ktorí hovorili", "current MPs who spoke", "heutige Abgeordnete, die sprachen", "mai képviselők, akik felszólaltak", "obecni posłowie, którzy przemawiali"),
]:
    k, *v = row
    if k.endswith(_S): v = [x + _S for x in v]
    if k not in _have: E([k], *v)
for w, en, de, hu, pl in [("deň", "day", "Tag", "nap", "dzień"), ("dni", "days", "Tage", "nap", "dni"), ("dní", "days", "Tage", "nap", "dni")]:
    E([f"Číslo {{n}}/{{n}} Z. z. Od podania ubehlo {{n}} {w}."], f"Number {{n}}/{{n}} Coll. {{n}} {en} after submission.", f"Nummer {{n}}/{{n}}. {{n}} {de} nach der Einbringung.", f"{{n}}/{{n}}. szám. {{n}} {hu} a benyújtás után.", f"Numer {{n}}/{{n}}. {{n}} {pl} od wniesienia.")

# ---- podnet na zlepšenie (/podnet/ a pás na konci stránok)
E("Nahlásiť podnet", "Send feedback", "Feedback senden", "Visszajelzés küldése", "Wyślij uwagę")
E("Nahlásiť podnet – faktická poznámka", "Send feedback – faktická poznámka", "Feedback senden – faktická poznámka", "Visszajelzés küldése – faktická poznámka", "Wyślij uwagę – faktická poznámka")
E("Čo máme zlepšiť?", "What should we improve?", "Was sollen wir verbessern?", "Mit javítsunk?", "Co mamy poprawić?")
E("Chýba tu niečo alebo niečo nesedí?", "Is something missing or incorrect?", "Fehlt etwas oder stimmt etwas nicht?", "Hiányzik vagy hibás valami?", "Czegoś brakuje lub coś się nie zgadza?")
E("O čo ide", "What is it about", "Worum geht es", "Miről van szó", "Czego dotyczy")
E("Nápad na zlepšenie", "Idea for improvement", "Verbesserungsidee", "Fejlesztési ötlet", "Pomysł na ulepszenie")
E("Niečo nefunguje", "Something does not work", "Etwas funktioniert nicht", "Valami nem működik", "Coś nie działa")
E("Nesprávny údaj", "Incorrect data", "Falsche Angabe", "Hibás adat", "Błędna informacja")
E("Niečo iné", "Something else", "Etwas anderes", "Valami más", "Coś innego")
E("Váš podnet", "Your feedback", "Ihr Feedback", "Visszajelzés", "Twoja uwaga")
E("Odoslať podnet", "Send", "Absenden", "Küldés", "Wyślij")
