# Teljes hibakeresés, 2. kör – megvalósítási terv

> **Ügynököknek:** KÖTELEZŐ al-skill: superpowers:subagent-driven-development vagy superpowers:executing-plans, feladatonként. A lépések jelölőnégyzetesek (`- [ ]`).

**Cél:** ne maradjon ismert SÚLYOS vagy KÖZEPES hiba ebben a verzióban.

**Architektúra:** előbb fix kiindulópont, utána öt felhasználói út élő bejárása egy adatbázis-másolaton, majd célzott kódolvasás és záró kör. Minden talált hiba ugyanazon a javítási menetrenden megy át (lásd lent).

**Technológia:** Node ≥ 22.5 (ESM), Express, SQLite, vanilla JS; `node --test`; Playwright böngésző.

**Spec:** `docs/superpowers/specs/2026-12-24-hibakereses-design.md`

## Globális kényszerek

- Ág: `Engine-javitás`. A `main`-hez nem nyúlunk, push csak külön kérésre.
- A `server/podium.db` és a `server/demo.db` nem változhat. `npm run seed:demo` és `npm run start:demo` tilos: az első újraírja, a második élesben használja a `demo.db`-t.
- A vizsgáló példány nem küld kérést a netre (`PODIUM_OFF_URL` helyi álszerverre mutat).
- Új npm-függőség nincs. Új funkció, átrendezés, szépítés nincs.
- Commit előtt: `npm test` → `fail 0`, `pass ≥ 1102`; `npm run lint` hibátlan. A kettő egyszerre futhat.
- Commit-üzenet magyarul, Claude-jelölés nélkül, csak a feladat fájljaival. Az `OTDK/` soha nem kerül bele.
- Szélességek: 375, 800 és 1280px.
- Csak a saját indítású szervert állítjuk le, a folyamat-azonosítója alapján.

## Review-fókusz

1. **Befejezett heti nap, majd újratöltés:** a kész edzés nem jön vissza új, menthető edzésként. → 2. feladat
2. **A mentés válasza elveszik, a felhasználó újra megnyomja a befejezést:** egy edzés legyen a naplóban, a program egyet lépjen. → 3. és 4. feladat
3. **Ugyanaz a fiók telefonon és gépen, régi nyitott lappal:** a régi lap nem írhatja felül az újabb adatot szó nélkül. → 3. és 4. feladat
4. **Kapcsolat bontása, miközben az edző lapja nyitva van:** az edző többé nem olvashat és nem írhat a kliens adatába. → 5. feladat
5. **Tizedesvessző és üres mező számbeviteleknél:** a „82,5” 82,5 legyen, az üres ne legyen 0. → 3. és 6. feladat

## A javítási menetrend (minden talált hibára)

1. Reprodukálás kétszer, tiszta állapotból. Ha nem sikerül, a `HIBALISTA-2.md` „Gyanúk” részébe kerül, és a 9. feladat dönt róla.
2. Tétel a listára: azonosító (`H1`, `H2`, …), súlyosság, lépések, várt és kapott eredmény, ok `fájl:sor` hellyel.
3. Az ok megkeresése a superpowers:systematic-debugging skillel. Tünetet nem foltozunk.
4. Bukó teszt: szerverhibára `tests/server/` alatt a `startServer({ label })` segéddel, felületi hibára `tests/public/js/<oldal>/` alatt az `installFakeDom()` segéddel. Futtatás: `node --test <fájl>`; a hiba miatt kell elbuknia.
5. A legkisebb javítás. Ugyanennek a mintának a többi előfordulása is (`Grep`).
6. A teszt zöld, a teljes csomag és a lint is, és az élő lépések már jó eredményt adnak.
7. Commit: `<Oldal>: <mi volt a hiba> javítása (H<n>)`. A tétel `[x]`, a commit azonosítójával.

SÚLYOS hibát azonnal javítunk. A KÖZEPES és KICSI az adott feladat végén jön, súlyosság szerint. Ha a javítás a szándékolt működést változtatná meg, Viktor dönt, addig a tétel „döntésre vár”.

---

