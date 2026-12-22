# Podium

Edző–kliens edzésmenedzsment demo: edzésnapló, tervkészítő, táplálkozás-követés
és edzői panel — utóbbi valódi, több fiók közti edző–sportoló kapcsolattal. Egyetlen Express szerver szolgálja ki a statikus frontendet és a
REST API-t, az adat SQLite-ban perzisztál.

## Indítás

Node **22.5 vagy újabb** kell hozzá — a beépített `node:sqlite` modult használjuk,
ami ettől a verziótól érhető el.

```bash
npm install
npm start          # http://localhost:3000
npm run dev        # ugyanaz, fájlfigyeléssel (node --watch)
npm test           # unit-tesztek (node --test, nulla függőség):
                   #   a Recovery Engine, a jelszó-/munkamenet-kezelés,
                   #   a felhasználók közti adatizoláció és a migráció
```

Környezeti változók:

| Változó              | Alapérték          | Mire jó                                                                                                    |
| -------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `PORT`               | `3000`             | A szerver portja                                                                                           |
| `PODIUM_DB`          | `server/podium.db` | Az adatbázisfájl útvonala — **teszthez érdemes eldobható fájlra állítani**, hogy a valódi adat ne sérüljön |
| `PODIUM_TRUST_PROXY` | kikapcsolva        | Reverse proxy mögött a megbízható proxy-lépések száma (pl. `1`) — ld. _Élesítés_                           |

```bash
# Kísérletezés külön adatbázison, az éles adat érintése nélkül
PORT=3999 PODIUM_DB=/tmp/proba.db npm start
```

## Élesítés

Három dolgot kell elintézni, mielőtt az app másokhoz is kikerül. Egyik sem
kódkérdés — a telepítés környezetén múlnak.

### 1. Az adatbázisnak perzisztens tárolón kell lennie

Sok hostingon (Heroku, Render, Fly volume nélkül) a fájlrendszer **ephemeral**:
minden újradeploynál üres lappal indul. A `server/podium.db` ilyenkor
eltűnik, és vele az összes felhasználó edzésnaplója. A seed adat (gyakorlat- és
étel-katalógus) újraépül a `data.js`-ből, a **naplók nem**.

Állítsd a `PODIUM_DB`-t egy csatolt kötetre:

```bash
# Fly.io — a fly.toml-ban létrehozott volume mountja alá
PODIUM_DB=/data/podium.db

# Docker — nevesített kötettel
docker run -v podium-data:/data -e PODIUM_DB=/data/podium.db …
```

A szerver indításkor kiírja a feloldott útvonalat és azt is, hogy meglévő
adatbázist nyitott-e meg vagy újat hozott létre:

```
SQLite kész → /data/podium.db (meglévő)
```

Ha ehelyett **minden indításkor** `(ÚJ adatbázis jött létre)` látszik, akkor a
tároló nem perzisztens — ez a hiba pontos tünete.

A WAL mód miatt a `podium.db` mellé `-wal` és `-shm` fájlok is kerülnek;
mentésnél/másolásnál a hármat együtt kell kezelni (vagy leállított szerverrel
másolni).

### 2. A gyakorlat-illusztrációk licence

A `public/exercises/` alatti gifek és képek **nem a projekt tulajdona**
(© Gym visual). A repo klónozása nem ad rájuk jogot. Saját/tanulós használatra
a feltételek rendben vannak (az attribúció ki van téve a gyakorlat-választó
alján), **kereskedelmi felhasználáshoz viszont saját engedély kell** a
jogtulajdonostól. Részletek: `public/exercises/ATTRIBUTION.txt`.

### 3. Reverse proxy mögött: `PODIUM_TRUST_PROXY`

A belépés és a regisztráció korlátja a **kérés forrására** szól. Proxy mögött
(Fly.io, nginx, a legtöbb PaaS) beállítás nélkül minden kérés a proxy címéről
érkezőnek látszik: a korlát ilyenkor az **egész forgalomra közös**, és 60
szemét-belépés 15 percre mindenkit kizár. Állítsd a megbízható proxy-lépések
számára:

```bash
PODIUM_TRUST_PROXY=1   # egy proxy a szerver előtt (Fly.io, egy nginx)
```

A `true` szándékosan tiltott (a szerver el sem indul vele): mellette a kliens
maga írhatná meg a forrását az `X-Forwarded-For` fejlécben. Ha a beállítás
hiányzik, de proxy-fejléc érkezik, a szerver egyszer figyelmeztet a naplóban.

Ugyanez a beállítás dönti el, hogy a szerver **HTTPS-en** kiszolgáltnak
látja-e a kérést (`x-forwarded-proto`) — ettől függ a munkamenet-süti `Secure`
jelzője és a HSTS fejléc. Olyan proxy mögött, ami nem küldi ezt a fejlécet,
mindkettő elmarad.

### Biztonsági fejlécek

Minden válasz — a statikus fájlok is — viszi a következőket
(`server/headers.js`, egyetlen köztes réteg, függőség nélkül):

| Fejléc                      | Érték                                                                 |
| --------------------------- | --------------------------------------------------------------------- |
| `Content-Security-Policy`   | `default-src 'self'`, inline szkript nélkül, `frame-ancestors 'none'` |
| `X-Content-Type-Options`    | `nosniff`                                                             |
| `X-Frame-Options`           | `DENY`                                                                |
| `Referrer-Policy`           | `strict-origin-when-cross-origin`                                     |
| `Strict-Transport-Security` | `max-age=15552000; includeSubDomains` — **csak HTTPS-en**             |

Az `X-Powered-By` ki van kapcsolva. A CSP-ben a `style-src 'unsafe-inline'`
tudatos engedmény: a lépcsőzetes beúszás és a haladássávok inline stílust
írnak. A szkriptekre nincs ilyen kivétel — az `index.html` egyetlen modult
tölt, inline szkript és `onclick=` attribútum nincs a projektben.

### Kérés-korlátok

Alapból be vannak kapcsolva, memóriában (nem elosztott — újraindításkor
nullázódnak, több példánynál példányonként számolnak):

