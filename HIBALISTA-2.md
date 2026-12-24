# Podium — hibalista, 2. kör

- **Kezdve:** 2026-12-24, az `Engine-javitás` ágon (`5a12ac4` + a mentetlen módosítások)
- **Terv:** `docs/superpowers/plans/2026-12-24-hibakereses.md`
- **Állás:** kész (2026-12-24). 28 hiba javítva (7 súlyos, 12 közepes, 9 kicsi), 1 döntésre vár, 5 kisebb gyanú elhalasztva.
- **Záró ellenőrzés:** 1165 teszt zöld, lint tiszta, `npm audit` 0 találat, a felhasználói utak friss másolaton végigjárva; a `demo.db` és a `podium.db` változatlan.

**Jelölések:** `[ ]` nyitott · `[x]` kész. **SÚLYOS** – rossz adat, adatvesztés, idegen adat · **KÖZEPES** – zavaró, de megkerülhető · **KICSI** – szépséghiba. Csak reprodukált hiba kap `H` azonosítót.

## Súlyos

### - [x] H1 — A befejezett heti nap új edzésként jön vissza, és másodszor is naplózható

`server/services/session-plan.js` (`workoutTemplate`), `public/js/workout/loading.js` (`applyTemplate`)

- **Lépések:** heti terv → mai nap befejezése → oldal újratöltése (vagy „Új edzés”) → egy pipa → befejezés.
- **Várt:** üres napló. **Kapott:** „Mai terv betöltve”, és két edzés a naplóban.
- **Ok:** a sablon terv-ága nem nézte, van-e már mai edzés a tervből.
- **Javítás:** a sablon `done: true`-t ad; a napló üres marad, az Áttekintő ugyanebből olvassa a „kész” jelzést, és kész napra nincs súlyjavaslat.

### - [x] H2 — A „82,5” kilóból 825 lesz nem magyar nyelvű böngészőben

`public/js/shared/decimal-comma.js` (új), minden szám-mezőre

- **Lépések:** angol nyelvű Chrome, súly mezőbe „82,5”. **Várt:** 82,5. **Kapott:** 825, mentve, rekordként is.
- **Ok:** a `type="number"` mező ott eldobja a vesszőt, a számjegyeket megtartja.
- **Javítás:** a vessző helyére pont kerül. Magyar és angol Chrome-ban is ellenőrizve.

### - [x] H3 — A háttérben hagyott lap felülírja a másik eszközön kipipált szetteket

`public/js/workout/return-refresh.js` (új), `public/js/workout/autosave.js`

- **Lépések:** két lap ugyanazzal a fiókkal; az A lapon két pipa, majd a B lapon egy súly átírása. **Kapott:** a két pipa elveszett; a máshol már befejezett edzést pedig a B lap másodszor is naplózta.
- **Ok:** a visszatérő lap a régi állapotából dolgozott tovább.
- **Javítás:** a lap visszatéréskor átveszi a frissebb naplót, de el nem mentett munkát sosem cserél le. A net nélkül elrejtett lap változása visszatéréskor magától mentődik.
- **Korlát:** két egyszerre látható ablak között továbbra is az utolsó mentés nyer.

### - [x] H4 — Elveszett válasz után, két percen túl megismételve kétszer kerül be az edzés

`public/js/workout/finish.js`, `server/db/training.js` (`findRepeatedWorkout`)

- **Lépések:** befejezés, közben megszakad a net (a szerver már mentett), pár perc múlva újra befejezés. **Kapott:** két azonos edzés.
- **Ok:** az ismétlésvédelem csak két percig nézett vissza.
- **Javítás:** a válasz nélkül maradt befejezést a kliens megjegyzi (újratöltés után is), és a szerver ilyenkor az egész napban keres. A szándékosan megismételt edzés továbbra is új edzés.

### - [x] H25 — Éjfél után a laphoz visszatérve eltűnt a megkezdett edzés

`public/js/workout/return-refresh.js`, `server/routes/training.js` (`GET /api/workout-draft`)

