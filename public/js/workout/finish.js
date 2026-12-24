/**
 * Podium — az edzés befejezése és a javítás mentése
 * ------------------------------------------------------------------------
 * A „Befejezés" gomb: név-ellenőrzés, a kipipálatlan edzés megerősítése, új
 * edzés naplózása (összegzővel) vagy a visszanyitott edzés felülírása. A
 * napló kiürítése és a lezárás utáni frissítések a setupWorkout-éi, innen
 * csak hívódnak (bindFinish).
 */
import { api, clientDate } from '../shared/api.js';
import { $ } from '../shared/dom.js';
import { hooks } from '../shared/page-hooks.js';
import { prefs } from '../shared/prefs.js';
import { showToast } from '../shared/toast.js';
import { navigate } from '../app/router.js';
import {
  historyEntryEl,
  refreshAfterSave,
  syncHistoryEmpty,
  workoutHistoryEntry,
} from './history.js';
import { setLastSummary, summarizeWorkout } from './summary-data.js';

/** Az a befejezés, amelyre nem jött válasz ({ body, ts }: az edzés és az első
    kísérlet ideje). A szerver ilyenkor már elmenthette az edzést; a jel az
    újratöltést is túléli. Csak ugyanarra az edzésre érvényes. */
const LOST_FINISH_KEY = 'workoutFinishLost';