| Mi                                     | Kulcs                               | Korlát                    |
| -------------------------------------- | ----------------------------------- | ------------------------- |
| Sikertelen belépés                     | felhasználónév **és** kérés forrása | 10 / 15 perc után zárolás |
| Belépési kísérlet (sikeres is)         | kérés forrása                       | 60 / 15 perc              |
| Jelszócsere, fióktörlés (rossz jelszó) | fiók                                | 10 / 15 perc után zárolás |
| Regisztráció                           | kérés forrása                       | 30 / óra                  |
| Írások (`POST`/`PUT`/`PATCH`/`DELETE`) | fiók                                | 240 / perc                |
| Üzenetküldés                           | fiók                                | 20 / perc                 |
| Vonalkód-keresés **kifelé**            | fiók                                | 20 / perc                 |

A vonalkód-korlát csak a gyorsítótárat **elvétő** kérésre szól: a saját étel és
a friss cache-sor nem számít bele. Így a beolvasás–elgépelés–újra ciklus soha
nem ütközik bele, egy végigsorolt kódtartomány viszont nem tudja sem az Open
Food Facts felé a szerver nevét elégetni, sem a `barcode_cache`-t hízlalni.

Reverse proxy mögött a forrásra szóló korlátokhoz (belépés, regisztráció)
`PODIUM_TRUST_PROXY` kell (ld. fent), különben minden kérés a proxy címéről
érkezőnek látszik, és a korlát az egész forgalomra közösen számol.

## Felépítés

```
public/          statikus frontend (a szerver innen szolgálja ki)
  index.html     az összes oldal + a listaelemek <template> sablonjai
  js/            a frontend ES modulokban (belépési pont: js/main.js)
                 Mappa = funkció (az app egy oldala vagy oldalcsoportja). Benne x.js a
                 vezérlő, x-view.js a kirajzolás (adat → DOM) — ha együtt ≤ ~400 sor,
                 egy fájl.
    app/         indulás, hash-router, navigáció (navsáv vagy navkarika), keret (fejléc, gyorsbillentyűk, harang)
    app/init.js  a vezérlők felépítése és összekötése
    shared/      amit legalább két funkció használ, és egyiket sem ismeri: api réteg, DOM- és
                 formázó-segédek, preferenciák, toast, modálok, ± léptető, diagram, készenlét-skálák
    shared/page-hooks.js  késleltetett kötés a router és az oldalak vezérlői közt
    dashboard/   Áttekintő
    recovery/    Regeneráció: készenléti riport, izomtérkép, testsúly, körméretek
    checkin/     napi check-in varázsló (állapot, lépések, számbeviteli lépések)
    workout/     edzésnapló, gyakorlat- és edzés-választó, PR-jelző, összegző, előzmények
    nutrition/   Táplálkozás: ételek, étel-részletek, saját étel, vonalkód, víz
    plans/       Tervek és a tervszerkesztő
    coach/       Edző oldal: edzői panel, sportolói nézet, chat, étrend
    profile/     Profil és beállítások
  css/           a stíluslap 13 része (sorrendjük a kaszkád része: index.html <link>)
server/          Express backend (belépési pont: server.js)
  server.js      az app összeállítása: köztes rétegek, a route-modulok bekötése
                 (register(app, deps)), a public/ kiszolgálása
  routes/        a végpontok tartományonként: auth (belépés, fiók, profil, export),
                 training (edzés, tervek, készenlét, check-in, test), nutrition, coach
  http/          kérés-szintű kapuk: munkamenet és a kérés napja (session), az
                 edző–sportoló hozzáférés ellenőrzése (access)
  services/      több route-fájl közös szolgáltatása (a mai napló sablonja, készenlét)
  validation/    a beküldött edzés- és terv-törzs ellenőrzése
  db/            SQLite adatréteg (belépési pont: db/index.js — séma, migrációk,
                 kapcsolat, és tartományonként: fiókok, test, edzés, táplálkozás, edzői)
  db.js          átmeneti újraexport a db/index.js-re
  data.js        seed / referencia-adat (edzés-célok és egyéb vegyes seed)
  data/          a nagy referencia-katalógusok forrásai
    catalog.js   a gyakorlat- és étel-katalógus összeállítása a seed előtt
    exercises.hu.js    kézzel kurált gyakorlatok
    exercises.exdb.js  a külső datasetből GENERÁLT gyakorlatok (npm run exdb:build — kézzel ne szerkeszd)
    exdb.map.js, exdb.names.hu.js  a generálás leképezése és angol → magyar névszótára
    foods.hu.js  az étel-katalógus
    bodyweight-load.js, strength-standards.js  testsúlyos terhelés és erőszint-táblák
  *.js           tiszta modulok (adatbázis nélkül): a Recovery Engine (recovery,
                 training-load, exercise-advice, one-rm, numbers, records), az edzői
                 összegző (coaching), értesítések, ajánlások, katalógus-keresés,
                 diagramok, ciklusos terv, dátumok, izom-taxonómia, naplózási mód;
                 jelszó/token/süti (auth), hibakezelő védőháló (errors), biztonsági
                 fejlécek (headers), kérés-korlát (ratelimit); Open Food Facts proxy
  podium.db      az adatbázisfájl (nem verziókövetett, a szerver hozza létre)
tests/           npm test (node --test) — a forrás szerkezetét követi
  server/        motor- és végponti tesztek; test-harness.js: izolált szerver saját
                 ideiglenes adatbázissal
  public/js/     a frontend tesztjei funkció-mappánként (fake-dom.js: közös DOM-utánzat)
  import-names.test.js, unused-exports.test.js  őrök (scripts/check-imports.js, check-exports.js)
scripts/
  build-exdb.js  a server/data/exercises.exdb.js generálása (npm run exdb:build)
  fetch-exdb-media.js  a hivatkozott gyakorlat-képek letöltése a public/exercises/ alá (npm run exdb:media)
  check-imports.js  minden statikus import neve létezik-e a célmodulban
  check-exports.js  a saját modulján kívül sehol nem használt exportok
```

