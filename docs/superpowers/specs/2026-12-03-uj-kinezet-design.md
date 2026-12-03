# Podium – új kinézet (reszponzív redesign)

Állapot: jóváhagyva (2026-12-03) · Ág: `uj-kinezet`

## Cél

Az app felvegye a Claude Design-ban készült új kinézetet, úgy, hogy közben egyetlen mostani funkció se vesszen el.

**Referencia:** `C:\Users\user\Downloads\Podium design szilárditás\design_handoff_podium_responsive\` – a `README.md` adja a méreteket és színeket, a `Podium app.html` az élő mintát. Ami itt nincs leírva, abban a README a mérvadó; ahol a kettő eltér, ez a dokumentum.

**Nem cél:** szerver- vagy adatbázis-módosítás, új funkció (a navigáció-választón kívül), a minta-adatok átvétele, a háttér-shader cseréje (a `podium-waves.js` a mostani `bg-waves.js` változata).

**Akkor rossz, ha:** eltűnik egy ma elérhető művelet; kétféle stílus marad az appban; a régi CSS ott marad az új alatt.

## Megközelítések

1. **Közös alap, aztán oldalanként – Viktor ezt választotta.** Előbb a közös elemek, utána a lapok sorban. A régi CSS helyére kerül az új. Ára: munka közben az ágon vegyes a kinézet.
2. Oldalanként teljesen készre. Hamarabb van kész oldal, de a közös elemek miatt többször vissza kell nyúlni.
3. Felülíró réteg a régi CSS-re. Elvetve: kb. 13 000 sor régi CSS maradna alatta.

## Viktor döntései

- Telefonon alapból alsó navsáv van; egy beállítás a navkarikára cseréli, és vissza.
- Tableten a navsáv mindig felül van.
- A tervből hiányzó mostani funkciók **mind maradnak**, új stílusban: a terv részei elöl, a többi alattuk vagy „⋯” menüben.
- A navkarika felfelé iránya **nem változik**: edzői kapcsolatnál Edző, egyébként Regeneráció.
- Külön ágon készül, a `main` csak a végén változik.

Az alábbiakban minden más az én javaslatom.

## Navigáció

| Szélesség  | Navigáció                                                                |
| ---------- | ------------------------------------------------------------------------ |
| < 720px    | alsó navsáv (Áttekintés, Edzés, Étel, Regen., Tervek) **vagy** navkarika |
| 720–1179px | fejléc alatti fülsáv, mind a 7 oldallal                                  |
| ≥ 1180px   | bal oldalsáv, 240px                                                      |

- **Beállítás:** „Navigáció telefonon”: Navsáv / Navkarika. Azonnal vált, a `prefs`-be mentődik (fiókonként, az adott eszközön), alapértéke a navsáv. Tableten és asztalon nincs hatása.
- **Fejléc telefonon, mindkét módban:** avatar → Profil, üzenet gomb → Edző, harang → értesítések. Az üzenet gomb mindig látszik, edző nélkül is, mert a navsávos módban ez az Edző oldal útja. Jelvénye az Edző oldal két nézetváltó-jelvényének összege; 0-nál rejtve.
- **A fogaskerék kikerül a fejlécből** minden méretben. A Beállítások a Profilból nyílik.
- **Navkarika:** húzás, koppintás és billentyűzet a mostani módon működik. Piros jelölései fehérre váltanak.
- **Elrejtés:** a navsáv ugyanott tűnik el, ahol ma a karika (check-in, terv-építő, gyakorlat-választó, szövegmező fókusza, onboarding). A tartalom alsó helye a látható navigációhoz igazodik.
- A mostani 1024/1025px-es váltás 1180px-re kerül, a CSS-ben és a `shell.js`-ben is. Az 1–7 gyorsbillentyűk maradnak.

## Közös stílus

- **Piros (`#c8102e`) csak a képernyő fő gombján:** Áttekintés „Edzés indítása”, Edzés „Edzés befejezése”, Táplálkozás „+ Étel hozzáadása”, Tervek „+ Új terv”, Edző üzenetküldés. A Regeneráción és a Profilon nincs piros gomb. Folyamat-oldalon, ablakban és a belépőn a befejező gomb piros.
- Törlés és hiba a külön riasztásszínt (`#e0435a`) használja, nem a bordót.
- Oldalanként egy kiemelt kártyatípus, a többi lapos. Kártya 26px, belső csempe 16px, gomb pirula.
- Az értékek a `01-alap.css` változóiba és a `ds-*` elemekbe kerülnek, nem oldalanként beégetve.
- A látható gomb lehet a terv szerinti kisebb méretű, de a koppintható terület a mostani `.tap-target` szabályt követi.

