# Podium — hibalista, 2. kör

- **Kezdve:** 2026-12-24, az `Engine-javitás` ágon (`5a12ac4` + a mentetlen módosítások)
- **Terv:** `docs/superpowers/plans/2026-12-24-hibakereses.md`
- **Állás:** folyamatban

**Jelölések:** `[ ]` nyitott · `[x]` kész. **SÚLYOS** – rossz adat, adatvesztés, idegen adat · **KÖZEPES** – zavaró, de megkerülhető · **KICSI** – szépséghiba. Csak reprodukált hiba kap `H` azonosítót.

## Súlyos

### - [x] H1 — A befejezett heti nap új edzésként jön vissza, és másodszor is naplózható

`server/services/session-plan.js` (`workoutTemplate`), `public/js/workout/loading.js` (`applyTemplate`)

- **Lépések:** heti terv → mai nap befejezése → oldal újratöltése (vagy „Új edzés”) → egy pipa → befejezés.
- **Várt:** üres napló. **Kapott:** „Mai terv betöltve”, és két edzés a naplóban.
- **Ok:** a sablon terv-ága nem nézte, van-e már mai edzés a tervből.
- **Javítás:** a sablon `done: true`-t ad; a napló üres marad, az Áttekintő ugyanebből olvassa a „kész” jelzést, és kész napra nincs súlyjavaslat.

## Közepes

## Kicsi

## Döntésre vár

## Gyanúk (még nincs kipróbálva)

- **GY2** — Ha a befejezés válasza elvész, és a felhasználó csak két perc után próbálja újra, a heti vagy szabad edzés kétszer kerül a naplóba (`server/db/training.js`, `DUPLICATE_WINDOW_SECONDS`).
- **GY3** — Egy régóta nyitva hagyott lap szerkesztése szó nélkül felülírja a másik eszközön frissebb piszkozatot (`saveWorkoutDraft`: nincs változat-ellenőrzés).