Az adat kétféle: a `collections` táblában a **csak olvasható** referencia-adat,
amit a szerver minden induláskor a `data.js`-ből szinkronizál (tehát a `data.js`
az egyetlen szerkesztési hely) — ez minden fióknak közös —, illetve a
**felhasználói adat** saját táblákban (`weight_log`, `nutrition_log`, `water_log`,
`workouts`, `plans`, `workout_draft`, `checkins`, `exercise_maxes`, `custom_foods`,
`body_measurements`). Ezeket a seed nem írja felül, és minden soruk egy fiókhoz
tartozik (`user_id`). A fiókok KÖZTI adat — az edző–sportoló kapcsolatok
(`coach_links`), az üzenetek (`messages`), a terv-ajánlatok (`plan_assignments`),
a gyakorlatokhoz fűzött megjegyzések (`comments`) és az edző által kitűzött
táplálkozási cél (`nutrition_goals`, a sportoló saját céljával egy táblában) —
külön táblákban áll; ezekhez mindkét érintett fél hozzáfér, más senki.

Egy kivétel van: a `barcode_cache` (vonalkód → Open Food Facts termék) tudatosan
**nem** felhasználói adat és nincs rajta `user_id` — ugyanaz a vonalkód
mindenkinek ugyanazt a terméket jelenti. A `/api/foods` viszont innentől
fiókfüggő: elöl a hívó saját ételei, utánuk a közös katalógus.

## Fiókok

Minden `/api/*` végpont bejelentkezést követel (az `/api/auth/*` kivételével),
és **minden lekérdezés a bejelentkezett fiókra szűr** — a felhasználók nem
látják és nem írhatják egymás adatát, id-re hivatkozva sem.

- **Jelszó:** scrypt, fiókonként külön sóval (`server/auth.js`). A paraméterek
  bele vannak írva a hashbe, így később emelhetők a régi jelszavak
  érvénytelenítése nélkül.
- **Munkamenet:** `HttpOnly`, `SameSite=Lax` süti, 30 napos élettartammal. Az
  adatbázisba **csak a token SHA-256 lenyomata** kerül, maga a token nem.
  HTTPS-en (vagy `x-forwarded-proto: https` mögött) a süti `Secure` jelzőt is kap.
- **Belépési kísérlet-korlát:** 15 percen belül 10 sikertelen próbálkozás után a
  felhasználónév átmenetileg zárolódik — de csak ARRÓL a forrásról. Így egy
  idegen nem zárhatja ki a tulajdonost; a jelszócsere és a fióktörlés pedig
  saját, fiókra szóló számlálót kap. Érvénytelen formátumú névnél nincs
  könyvelés, nem létező névnél ál-scrypt fut (a válaszidő nem árulja el,
  foglalt-e a név).
- **Méretkorlátok:** a JSON-törzs legfeljebb 256 KB; edzésben, tervben és
  piszkozatban legfeljebb 50 gyakorlat, gyakorlatonként 50 szett (túllépésnél
  400, nem csendes levágás).
- **Jelszóváltoztatás** (`PUT /api/auth/password`): a JELENLEGI jelszót is kéri —
  a munkamenet-süti önmagában nem elég hozzá. Sikeres csere után a fiók összes
  korábbi munkamenete megszűnik (más eszközök, esetleg egy megszerzett token), a
  változtató böngészője viszont friss sütit kap, tehát bent marad.
- **Fióktörlés** (`POST /api/auth/delete-account`): szintén jelszóval erősítendő,
  és végleges. A naplók, tervek, check-inek, rekordok, edző-kapcsolatok és
  üzenetek is törlődnek — az üzenetek a MÁSIK félnél is. A törlés szándékosan nem
  bízza magát az idegenkulcs-CASCADE-re: a fiókok előtti adatbázisokban a
  `user_id` oszlopokon nincs megszorítás, ott gazdátlan sorok maradnának.
  A felhasználónév a törlés után újra kiadható, és az új fiók üresen indul.

Ami **nincs**: az elfelejtett jelszó önkiszolgáló visszaállítása. E-mail-cím
nélkül nincs mihez küldeni a visszaállító linket — ez terméki döntés, nem
elmaradt munka.

### Ha korábbi, fiók nélküli adatbázisod van

Nem vész el semmi. A szerver első indulásakor a meglévő sorok egy **archív
fiókhoz** kerülnek, amivel belépni nem lehet (üres jelszó-hash), és az **első
regisztráció megörökli az egészet** — utána ugyanazt az előzményt látod, mint
korábban. A második regisztráló már nem kap belőle semmit. A `workout_draft` és
a `checkins` táblát ilyenkor a szerver újraépíti, mert az elsődleges kulcsuk is
megváltozott; a művelet idempotens, újraindításkor nem fut le mégegyszer.

## Kódtérkép — graphify (opcionális fejlesztői eszköz)

