# faktickapoznamka.sk – pokyny pre Claude (aj pre automatických agentov)

Nezávislá stránka o hlasovaní poslancov NR SR a o dianí okolo parlamentu a vlády. Odpovedaj a píš po slovensky.

**Zlučovanie, nasadenie a opravy chýb:** riaď sa jednotným štandardom v [`.github/AUTOMATIZACIA.md`](.github/AUTOMATIZACIA.md) (PR so zelenými kontrolami sa zlučujú a nasadzujú automaticky). Pri rozpore má prednosť.

## Technika
- Astro (statický výstup) + Cloudflare Worker (`worker/`, `wrangler.jsonc`). Nasadzuje `deploy.yml` (zmeny kódu) a `update.yml` (dáta, každú hodinu cez pracovný deň) príkazom `wrangler deploy`.
- Scraper: `scraper/` (nrsr.sk, Slov-Lex, vláda, RPVS, CRZ), dáta v `data/`.
- Dátové commity zo `update.yml` idú priamo do `main`.

## Pred PR
```bash
python scraper/test_parse.py && python scraper/test_parse_extra.py
npm ci && npm run build
```

## Pravidlá
- Politicky neutrálne, len fakty z oficiálnych zdrojov s odkazom na zdroj.
- O poslancoch len verejné údaje z ich funkcie; žiadne súkromné kontakty ani údaje odberateľov (tie sú len v Brevo / KV).
- Kľúče len v secrets. Testy nikdy nevypínaj ani neobchádzaj.
