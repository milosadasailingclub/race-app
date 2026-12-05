# The Race App — roadmap

Jedan pregled: šta je urađeno, šta je sledeće i šta ide pred objavu.
Claude ga ažurira posle svakog izdanja. Detalji su u Specifikaciji v1 (tabela izmena) i u dokumentu „Security audit i flow logic“.

Poslednje izdanje: **v0.10.26** (5.12.2026). Svako izdanje ima git tag `vX.Y.Z`.

## Sada

- [ ] Test na telefonu po `tests/smoke.md` (v0.10.20–v0.10.26: tajmer, potvrda AI kursa, backup na iPhone-u i Androidu).
- [ ] Test na vodi: GPS brzina i kurs, tajmer na pravom startu, RaceBox i Calypso ako se koriste.
- [ ] Limit potrošnje u Anthropic konzoli (platform.claude.com → Settings → Limits). Radi Miloš.

## Sezona (First 18, Sava)

- [ ] Funkcije za First 18 i Savu: lista se pravi sa Milošem.
- [ ] `ra.log` ograničiti i prebaciti u IndexedDB, da ne napuni memoriju telefona.
- [ ] Provera nove verzije na 15 min i pri povratku u aplikaciju, umesto svakog minuta (baterija na vodi).
- [ ] Testovi za `maneuvers.js` i `router.js` sa pravim tragovima; lift/header logiku izdvojiti iz `app.js` i testirati.
- [ ] Jednokratno preformatiranje predugih redova (poseban commit, bez promene ponašanja).
- [ ] Trag u delovima i rutiranje u Web Worker-u, za duge regate (The Challenge, 24 h).
- [ ] Odluka: PWA ili nativni omotač (Capacitor) za snimanje sa ugašenim ekranom.

## Pred javnu objavu

Redosled se dogovara kad dođe vreme. Vlasnik (klub, paušalac ili firma) još nije izabran.

- [ ] Vlasnik i kontrolor podataka; nalozi se prenose na njega.
- [ ] Sopstveni domen (predlog: theraceapp.app) na Cloudflare Pages; selidba korisnika preko backup-a (audit N5).
- [ ] Prijava i krediti na serveru (D1, atomično rezervisanje, audit N4/W1).
- [ ] Keš AI odgovora po dokumentu, da cela flota plaća jednu obradu.
- [ ] Stripe sa proverom potpisa webhook-a.
- [ ] Komercijalne licence: Open-Meteo (preko proxy-ja sa kešom), podloga mape.
- [ ] Politika privatnosti povezana iz aplikacije (srpska verzija: otvoreno pitanje).
- [ ] Dozvole ili zamena za tuđi sadržaj: polar, liste klasa, primer NoR-a u `samples/`.
- [ ] PDF.js 4.x, prompt u kodu workera, opšta poruka umesto greške Anthropic-a (audit X1, W5, W6).
- [ ] Lokalni dnevnik grešaka u Diagnostics.

## Urađeno (5.12.2026)

- v0.10.18 — CSP i fiksna adresa AI servera (audit X4, P2, P3)
- v0.10.20 — tajmer preživljava zatvaranje i osvežavanje
- v0.10.21 — AI kurs je predlog: pregled tačaka i „Use this course“ (audit N1)
- worker — zakucan model, granica 10 MB, uhvaćene greške KV-a
- v0.10.22 — izbačena imena takmičara, escapovani ID-jevi, tačniji tekst o serveru
- testovi — `node --test tests/` pre svakog commita
- v0.10.23–v0.10.25 — `core.js`: jedan `esc()`, sigurno čuvanje, zajednička geo i IndexedDB pomoć, zahtevi sa vremenskim ograničenjem
- alat — `tools/release.js` upisuje verziju u sve fajlove i pokreće testove
- v0.10.26 — backup u fajl i vraćanje (audit N5, deo)

## Kasnije

- Pločice mape za rad bez interneta na području regate.
- Spajanje `wxmap.js` i `wxroute.js`; deljenje `coaching.js` i `app.js` na manje delove.
- Kamera: provera prostora i koliko dugo se čuvaju snimci (audit L3/L4).
