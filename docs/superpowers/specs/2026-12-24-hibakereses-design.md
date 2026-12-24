# Podium – teljes hibakeresés, 2. kör

Állapot: jóváhagyva (2026-12-24) · Ág: `Engine-javitás`

## Cél

Ez a verzió bátran kiadható legyen: ne maradjon benne ismert hiba, ami rossz adatot ment, munkát veszít el, vagy megakasztja a felhasználót.

**Nem cél:** új funkció, átrendezés, szépítés; a `TEENDOK.txt` funkció-ötletei.

**Akkor rossz, ha:** kipróbálatlan gyanúkból lesz hosszú lista; egy javítás új hibát hoz; a valódi adatbázis vagy a `demo.db` megváltozik.

## Megközelítések

1. **Kockázat szerint, élő használattal – Viktor ezt választotta.** Teljes felhasználói utak böngészőben, szándékos rontással, utána célzott kódolvasás. Ára: a ritkán használt részekre kevesebb figyelem jut.
2. Teljes kódátolvasás több ügynökkel. Széles, de drága, sok a téves riasztás, és a használat közbeni hibákat könnyen elnézi.
3. Előbb automata böngészős tesztek mindenre. Hosszú távon a legerősebb védelem, de lassan jut el az első valódi hibáig.

Az alábbiakban minden az én javaslatom.

## Kiindulás

- 1102/1102 teszt zöld, a lint tiszta, `npm audit`: 0 találat (2026-12-24, a mentetlen módosításokkal együtt).
- A `HIBALISTA.md` (2026-11) mind a 40 tétele késznek jelölve. Azóta új kinézet és átalakított regeneráció készült.
- 25 felületi fájl neve egyetlen tesztben sem szerepel.
- Mentetlen: 21 módosított és 2 új tesztfájl, valamint az `OTDK/` mappa.

## Menet

### 0. Fix kiindulópont

- A mentetlen kód átnézése: tranzakciók, programléptetés több lapon, tervváltás, dupla koppintás a check-inben.
- A `package-lock.json` változása külön kérdés: a kódtól független csomagfrissítésnek látszik.
- Commit csak Viktor jóváhagyásával. Az `OTDK/` kimarad belőle.

### 1. Élő bejárás

A `demo.db` **másolatán**, külön porton (`PODIUM_DB`, `PORT`). Az Open Food Facts helyett helyi álválasz (`PODIUM_OFF_URL`), hogy a vizsgálat ne küldjön ki kérést. Telefonos (kb. 375px), tablet- és asztali szélességben, a konzol- és hálózati hibák figyelésével.

| Sor | Út | Miért itt |
|---|---|---|
| 1 | Check-in → készenlét → javaslat → edzés → befejezés → összegző → regeneráció | az app magja, a legtöbb friss változás |
| 2 | Heti terv és blokkos program: építés, aktiválás, léptetés, ugratás, visszalépés, ciklus vége, tervváltás | sok állapot, kevés felületi teszt |
| 3 | Edző–kliens: meghívó, terv küldése és elfogadása, üzenet, étkezés, kapcsolat bontása | két fiók, jogosultság |
| 4 | Étkezés: keresés, vonalkód, saját étel, víz, célok | számítás és mértékegység |
| 5 | Belépés, regisztráció, első indítás, profil, beállítások, export | új felhasználó első élménye |

**Rontások minden úton, ahol értelmes:** dupla koppintás, két lap, megszakadó vagy lassú hálózat, újratöltés félúton, vissza gomb, éjfél, lejárt munkamenet, üres fiók, szélső és hibás értékek (tizedesvessző, 0, túl nagy, nagyon hosszú név).

**Elsőként ellenőrizendő:** a `teendők.txt` 1. pontja szerint a már befejezett heti terv napja újra betöltődhet, és kétszer menthető.

### 2. Célzott kódolvasás

Csak ott, ahol a teszt hiányzik és a hiba drága: programozó, terv-építő, edzői nézet, gyakorlat-választó, edzés befejezése, profil, router. Emellett a regeneráció novemberi hibalista óta írt szabályai, valamint minden végpontnál a tulajdonos-ellenőrzés.

### 3. Záró kör

Az 1. szakasz teljes ismétlése friss adatbázis-másolaton, a teljes tesztcsomag és a lint.

## Szabályok

- **Lista:** `HIBALISTA-2.md`, tételenként súlyosság, lépések, várt és kapott eredmény, ok, javítás. Csak reprodukált hiba kerül rá; a gyanúk külön, rövid listán várnak.
- **Súlyosság:** SÚLYOS – rossz adat, adatvesztés, idegen adat. KÖZEPES – zavaró, de megkerülhető. KICSI – szépséghiba.
- **Javítás:** súlyosság szerint, egyszerre egyet. Előbb egy teszt, ami elbukik a hibán, utána a javítás, végül a teljes tesztcsomag. Ugyanannak a hibának a többi előfordulását is megkeresem.
- **Döntés:** az egyértelmű hibát kérdés nélkül javítom. Ha a javítás megváltoztatja az app szándékolt működését, Viktor dönt.
- **Adatvédelem:** a `podium.db`-hez és a `demo.db`-hez a vizsgálat nem nyúl.

## Kész, ha

- nincs nyitott SÚLYOS vagy KÖZEPES tétel, a KICSI-k javítva vagy tudatosan elhalasztva;
- a záró kör nem talál új SÚLYOS vagy KÖZEPES hibát – ha talál, javítás után a záró kör újraindul;
- minden javított hibát teszt őriz, vagy a listán ott áll, miért nem lehet;
- a teljes tesztcsomag zöld, a lint tiszta.

Ez erős bizonyíték, de nem garancia a teljes hibamentességre.
