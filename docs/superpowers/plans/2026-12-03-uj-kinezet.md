# Új kinézet – megvalósítási terv

> **Ügynököknek:** KÖTELEZŐ al-skill: superpowers:subagent-driven-development vagy superpowers:executing-plans, feladatonként. A lépések jelölőnégyzetesek (`- [ ]`).

**Cél:** az app felveszi a Claude Design-os új kinézetet, minden mostani funkció megtartásával, telefonon választható navigációval.

**Architektúra:** a közös értékek és elemek a `01-alap.css`-be kerülnek, a navigáció egyetlen HTML-lista, amit a CSS három szélességre rendez. Az oldalak egyesével épülnek át: a HTML sorrendje változik, a JS által keresett nevek nem. Szerverkód nem változik.

**Technológia:** vanilla JS (ESM) és CSS, build-lépés nincs; `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-03-uj-kinezet-design.md`. Méretekhez a benne hivatkozott prototípus `README.md`-je és `Podium app.html`-je.

## Globális kényszerek

- Ág: `uj-kinezet`. A `main`-hez nem nyúlunk, push csak külön kérésre.
- Szélességek: telefon `< 720px`, tablet `720–1179px`, asztali `≥ 1180px`.
- Színek: akcent `#c8102e`, hiba `#e0435a`, siker `#4ad295`, figyelmeztetés `#e8a33d`, víz `#5aa9e6`, PR `#e8c15a`.
- Sugarak: kártya 26px, belső csempe 16px, gomb 999px. Rács-hézag 12px.
- Kiemelt kártya: `#1b1c20`, keret `rgba(255,255,255,.14)`, árnyék `0 24px 48px rgba(0,0,0,.4)`. Lapos kártya: `rgba(255,255,255,.035)`, keret `rgba(255,255,255,.05)`, árnyék nincs.
- Új npm-függőség nincs.
- Commit előtt: `npm test` → `fail 0`, `pass ≥ 980`; `npm run lint` hibátlan; `npx prettier --check --end-of-line auto public server scripts tests` hibátlan. (A sima `npm run format:check` ezen a gépen a CRLF sorvégek miatt már a munka előtt is elbukott.)
- Commit-üzenet magyarul, **semmilyen Claude-jelölés nélkül**. Csak a feladat fájljai kerülnek bele: a `HIBALISTA.md` törlése és a `nodesource-discovery.json` nem a mi munkánk.

## Review-fókusz

1. **Fektetett telefon (844×390):** a szélesség miatt tablet-nézetet kap. A fejléc és a fülsáv nem veheti el a fél képernyőt: 520px alatti magasságnál a fülsáv görgetéskor kiúszik. → 3. feladat
2. **Edző nélküli fiók:** az üzenet gomb ekkor is az Edzőre visz, jelvény nélkül, hiba nélkül. → 3. feladat
3. **Ismeretlen mentett navigáció-érték:** navsáv jelenik meg, nem üres képernyőalja. → 4. feladat
4. **Az utolsó szett törlése a menüből:** a menü bezárul, a szett marad, az üzenet a „⋯” menüre utal. → 6. feladat
5. **Új fiók kötelező első check-inje:** egyik szélességen sem látszik navigáció, az üzenet gomb sem. → 3. feladat

## Vizuális ellenőrzés (VE)

A feladatok erre hivatkoznak. Az 1. feladat készíti elő.

1. Szerver: `PODIUM_DB=<scratchpad>/demo.db PORT=3456 node --disable-warning=ExperimentalWarning server/server.js`. Fiókok: `bence` (sportoló), `edzo` (edző), jelszó `podium2026`.
2. A prototípus mappáját külön porton kell kiszolgálni (`python -I -m http.server`), mert a böngésző a `file://` címet tilthatja. Az oldalt a `localStorage['podium-app-page']` választja (pl. `Edzés`).
3. Kép mindkettőről 390, 834 és 1440px-en, egymás mellett összevetve. Eltérés csak a spec megtartott részeinél lehet.
4. 320, 390, 720, 1179 és 1180px-en a konzolban: `document.documentElement.scrollWidth <= innerWidth` → `true`.
5. A konzolon nincs új hiba.

## Fájlszerkezet

