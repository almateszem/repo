/**
 * Podium — izomcsoport-taxonómia és gyakorlat → izom leképezés
 * ------------------------------------------------------------------
 * A Recovery Engine csak akkor tud izomcsoportonként regenerációt becsülni,
 * ha meg tudja mondani, egy adott gyakorlat MELYIK izmot mennyire terhelte.
 * Ez a modul ezt a leképezést adja, két rétegben:
 *
 *   1. Katalógus (data.js `exerciseCatalog[].load`) — kézzel megadott
 *      hozzájárulási súlyok, összegük 1. Ez a pontos réteg.
 *   2. Kulcsszavas becslés — az edzésnaplóba szabad szöveggel is beírható
 *      gyakorlatnév (lásd normalizeExercises a server.js-ben), ezekhez a
 *      névből következtetünk.
 *
 * Ha egyik réteg sem talál, a gyakorlat NEM kerül egyetlen izomcsoporthoz sem
 * (üres load): beleszámít az általános terhelésbe és a CNS-be, de nem terhel
 * hamisan olyan izmot, amiről nem tudunk semmit.
 *
 * Nincs benne állapot és nem importál adatbázist — önmagában tesztelhető.
 */

/** A tizenkét izomcsoport kulcsa → magyar címke. A sorrend a felület sorrendje
    (felsőtest elöl, majd hátul fentről lefelé, végül az alsótest). */
export const MUSCLE_GROUPS = {
  chest: 'Mell',
  shoulders: 'Váll',
  biceps: 'Bicepsz',
  triceps: 'Tricepsz',
  traps: 'Trapéz',
  back: 'Hát',
  lowerBack: 'Alsó hát',
  core: 'Has / core',
  quads: 'Quad',
  hamstrings: 'Hamstring',
  glutes: 'Farizom',
  calves: 'Vádli',
};

export const MUSCLE_KEYS = Object.keys(MUSCLE_GROUPS);

/** 7/10 vagy afölötti fájdalom = tiltás: a csoport készenléte sapkát kap, az
    ajánlások és a tervek kihagyják, az összesített készenlét is korlátozott.
    Egy helyen kell igaznak lennie. A kliens párja: CI_PAIN_BLOCK
    (public/js/checkin/session.js). */
export const PAIN_BLOCK = 7;

/** A fájdalom felső korlátja a csoport készenlétén: 1-től egyenletesen
    csökken, és PAIN_BLOCK-nál éri el a tiltás 30-as értékét. Korábban a 6-os
    fájdalom semmit nem változtatott, a 7-es pedig egyből tiltott. */
export const painCeiling = (pain) => (pain >= PAIN_BLOCK ? 30 : 100 - 10 * pain);

/** Egy gyakorlat akkor számít az izomcsoport terhelőjének, ha a részesedés
    legalább ennyi — fáradtságra és kihagyásra ennél kisebbre nem figyelünk.
    A FÁJDALOMRA ez nem vonatkozik: ott bármekkora részesedés tilt. */
export const RELEVANT_LOAD = 0.2;

/** A gyakorlat elsődleges izomcsoportja: a legnagyobb súlyú a terhelésben. */
export function primaryGroup(load) {
  let best = null;
  for (const [group, share] of Object.entries(load)) {
    if (best === null || share > load[best]) best = group;
  }
  return best;
}

/** Regenerációs időállandó (nap) izomcsoportonként — a csillapítási görbe
    „felezési tempója". A kis izmok gyorsabban állnak helyre; a hamstring, a
    farizom és a törzs lassabban, mert jellemzően nagy eccentricus terhelést
    kapnak (nyújtott állapotban terhelődnek, ami több izomkárosodást okoz).
    Az alsó hát a széles hátnál lassabb: a gerincfeszítők a nehéz felhúzásban
    és a hajolt munkában folyamatos, statikus terhelést kapnak. */
export const TAU_BY_GROUP = {
  biceps: 1.5,
  triceps: 1.5,
  calves: 1.5,
  shoulders: 1.5,
  chest: 2.2,
  back: 2.2,
  traps: 2.2,
  quads: 2.2,
  lowerBack: 2.6,
  hamstrings: 3.0,
  glutes: 3.0,
  core: 3.0,
};

/** Kulcsszó → izom-hozzájárulás a szabad szöveggel beírt gyakorlatnevekhez.
    Sorrend SZÁMÍT: az első illeszkedő minta nyer, ezért a specifikusabb
    minták (pl. „ferde fekvenyomás") előbb állnak, mint az általánosak
    („nyomás"). A minták kisbetűsített, ékezet nélkülire normalizált néven
    futnak (lásd normalizeName), így „Felhúzás" és „felhuzas" is talál. */