export function bindFinish({
  list,
  titleInput,
  titleError,
  editing,
  draft,
  cancelAutosave,
  doneSetCount,
  readCurrentWorkout,
  clearEditor,
  refreshAfterWorkoutChange,
  confirmAction,
}) {
  /** Közös név-validáció: a mentés és a befejezés is megköveteli az edzésnevet.
      Toast nincs: a mező alatti hiba és a fókusz ugyanazt mondja (a
      képernyőolvasónak az aria-describedby), a kettő együtt duplán szólt. */
  const validateWorkoutName = () => {
    if (titleInput.value.trim()) return true;
    titleInput.classList.add('has-error');
    titleError.hidden = false;
    titleInput.focus();
    return false;
  };

  /** A javítás mentése: a MEGLÉVŐ edzés felülírása a saját dátumán. A lista
      sorát a helyén cseréljük — a lista elejére szúrás azt hazudná, hogy ez
      a legfrissebb edzés. */
  const finishEdit = async () => {
    const updated = await api.updateWorkout(
      editing.workoutId,
      titleInput.value.trim(),
      readCurrentWorkout(),
    );
    const row = $(`[data-list="history"] [data-workout-id="${updated.id}"]`);
    row?.replaceWith(historyEntryEl(workoutHistoryEntry(updated)));

    await clearEditor();
    await refreshAfterSave(refreshAfterWorkoutChange);
    await refreshAfterSave(() => hooks.reloadWorkoutTemplate?.({ programOnly: true }));
    showToast('Az edzés módosításai mentve');
  };

  /* Edzés befejezése — az edzés LEZÁRÁSA: naplózás után a piszkozat törlődik
     és a napló kiürül, így ugyanaznap új edzés kezdhető, a lezárt edzés pedig
     nem naplózható másodszor is (korábban egy apró módosítás után az újbóli
     befejezés duplikált bejegyzést hozott létre). Amit a felhasználó csinált,
     azt az összegző és a „Korábbi edzések" őrzi meg. */
  const finishBtn = $('[data-action="finish-workout"]');
  finishBtn.addEventListener('click', async () => {
    if (finishBtn.disabled) return;
    // Előbb a tartalom: üres edzésnél a „nevezd el" kérés félrevezető lenne.
    if (list.children.length === 0) {
      showToast('Adj legalább egy gyakorlatot az edzéshez', 'error');
      return;
    }
    if (!validateWorkoutName()) return;

    /* Kipipált szett nélkül a naplóba egy „0/9 szett" edzés kerülne — ez
       szinte mindig véletlen koppintás. Csak új edzésnél kérdezünk: egy régi
       edzés javítását nem akasztjuk meg. */
    if (editing.workoutId === null && doneSetCount() === 0) {
      const ok = await confirmAction(
        'Egyetlen szett sincs kipipálva — a naplóba egy üres edzés kerülne. Biztosan befejezed?',
        { title: 'Befejezed kipipált szett nélkül?', confirmLabel: 'Naplózom' },
      );
      if (!ok) return;
    }

    finishBtn.disabled = true;
    let attempt = null; // az új edzés mentési kísérlete — javításnál nincs
    try {
      /* Előbb a futó piszkozat-mentés: ha a végleges mentés (ami a piszkozatot
         törli) után érne célba, a lezárt edzés piszkozatát írná vissza. */
      await cancelAutosave();
      /* Javítás alatt álló edzésnél NEM új sor keletkezik: a meglévőt írjuk
         felül, a saját dátumán. Az összegző ilyenkor kimarad — az egy most
         befejezett edzést ünnepelne, közben egy régit javítottunk. */
      if (editing.workoutId !== null) {
        await finishEdit();
        return;
      }

      // Az összegző értékeit még a kiürítés előtt rögzítjük
      const summary = summarizeWorkout();
      const fromProgram = editing.source === 'program';
      const name = titleInput.value.trim();
      const exercises = readCurrentWorkout();
      const body = JSON.stringify([name, exercises, editing.planId]);
      const lost = prefs.get(LOST_FINISH_KEY, null);
      const isRetry = lost?.body === body;
      attempt = isRetry ? lost : { body, ts: Date.now() };
      const saved = await api.saveWorkout(
        name,
        exercises,
        editing.planId,
        editing.programStep,
        isRetry ? Math.max(0, Math.round((Date.now() - lost.ts) / 1000)) : undefined,
      );
      attempt = null;
      prefs.set(LOST_FINISH_KEY, null);

      // A függő automatikus mentés leállítása (különben visszaírná a most
      // törölt piszkozatot) és a napló kiürítése — programozott változás,
      // tehát nem indít újabb automatikus mentést.
      await clearEditor();
      /* A mentett edzés AZONOSÍTÓJA is bekerül: az összegző visszajelzés-
         blokkja erre az edzésre küld. Enélkül nem tudná, mire hivatkozzon. */
      setLastSummary({
        ...summary,
        workoutId: saved.id,
        feedbackSent: false,
        /* A gyakorlatnevek a MENTETT sorrendben: a megjegyzés a tömbön
           belüli INDEXRE hivatkozik, ezért a kettőnek együtt kell járnia. */
        exercises: saved.exercises.map((exercise) => exercise.name),
      });

      // A naplózott edzés azonnal megjelenik a „Korábbi edzések" tetején,
      // a PR-lista, a heti volumen és az áttekintő számai is frissülnek.
      // A friss edzés a készenlét-becslésbe is azonnal beépül (izomcsoportok,
      // CNS, gyakorlat-ajánlások) — nem kell megvárni a következő betöltést.
      const history = $('[data-list="history"]');
      history.insertBefore(historyEntryEl(workoutHistoryEntry(saved)), history.firstChild);
      syncHistoryEmpty();
      await refreshAfterSave(refreshAfterWorkoutChange);
      showToast('Edzés befejezve és naplózva');
      navigate('summary');
      /* Blokkos program: a haladás az elvégzett edzéshez igazodik — a
         következő programnap (vagy egy szabály javaslata) azonnal betöltődik.
         Szabad edzés után is: a program mai napja még hátravan. Heti tervnél
         csak a tegnapról áthozott edzés után: a mai nap ott még hátravan. */
      await refreshAfterSave(() =>
        hooks.reloadWorkoutTemplate?.({
          afterFinish: fromProgram,
          programOnly: !fromProgram && saved.date === clientDate(),
        }),
      );
    } catch (err) {
      console.error(err);
      if (attempt && (err.code === 'network' || err.status >= 502))
        prefs.set(LOST_FINISH_KEY, attempt);
      showToast(err.message || 'Nem sikerült menteni az edzést', 'error');
      // A napló marad — a fent leállított piszkozat-mentés újra induljon
      draft.schedule();
      /* 409 a programnapra: egy szabály-javaslat vagy a ciklus jóváhagyása
         vár (pl. egy másik eszközön nyílt meg). A kártya a napló FÖLÉ kerül —
         a naplóhoz nem nyúlunk, a döntés után a befejezés újra megy. */
      if (err.status === 409 && editing.planId !== null) {
        api
          .getWorkoutTemplate()
          .then((template) => hooks.programTemplate?.(template))
          .catch(console.error);
      }
    } finally {
      finishBtn.disabled = false;
    }
  });
}