| Fájl                                               | Feladata                               |
| -------------------------------------------------- | -------------------------------------- |
| `public/js/app/phone-nav.js` (új)                  | a telefonos navigáció választása       |
| `public/js/coach/badge-count.js` (új)              | az Edző-jelvények számai               |
| `public/js/shared/popup-menu.js`                   | + a közös „⋯” menü                     |
| `public/css/01-alap.css`                           | változók, kártyák, gombok, oldalrács   |
| `public/css/06-navigacio-modalok.css`              | a három navigáció, karika, ablakok     |
| `public/css/02…14`                                 | oldalanként a saját stílus             |
| `tests/public/markup-hooks.test.js` + `.json` (új) | a mostani HTML-kapcsolódási pontok őre |
| `tests/public/css/style-rules.test.js` (új)        | töréspontok és piros-szabály őre       |

---

### 1. feladat: Védőháló

**Fájlok:** Create `tests/public/markup-hooks.test.js`, `tests/public/markup-hooks.json`

- [ ] **1. lépés:** A `markup-hooks.json` a `main` `public/index.html`-jéből készül (`git show main:public/index.html`): az összes egyedi `id="…"`, `data-…="…"` és érték nélküli `data-…` attribútum rendezett listája, kommentek nélkül.
- [ ] **2. lépés:** Teszt `'a main minden id-je és data-attribútuma megvan'`: a mostani `index.html`-ből ugyanígy kinyert halmazból hiányzó elemek listája `assert.deepEqual(missing, [])`.
- [ ] **3. lépés:** `node --test tests/public/markup-hooks.test.js` → PASS. Próbaként egy `data-action` átírásával FAIL, majd visszaállítás.
- [ ] **4. lépés:** Demo-adat: a `server/demo.db*` mentése a scratchpadbe, `npm run seed:demo`, az új adatbázis másolása `<scratchpad>/demo.db`-nek, majd az eredeti visszaállítása.
- [ ] **5. lépés:** Commit: `Teszt: a HTML kapcsolódási pontjainak őre az új kinézethez`

### 2. feladat: Közös alap

**Fájlok:** Modify `public/css/01-alap.css`, minden `public/css/*.css` 1024/1025px-es töréspontja, `public/js/app/shell.js:33`; Create `tests/public/css/style-rules.test.js`

**Interfész (a későbbi feladatok ezekre építenek):**

- Változók: `--r-card: 26px`, `--r-tile: 16px`, `--r-pill: 999px`, `--c-water`, `--c-record`, `--c-bg: #0b0c0e`, `--surface-main: #1b1c20`, `--surface-flat`. A régi `--r-2xs…--r-lg` értéke 16px, `--r-xl…--r-3xl` értéke 26px.
- Osztályok: `.ds-card` (lapos), `.ds-card--main` (kiemelt), `.ds-tile`, `.ds-btn` (semleges pirula), `.ds-cta` (a piros fő gomb, 56px), `.ds-cta--icon` (kerek küldés gomb), `.ds-pill`, `.ds-bar` + `.ds-bar-fill` (fehér sáv).
- Oldalrács: `.pg-grid` az oldal `<section>`-jén, `.pg-full` a teljes szélességű gyereken. Telefon: 1 hasáb, `12px 16px`; tablet: 2 hasáb, `12px 32px 64px`; asztali: 2 hasáb, `max-width:1120px`, `40px 48px 64px`. Az alsó hely telefonon `--nav-clearance` (a régi `--nav-ring-clearance` új neve).

- [ ] **1. lépés:** Teszt `'nincs régi 1024/1025px-es töréspont'`: egyik CSS-fájlban és a `shell.js`-ben sincs `/102[45]px/`.
- [ ] **2. lépés:** `node --test tests/public/css/style-rules.test.js` → FAIL.
- [ ] **3. lépés:** A töréspontok cseréje (`1025→1180`, `1024→1179`), a fenti változók és osztályok. A `.ds-seg`, `.ds-input`, `.ds-select`, `.ds-menu`, `.ds-row` is az új formát kapja; kiválasztott állapotuk fehér/semleges.
- [ ] **4. lépés:** A `06` fájl asztali betűméret-növelése (`:root { --fs-… }`) kikerül: a terv minden szélességen ugyanazt a méretet használja. A hullámháttér fölé a prototípus `overlay` sötétítése kerül, szélességenként a saját értékével.
- [ ] **5. lépés:** Teszt → PASS; teljes ellenőrzés; VE 4–5. pont mind a 7 oldalon (az oldalak ekkor még vegyes kinézetűek).
- [ ] **6. lépés:** Commit: `Új kinézet: közös színek, kártyák, gombok és töréspontok`