const KEYWORD_MAP = [
  /* — Minták, amiket egy későbbi, általánosabb minta elnyelne —
     A felhúzás állig (upright row) és a vállvonogatás a „felhuz", illetve a
     „row" elé kell; a hátsó váll tárogatás a mell-tárogatás elé; a bolgár
     guggolás a guggolás elé. A súlyok a katalógus kurált soraiéval egyeznek
     („Felhúzás állig", „Vállvonogatás", „Bolgár kitörés"). */
  [/felhuzas.?allig|upright.?row/, { shoulders: 0.6, traps: 0.3, biceps: 0.1 }],
  [/shrug|vallvonogat/, { traps: 0.6, shoulders: 0.4 }],
  [
    /hatso.?vall|rear.?delt|face.?pull|forditott.?tarogat|reverse.?fly/,
    { shoulders: 0.7, back: 0.3 },
  ],
  [/kitores|lunge|bolgar|split.?squat/, { quads: 0.4, glutes: 0.4, hamstrings: 0.1, core: 0.1 }],

  // — Alsótest, összetett —
  [/roman|rdl|merev.?labu/, { hamstrings: 0.5, glutes: 0.3, lowerBack: 0.15, core: 0.05 }],
  [
    /felhuz|deadlift|huzas.?fold/,
    { hamstrings: 0.3, glutes: 0.25, lowerBack: 0.2, back: 0.15, core: 0.1 },
  ],
  [/pistol/, { quads: 0.6, glutes: 0.3, core: 0.1 }],
  [/hack.?gug+ol|elso.?gug+ol|front.?squat/, { quads: 0.6, glutes: 0.2, core: 0.2 }],
  [/gug+ol|squat/, { quads: 0.55, glutes: 0.25, core: 0.2 }],
  // A vádli a lábtoló ELŐTT: a „Vádliemelés lábtológépen" vádli.
  [/vadli|calf|labujjhegy/, { calves: 1 }],
  [/labtol|leg.?press|lab.?nyomas/, { quads: 0.7, glutes: 0.3 }],
  [
    /csipo.?tolas|hip.?th?rust|far.?hid|glute.?bridge/,
    { glutes: 0.7, hamstrings: 0.25, core: 0.05 },
  ],
  // A hamstring/nordic/glute ham curl a lenti általános `\bcurl` bicepsz-minta
  // elé kell, különben az nyerné el — ezek combhajlítás-változatok, nem kar.
  [/comb.?hajlit|leg.?curl|labhajlit|ham.?curl|hamstring.?curl|nordic/, { hamstrings: 1 }],
  [/comb.?nyujt|combfeszit|leg.?extension|labnyujt/, { quads: 1 }],

  // — Súlyemelő mozgások —
  [/\bclean\b|\bsnatch\b/, { hamstrings: 0.25, glutes: 0.25, quads: 0.2, traps: 0.2, back: 0.1 }],

  // — Mell —
  [/ferde.?fekvenyom|incline/, { chest: 0.65, shoulders: 0.2, triceps: 0.15 }],
  [
    /fekve.?nyom|bench|mell.?nyomas|mell.?gep|chest.?press/,
    { chest: 0.6, triceps: 0.25, shoulders: 0.15 },
  ],
  [/tolodzk|dip/, { chest: 0.5, triceps: 0.35, shoulders: 0.15 }],
  [/tarogat|tarazas|\bfly|keresztez|butterfly|pillango/, { chest: 0.9, shoulders: 0.1 }],
  [/fekvotamasz|push.?up/, { chest: 0.55, triceps: 0.25, shoulders: 0.15, core: 0.05 }],

  // — Hát —
  [/muscle.?up/, { back: 0.5, biceps: 0.2, chest: 0.15, triceps: 0.15 }],
  [/huzodzk|pull.?up|chin.?up/, { back: 0.7, biceps: 0.25, core: 0.05 }],
  [/lehuzas|lat.?pulldown|\blat.?huz/, { back: 0.75, biceps: 0.25 }],
  // A „row" csak szó elején: különben a „throw" és a „narrow" is evezés lenne
  [/evezes|\brow|hajolt/, { back: 0.7, biceps: 0.2, shoulders: 0.1 }],
  [/pulover|pullover/, { back: 0.7, chest: 0.2, triceps: 0.1 }],
  [/hiperextenzio|\bhyper|torok?emel/, { lowerBack: 0.4, hamstrings: 0.3, glutes: 0.3 }],

  // — Váll —
  [
    /arnold|vallbol.?nyom|vall.?nyom|overhead.?press|\bohp\b|military|katonai/,
    { shoulders: 0.65, triceps: 0.25, core: 0.1 },
  ],
  [/oldalemel|lateral.?raise/, { shoulders: 1 }],
  [/elolemel|front.?raise/, { shoulders: 1 }],

  // — Kar —
  /* A „curl" nem mindig karhajlítás: a curl-up és az ab curl hasizom-
     gyakorlat, a Jefferson curl a gerinc szegmentális hajlítása (súllyal,
     nyújtott lábbal). Az általános `\bcurl` bicepsz-minta elé kell őket
     tenni, különben 100% bicepsznek számítanának. */
  [/jefferson.?curl/, { lowerBack: 0.6, hamstrings: 0.3, core: 0.1 }],
  [/curl.?up|\bab.?curl|abdominal.?curl/, { core: 1 }],
  [/bicepsz|bicep|hajlitas.?sulyzo|kalapacs|hammer|\bcurl/, { biceps: 1 }],
  [/tricepsz|tricep|nyujtas.?kabel|homlok.?nyomas|skull/, { triceps: 1 }],
  [/alkar|forearm|csuklo/, { biceps: 1 }],

  // — Törzs —
  [/plank|deszka|holt.?bogar|dead.?bug/, { core: 1 }],
  // A minták ékezet nélküli, kisbetűs alakon futnak (lásd normalizeName) —
  // ezért itt sem szerepelhet ékezetes betű.
  [/felules|crunch|haspres|has.?gyakorlat|labemel|hasizom/, { core: 1 }],
  [/oblique|ferde.?has|orosz.?csavar|russian.?twist/, { core: 0.85, biceps: 0.08, triceps: 0.07 }],
  [/farmer/, { core: 0.6, biceps: 0.25, traps: 0.15 }],
];