A repo tartalmazza a [graphify](https://github.com/Graphify-Labs/graphify) skillt
(`.claude/skills/graphify/`, Apache-2.0), amivel az AI kódasszisztens tudásgráfot
épít a projektről: ki hívja kit, mik a központi függvények, mi függ mitől.

Maga a skill csak leírás — a munkát a `graphifyy` CLI végzi, azt gépenként
egyszer telepíteni kell. Bemásolandó parancs:

```bash
pip install graphifyy && npm run graph
```

Windows PowerShell 5.1-en a `&&` helyett `;` kell:
`pip install graphifyy; npm run graph`

Ezután a gráf frissítése már csak ennyi:

```bash
npm run graph
```

A `graphifyy` (két y-nal) a hivatalos csomagnév; a kód-elemzés tree-sitterrel,
helyben fut, semmit nem küld ki a gépről. Az eredmény a `graphify-out/`
könyvtárba kerül (`graph.html`, `graph.json`, `GRAPH_REPORT.md`) — ez
generált, ezért nincs verziókövetve. Kódváltozás után futtasd újra.

A projekt gráfja jelenleg nagyjából 960 csomópont / 2500 él; a legtöbb kapcsolattal bíró
függvények: `showToast()`, `init()`, `cloneTemplate()`. A `.graphifyignore`
tartja ki a gráfból magát a vendorolt skillt (különben a saját dokumentációja
61 csomóponttal hígítaná a képet).

## Amit tudni érdemes

- **Automatikus mentés.** Az edzésnapló minden változtatása fél másodperc múlva
  piszkozatként a szerverre mentődik, így újratöltés után is megmarad. Az
  edzésnév alatti sor mutatja az állapotot (_Mentés… / Mentve · 18:42 / nem
  sikerült_); hiba esetén 3, 8 és 20 másodperc múlva automatikusan újrapróbálja,
  és csak utána adja fel — a felhasználó soha nem hiszi tévesen mentettnek a
  naplót.
- **Táplálkozás — mai napló.** A bevitt tételek listája a napi összesítő alatt
  látszik, bármelyik egy koppintással törölhető. Csak az aznapi bejegyzés
  módosítható: a korábbi napok összesítői már beépültek a készenlét-számításba.
- **Saját étel + vonalkód-olvasó.** A beépített katalógus általános referencia-
  értékeket ad, egy konkrét bolti termék ettől 100 kcal-t is eltérhet — ezért
  fel lehet vinni sajátot. A makrókat külön-külön adod meg, a **kalóriát az app
  számolja** (Atwater 4/4/9) és élőben mutatja; ha a csomagoláson más áll (rost,
  poliolok), felülírható, és egy ↻ gomb visszakapcsol az automatikusra. A
  szerver mindkét ágat validálja — a napi bevitelt a kliensből nem lehet hazudni.

  A vonalkód-olvasó három szinten működik, ebben a sorrendben: natív
  `BarcodeDetector` → lustán letöltött ZXing (`/vendor/zxing`, csak szkenneléskor,
  a `node_modules`-ból kiszolgálva) → **kézi kódbeírás**, ami mindig elérhető. Ez
  utóbbi nem vészmegoldás: a `getUserMedia` csak https-en vagy localhoston él, a
  gép LAN-IP-jéről nyitva a böngésző a kamerát oda sem adja (a felület ezt meg is
  mondja). A beolvasott kódot a **szerver** oldja fel — saját étel → gyorsítótár →
  Open Food Facts —, és a találat előre kitölti az űrlapot. Egyszer felvitt
  termék újraolvasásakor rögtön az adagválasztó jön.

  A már lenaplózott tételeket a saját étel törlése **nem** írja át: a
  `nutrition_log` a nevet és a makrókat másolatban tárolja.

- **Megerősítés adatvesztés előtt.** Ha egy terv betöltése megkezdett edzést
  írna felül, vagy egy teljesített szetteket tartalmazó gyakorlatot vennél ki,
  az app rákérdez (saját modállal, nem natív `confirm`-mal).
- **Az „Edzés befejezése" lezárja az edzést**: a napló bekerül a Korábbi
  edzésekhez, a piszkozat törlődik, az Edzés oldal pedig üresen áll készen a
  következőre. Ugyanaznap így nyugodtan kezdhető második edzés is.
- **Mentett edzés javítása és törlése.** A Korábbi edzések minden sorának van
  _Javítás_ és _törlés_ gombja. A javítás a szerkesztőbe nyitja vissza az
  edzést (`workout_draft.workout_id`), és a mentés a **meglévő sort frissíti a
  saját napján** — `PUT /api/workouts/:id`, dátum nélkül: a javítás nem
  helyezi át az edzést a mai napra, különben elcsúszna a sorozat, a heti
  volumen és a készenlét 28 napos ablaka. A visszanyitás ténye a piszkozattal
  utazik, tehát újratöltés után is megmarad; a sáv a szerkesztő tetején végig
  kiírja, melyik napot javítod.
  **Mindkét művelet újraszámolja az egyéni csúcsokat** (`recomputeExerciseMaxes`,
  `server/db/training.js`), és ez nem elhagyható: az `updateExerciseMax` csak felfelé
  lép, tehát a megszűnt teljesítmény rekordja bent ragadna, és elzárná a
  jövőbeli valódi PR-t. A csúcs mellett a mentett edzésekben tárolt `pr`
  jelzők is újraépülnek — a PR-lista azokból dolgozik, nem a táblából —, így a
  törölt rekord helyére a következő legjobb edzés lép be. A művelet
  tranzakcióban fut: a napló és a rekordok csak együtt igazak.
- **Ciklusos tervek (1–14 nap).** Egy terv alapból egy hét, de a terv-építő
  sávjának végén a „+” napot ad hozzá, a nap sarkában az „✕” törli (a többi
  nap feljebb csúszik) — így 1 és 14 nap közötti ciklus is lehet, amely a
  végére érve elölről kezdődik. A napok neve a hét napjait követi, a 8.
  naptól „(2.)” jelöléssel. A ciklus az aktiválás hetének hétfőjétől számít
  (`plans.active_since`, `cycleDay` a `server/plan-week.js`-ben és tükörként
  a `public/js/shared/plan-week.js`-ben) — a 7 napos terv mai napja így
  mindig a mai hétnap. Minden nap saját edzés (opcionális névvel, pl. „Láb
  nap”) vagy pihenőnap. Egy edzésnapba a „Meglévő edzés betöltése” a terv
  másik napjának vagy egy naplózott edzésnek a másolatát tölti. A régi tervek
  „ugyanaz, mint” napjait a szerver továbbra is elfogadja; a terv-építőben
  megnyitva ezek másolattá válnak. Egyszerre egy terv aktív; annak a
  mai napja automatikusan betöltődik az Edzés oldalra — de egy már megkezdett
  edzést soha nem ír felül. A terv-kártya sávjából bármelyik nap edzése
  elindítható.
- **Szett-értékek.** Az ismétlés, a súly (kg) és az RPE szám; a mértékegység a
  táblázat fejlécében van. A régebbi, mértékegységgel együtt tárolt értékeket
  (`"12 rep"`, `"60% TM"`) a szerver induláskor egyszer átalakítja számokká.
- **Szett-típusok.** Minden szett _bemelegítő_, _munkasorozat_ vagy _drop set_ —
  az első sor alapból bemelegítő. A típus nem csak színezés: a Recovery Engine
  izomkárosodás-becslése a bemelegítőt nullának, a drop setet fél
  munkasorozatnak veszi (a tonnatömeg viszont mindegyikből számít). A típus
  nélküli, régebbi bejegyzések teljes munkasorozatnak számítanak — akkor még
  minden sor az volt.
- **Egyéni csúcsok (PR).** A rekordot a gyakorlat **legjobb teljesített**
  szettje hozza, Epley-becsléssel — nem az első teljesített, ami a
  szett-típusok óta jellemzően a bemelegítés. A szabály egy helyen él
  (`bestCompletedSet`, `server/records.js`), és ugyanaz jelöli meg a PR-t mentéskor,
  mint ami a Korábbi rekordok listáját kiírja. A csúcsok fiókonként külön
  táblasorban állnak, tehát mindenki a saját korábbi teljesítményéhez mérődik.
- **Migrációk.** A séma bővítései a `db/migrations.js` `ensureColumn` hívásaival futnak le a
  meglévő adatbázisfájlokon is, tehát nem kell törölni a `podium.db`-t. Aki a
  PR-követés bevezetése előtt naplózott, annak a csúcsait a szerver egyszer
  visszatölti a meglévő edzésekből — enélkül a következő edzés minden
  gyakorlata hamis rekordot ütne.

## Recovery Engine — a készenléti állapot

A Regeneráció oldal (`#recovery`) a napi check-inből és az edzésnaplóból számol
egy 0–100-as készenléti pontszámot, és ebből konkrét edzésdöntéseket vezet le.
A számítás teljes egészében a `server/recovery.js`-ben van, amely **nem ismeri az
adatbázist** — mindent paraméterként kap, ezért unit-tesztelhető (`npm test`).

### A check-in két kitöltési útja

A napi check-int két felület írja, **ugyanabba a sorba**:

- **`#checkin` — a lépésenkénti varázsló, az elsődleges út.** Egy kérdés / egy
  képernyő: alvás, alvásminőség, energia, stressz, közérzet, **testsúly**, majd két kapu
  (van-e izomláz, ill. fájdalom) és a hozzájuk tartozó testtérkép. Szándékosan
  **nem** kérdez folyadékot.
- **A Regeneráció oldal „Részletes szerkesztés" blokkja — a teljes űrlap.** Itt
  minden mező elérhető egy képernyőn, a varázslóból kihagyottakkal együtt.

**A két út közti szerződés — ez a legfontosabb tudnivaló a check-in körül.**
A `PUT /api/checkin` **teljes sort cserél**, nem merge-öl (`saveCheckin`,
`server/db/body.js`): a törzsből hiányzó mezőt a szerver `null`-ként írja be. A
varázsló ezért megnyitáskor betölti a mai check-int, a nem kérdezett mezőket
(`hydration`, `pain.general`) eltárolja, és mentéskor **változatlanul
visszaküldi** — enélkül némán felülírná, amit a részletes űrlapon adtál meg.
A `weightKg` kivétel a szabály alól: azt mindkét felület küldi, de nem a
check-in sorba megy, hanem a `weight_log`-ba — **naponta egy bejegyzésbe**
(`addWeightEntry`: ha az adott napra már van sor, azt írja felül). Ezért írhatja
ugyanazt a napot a varázsló és a részletes űrlap is akárhányszor, duplikátum
nélkül. Üres/hiányzó `weightKg` = „ma nem mértem": ilyenkor a napló érintetlen
marad.

### A testsúly útja

A napi testsúly a **check-in része** (korábban a dashboardon volt külön rögzítő
űrlap és trend-diagram). A varázsló testsúly-lépése kihagyható — a mezőt
szándékosan nem tölti ki előre a legutóbbi méréssel, mert egy előre beírt szám a
„Tovább"-bal olyan méréssé válna, ami meg sem történt. (A szabály a
testsúly-lépésben él, `public/js/checkin/steps-input.js` — nem a
testtérkép-lépésben, ahol keresni szokás.) Ami ma már be van írva,
azt viszont visszaadja: azt szerkeszted tovább. A trend a **Regeneráció oldal**
„Testsúly alakulása" kártyáján látszik (a `GET /api/weight-log` utolsó 12
bejegyzése, a tényleges értékekhez igazított skálával); az áttekintőn csak a
„Testsúly Δ" stat maradt. Amíg nincs egyetlen saját bejegyzés sem, a kártya a
seed-görbét mutatja, és ki is írja, hogy az demo-adat.