### 3. feladat: Navigáció és fejléc

**Fájlok:** Modify `public/index.html` (nav, fejléc, ikon-sprite), `public/css/02-attekinto.css` (chrome-*), `public/css/06-navigacio-modalok.css`, `public/js/app/shell.js`, `public/js/app/router.js`, `public/js/coach/coach.js` (`renderToggleBadges`); Create `public/js/coach/badge-count.js`, `tests/public/js/coach/badge-count.test.js`

**Interfész:** `coachBadgeCounts(coachData, panel): { client: number, manager: number, total: number }`

- [ ] **1. lépés:** Tesztek:

```js
const none = { coach: null, invites: [] };
assert.deepEqual(coachBadgeCounts(none, { athletes: [] }), { client: 0, manager: 0, total: 0 });
const data = { coach: { unread: 2 }, invites: [{}], planOffers: [{}] };
const panel = { athletes: [{ unread: 3 }, { unread: 0 }] };
assert.deepEqual(coachBadgeCounts(data, panel), { client: 4, manager: 3, total: 7 });
```

- [ ] **2. lépés:** Futtatás → FAIL (nincs ilyen modul); megírás; → PASS. A `renderToggleBadges` is ezt használja, és a `total`-t a fejléc `[data-coach-badge]` jelvényébe írja (0-nál `hidden`).
- [ ] **3. lépés:** HTML: a `<header class="app-chrome">` a `<nav class="side-nav">` elé kerül, hogy tableten természetes sorrendben álljanak. A nav minden linkje ikont, hosszú és rövid feliratot kap (`Étel`, `Regen.`). A fejlécbe `<a class="chrome-coach tap-target" href="#coach" aria-label="Edző és üzenetek">` kerül új `icon-message` szimbólummal; a fogaskerék kikerül (a Profil két `data-action="settings"` gombja marad).
- [ ] **4. lépés:** CSS a spec navigációs táblázata és a README mérete szerint. Telefonon a lista alsó sáv, az Edző és a Profil link rejtett; tableten ragadós fülsáv a fejléc alatt; asztalon oldalsáv, alul a fiók-blokkal. A `.chrome-coach` csak telefonon látszik. A `.nav-ring-wrap` és a `.nav-ring-fade` alapból rejtett.
- [ ] **5. lépés:** A karika mostani elrejtési szabályai (folyamat-oldal, mezőfókusz, `data-onboarding`) telefonon a navsávra is vonatkoznak. Mezőfókusz tableten és asztalon nem rejt semmit. Onboarding alatt a `.chrome-coach` is rejtett.
- [ ] **6. lépés:** `setupChromeHeight`: a `--header-h` a fejléc magassága, a `--chrome-h` a fejléc és a ragadós fülsáv együtt (asztalon 0). `@media (max-height: 520px)`: tableten a fülsáv nem ragadós, és nem számít bele a `--chrome-h`-ba.
- [ ] **7. lépés:** `router.js`: a Profilon az avatar, az Edzőn a `.chrome-coach` kap `aria-current="page"`-et (fehér keret). A „2 nap” jelvény csak `body[data-page='dashboard']` alatt látszik.
- [ ] **8. lépés:** Böngészőben:
  - 719, 720, 1179 és 1180px-en pontosan egy navigáció látszik.
  - 844×390-en görgetés után csak a fejléc marad fent.
  - Friss regisztrációval a check-in alatt 390, 834 és 1440px-en sincs navigáció.
  - Edző nélküli fióknál az üzenet gomb megnyitja az Edzőt.
- [ ] **9. lépés:** Teljes ellenőrzés, commit: `Új kinézet: alsó navsáv, felső fülsáv, oldalsáv és új fejléc`

### 4. feladat: Navsáv / navkarika választó

**Fájlok:** Create `public/js/app/phone-nav.js`, `tests/public/js/app/phone-nav.test.js`; Modify `public/js/app/init.js`, `public/js/profile/settings.js`, `public/index.html` (beállítások ablak), `public/css/06-navigacio-modalok.css`