### Task 1: Fix kiindulópont

**Fájlok:** átnézésre a 21 módosított fájl és a két új teszt (`ghost-tap.test.js`, `training-flow-safety.test.js`); új: `HIBALISTA-2.md`.

- [ ] **1.** `git diff` átnézése ezekre: a tranzakción belüli korai kilépés és a hibaág visszagörgetése; `programStepBlock` nyitott javaslatnál és a ciklus utolsó napján; `releasePlanDraft` javításra visszanyitott edzésnél; `activePlanChanged` megkezdett edzésnél; a 350 ms-os koppintásszűrő gyors, de szándékos válasznál.
- [ ] **2.** `package-lock.json`: `npm ls cross-spawn minimatch @isaacs/nonrecursive-glob-match`, majd `npm audit signatures`. Mindhárom fejlesztői csomag. Az eredmény Viktor elé kerül: maradjon-e a változás.
- [ ] **3.** `HIBALISTA-2.md` létrehozása: állás, jelölések, Súlyos / Közepes / Kicsi / Gyanúk / Döntésre vár szakaszok.
- [ ] **4.** Az átnézésen talált hibák javítása a menetrend szerint.
- [ ] **5.** Teljes tesztcsomag és lint → a Globális kényszerek szerint.
- [ ] **6.** Viktor jóváhagyása után commit, két részben: edzésmentés és program; check-in koppintás. A `package-lock.json` csak a 2. lépés döntése szerint.

### Task 2: Vizsgáló példány és a kész heti nap próbája

**Fájlok:** a munkamenet scratchpad mappájában `peldany.mjs` (nem kerül a repóba). Javításnál: `server/services/session-plan.js`, `public/js/workout/loading.js`; teszt: `tests/server/training-flow-safety.test.js`.

**Ad:** `node peldany.mjs <port>` – friss másolat a `demo.db`-ről `VACUUM INTO`-val, csak olvasásra nyitott forrásból, a scratchpadbe; helyi OFF-álszerver; a `server/server.js` indítása `PODIUM_DB`, `PORT` és `PODIUM_OFF_URL` beállítással; a cím és a folyamat-azonosító kiírása. Az álszerver egy ismert vonalkódra terméket, másra 404-et, egy harmadikra 10 mp-es késést ad.

- [ ] **1.** A `demo.db`, a `podium.db` és a WAL-fájljaik SHA-256 értékének feljegyzése.
- [ ] **2.** `peldany.mjs` megírása és indítása a 3100-as porton. Belépés: `edzo`, `bence`, `reka`, `david`, jelszó `podium2026`. Várt: mind a négy fiók Áttekintése konzolhiba nélkül megnyílik.
- [ ] **3.** Az ellenőrző értékek újra: változatlanok.
- [ ] **4.** Friss fiók, heti terv, a mai nap befejezése; utána újratöltés, majd „Új edzés”. Feljegyzés: visszajön-e a kész nap, és újra menthető-e két percen túl is (addig az ismétlésvédelem fogja meg).
- [ ] **5.** Ha igen, bukó teszt: „a ma befejezett heti nap nem jön vissza új edzésként”. A befejezés után a `GET /api/workout-template` válasza `done: true`.
- [ ] **6.** Javítás a `teendők.txt` 1. lehetősége szerint: a `workoutTemplate` terv-ága `done: true`-t ad, ha van mai, `belongsToPlan` szerinti edzés; a kliens ilyenkor üres naplót hagy, értesítés nélkül; az Áttekintő a `template.done`-t olvassa. A `tests/public/js/dashboard/dashboard-today-done.test.js` zöld marad.

### Task 3: Út 1 – check-in, edzés, regeneráció

Fiók: `bence` és egy friss fiók. Mindhárom szélességen, a konzol és a hálózati hibák figyelésével (a 4–7. feladatban is).