## Oldalak

Elöl a terv részei a terv sorrendjében; utánuk, ami a tervből hiányzik:

| Oldal           | Megtartott részek és a helyük                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Áttekintés**  | „Másik edzés” másodlagos gomb a Mai edzés kártyán. Alatta lapos kártyákon: alvás, fáradtság, izomláz, sorozat, testsúly; utolsó 14 nap.                                                                                                 |
| **Edzés**       | Szett törlése a szettszám meglévő lenyílójában. Gyakorlat törlése a kártya „⋯” menüjében. A szuperszett-kapcsoló, a sorrendválasztó, a kardió-sor, a program-jelzés és a + jelölés a kártyán marad. Rekordlista a Korábbi edzések után. |
| **Táplálkozás** | Napi cél módosítása és az edző étrendje a víz után. A teljes ételkatalógus a Legutóbbiak alatt.                                                                                                                                         |
| **Regeneráció** | A pontszám összetevői után: részletes szerkesztés, testsúlygrafikon, testösszetétel, idegrendszer, mai ajánlások.                                                                                                                       |
| **Tervek**      | Aktiválás a kártyán. Szerkesztés, törlés és a program léptetése a kártya „⋯” menüjében.                                                                                                                                                 |
| **Edző**        | Mindkét nézet (Edződ, Edzetteim) minden füle és űrlapja marad, az új kártyákban.                                                                                                                                                        |
| **Profil**      | Erőfelmérés a Rekordok után; alul Edző, Beállítások és Kijelentkezés.                                                                                                                                                                   |

A „2 nap” sorozat-pirula csak az Áttekintésen látszik a fejlécben.

**Terv nélküli képernyők**, ugyanezzel a stílussal, mostani elrendezéssel: belépő, check-in, edzés-összegző, terv-építő, blokkos programozó, gyakorlat- és edzésválasztó, értesítés-panel, minden felugró ablak.

## Sorrend

1. Közös alap: változók, kártyák, gombok, mezők, háttér
2. Navigáció és a kapcsoló
3. Áttekintés → Edzés → Táplálkozás → Regeneráció → Tervek → Edző → Profil
4. Terv nélküli képernyők
5. Használaton kívüli régi CSS törlése, záró ellenőrzés

Minden lépés külön commit; oldalanként Viktor megnézheti az eredményt.

## Mikor van kész

- `npm test`, `npm run lint` és `npm run format:check` hibátlan; a navigáció-választóra új teszt készül.
- Mind a 7 oldal összevetve a prototípussal 390, 834 és 1440px-en; 320px-en sincs vízszintes görgetés, a hosszú súly (`102,25`) sem lóg ki.
- A 719/720 és az 1179/1180px-es határon mindig pontosan egy navigáció látszik.
- Navsávos és navkarikás módban is elérhető mind a 7 oldal (edzői kapcsolatnál karikával a Regeneráció az Áttekintésről).
- A fenti táblázat minden művelete kipróbálva edző és sportoló fiókkal.

## A megvalósítóra bízva

A jelölés szerkezete (egy közös navigációs lista vagy több), a „⋯” menü kódja (a `popup-menu.js` az alap), az osztálynevek és a CSS-fájlok belső felosztása. A `data-action`, `data-list` és `data-page` nevek maradjanak, mert a JS és a tesztek ezekre épülnek.