**Interfész:** `getPhoneNav(): 'bar' | 'ring'`, `setPhoneNav(mode): void` (ment és alkalmaz), `applyPhoneNav(): void` (`document.body.dataset.phoneNav`). Prefs-kulcs: `phoneNav`.

- [ ] **1. lépés:** Tesztek (`installFakeDom`, a `prefs` memóriában):

```js
assert.equal(getPhoneNav(), 'bar'); // nincs mentett érték
prefs.set('phoneNav', 'valami');
assert.equal(getPhoneNav(), 'bar'); // ismeretlen érték
setPhoneNav('ring');
assert.equal(prefs.get('phoneNav'), 'ring');
assert.equal(document.body.dataset.phoneNav, 'ring');
```

- [ ] **2. lépés:** Futtatás → FAIL; megírás; → PASS.
- [ ] **3. lépés:** Az `init.js` a `setupNavRing` előtt hívja az `applyPhoneNav()`-ot. A Beállításokba az Értesítések elé „Navigáció telefonon” szakasz kerül, `.ds-seg` váltóval: „Navsáv” / „Navkarika”, `aria-pressed`-del. Magyarázat alatta: „Tableten és számítógépen nincs hatása.”
- [ ] **4. lépés:** CSS: 720px alatt `body[data-phone-nav='ring']` a karikát mutatja a navsáv helyett, saját `--nav-clearance`-szel. A karika piros jelölései (`.is-armed`, `.is-current::after`) fehérek. A `dirToPage` nem változik.
- [ ] **5. lépés:** Böngészőben 390px-en: váltás azonnal hat, újratöltés után megmarad; a karika húzása, címkéi és nyílbillentyűi működnek; 834 és 1440px-en karika módban sincs karika.
- [ ] **6. lépés:** Teljes ellenőrzés, commit: `Beállítások: navsáv vagy navkarika telefonon`

### Az oldalfeladatok közös lépései (5–11.)

Minden oldalnál, ebben a sorrendben:

- [ ] **a)** A `style-rules.test.js`-ben a `'fő gombok oldalanként'` teszt `expected` objektuma megkapja az oldal sorát: a `data-page` szekcióban lévő `ds-cta` osztályú elemek száma. Futtatás → FAIL, ha a mostani szám eltér.
- [ ] **b)** HTML a megadott sorrendben, `.pg-grid`-del; a többi fő gomb `.ds-btn` lesz. A DOM-sorrend a telefonos sorrend.
- [ ] **c)** Az oldal CSS-ének **átírása**: a régi szabály törlődik, nem felülíródik; a saját 1280px-es és egyéb elrendezési töréspontjai is.
- [ ] **d)** A feladat saját lépései.
- [ ] **e)** VE az oldalon, plusz az ott felsorolt műveletek kipróbálása. Teljes ellenőrzés.
- [ ] **f)** Commit: `Új kinézet: <oldal>`, majd Viktor megnézheti.

### 5. feladat: Áttekintés

**Fájlok:** `index.html` (`data-page="dashboard"`), `02-attekinto.css`, `public/js/dashboard/dashboard.js` · **ds-cta: 1** (Edzés indítása)

**Sorrend:** készenlét-hero (az egész blokk link a Regenerációra) → check-in kártya „Kitöltöm” gombbal → Mai edzés (kiemelt; „Másik edzés” `.ds-btn`) → Kalória, makró-csempék, víz, gyorsgombok → mérőszámok (5 adat) → Utolsó 14 nap (a mai oszlop fehér).

- [ ] A makró-csempék célja és sávja a `/api/dashboard` mostani adataiból jön; ha a makróhoz nincs cél az adatban, a csempe csak az értéket mutatja, sáv nélkül.
- [ ] Műveletek: edzés indítása, további gyakorlatok kinyitása, víz, étel, check-in.

### 6. feladat: Edzés

**Fájlok:** `index.html` (`data-page="workout"`, `tpl-exercise`, `tpl-set-row`, `tpl-cardio-row`), `03-edzesnaplo.css`, `popup-menu.js`, `set-controls.js`, `sets-view.js`, `workout.js`; Create `tests/public/js/workout/set-menu.test.js` · **ds-cta: 1** (Edzés befejezése)