**A képlet** súlyozott átlag, de csak a _jelen lévő_ komponensekre:

| Komponens           | Súly | Miből                                                               |
| ------------------- | ---- | ------------------------------------------------------------------- |
| Alvás               | 0.25 | időtartam (trapéz-görbe) + minőség, 3 napos alvásadósság-levonással |
| Izom-regeneráció    | 0.15 | a tizenkét izomcsoport „soft-min" átlaga                            |
| Energiaszint        | 0.15 | check-in, 1–5                                                       |
| Stressz-regeneráció | 0.10 | check-in, 1–5 (fordítva)                                            |
| Közérzet            | 0.10 | check-in, 1–5                                                       |
| Edzésterhelés       | 0.15 | exponenciálisan csillapított tonnatömeg (τ = 3 nap), kardióval      |
| Táplálkozás         | 0.05 | a **tegnapi** kalória/fehérje a saját/edzői célhoz + hidratáció     |

Ami nincs kitöltve, az nem nullaként számít bele: a súlya arányosan újraoszlik a
többi komponens között. Ezért **hiányzó adattól a pontszám nem torzul**, csak a
megbízhatósága csökken — amit a felület külön kiír.

**HRV/pulzus szándékosan nincs a képletben.** Az eredeti terv 0.15-öt szánt rá,
de az alkalmazásnak nincs pulzusadat-forrása (nincs okosóra-integráció), kitalált
értéket pedig nem teszünk a képletbe. A súlya ugyanazzal a mechanizmussal oszlik
szét, mint bármelyik ki nem töltött mezőé.

**Amit még számol:**

- **Izomcsoportonkénti regeneráció** tizenkét csoportra. A károsodás mérőszáma nem
  a tonnatömeg, hanem a bukáshoz közeli szettek száma — a tonnatömeg lokálisan
  félrevezet (egy nehéz 5×5 guggolás kevesebb tonnát ad, mint egy könnyű,
  sok ismétléses lábtolás, miközben sokkal jobban lever). A szett-egység a
  szett TÍPUSÁVAL is súlyozódik: bemelegítő 0, munkasorozat 1, drop set 0.5.
  A csillapítás csoportonként eltér: kis izmok τ = 1.5 nap, nagy tolók/húzók
  2.2, a hamstring/farizom/törzs 3.0 nap.