/** Ékezet- és kisbetű-független alak a név-összevetéshez és a kulcsszó-
    illesztéshez („Fekvenyomás" → „fekvenyomas"). Azért kell exportálni, mert
    az exercise-advice.js is ezzel párosítja a fő emeléseket — így az ékezet nélkül
    beírt „guggolas" is felismerhető marad. */
export const normalizeName = (name) =>
  String(name ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // a szétbontott ékezet-jelek eldobása
    .trim();

/** A megadott súlyok megtisztítása: csak ismert izomkulcs, csak pozitív szám,
    és a végén 1-re normalizálva — így egy elgépelt katalógus-bejegyzés sem
    tudja aránytalanul felnagyítani vagy elnyelni egy gyakorlat terhelését. */
function normalizeLoad(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const clean = {};
  let total = 0;
  for (const [key, value] of Object.entries(raw)) {
    const weight = Number(value);
    if (!MUSCLE_KEYS.includes(key) || !Number.isFinite(weight) || weight <= 0) continue;
    clean[key] = weight;
    total += weight;
  }
  if (total === 0) return null;
  for (const key of Object.keys(clean)) clean[key] /= total;
  return clean;
}

/* A katalógus név-indexe. Korábban minden egyes gyakorlatnál végigfutott egy
   catalog.find(), ami az 1401 soros katalógus MINDEN elemére újra meghívta a
   normalizeName-et — hívásonként 1,69 ms, és a készenlét-számítás 28 napos
   ablakában minden gyakorlatra lefut. Ez tette ki a /api/dashboard 250 ms-ából
   a 234-et (üres katalógussal ugyanaz a számítás 5 ms volt).

   Az index katalógus-tömbönként egyszer épül fel, és WeakMap tartja: ha a
   hívó eldobja a tömböt, az index is felszabadul — a modul így állapotmentes
   marad kívülről nézve. A db.js egyazon katalógus-tömböt adja vissza minden
   kérésnél (getCollection cache), így a gyakorlatban egyszer épül fel.

   A tárolt érték a KÉSZ, 1-re normalizált súly-objektum (vagy null, ha a sor
   load-ja érvénytelen). Ezt közösen adjuk vissza minden hívónak, tehát az
   eredményt módosítani TILOS — a recovery.js csak olvassa. */
const loadIndexCache = new WeakMap();

function catalogLoadIndex(catalog) {
  let index = loadIndexCache.get(catalog);
  if (index) return index;

  index = new Map();
  for (const item of catalog) {
    const key = normalizeName(item?.name);
    // Az első találat nyer, ahogy a korábbi catalog.find() esetén is — a
    // kurált sorok elöl állnak, a névütközésnél ezek maradnak érvényben.
    if (key && !index.has(key)) index.set(key, normalizeLoad(item?.load));
  }
  loadIndexCache.set(catalog, index);
  return index;
}

/**
 * Egy gyakorlatnév → izom-hozzájárulások ({ quads: 0.55, … }, összegük 1),
 * vagy üres objektum, ha egyik réteg sem ismerte fel.
 *
 * A visszaadott objektum megosztott (ld. a fenti index), ezért csak olvasni
 * szabad.
 *
 * @param {string} name    a naplózott gyakorlat neve (katalógusból vagy kézzel)
 * @param {Array}  catalog a data.js exerciseCatalog tömbje (opcionális)
 */
export function resolveExerciseLoad(name, catalog = []) {
  const normalized = normalizeName(name);
  if (!normalized) return {};

  // 1. réteg: pontos katalógus-találat (a névegyezés ékezet-független).
  // A null érték is találat abban az értelemben, hogy a sor létezik, de a
  // load-ja érvénytelen — ilyenkor a korábbi viselkedés szerint a kulcsszavas
  // rétegre esünk vissza, nem a következő azonos nevű sorra.
  const fromCatalog = catalogLoadIndex(catalog).get(normalized);
  if (fromCatalog) return fromCatalog;

  // 2. réteg: kulcsszavas becslés a névből
  for (const [pattern, load] of KEYWORD_MAP) {
    if (pattern.test(normalized)) return normalizeLoad(load) || {};
  }

  return {}; // ismeretlen — csak az általános terhelésbe és a CNS-be számít
}

/** Nevük alapján alapgyakorlatnak tűnnek, de könnyű vagy izolációs mozgások:
    a „Felhúzás állig" (upright row) a felhúzás, a sissy squat a guggolás
    felárát kapta. */
const NOT_AXIAL = /felhuzas.?allig|upright.?row|sissy|nyujtas|vadli/;

/** Igaz, ha a gyakorlat axiálisan terhelt, nagy összetett emelés (guggolás,
    felhúzás, állva végzett nyomás, fekvenyomás). Ezek viselik a legnagyobb
    idegrendszeri költséget, ezért a CNS-becslés külön kezeli őket. */
export function isAxialLift(name) {
  const normalized = normalizeName(name);
  if (NOT_AXIAL.test(normalized)) return false;
  return /gug+ol|squat|felhuz|deadlift|roman|rdl|fekvenyom|bench|vallbol.?nyom|overhead.?press|\bohp\b|military|push.?press|katonai|rack.?pull|jo reggelt|good.?morning/.test(
    normalized,
  );
}

/** Excentrikus jelleg szerinti szorzó a lassú (károsodási) tárolóhoz.
    Edzetteknél a különbség kicsi, ezért csak négy osztály van; a kutatási
    háttér a reports/Izomfáradtság modell kalibráció.md-ben. */
const ECCENTRIC_CLASSES = [
  [1.5, /nordic|nordikus/],
  [0.6, /\bszan|\bsled|prowler/],
  [
    1.2,
    /roman|\brdl\b|merev labu|merev labas|jo reggelt|good ?morning|kitores|lunge|bolgar|bulgarian|deficit|rezsutos padon hajlitas|dontott padon.*(hajlitas|curl)|incline.*curl|fej mogotti|fej (feletti|folotti).*(nyujtas|tricepsz)|overhead.*(extension|tricep)|negativ|excentrikus/,
  ],
];

export function eccentricClass(name) {
  const normalized = normalizeName(name);
  for (const [factor, pattern] of ECCENTRIC_CLASSES) {
    if (pattern.test(normalized)) return factor;
  }
  return 1;
}

/** Egy üres, minden izomcsoportot tartalmazó számláló-objektum ({ chest: 0, … }).
    A terhelés-összegzők ebből indulnak, hogy sosem legyen hiányzó kulcs. */
export const emptyMuscleMap = () => Object.fromEntries(MUSCLE_KEYS.map((key) => [key, 0]));

/** A 9 → 12 csoportos váltásnál felbontott régi kulcsok és az utódaik. A
    `back` a saját utódja is: a széles hát kulcsa megmaradt. */
const LEGACY_SPLIT = {
  arms: ['biceps', 'triceps'],
  back: ['back', 'traps', 'lowerBack'],
};

/** Egy régi (9 csoportos) izomláz- vagy fájdalom-térkép átírása: a felbontott
    kulcs értéke MINDEN utódra átmásolódik. Ütközésnél a nagyobb érték nyer —
    a fájdalom-tiltás így sosem vész el. A többi kulcs (a `general` is)
    változatlan. A db.js 2-es séma-migrációja használja.

    A `keys` szűkíti, MELYIK régi kulcsot bontjuk: a check-in végpont csak az
    `arms`-ot (ld. server.js → normalizeMuscleMap), a többi kulcs — a `back`
    is — változatlanul megy át. */
export function splitLegacyMuscleMap(map, keys = Object.keys(LEGACY_SPLIT)) {
  if (!map || typeof map !== 'object') return {};
  const out = {};
  const put = (key, value) => {
    out[key] = key in out ? Math.max(out[key], value) : value;
  };
  for (const [key, value] of Object.entries(map)) {
    const heirs = keys.includes(key) ? LEGACY_SPLIT[key] : [key];
    for (const heir of heirs) put(heir, value);
  }
  return out;
}