**Interfész:** `bindMoreMenus(root): void` a `popup-menu.js`-ben. Jelölés: `.ds-more > .ds-more-btn + .ds-more-menu`, benne `.ds-more-item` gombok. A 9. feladat is ezt használja.

**Sorrend:** cím és mentés-állapot (program-sáv fölötte) → gyakorlat-kártyák (kiemelt) → + Gyakorlat → Edzés befejezése → heti volumen → korábbi edzések → rekordok.

- [ ] Teszt az `index.html` `tpl-set-row` sablonjára: a `.wk-set-remove` a `.wk-set-type-menu`-n belül áll, `role="option"`-nel. → FAIL, áthelyezés, → PASS. A `buildSetTypeMenu` a `replaceChildren` helyett a törlés elé szúrja a típusokat.
- [ ] Az `enableSetTypeSelect` `option` szelektora `'.wk-set-type-option, .wk-set-remove'`, hogy a menü törléskor is záruljon; az `onChoose` a törlésnél nem vált típust. A törlést továbbra is a `handleRemoveSetClick` végzi; új üzenete: „Az utolsó szett nem törölhető — a gyakorlatot a „⋯” menüjében veheted ki”. A `wk-set-remove` felirata „Szett törlése”.
- [ ] A `.wk-exercise-remove` a kártya „⋯” menüjébe kerül; a menü gombja rejtett, ahol az eltávolítás is az (`removable`).
- [ ] Szett-rács: `34px 62px minmax(0,1fr) 46px 36px`; a kardió-sor a sajátját tartja. A PR-jelvény arany.
- [ ] Műveletek 390 és 320px-en: szett hozzáadása, típusváltás, törlése, **utolsó szett törlése**; gyakorlat törlése, átrendezése, szuperszett; `102,25` kg látszik teljesen; kardió-sor; a terv-építőben ugyanezek a sablonok működnek.

### 7. feladat: Táplálkozás

**Fájlok:** `index.html` (`data-page="nutrition"`, étel-sablonok), `04-taplalkozas-tervek.css` (nu-*) · **ds-cta: 1** (+ Étel hozzáadása)

**Sorrend:** kalória-hero → Étel hozzáadása, Vonalkód → makró-csempék → víz → napi cél → az edző étrendje → mai napló → keresés → legutóbbiak → katalógus.

- [ ] A víz gombja a víz színét kapja, a kereső a `--chrome-h` alatt tapad meg.
- [ ] Műveletek: étel naplózása és törlése, víz és visszavonása, cél módosítása és visszaállítása, keresés, „Mutass többet”.

### 8. feladat: Regeneráció

**Fájlok:** `index.html` (`data-page="recovery"`), `10-regeneracio.css`, `13-testterkep.css` · **ds-cta: 0**

**Sorrend:** készenlét-hero → check-in kártya → Ma kíméld (borostyán) → izomtérkép → Miből jön a pontszám (nyitott kártya) → részletes szerkesztés → testsúly → testösszetétel → idegrendszer → mai ajánlások.

- [ ] Műveletek: elöl/hátul váltás, check-in mentése, mérés mentése és törlése, testsúly törlése.

### 9. feladat: Tervek

**Fájlok:** `index.html` (`data-page="plans"`, `tpl-plan`), `04-taplalkozas-tervek.css` (pl-*), `14-programozo.css` (pr-card-actions), `plans.js` · **ds-cta: 1** (+ Új terv)

**Sorrend:** cím és gombok → az aktív terv kiemelt kártyája → a többi lapos kártya. Asztalon 3 hasáb.

- [ ] A `.pl-card-edit` és a `.pl-card-delete` a kártya `.ds-more-menu`-jébe kerül, szöveges felirattal („Szerkesztés”, „Törlés”).
- [ ] A `planCardEl` a `programCardActions` eredményét **aktív** programnál a „⋯” menübe, inaktívnál (Aktiválás / Folytatás) a kártyára teszi. A `programCardActions` nem változik, így a `step-back-button.test.js` zöld marad.
- [ ] Műveletek: aktiválás, nap betöltése, szerkesztés, törlés mégse-vel és igennel, program léptetése előre és vissza, kikapcsolás.

