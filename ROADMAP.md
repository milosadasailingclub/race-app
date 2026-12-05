# The Race App — roadmap

Jedan pregled: šta je urađeno, šta je sledeće i šta ide pred objavu. Claude ga ažurira posle svakog izdanja.

**Hijerarhija dokumenata**
- `CLAUDE.md`: kako radimo (pravila rada i izdanja).
- **Specifikacija v1** (claude.ai): šta je aplikacija i koje su odluke donete. Glavni izvor.
- **Security audit i flow logic** (claude.ai): status bezbednosnih nalaza.
- `ROADMAP.md`: samo redosled i dokle smo stigli. Ne donosi nove odluke, upućuje na Specifikaciju i audit. Kad se razlikuju, važi Specifikacija.

Poslednje izdanje: **v0.10.26** (5.12.2026). Svako izdanje ima git tag `vX.Y.Z`.

## Sada

- [ ] Test na telefonu po `tests/smoke.md` (v0.10.20–v0.10.26: tajmer, potvrda AI kursa, backup na iPhone-u i Androidu).
- [ ] Test na vodi: GPS brzina i kurs, tajmer na pravom startu, RaceBox i Calypso ako se koriste.
- [ ] Limit potrošnje u Anthropic konzoli (platform.claude.com → Settings → Limits). Radi Miloš.

## Sezona (First 18, Sava)

Iz Specifikacije, pogl. 11 (Redosled) i 10a (Race Map):
- [ ] First 18: profil klase iz dostavljenih fajlova regata, provera North Sails tabele u celom rasponu vetra.
- [ ] Sava: profil lokacije iz klupskih treninga i regata, uz Calypso testove.
- [ ] Race Map: preračun rute uživo sa trenutne pozicije tokom trke.
- [ ] Race Map: mapa i prognoza sačuvane za rad bez signala; noćni prikaz i štednja baterije za 24 h trku.
- [ ] Test Race Map-a na većoj vodi (The Challenge).

Iz pregleda arhitekture (tehnički temelj):
- [ ] `ra.log` ograničiti i prebaciti u IndexedDB, da ne napuni memoriju telefona.
- [ ] Provera nove verzije na 15 min i pri povratku u aplikaciju, umesto svakog minuta (baterija na vodi).
- [ ] Testovi za `maneuvers.js` i `router.js` sa pravim tragovima; lift/header logiku izdvojiti iz `app.js` i testirati.
- [ ] Jednokratno preformatiranje predugih redova (poseban commit, bez promene ponašanja).
- [ ] Trag u delovima i rutiranje u Web Worker-u, za duge regate (The Challenge, 24 h).
- [ ] Otvoreno pitanje, za snimanje sa ugašenim ekranom: Specifikacija (pogl. 9) predviđa Fazu 2 u Expo / React Native; pregled arhitekture predlaže omotač (Capacitor) koji čuva postojeći kod. Odluka nije doneta.

## Pred javnu objavu

Obavezni spisak je u Specifikaciji, pogl. 10; ovde je redosled i stanje. Redosled se dogovara kad dođe vreme. Vlasnik (klub, paušalac ili firma) još nije izabran.

- [ ] Vlasnik i kontrolor podataka; nalozi se prenose na njega.
- [ ] Sopstveni domen (predlog: theraceapp.app) na Cloudflare Pages; selidba korisnika preko backup-a (audit N5).
- [ ] Prijava i krediti na serveru (D1, atomično rezervisanje, audit N4/W1).
- [ ] Keš AI odgovora po dokumentu, da cela flota plaća jednu obradu.
- [ ] Stripe sa proverom potpisa webhook-a.
- [ ] Komercijalne licence: Open-Meteo (preko proxy-ja sa kešom), podloga mape.
- [ ] Font Saira: potvrditi OFL licencu (licenca je u folderu fonts).
- [ ] Merenja sa stanica (Holfuy, METAR i sl.): dogovor ili plaćeni pristup, ako ih koristimo.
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
