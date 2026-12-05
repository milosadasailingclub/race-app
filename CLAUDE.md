# The Race App — rad u ovom repou

## Pravila rada
- Sa Milošem razgovaraj na srpskom. Kod, komentari u novom kodu i commit poruke su na engleskom.
- Prvo predlog, izmena tek posle Miloševog OK. Mali, odobreni koraci, jedna stvar po koraku.
- Nikad ključevi, tokeni ni lozinke u fajlovima koji se commituju. ANTHROPIC_API_KEY živi samo kao Cloudflare Secret.
- Commitovi sa Milošem kao autorom (git config ovog repoa). Push posle svakog odobrenog commita. Nikad force-push, nikad prepisivanje istorije.
- Repo i claude.ai projekat „The Race App“ drže se usklađeni. Posle promene ponašanja ili verzije predloži dopunu Specifikacije v1 (tabela izmena) i statusa u Security audit dokumentu.
- ROADMAP.md je pregled šta je urađeno, šta je sledeće i šta ide pred objavu. Ažuriraj ga posle svakog izdanja.
- Ovaj projekat je odvojen od svih drugih Miloševih projekata: ne čitaj ih i ne mešaj pravila ni fajlove.

## Arhitektura
- Statični PWA, vanilla JS (IIFE moduli, window.*), bez build-a i npm-a. GitHub Pages sa `.nojekyll`.
- Svako izdanje: verzija u version.json, APP_VERSION i zaglavlje u app.js, `?v=` u index.html, VERSION u sw.js, isto ime u commit poruci (`vX.Y.Z: …`). To radi `node tools/release.js patch` (ili `node tools/release.js X.Y.Z`): upiše verziju u sva četiri fajla i pokrene testove. Commit, tag i push ostaju ručni: posle commita `git tag vX.Y.Z` i `git push origin main vX.Y.Z`. Tagovi se nikad ne pomeraju ni brišu.
- sw.js (service worker) kešira celu aplikaciju za rad bez interneta. Novi JS/CSS fajl koji se učitava na startu ili iz lib/ mora ući i u SHELL listu u sw.js. Nova verzija se aktivira tek na klik na baner, nikad sama usred trke.
- Podaci samo u telefonu (localStorage `ra.*` i IndexedDB). Na server ide samo NoR/SI za AI.
- server/worker.js je Cloudflare Worker `race-app-ai` (/summarize, /course). Deploy radi Claude iz foldera server/: `npx wrangler@4 deploy` (podešavanja u server/wrangler.toml: KV `LIMITS`, keep_vars; ključ je Cloudflare Secret). Wrangler je prijavljen na Miloševom računaru; ako prijava istekne, `npx wrangler@4 login` i Miloš klikne Allow. Posle deploya: besplatna provera (nepodržan fajl mora dati `code: bad_type`) i `GET /`.
- Prompt za /summarize se čita uživo iz server/prompt.txt na main grani.
- Lokalni test: http://localhost:8765 (dozvoljen Origin u workeru). GPS i senzori traže HTTPS ili localhost.
- Testovi: pre svakog commita `node --test tests/` mora proći (Node, bez npm-a). Nova čista funkcija ili ispravljen bag dobija test u tests/. Pre izdanja prođi i tests/smoke.md. Testovi nikad ne zovu AI server (košta).

## Ključne odluke (spec i audit)
- Aplikacija radi samo sa telefonom; spoljni uređaji (RaceBox, Calypso, daljinski) su uvek opcioni.
- Brzina je uvek SOG/COG. Struja se ne procenjuje iz GPS tragova.
- Krediti: Free 15 i Pro 100 mesečno (Pro 20 €). Sažetak NoR/SI i kurs iz SI koštaju po 5 kredita, dodatnih 50 kredita je 5 €. Ostalo je besplatno.
- Pred objavu server je jedini izvor istine za plan i kredite: prijava, token, atomično rezervisanje kredita u D1/KV, Stripe webhook sa potpisom.
- AI odgovor se uvek parsira kao JSON i escapuje. Koordinate iz AI-ja su predlog koji korisnik potvrđuje.
- Svaki innerHTML ide kroz esc(). Za novi kod koristi verziju koja pokriva i apostrof.
- Prioritet je jezgro na vodi (Racing mode). Ciljna zajednica su navigacione regate (The Challenge, First 18). Fokus sezone: First 18 i Sava.
- Pre naplate: komercijalne licence (Open-Meteo, podloga mape), sopstveni hosting, politika privatnosti, dugme „Obriši sve moje podatke“.
- Status bezbednosnih nalaza vodi se u dokumentu „Security audit i flow logic“, sa šiframa W/X/F/P/L u commit porukama.