- A H3 javításának mellékhatása, a független átnézés találta. **Lépések:** heti terv, 23:55-kor pipák, a telefon lezárása, visszatérés 00:05-kor. **Kapott:** a mai terv, pipák nélkül.
- **Javítás:** a lap a szerveren tárolt piszkozathoz méri magát, nem a mai sablonhoz. **Teszt:** `return-refresh.test.js`.

### - [x] H26 — Az elveszett befejezés jele elnyelhetett egy valódi második edzést

`public/js/workout/finish.js`, `server/db/training.js` (`findRepeatedWorkout`)

- A H4 javításának mellékhatása. Egy azonos délelőtti edzés mellett az estit mentettnek mutatta, pedig nem került be; éjfélen át viszont nem ismerte fel az ismétlést.
- **Javítás:** a jel csak ugyanarra az edzésre érvényes, és az első kísérlet idejétől keres. **Teszt:** `finish-retry.test.js`, `training-flow-safety.test.js`.

### - [x] H5 — A tegnap megkezdett, be nem fejezett heti edzést ma felülírta a mai terv

`server/services/session-plan.js` (`carriedDraft`, `workoutDate`), `public/js/workout/finish.js`, `loading.js`

- **Lépések:** heti terv, kipipált szettek, a befejezés elmarad; másnap a mai nap töltődött be, és az első mentés felülírta a tegnapit.
- **Döntés (2026-12-24):** előbb a tegnapi edzés jön vissza, a mai terv a befejezése után.
- **Javítás:** aktív heti terv mellett a tegnapi, kipipált piszkozat marad (szabad edzés is), és a TEGNAPI napra kerül a naplóba — különben a mai terv késznek látszana. Az éjfélen átnyúló edzésre ugyanez áll. Tegnapinál régebbi piszkozatra nem vonatkozik. **Teszt:** `training-flow-safety.test.js`, `finish-retry.test.js`.

## Közepes

### - [x] H6 — Az aktív program szerkesztése után az Edzés oldal a régi napot mutatja
- **Hol:** Tervek → blokkos program szerkesztése → Mentés → Edzés
- **Lépések:** aktív program, a mai napon 2 szett; a szerkesztőben 4-re írva és elmentve az Edzés oldal még mindig 2 szettet mutatott, amíg újra nem töltötték. A heti tervnél ez jól működött.
- **Javítás:** a program mentése is szól az Edzés oldalnak; a megkezdett edzéshez nem nyúl (`program-builder.js`).
- **Teszt:** `program-save-refresh.test.js`; élőben: mentés után azonnal 4 szett.

### - [x] H7 — Az egyik sportolónak félbehagyott üzenet a másik szálában jelenik meg

`public/js/coach/chat.js`

- **Lépések:** edzőként az első sportoló szálában beírt, el nem küldött üzenet; vissza a listára, a második sportoló szála. **Kapott:** ott állt az elsőnek írt szöveg, egy Enterrel neki ment volna el.
- **Javítás:** másik beszélgetésnél a mező kiürül, ugyanabba visszatérve megmarad. **Teszt:** `unsent-text.test.js`.

### - [x] H8 — A félkész gyakorlat-megjegyzés frissítéskor elveszik

`public/js/coach/coach.js`, `client.js`, `public/js/workout/exercise-notes.js`

- **Lépések:** félig beírt válasz egy megjegyzésre, közben üzenet érkezik, és az Üzenetek fül megnyitása frissíti a panelt. **Kapott:** üres mező.
- **Javítás:** amíg félkész válasz van a listában, a háttér-frissítés nem rajzolja újra. **Teszt:** `note-reply-kept.test.js`.

### - [x] H11 — Az Edző oldalon megevett étkezés nem jelent meg a mai naplóban

`public/js/nutrition/nutrition.js`

