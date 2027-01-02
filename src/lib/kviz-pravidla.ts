// Questions about the rules of parliament; the first answer is the right one (the order is mixed later).
// Checked on 31. 12. 2026 in the Constitution (460/1992, wording from 1. 11. 2025) and the Rules of Procedure (350/1996, wording from 15. 5. 2026) on Slov-Lex.
// Eight are used every month, so a question returns after three months. Add new ones at the end.
type P = { id: string; q: string; a: string[]; f: string; src: [string, string] };
const U: [string, string] = ["Ústava SR", "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/1992/460/"], R: [string, string] = ["Zákon o rokovacom poriadku", "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/1996/350/"];
export const PRAVIDLA: P[] = [
  { id: "faktická", q: "Koľko trvá najviac jedna faktická poznámka?", a: ["2 minúty", "1 minútu", "5 minút"], f: "Najviac dve minúty.", src: R },
  { id: "ústava", q: "Koľko hlasov treba na zmenu ústavy?", a: ["90", "76", "100"], f: "Najmenej 90, teda tri pätiny všetkých poslancov.", src: U },
  { id: "veto", q: "Do koľkých dní môže prezident vrátiť schválený zákon parlamentu?", a: ["do 15 dní", "do 7 dní", "do 30 dní"], f: "Do 15 dní od doručenia schváleného zákona.", src: U },
  { id: "klub", q: "Koľko poslancov treba na vytvorenie poslaneckého klubu?", a: ["8", "5", "15"], f: "Najmenej osem. Keď ich počet klesne pod osem, klub zaniká.", src: R },
  { id: "nedôvera", q: "Koľko poslancov stačí, aby parlament musel rokovať o nedôvere vláde?", a: ["30", "15", "76"], f: "Aspoň pätina všetkých poslancov, teda 30.", src: U },
  { id: "referendum", q: "Koľko podpisov treba, aby občania dosiahli referendum?", a: ["350 000", "100 000", "500 000"], f: "Petíciu musí podporiť aspoň 350 000 občanov.", src: U },
  { id: "ús", q: "Koľko sudcov má Ústavný súd?", a: ["13", "9", "15"], f: "Trinásť. Kandidátov navrhuje parlament a vymenúva ich prezident.", src: U },
  { id: "otázky", q: "V ktorý deň býva v parlamente hodina otázok?", a: ["vo štvrtok", "v utorok", "v stredu"], f: "Vo štvrtok o 14. hodine, keď je rokovacím dňom.", src: R },
  { id: "kvórum", q: "Koľko poslancov musí byť prítomných, aby Národná rada mohla hlasovať?", a: ["76", "51", "90"], f: "Aspoň 76, teda nadpolovičná väčšina zo 150.", src: U },
  { id: "čítania", q: "Koľkými čítaniami prechádza návrh zákona?", a: ["tromi", "jedným", "dvoma"], f: "Tromi. O zákone ako celku sa hlasuje v treťom.", src: R },
  { id: "prezident", q: "Od koľkých rokov môže byť niekto zvolený za prezidenta?", a: ["od 40", "od 35", "od 45"], f: "V deň voľby musí mať aspoň 40 rokov.", src: U },
  { id: "interpelácia", q: "Do koľkých dní musí poslanec dostať odpoveď na interpeláciu?", a: ["do 30 dní", "do 10 dní", "do 60 dní"], f: "Do 30 dní.", src: U },
  { id: "pokuta", q: "Aká pokuta hrozí poslancovi, ktorý hlasuje za iného poslanca?", a: ["1 000 eur", "100 eur", "5 000 eur"], f: "Tisíc eur a pokarhanie.", src: R },
  { id: "účasť", q: "Kedy je referendum platné?", a: ["keď príde viac ako polovica voličov", "keď príde aspoň tretina voličov", "vždy, bez ohľadu na účasť"], f: "Keď sa zúčastní nadpolovičná väčšina oprávnených voličov.", src: U },
  { id: "zverejnenie", q: "Koľko dní pred schôdzou musí byť návrh zákona zverejnený?", a: ["aspoň 15", "aspoň 3", "aspoň 30"], f: "Najmenej 15 dní pred schôdzou, na ktorej bude jeho prvé čítanie.", src: R },
  { id: "vek", q: "Od koľkých rokov môže byť niekto zvolený za poslanca?", a: ["od 21", "od 18", "od 25"], f: "Od 21 rokov, ak má volebné právo a trvalý pobyt na Slovensku.", src: U },
  { id: "vrátený", q: "Koľko hlasov treba, aby prešiel zákon, ktorý vrátil prezident?", a: ["aspoň 76", "viac ako polovica prítomných", "aspoň 90"], f: "Aspoň 76, teda nadpolovičná väčšina všetkých poslancov, nielen prítomných.", src: U },
  { id: "kandidát", q: "Koľko poslancov môže spoločne navrhnúť kandidáta na prezidenta?", a: ["aspoň 15", "aspoň 8", "aspoň 30"], f: "Najmenej 15 poslancov. Druhá cesta je petícia s 15 000 podpismi.", src: U },
  { id: "schôdza", q: "Koľko poslancov si môže vyžiadať zvolanie schôdze?", a: ["30", "10", "76"], f: "Aspoň pätina všetkých poslancov, teda 30. Vyžiadať si ju môže aj vláda.", src: U },
  { id: "sudca", q: "Na koľko rokov je vymenovaný sudca Ústavného súdu?", a: ["na 12", "na 5", "na 9"], f: "Na dvanásť rokov a tá istá osoba len raz.", src: U },
  { id: "nedôvera2", q: "Koľko hlasov treba na vyslovenie nedôvery vláde?", a: ["76", "51", "90"], f: "Nadpolovičná väčšina všetkých poslancov, teda aspoň 76.", src: U },
  { id: "prestávka", q: "Koľko mesiacov v roku môže mať parlament najviac prerušené zasadanie?", a: ["4", "2", "6"], f: "Prerušenie nesmie presiahnuť štyri mesiace v roku.", src: U },
  { id: "pohreb", q: "O koľko eur sa od januára 2027 zvýšil príspevok na pohreb?", a: ["o 50 eur", "o 150 eur", "o 300 eur"], f: "Z 200 na 250 eur.", src: ["Čo sa mení", "/co-sa-meni/"] },
  { id: "mandát", q: "Na koľko rokov sú poslanci volení?", a: ["na 4", "na 5", "na 6"], f: "Na štyri roky. Volebné obdobie si môže parlament skrátiť.", src: U },
];