- **Kardió terhelés** szesszió-RPE módszerrel (Foster): perc × a fokozat CR-10
  értéke (Nagyon könnyű 1 · Könnyű 2 · Közepes 3 · Magas 5 · Maximális 8), majd
  1 AU = 0,02 t átváltással a tonnatömeg skálájára, testsúllyal arányosan. A
  horgony: egy kemény súlyzós nap ≈ 60 perc × 7 = 420 AU ≈ 9 t (online
  forrásokkal ellenőrizve, ld. a recovery.js kommentjét) — így 90 perc „Magas”
  futás annyit terhel, mint egy kemény súlyzós nap. A Magas és Maximális fokozat a
  terhelés felével a CNS-t is terheli; a mozgás izmait
  (katalógus) a futás a másnapra is áthúzódóan, a kerékpár, evezés és séta
  főleg aznap terheli (`CARDIO_MUSCLE_UNITS`, becslés). A heti volumen-diagram és a
  profil a kardió sort nem számolja munkasorozatnak.
- **CNS-becslés**: az axiális összetett emelések, a magas RPE-s szettek és a
  PR-próbálkozások költsége, lassabb csillapítással (τ = 3.5 nap), az alvással
  szorozva.
- **Gyakorlat-specifikus ajánlás**: izom-readiness + CNS + frissesség alapján
  konkrét súly- és volumen-javaslat (a fő emelésekhez egyetlen naplózott alkalom
  is elég, a többihez három kell).
- **Sapkák**: 7/10-től a fájdalom letiltja az érintett izmot bármennyire terhelő
  gyakorlatokat, és a teljes pontszámot is korlátozza (45); alatta az izom
  készenlétét csökkenti (6-os: legfeljebb 40). Mai check-in nélkül a legutóbbi,
  legfeljebb 3 napos fájdalom marad érvényben. 6 óránál kevesebb alvás 70-re (5
  óra), 55-re (4 óra), illetve 40-re (3 óra vagy kevesebb) korlátoz; a nagyon rossz
  közérzet 40-re. Az alacsony energia (3 alatt) és a magas stressz (3 fölött)
  lépései összeadódnak: 75, 55, 45, 40 a korlát — ezt egy súlyozott átlag
  elmosná. Mai check-in nélkül a pontszám legfeljebb 65, és minden
  megválaszolt gyors kérdés lazít rajta. Sapkás napon a gyakorlat-ajánlás sem lehet jobb a
  napnál.
- **Hiányos vagy hibás adat**: pontszám csak legalább 0.30 összsúlyú jelen lévő
  komponensből van (a fájdalom tiltása enélkül is él); hiányos mai check-innel a
  megbízhatóság nem lehet „magas". Napló nélkül az izom-komponens csak lefelé
  húzhat. A szokásos csúcssúly háromszorosánál nagyobb súly elgépelésnek számít,
  a motor a szokásossal számol. A kalóriacél 30%-a alatti tegnapi napló
  félbehagyottnak számít, és kimarad; a mai étkezés sosem számít bele. Az elmúlt hét fel nem ismert gyakorlatait a
  riport kiírja. A testsúlyos gyakorlatok változatait a motor név alapján is
  felismeri (`engineBaseLoad`), a rekordok továbbra is a pontos táblából élnek.
- **Megszokott terhelés**: a saját szint az általános referencia másfélszereséig
  teljesen számít, fölötte tompítva (`adaptedRef`) — a tartós túlterhelés így
  nem válik „normálissá".
- **Egy súlyszabály**: a gyakorlat-kártya és a mai edzés javaslata ugyanabból a
  függvényből (`weightReduction`) veszi, mennyivel legyen könnyebb a súly.
- **Kihagyás**: ha a gyakorlat fő izma több mint 3 hete nem dolgozott, 10%-kal, 8
  héttől 20%-kal könnyebb súlyt javasol — a kipihent izom nem edzett izom.
- **„Mi húz vissza"**: a riport `limiting` mezője a leggyengébb jelen lévő
  komponens; a Regeneráció oldal 85 alatt kiírja a végszöveg alatt (sapkás
  napon nem — ott a sapka indoklása mondja meg az okot).

**Visszamérés.** Az `npm run recovery:backtest [-- fájl.db]` a naplót napról napra
visszajátssza (`server/recovery-backtest.js`): az akkor ismert adatokból számolt
készenlétet az aznapi, RPE-vel korrigált teljesítményhez méri, és kiírja, melyik
jóslat mennyire jár együtt vele. Csak olvassa az adatbázist. Legalább 60 mérés és
30 edzésnap kell hozzá, RPE-vel naplózott szettekkel; addig „kevés adat". A
bemutató-adatbázis generált, abból a motorra nem lehet következtetni.

**Adatigény.** Ami nem számolható, az nem jelenik meg kitalált számként. A
személyre szabott (saját előzményhez mért) referenciához 14 nap edzés-előzmény és
7 check-in kell; addig testsúlyra skálázott általános referenciával fut, és a
felület `Tájékoztató` / `Közepes` / `Megbízható` jelzéssel kiírja, mire épül a szám.

## Edző–sportoló kapcsolat

Az Edző oldal (`#coach`) **valódi fiókok kapcsolatából** él, nem demo-adatból.
Mindkét nézete mindig elérhető, mert ugyanaz a fiók lehet valakinek az edzője és
valaki másnak a sportolója:

- **Edződ** — a sportolói panel, az edzői panel tükörképe (lásd lent), és a
  hozzád érkezett, még el nem fogadott meghívók.
- **Edzetteim** — a sportolóid kártyái és a kiküldött meghívóid.

**A sportolói panel** ugyanarra a vázra épül, mint az edzői: KPI-sor
(készenlét, heti edzések, sorozat), fő oszlop fülekkel és
oldalsáv. A számok **ugyanabból a kártyából** jönnek, amit az edző lát: a
`GET /api/coach` `me` mezőjét ugyanaz az `athleteCard` számolja, mint a
`GET /api/athletes` kártyáit, így a két oldal sosem mond mást.

- **Állapot-sáv** — amit az edző jelzésként lát rólad, vagy „Minden rendben”.
- **Áttekintés** — „Vár rád” (felajánlott terv, olvasatlan üzenet, a mai
  étrendből hátralévő étkezés), a legutóbbi visszajelzésed, a
  gyakorlat-megjegyzések az edző válaszaival (válaszolni is lehet), és a
  legutóbbi aktivitás.
