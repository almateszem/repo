# Podium — hibalista, 2. kör

- **Kezdve:** 2026-12-24, az `Engine-javitás` ágon (`5a12ac4` + a mentetlen módosítások)
- **Terv:** `docs/superpowers/plans/2026-12-24-hibakereses.md`
- **Állás:** folyamatban

**Jelölések:** `[ ]` nyitott · `[x]` kész. **SÚLYOS** – rossz adat, adatvesztés, idegen adat · **KÖZEPES** – zavaró, de megkerülhető · **KICSI** – szépséghiba. Csak reprodukált hiba kap `H` azonosítót.

## Súlyos

## Közepes

## Kicsi

## Döntésre vár

## Gyanúk (még nincs kipróbálva)

- **GY1** — A befejezett heti nap újratöltés után új edzésként jön vissza, és két percen túl másodszor is menthető (`server/services/session-plan.js`, `workoutTemplate` terv-ága).
- **GY2** — Ha a befejezés válasza elvész, és a felhasználó csak két perc után próbálja újra, a heti vagy szabad edzés kétszer kerül a naplóba (`server/db/training.js`, `DUPLICATE_WINDOW_SECONDS`).
- **GY3** — Egy régóta nyitva hagyott lap szerkesztése szó nélkül felülírja a másik eszközön frissebb piszkozatot (`saveWorkoutDraft`: nincs változat-ellenőrzés).