- **Lépések:** Edződ → Étrend → „Megettem”, majd Táplálkozás. **Kapott:** 375 kcal az összegben, a napló listája üres (újratöltésig).
- **Javítás:** az oldal megnyitása a listát is frissíti. **Teszt:** `nutrition-stale.test.js`.

### - [x] H13 — A lassú vonalkód-válasz később feldobott egy ablakot

`public/js/nutrition/custom-food.js`

- **Lépések:** vonalkód, a válasz 6–10 mp-ig tart, közben másik oldal vagy kézi felvitel. **Kapott:** a saját étel ablaka ráugrott az új oldalra, illetve kiürítette a már beírt adatot.
- **Javítás:** az elavult választ eldobjuk. **Teszt:** `barcode-late-answer.test.js`.

### - [x] H15 — Érvényes számmal sem lehetett elmenteni néhány űrlapot

`public/index.html`

- **Lépések:** a check-in varázslóban 82,3 kg, utána Regeneráció → Részletes szerkesztés → Mentés. **Kapott:** a böngésző elutasítja (csak 82 vagy 82,5). Ugyanígy a 2222 kcal-os cél, pedig az „Átveszem napi célnak” gomb ilyet is beállíthat; az erőfelmérésnél pedig a 14 kg-os kézisúlyzó.
- **Javítás:** a check-in űrlapot a kód és a szerver ellenőrzi, a célmezők minden egész számot, az erőfelmérés minden súlyt elfogad. **Teszt:** `number-step.test.js`.

### - [x] H16 — A −/+ gomb elkerekítette a súlyt

`public/js/shared/stepper.js`

- 61,25 kg-ról a „+” 63,8-at írt 63,75 helyett. **Teszt:** `stepper.test.js`.

### - [x] H17 — Sikertelen adat-exportnál is „Adatok exportálva” jelent meg

`public/js/profile/settings.js`

- **Lépések:** net nélkül Beállítások → Adatok exportálása. **Kapott:** siker-üzenet, fájl nélkül. **Javítás:** hibaüzenet jön; a fájl neve és az üzenet már nem „demo”. **Teszt:** `settings-feedback.test.js`.

### - [x] H19 — A program aktiváló ablaka és a képletkészítő nyitva maradt oldalváltáskor

`public/js/program/program-run.js`, `formula-window.js`

- **Lépések:** nyitott ablaknál az „1” billentyű vagy a vissza gomb. **Kapott:** az oldal átváltott az ablak mögött, az ablak ottmaradt; Escape az aktiválásnál nem működött.
- **Javítás:** a többi ablakkal egyforma viselkedés. **Teszt:** `program-overlays.test.js`.

### - [x] H23 — Sikeres mentés után hibaüzenet, ha közben megszakadt a net

`public/js/workout/finish.js`, `history.js`, `public/js/profile/profile.js`

- **Lépések:** edzés befejezése (vagy törlése, erőfelmérés mentése), és a mentés UTÁNI frissítés már nem ér el a szerverhez. **Kapott:** „nem sikerült”, összegző nélkül, pedig az edzés már a naplóban volt. **Javítás:** a mentés sikere külön dől el. **Teszt:** `after-save-errors.test.js`, `assessment-saved.test.js`.

### - [x] H27 — Visszatéréskor eltűnt a beírt edzésnév vagy a kiürített napló

`public/js/workout/return-refresh.js`

- A H25 javítása ezt is rendezi. **Teszt:** `return-refresh.test.js`.

### - [x] H28 — A késve elküldött üzenet törölte a másik beszélgetésbe írt szöveget

`public/js/coach/chat.js`

- **Teszt:** `unsent-text.test.js`.

## Kicsi

### - [x] H9 — A kiírt „@név” alakkal nem lehet meghívni

`server/routes/coach.js`

- Az app mindenhol „@név” alakban mutatja a felhasználónevet, a meghívó mezője viszont ezt elutasította. Most elfogadja. **Teszt:** `coach.test.js`.

### - [x] H10 — Bontott kapcsolat szálánál átmeneti hibát írt az app