- **Étrend** — az edző által kitűzött kalória-, fehérje- és víz-cél (csak
  olvasható), valamint az étkezései „Megettem” gombbal.
- **Terv** — a függő ajánlatok, az aktív (legutóbb elfogadott) edzői terv, és a
  korábbi ajánlatok előzménye.
- **Üzenetek** — a közös szál.
- **Oldalsáv** — a pontszámod és a statjaid úgy, ahogy az edződ látja, és egy
  lista arról, mit lát (és mit nem lát) rólad.

**A kapcsolat beleegyezéssel jön létre.** Az edző a sportoló _felhasználónevével_
küld meghívót; az `pending` állapotban áll, amíg a másik fél el nem fogadja.
**Elfogadás előtt az edző nem lát az adataiból.** A függő meghívó során csak
az azonosításhoz szükséges kettő utazik — a felhasználónév (amit az edző maga
írt be) és a megjelenítendő név —, minden más zárva: napló, készenlét, üzenet,
és a fiók-beállítások közül az edzés-cél is. Ez `invitePayload`-ban él egy
helyen, mindkét irányra, és a `coach.test.js` kulcsra ellenőrzi: egy új mező
hozzávétele bukik a teszten, nem némán szivárog. A sportolónak egyszerre
egy edzője lehet (a felület is egy edzőt mutat); edzőként viszont bárki tarthat
több sportolót. Bontani mindkét fél tud: az edző a részletmodálból, a sportoló a
„Leválás" gombbal — a kapcsolattal az üzenetváltás is törlődik (`ON DELETE
CASCADE`), tehát a levált sportoló előzménye nem marad az edzőnél.

**A sportoló-kártya minden száma számolt érték** (`server/coaching.js`), a
sportoló saját naplójából:

| Mező                                | Miből                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Készenlét                           | a sportolóra lefuttatott Recovery Engine (`overall`)                                                                                       |
| Terv-követés                        | az edző kiosztott tervének ütemezett napjai az elmúlt 4 hétben: 0, ha nem a kijelölt napon edzett, különben a szett- és RPE-egyezés átlaga |
| Terv-követés trendje                | az utolsó 2 hét mínusz az előző 2 hét (pont); a felület nem mutatja, nem riaszt                                                            |
| Terv szerinti edzés                 | az elmúlt 4 hét edzéseiből hány indult tervből (pl. 6/9)                                                                                   |
| Jó napon / Szett / RPE              | a terv-követés bontása (az API-ban van, a felület nem mutatja): kijelölt napon végzett edzések, munkaegység, RPE-egyezés                   |
| Összpontszám                        | maga a készenlét (a terv-követés nem számít bele) → arany/ezüst/bronz szint                                                                |
| Sorozat / utolsó edzés / heti állás | a mentett edzésekből és a tervek hétnapjaiból                                                                                              |
| Állapot-sáv                         | kihagyott edzés, leállás, gyenge készenlét, hiányzó check-in — a két legsúlyosabb ok                                                       |
| Legutóbbi aktivitás                 | edzések, PR-ek, check-inek és testsúly-bejegyzések összefésülve                                                                            |

A terv-követés az edző EREDETI (kiosztott) példányához mér: ha a sportoló
átírja az elfogadott tervet, az nem számít, és a saját terve sem mérce.
A terv-követést és a bontását a szerver kiszámolja (`adherence`, `adherenceDetail`), de a felület
nem mutatja, és sem a pontszámba, sem a riasztásba nem számít bele. Kiosztott terv nélkül
nincs terv-követés: ilyenkor a mező `null`, nem 0% — az azt hazudná, hogy elmaradt valami. Ugyanez a szabály a
riasztásoknál: a HIÁNYZÓ adat (nincs check-in, nincs naplózott edzés) csak akkor
kerül az állapot-sávba, ha már lett volna ideje meglenni — a ma csatlakozott
sportoló nem „lemaradt". A készenlét mellé a részletmodál kiírja a becslés
alapját is (`Tájékoztató` / `Közepes` / `Megbízható`): napló nélküli fiókra a
motor 100%-ot ad, és enélkül az „arany szintnek" látszana. A **cél-címke** (ERŐ, TÖM, FIT,
FGY, ÁLL) a fiók saját beállítása (Beállítások → Edzés-cél); a választható értékek
a `data.js` `goals` listájában élnek egy helyen.

**Üzenetek.** A szál a kapcsolathoz tartozik, és mindkét oldalról ugyanaz — a
szerver a _néző_ szemszögéből jelöli meg a saját üzeneteket. Nincs websocket: a
**látható** beszélgetés 20 másodpercenként (és minden oldalra lépéskor) frissül.

Az olvasottságot a `messages.read_at` tartja nyilván. Ebből lesz a kártya és a
nézetváltó jelvénye, a szálban az „Új üzenet" elválasztó, a küldő oldalán pedig
az „olvasva" jelölés. A nyugtázás **külön végponton** megy
(`POST /api/messages/:linkId/read`), nem a lekérésen: a 20 másodperces halk
frissítés nem jelenti, hogy a felhasználó látta is a szálat, és rejtett szálra a
felület nem küld nyugtázást — az „olvasva" különben azt hazudná a másik félnek,
hogy elolvasták az üzenetét.

**Terv-kiosztás.** Az edző a **saját tervei** közül ajánl fel egyet a sportolónak
(részletmodál → _Terv kiosztása_), akár kísérő sorral. A terv **nem íródik** a
sportoló tervei közé: az ajánlat `pending` állapotban áll, amíg a sportoló el nem
fogadja — és akkor is **másolatként, a meglévő tervei mellé** kerül. Az elv
ugyanaz, mint a kapcsolaté: ami a másik fiókjában megjelenik, ahhoz a másik
beleegyezése kell. Az elfogadott másolat a sportoló saját terve, tehát ő
szerkesztheti és törölheti is (`DELETE /api/plans/:id`). A kiosztott gyakorlat-lista
**pillanatkép**: az edző későbbi szerkesztése nem változtatja meg némán a
sportolónál lévő példányt.

**Végpontok**

| Végpont                                       | Mit csinál                                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/athletes`                           | a sportolóim kártyái + a kiküldött meghívóim                                                                                |
| `POST /api/athletes`                          | meghívó felhasználónévre                                                                                                    |
| `DELETE /api/athletes/:linkId`                | meghívó visszavonása vagy a kapcsolat bontása (edzőként)                                                                    |
| `POST /api/athletes/:linkId/plan`             | terv felajánlása a sportolónak (`{ planId, note }`)                                                                         |
| `PUT /api/athletes/:linkId/nutrition-goal`    | táplálkozási cél kitűzése a sportolónak (a saját célját nem törli)                                                          |
| `GET` / `POST /api/athletes/:linkId/comments` | a sportoló gyakorlataihoz fűzött megjegyzés-szál (edzőként)                                                                 |
| `GET /api/coach`                              | a saját edzőm, a meghívók, a felajánlott tervek; élő kapcsolatban a saját kártyám (`me`) és a terv-előzmény (`planHistory`) |
| `POST /api/coach/invites/:linkId/accept`      | meghívó elfogadása                                                                                                          |
| `DELETE /api/coach/invites/:linkId`           | meghívó elutasítása                                                                                                         |
| `DELETE /api/coach`                           | leválás az edzőről                                                                                                          |
| `POST /api/plan-offers/:id/accept`            | felajánlott terv elfogadása (másolatként bekerül, és ez lesz az aktív)                                                      |
| `DELETE /api/plan-offers/:id`                 | felajánlott terv elutasítása                                                                                                |
| `GET` / `POST /api/messages/:linkId`          | a kapcsolat üzenet-szála                                                                                                    |
| `POST /api/messages/:linkId/read`             | a szál nyugtázása (a másik fél üzenetei olvasottá válnak)                                                                   |
| `GET /api/notifications`                      | az értesítés-panel sorai a hívó valódi eseményeiből                                                                         |