- [ ] **1.** Alapút: check-in → készenlét → javaslat elfogadása → edzés → befejezés → összegző → Regeneráció. Az adatok a naplóban, az összegzőn és a térképen egyeznek.
- [ ] **2.** Check-in rontások: dupla koppintás minden lépésen, vissza gomb, bezárás félúton, újratöltés, második kitöltés ugyanaznap, enyhe és erős fájdalom.
- [ ] **3.** Szettbevitel: `82,5`, `82.5`, üres, `0`, `-5`, `999`, `1000`, 200 karakteres edzésnév, emoji; szett hozzáadása, törlése, visszavonása; kardió; testsúlyos gyakorlat.
- [ ] **4.** Mentés rontásai: dupla befejezés; elveszett válasz utáni ismétlés; kapcsolat nélküli szerkesztés, majd visszatérés; két lap; lejárt munkamenet mentés közben. Várt: egy edzés, elveszett munka nélkül.
- [ ] **5.** Éjfél: a böngésző órájával 23:59-ről 00:01-re lépve; a megkezdett edzés megmarad.
- [ ] **6.** Régi edzés javítása és törlése: a rekordok, diagramok és a regeneráció követik.
- [ ] **7.** Hibák javítása a menetrend szerint.

### Task 4: Út 2 – tervek és blokkos program

Fiók: `bence` és egy friss fiók. `demo.db`-ben a futó 5/3/1 program is itt van.

- [ ] **1.** Heti terv: építés, másolás napok között, pihenőnap, mentés, szerkesztés, aktiválás, törlés; kilépés mentetlen változtatással.
- [ ] **2.** Program: építés, képlet, szabály, aktiválás hiányzó TM-mel, a hiba szövege érthető.
- [ ] **3.** Haladás: befejezés, ugratás napra, hétre és ciklusvégre, visszalépés, ciklus végi jóváhagyás, ciklus közbeni javaslat elfogadása és elutasítása. A kiírt nap mindig egyezik a betöltött edzéssel.
- [ ] **4.** Két lap: az egyik befejez vagy ugrat, a másik régi napot ment. Várt: érthető üzenet, nem kimaradó nap.
- [ ] **5.** Tervváltás és tervtörlés üres, illetve megkezdett edzés mellett.
- [ ] **6.** Hibák javítása a menetrend szerint.

### Task 5: Út 3 – edző és kliens

Két külön böngésző-munkamenet: `edzo` és `reka`, illetve friss fiókok a meghíváshoz.

- [ ] **1.** Meghívó küldése, elfogadása, elutasítása, ismételt küldése, nem létező névre küldése.
- [ ] **2.** Terv és étrend küldése, elfogadása, elutasítása; az elfogadott terv azonnal az Edzés oldalon van.
- [ ] **3.** Üzenet, megjegyzés, értesítés és jelvényszámok mindkét oldalon; 20 mp-es frissítés közben félbehagyott gépelés nem vész el.
- [ ] **4.** Kapcsolat bontása mindkét oldalról, miközben a másik lap nyitva van; utána minden edzői olvasás és írás elutasítást kap, a felület pedig érthetően jelzi.
- [ ] **5.** Névben és üzenetben HTML (`<b>x</b>`, `<img src=x onerror=…>`) szövegként jelenik meg.
- [ ] **6.** Hibák javítása a menetrend szerint.

### Task 6: Út 4 – étkezés

- [ ] **1.** Keresés ékezettel és anélkül, naplózás, mennyiség szerkesztése, törlés, legutóbbi ételek; a napi összeg egyezik a tételek összegével.
- [ ] **2.** Saját étel tizedesvesszővel, üres tápértékkel, létező névvel; törlés, miután már naplózva volt.
- [ ] **3.** Vonalkód kézi bevitellel: ismert, ismeretlen, hibás ellenőrzőszámú, lassú válasz közben bezárt ablak.
- [ ] **4.** Víz: gyors többszöri koppintás, törlés, check-inben megadott víz mellett is (`TEENDOK.txt`: „a víznapló elveszett frissítése”).
- [ ] **5.** Cél beállítása, törlése, edzői cél és saját cél egymás mellett.
- [ ] **6.** Hibák javítása a menetrend szerint.

### Task 7: Út 5 – belépés, első indítás, profil