### 10. feladat: Edző

**Fájlok:** `index.html` (`data-page="coach"`, `tpl-athlete-card`, `tpl-coach-*`), `05-edzoi-panel.css`, `09-edzo-nezetek-osszegzo.css` (co-*) · **ds-cta: 2** (a két nézet üzenetküldése, `.ds-cta--icon`)

**Sorrend:** cím → nézetváltó → Edződ: számok, edző-kártya (kiemelt) a fülekkel, a fül tartalma · Edzetteim: sportolók, a nyitott sportoló kártyája, meghívás.

- [ ] Saját üzenetbuborék `rgba(255,255,255,.16)`, jelvények fehérek.
- [ ] Műveletek `bence` és `edzo` fiókkal: minden fül, üzenet oda-vissza, célok, étkezés, terv kiosztása, meghívás, gyakorlat-megjegyzés. A leválást csak a megerősítő ablakig.

### 11. feladat: Profil

**Fájlok:** `index.html` (`data-page="profile"`), `12-belepo-profil-sajat-etel.css` (pf-*) · **ds-cta: 0**

**Sorrend:** fej → 4 szám-csempe → részletek → rekordok → erőfelmérés → Edző, Beállítások, Kijelentkezés.

- [ ] Műveletek: rekord-hely kitöltése, erőfelmérés hozzáadása, beállítások, kijelentkezés.

### 12. feladat: Folyamat-oldalak

**Fájlok:** `08-flow-oldalak.css`, `09` (su-_), `11` (ci-_, ad-*), `14-programozo.css`, a hozzájuk tartozó HTML

- [ ] Összegző, check-in, terv-építő, blokkos programozó, gyakorlat- és edzésválasztó: mostani elrendezés a 2. feladat elemeivel. Piros csak a befejező gomb.
- [ ] Műveletek 390 és 1440px-en: teljes check-in; új terv mentése; program megnyitása és mentése; edzés befejezése az összegzőig.
- [ ] VE 4–5. pont, teljes ellenőrzés, commit: `Új kinézet: check-in, összegző, terv-építő és programozó`

### 13. feladat: Belépő, ablakok, értesítések

**Fájlok:** `06` (modálok, toast), `07`, `11` (fd-_), `12` (au-_, cf-_, sc-_), a hozzájuk tartozó HTML

- [ ] Belépő, indulási hiba, értesítés-panel, toast és mind a nyolc ablak az új stílussal. Ablakonként legfeljebb egy piros gomb; törlésnél az a hiba színét kapja.
- [ ] Műveletek: belépés rossz jelszóval, minden ablak nyitása és zárása (Escape, háttér, ✕) 390 és 1440px-en.
- [ ] VE 4–5. pont, teljes ellenőrzés, commit: `Új kinézet: belépő, felugró ablakok és értesítések`

### 14. feladat: Takarítás és záró ellenőrzés

**Fájlok:** `style-rules.test.js`, minden CSS, `README.md`

- [ ] **1. lépés:** Új tesztek, előbb FAIL:
  - `'piros csak a fő gombon'`: kommentek nélkül a `var(--c-accent)`-et tartalmazó szabályok szelektorában ott a `.ds-cta` (kivétel: `:root`); a `c8102e` csak a `01-alap.css`-ben fordul elő, a `public/js`-ben sehol.
  - `'csak az új töréspontok'`: a CSS `width`-feltételei csak 380, 400, 520, 719, 720, 1179 és 1180px lehetnek.
- [ ] **2. lépés:** A maradék régi szabályok javítása; a `public/index.html`-ben és a `public/js`-ben sehol nem szereplő CSS-osztályok törlése (a JS-ben összerakott neveket előbb kereséssel kizárva). A `01-alap.css` tartalomjegyzékének és elavult kommentjeinek frissítése. → PASS
- [ ] **3. lépés:** A README navigációról és kinézetről szóló részeinek frissítése.
- [ ] **4. lépés:** Teljes VE mind a 7 oldalon, navsávval és navkarikával, `bence` és `edzo` fiókkal. A spec „Mikor van kész” listája tételesen.
- [ ] **5. lépés:** Commit: `Új kinézet: régi stílusok törlése, záró ellenőrzés`. A `main`-be olvasztásról Viktor dönt.