Minden végpont ellenőrzi, hogy a hívó a kapcsolat melyik oldala: a `linkId`
önmagában semmire nem jogosít (`server/coach.test.js`).

## Felület — kinézet és navigáció

| Szélesség  | Navigáció                                              |
| ---------- | ------------------------------------------------------ |
| < 720px    | alsó navsáv, vagy a Beállításokban választva navkarika |
| 720–1179px | fülsáv a fejléc alatt                                  |
| ≥ 1180px   | bal oldalsáv                                           |

Telefonon az Edző az üzenet gombról, a Profil az avatarról nyílik. A piros
(`.ds-cta`) csak a képernyő fő gombjáé; ezt és a töréspontokat a
`tests/public/css/style-rules.test.js` őrzi.

## Felület — akadálymentesség és érintés

A frontend néhány szabályt szándékosan tokenszinten tart be, hogy ne
komponensenként kelljen újratárgyalni:

- **Kontraszt.** A halvány szövegrétegek (`--text-muted`, `--text-faint`) a
  `--c-bg` háttéren 6:1 fölött vannak (WCAG AA: 4,5:1). Az ennél
  halványabb fehér-alfák (`--fg-40` és lejjebb) **csak keretre és díszítésre**
  használhatók, szövegre nem.
- **Beviteli mezők betűmérete.** Minden `input` legalább `--fs-input` (16px):
  ez alatt az iOS Safari fókuszkor ráközelít a lapra, és nem nagyít vissza.
- **Érintési célterület.** A kis ikongombok a `.tap-target` osztályt kapják: egy
  láthatatlan pszeudoelem 44×44px-re tágítja a találati felületet a vizuális
  méret változtatása nélkül. Ahol két gomb közel ül, a `--tap` egyedileg
  szűkíthető, hogy a felületek ne fedjenek át (lásd a gyakorlat-kártya fejlécét).
- **Fókusz.** A `:focus-visible` keret minden interaktív elemen látszik; a
  szövegmezők csak egérrel/érintéssel veszítik el (`:not(:focus-visible)`).
- **Oldalváltás.** A router görgetést és fókuszt is átvisz az új oldal
  címsorára. Ismeretlen hash (skip link, horgony) **nem** okoz oldalváltást.

## Korlátok (demo)

Ezek szándékos egyszerűsítések, nem hibák:

- **Nincs jelszó-visszaállítás** az elfelejtett jelszóra (e-mail-cím nélkül nem
  megoldható). Jelszóváltoztatás és fióktörlés viszont van — lásd a _Fiókok_
  szakaszt.
- **A napot a kliens mondja meg.** Minden kérés viszi a böngésző szerinti mai
  napot (`X-Client-Date`), és a naplózás ehhez igazodik — így egy UTC-s szerver
  sem tolja el a „mai napot". A szerver ellenőrzi a fejlécet: alakilag pontos
  dátum kell, és legfeljebb egy napra térhet el a szerver napjától (ennyi minden
  időzónára elég, visszadátumozásra viszont nem használható). Hiányzó vagy
  gyanús fejléc esetén a szerver saját napja marad.
- **Nincs pulzus/HRV adatforrás.** Nincs okosóra-integráció, ezért a Recovery
  Engine képletéből kimarad a HRV/pulzus: a készenlét a fenti táblázat hét
  komponenséből számol, amelyek mind az app saját adataiból jönnek (lásd
  fentebb).
- **Az üzenetek frissítése lekérdezéssel megy**, nem websockettel: a látható
  beszélgetés 20 másodpercenként és minden oldalra lépéskor frissül. Kis
  felhasználószámnál ez elég; sok egyidejű felhasználónál SSE vagy websocket
  kellene.
- **A kérés-korlátok memóriában élnek**, tehát a szerver újraindításakor
  nullázódnak, és több példány futtatásakor példányonként külön számolnak —
  lásd az _Élesítés_ szakaszt.
- **Az értesítés-panel csak eseményeket mutat**, állapotokat nem. Ami bekerül:
  olvasatlan üzenet, edző-meghívó és a kiküldött meghívó elfogadása,
  terv-kiosztás és -válasz, friss egyéni csúcs. Ami szándékosan nem: a „töltsd ki a check-int" és a „sorozat
  mérföldkő" — azoknak nincs valódi időpontjuk, csak kitalálni lehetne, és a
  panel minden sora relatív időt ír ki. (A check-in emlékeztetője az
  áttekintőn van.)