- [ ] **1.** Regisztráció hibás és foglalt névvel, rövid jelszóval; belépés, kilépés, vissza gomb kilépés után.
- [ ] **2.** Friss fiók minden oldala adat nélkül: nincs `NaN`, `undefined`, `null` vagy üres kártya; a kötelező első check-in nem kerülhető meg, és nem ragad be.
- [ ] **3.** Név, születési év, testsúly, méretek, jelszócsere (a másik eszköz kilép), beállítások, navsáv és navkarika váltása.
- [ ] **4.** Export: a fájl megnyitható, és csak a saját adat van benne. Fióktörlés eldobható fiókkal.
- [ ] **5.** Billentyűzet: Tab-sorrend, Escape a felugró ablakokon, gyorsbillentyűk gépelés közben nem sülnek el.
- [ ] **6.** Hibák javítása a menetrend szerint.

### Task 8: Jogosultság minden végponton

**Fájlok:** új teszt: `tests/server/ownership-sweep.test.js`.

- [ ] **1.** Teszt két fiókkal: minden azonosítót kapó útvonal (`:id`, `:linkId`, `:mealId`, `:commentId`) A fiók azonosítójával, B sütijével hívva 403 vagy 404, és A adata utána változatlan.
- [ ] **2.** Teszt: süti nélkül minden `/api/` útvonal 401, a regisztráció, a belépés, a kilépés és az `/api/auth/me` kivételével.
- [ ] **3.** Teszt: a törzsben érkező idegen `planId`, `workoutId` és `targetId` nem köt idegen sorhoz.
- [ ] **4.** Az útvonalak listáját a teszt a `server/routes/*.js` fájlokból olvassa ki, és elbukik, ha egy azonosítós útvonal kimaradt a táblázatából.
- [ ] **5.** Hibák javítása a menetrend szerint. Commit a teszttel akkor is, ha nincs találat.

### Task 9: Célzott kódolvasás és gyanúk

Kérdések minden fájlnál: mi történik hibás válasznál, két gyors kattintásnál, későn érkező régi válasznál, üres adatnál; leiratkoznak-e az eseményekről; szövegként kerül-e ki a felhasználói adat.

- [ ] **1.** `program/program-builder.js`, `program/formula-window.js`, `plans/plan-builder.js`
- [ ] **2.** `coach/coach-view.js`, `coach/client-view.js`
- [ ] **3.** `workout/exercise-picker.js`, `workout/workout-picker.js`, `workout/finish.js`, `workout/history.js`, `workout/summary-data.js`
- [ ] **4.** `app/router.js`, `app/init.js`, `profile/profile.js`, `nutrition/food-detail.js`, `nutrition/water.js`, `recovery/bodymap.js`
- [ ] **5.** `server/recovery.js`, `server/training-load.js`, `server/session-advice.js`: a `de86810` óta írt szabályok kézzel számolt példákon, határértékekkel (készenlét 30, fájdalom 0 és maximum, hiányzó check-in); majd `npm run recovery:backtest -- <a másolat útvonala>` (a szkript argumentumból veszi a fájlt, és csak olvassa).
- [ ] **6.** Minden sejtés kipróbálása a példányon. A „Gyanúk” rész kiürül: reprodukált hiba lesz belőle, vagy indoklással törlődik.
- [ ] **7.** Hibák javítása a menetrend szerint.

### Task 10: Záró kör

- [ ] **1.** Friss másolat új `peldany.mjs` indítással. A 3–7. feladat vizsgáló lépéseinek teljes ismétlése, a már javított hibák lépéseivel együtt.
- [ ] **2.** Új SÚLYOS vagy KÖZEPES hibánál javítás, majd az 1. lépés elölről.
- [ ] **3.** `npm test`, `npm run lint`, `npm audit`.
- [ ] **4.** A saját szerver leállítása; a `demo.db` és a `podium.db` ellenőrző értéke egyezik a 2. feladatéval.
- [ ] **5.** `HIBALISTA-2.md` lezárása: darabszámok, elhalasztott KICSI tételek indoklással, és ami nem volt vizsgálható (például valódi telefon kamerája). A `teendők.txt` 1. pontjának frissítése. Commit.