`public/js/coach/chat.js`

- „Az üzenetek most nem tölthetők be” helyett: „Ez a kapcsolat már nem él, ezért a beszélgetés nem érhető el.” **Teszt:** `unsent-text.test.js`.

### - [x] H12 — A törölt saját étel ott maradt a „Legutóbbiak” között

`public/js/nutrition/nutrition.js`

- Rákoppintva „Ismeretlen étel” hiba jött. Most törléskor és felvitelkor a sor is frissül. **Teszt:** `nutrition-stale.test.js`.

### - [x] H14 — A vízmérő 0,25 litert „0,3”-nak írt

`public/js/nutrition/water.js`, `public/js/checkin/steps.js`

- **Javítás:** a víz két tizedesig pontos. **Teszt:** `format-liters.test.js`.

### - [x] H18 — A nem beállítása után „Nem mentve” jelent meg

`public/js/profile/settings.js`

- Úgy hangzott, mintha nem sikerült volna. Most: „A nemed elmentve”. **Teszt:** `settings-feedback.test.js`.

### - [x] H20 — Átírt név után a nyitott profiloldal a régit mutatta

`public/js/profile/settings.js`

- **Teszt:** `settings-feedback.test.js`.

### - [x] H22 — Net nélkül a „Korábbi edzések” gombjai némán nem csináltak semmit

`public/js/workout/history.js`

- A „Javítás” és a „✕” most hibaüzenetet ad. **Teszt:** `after-save-errors.test.js`.

### - [x] H24 — Az éjfélen átnyúló edzés hossza lerövidült

`public/js/workout/summary-data.js`

- Az éjfél utáni első pipa újraindította az órát. Most csak a 8 óránál régebbi, elfelejtett kezdés indul újra. **Teszt:** `after-save-errors.test.js`.

### - [x] H29 — Az értelmezhetetlen testsúly („82..5”) némán kimaradt a check-inből

`public/js/recovery/recovery.js`

- Most hibaüzenet jön. **Teszt:** `number-field.test.js`.

## Döntésre vár

### - [ ] H21 — Az adat-exportból több saját adat kimarad (KICSI)

`server/db/accounts.js` (`getSnapshot`)

- Nincs benne: testméretek, víznapló, üzenetek és megjegyzések, saját cél, TM-ek és a program állása; a check-inekből csak az utolsó 1000. Benne van viszont a teljes étel- és gyakorlatlista, ami nem saját adat.
- **Miért döntés:** bővítés, nem elromlott működés. **Javaslat:** a hiányzó saját adatok kerüljenek bele, a közös listák maradjanak ki.

## Gyanúk

A készenléti motor határértékei rendben vannak. A végső átnézés öt kisebb sejtése NINCS kipróbálva, elhalasztva, mert ritka helyzet kell hozzájuk:

- Ha a befejezés percekig függőben van, és közben elhagyod, majd újra megnyitod a lapot, egy régebbi piszkozat jöhet vissza (`autosave.js`).
- Egy net nélkül maradt lap visszahozhat egy máshol már befejezett heti vagy szabad edzést piszkozatként.
- A program aktiváló ablaka lassú netnél már egy másik oldal fölött nyílhat meg (`program-run.js`).
- Ha a másik eszközön csak a szett típusa, a szuperszett vagy az intenzitás változott, a visszatérő lap nem veszi észre (`return-refresh.js`).
- A máshol befejezett edzés után 8 órán belül kezdett második edzés hossza túl nagy lehet (`summary-data.js`).

## Nem volt vizsgálható

- Valódi telefon: kamerás vonalkód-olvasás, a képernyő-billentyűzet, Safari/iOS. (A vonalkód kézi beírása ki lett próbálva.)
- Az Open Food Facts éles szolgáltatása: helyi utánzattal ment, hogy a próba ne küldjön semmit az internetre.
- A készenlét jóslásának pontossága: a visszamérés lefut, de a mintaadat kevés hozzá (44 mérés, 60 kell).
