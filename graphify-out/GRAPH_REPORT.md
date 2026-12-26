# Graph Report - repo  (2026-12-26)

## Corpus Check
- 330 files · ~432,518 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 19 file(s) not represented in the graph (top: .css 14, (none) 3, .pptx 1)

## Summary
- 2746 nodes · 7592 edges · 141 communities (120 shown, 21 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 239 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c439dc66`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- setupProgramBuilder
- elementFor
- 5. Megjegyzések a kódbázis-átrendezési tervhez
- sets-view.js
- build-exdb.js
- Workout-picker page
- body-back.svg (back figure line drawing)
- server/coaching.js
- package.json
- init.js
- seed-demo.js
- catalog-search.js
- ref_node_path
- workout.js
- program.js
- server/recovery.js
- api.test.js
- routes/programs.js
- http/session.js
- muscles.js
- client.js
- routes/training.js
- Közepes
- recovery.test.js
- ref_node_test
- cloneTemplate
- formatNumber
- recovery/recovery.js
- cookieFrom
- routes/coach.js
- recovery-calibration.test.js
- FitTrack Pro README
- records.js
- training-load.js
- recovery-view.js
- routes/nutrition.js
- index.js
- program.js
- timezone.test.js
- users.test.js
- router.js
- server/plan-week.js
- .prettierrc.json
- createBodyMap
- dom.js
- notif-categories.test.js
- server.js
- TEENDOK.txt (to-do list)
- showToast
- dashboard.js
- Check-in page
- Coach page
- Plans / plan-builder pages
- Workout page
- db/training.js
- FakeElement
- Kódbázis-átrendezés — tervdokumentum
- api.js
- shortcuts-guard.test.js
- Fájlszerkezet (cél)
- run
- workout-body.js
- server/program-run.test.js
- ITDK-dokumentáció: előlap, főfejezet-szerkezet, szakirodalom, rezümé — terv
- scripts
- errors.test.js
- DOKUMENTACIO-ITDK.md
- **4.5.2 API végpontok**
- paged-list.test.js
- server/recovery-backtest.js
- fetch-exdb-media.js
- catalog.js
- exdb.map.js
- ownership-sweep.test.js
- check-imports.js
- services/program-run.js
- Review Focus
- exercise-advice.js
- check-exports.js
- **4\. Eredmények**
- nutrition-goal-revert.test.js
- **3\. Szakirodalmi áttekintés**
- **4.2 Rendszerterv**
- **4.3 Adatbázis**
- **4.7 Telepítés és üzemeltetés**
- devDependencies
- startup.test.js
- session-plan.js
- **4.10 Csapatmunka**
- **4.4 Felhasználói felület**
- shared/plan-week.js
- dashboard.test.js
- api-request.test.js
- **4.6 Frontend**
- **4.9 Forráskód és projektstruktúra**
- autosave.test.js
- cloneTemplate
- modal-stack.test.js
- index.html (SPA shell)
- Exercise-picker page
- Nutrition page
- Recovery page
- Fájlszerkezet
- Blokkos, automatikusan progresszáló edzésprogramok — terv
- Podium — az ITDK-előadás szövege
- workout.js
- recovery-inputs.test.js
- nutrition-stale.test.js
- tmExercises
- plan-builder.js
- recovery-rules.test.js
- popup-menu.js
- A javítási menetrend (minden talált hibára)
- server/plan-week.test.js
- program-step-back.test.js
- training-flow-safety.test.js
- Podium – teljes hibakeresés, 2. kör
- style-rules.test.js
- program-draft-flow.test.js
- Podium – új kinézet (reszponzív redesign)
- scripts/recovery-backtest.js
- program-rules-no-sets.test.js
- programs-api.test.js
- after-save-errors.test.js
- recovery-review.test.js
- 1. Blokkos program
- readSetRow
- createReturnRefresh
- coach.test.js
- recovery-model.test.js
- decimal-comma.js
- bodyweight-records.test.js
- program-structure.test.js
- coach-client-refresh.test.js
- coach-unlink-comments.test.js
- security.test.js
- tap-and-scroll-lock.test.js
- exercise-notes-delete.test.js
- szamitasok.test.js

## God Nodes (most connected - your core abstractions)
1. `showToast()` - 86 edges
2. `register()` - 84 edges
3. `installFakeDom()` - 55 edges
4. `init()` - 53 edges
5. `computeReadiness()` - 53 edges
6. `formatNumber()` - 50 edges
7. `setupProgramBuilder()` - 48 edges
8. `cloneTemplate()` - 47 edges
9. `register()` - 44 edges
10. `navigate()` - 41 edges

## Surprising Connections (you probably didn't know these)
- `- [x] T2 — Holtpont a 7B feladatnál` --references--> `init()`  [INFERRED]
  HIBALISTA.md → public/js/app/init.js
- `Task 7: Kliens-modell (tiszta függvények)` --references--> `formulaLabel()`  [INFERRED]
  docs/superpowers/plans/2026-11-11-blokkos-programok.md → public/js/program/program-model.js
- `- [ ] H21 — Az adat-exportból több saját adat kimarad (KICSI)` --references--> `getSnapshot()`  [INFERRED]
  HIBALISTA-2.md → server/db/accounts.js
- `A tervező döntései (felülbírálhatók)` --references--> `ensureColumns()`  [INFERRED]
  docs/superpowers/specs/2026-11-12-kodbazis-atrendezes-design.md → server/db/migrations.js
- `- [x] T11 — Gazdátlan elemek` --references--> `createIndexes()`  [INFERRED]
  HIBALISTA.md → server/db/schema.js

## Import Cycles
- 2-file cycle: `server/services/program-run.js -> server/services/session-plan.js -> server/services/program-run.js`
- 2-file cycle: `server/db/body.js -> server/db/training.js -> server/db/body.js`
- 3-file cycle: `server/db/accounts.js -> server/db/training.js -> server/db/coaching.js -> server/db/accounts.js`
- 4-file cycle: `server/db/accounts.js -> server/db/body.js -> server/db/training.js -> server/db/coaching.js -> server/db/accounts.js`

## Hyperedges (group relationships)
- **SPA pages in index.html** — public_index_page_recovery, public_index_page_workout, public_index_page_nutrition, public_index_page_plans, public_index_page_checkin, public_index_page_coach [EXTRACTED 1.00]

## Communities (141 total, 21 thin omitted)

### Community 0 - "setupProgramBuilder"
Cohesion: 0.05
Nodes (114): Task 8: A programozó oldal — sorszerkesztő, Task 9: Képletkészítő ablak, addDay(), addExercise(), addRule(), addSet(), addWeek(), applyDrop() (+106 more)

### Community 1 - "elementFor"
Cohesion: 0.05
Nodes (31): CHARTS, looked, lookedAll, reset(), elementFor(), name, scanWhile(), settle() (+23 more)

### Community 2 - "5. Megjegyzések a kódbázis-átrendezési tervhez"
Cohesion: 0.05
Nodes (40): 2. Adat és szerver, 3. Felület és használat, 4. Apróságok és megfigyelések, 5. Megjegyzések a kódbázis-átrendezési tervhez, 6. Ütközés-vizsgálat és javítási sorrend (2026-11-17), 7. Ami kimaradt, Javasolt sorrend, Kockázat, ha nem figyelünk — nem ütközés, de felboríthat dolgokat (+32 more)

### Community 3 - "sets-view.js"
Cohesion: 0.14
Nodes (27): addedWeight, bodyweightFactors, isAddedWeight(), isPerHand(), perHand, promoteFirstSetToWarmup(), applyIntensity(), applySetType() (+19 more)

### Community 4 - "build-exdb.js"
Cohesion: 0.13
Nodes (24): buildPhraseMap(), collapseVariants(), __dirname, EQUIPMENT_RANK, equipmentRank(), loadSource(), main(), matchCuratedBySuffix() (+16 more)

### Community 7 - "server/coaching.js"
Cohesion: 0.11
Nodes (40): adherence(), adherenceBreakdown(), adherenceTrend(), athleteAlert(), athleteRating(), buildAthleteCard(), cardioMinutes(), dayScore() (+32 more)

### Community 8 - "package.json"
Cohesion: 0.15
Nodes (14): dependencies, express@^4.21.2, @zxing/library@^0.21.3, description, engines, node, name, overrides (+6 more)

### Community 9 - "init.js"
Cohesion: 0.07
Nodes (47): 4. feladat: Navsáv / navkarika választó, init(), setupAuthGate(), setupNavRing(), setupNotifications(), applyPhoneNav(), getPhoneNav(), setPhoneNav() (+39 more)

### Community 10 - "seed-demo.js"
Cohesion: 0.08
Nodes (74): 18. feladat: A `seed-demo.js` szétbontása szereplőnként, 6.3 A demó-adat, ACC_LOAD, accessorySets(), account(), argToday, BENCE, BENCE_DAYS (+66 more)

### Community 11 - "catalog-search.js"
Cohesion: 0.16
Nodes (14): createCatalogSearch(), DEFAULT_LIMIT, matches(), nameRank(), queryWords(), searchIn(), toExerciseCard(), normalizedFactors (+6 more)

### Community 12 - "ref_node_path"
Cohesion: 0.03
Nodes (52): DEMO_DB, __dirname, html, html, CSS_DIR, JS_DIR, workDir, workDir (+44 more)

### Community 13 - "workout.js"
Cohesion: 0.17
Nodes (18): api, busyOperations, loadedScripts, prefs, unboundPrefs, bindFinish(), bindHistoryActions(), dateParts() (+10 more)

### Community 14 - "program.js"
Cohesion: 0.10
Nodes (30): Task 3: Szabály-modul, - [x] P1 — A szabályok olyan gyakorlatra is lefutnak, amiből nem volt szett, evalFormula(), formulaText(), hu(), MissingValueError, OP_SIGN, OPS (+22 more)

### Community 15 - "server/recovery.js"
Cohesion: 0.17
Nodes (29): painCeiling(), clamp01(), num(), ABS_GROUP_REF, adaptedRef(), blendRef(), cnsReadiness(), COMPONENT_LABELS (+21 more)

### Community 16 - "api.test.js"
Cohesion: 0.12
Nodes (9): gyakorlat(), login(), register(), ciklusHet(), NAPNEVEK, offStub, offStub, register() (+1 more)

### Community 17 - "routes/programs.js"
Cohesion: 0.14
Nodes (31): Task 5: Futtatás — `program-run` szolgáltatás és a mai edzés, immediateTransaction(), addProgramPlan(), addTrainingMax(), getTrainingMaxes(), getTrainingMaxHistory(), getTrueMaxes(), initProgramState() (+23 more)

### Community 18 - "http/session.js"
Cohesion: 0.09
Nodes (62): 9–16. feladat: A többi funkció átköltöztetése, accountFailureKey(), clearFailures(), createSessionToken(), failures, hashPassword(), hashToken(), isLockedOut() (+54 more)

### Community 19 - "muscles.js"
Cohesion: 0.12
Nodes (20): layoffOf(), catalogLoadIndex(), ECCENTRIC_CLASSES, KEYWORD_MAP, LEGACY_SPLIT, loadIndexCache, MUSCLE_GROUPS, MUSCLE_KEYS (+12 more)

### Community 20 - "client.js"
Cohesion: 0.09
Nodes (52): CLIENT_TABS, setupClientView(), render(), renderNutrition(), renderOverview(), renderPlanTab(), sinceText(), CLIENT_STATUS (+44 more)

### Community 21 - "routes/training.js"
Cohesion: 0.14
Nodes (33): Task 1: Fix kiindulópont, isPerHand(), addWeightEntry(), deleteMeasurement(), deleteWeightEntry(), getCheckin(), getMeasurements(), recomputeAfterWeightChange() (+25 more)

### Community 22 - "Közepes"
Cohesion: 0.07
Nodes (28): Döntésre vár, Gyanúk, - [ ] H21 — Az adat-exportból több saját adat kimarad (KICSI), Kicsi, Közepes, Nem volt vizsgálható, Podium — hibalista, 2. kör, - [x] H10 — Bontott kapcsolat szálánál átmeneti hibát írt az app (+20 more)

### Community 23 - "recovery.test.js"
Cohesion: 0.14
Nodes (20): BASE_WEIGHTS, benchDays(), checkinDays(), dateAgo(), exercise(), fiveByFive(), fullCheckin(), HARD_LEG_DAY (+12 more)

### Community 24 - "ref_node_test"
Cohesion: 0.06
Nodes (21): nav, posts, SULT_CSIRKE, detail, list, labels, DATA, elements (+13 more)

### Community 25 - "cloneTemplate"
Cohesion: 0.11
Nodes (41): setOnboardingLock(), ci, CI_BASE_STEPS, CI_GATES, CI_MAP_MODES, CI_READINESS_VERDICTS, CI_SCALE_STEPS, ciCountedSteps() (+33 more)

### Community 26 - "formatNumber"
Cohesion: 0.12
Nodes (25): CI_SLEEP_PRESETS, CI_WEIGHT_PRESET_OFFSETS, ciClamp(), ciWeightReference(), renderSleep(), commitSleep(), renderWeight(), commitWeight() (+17 more)

### Community 27 - "recovery/recovery.js"
Cohesion: 0.13
Nodes (23): measurementHistory(), measurements, measurementSites, refreshMeasurements(), renderMeasurements(), setMeasurements(), numberFieldValue(), setupRecovery() (+15 more)

### Community 28 - "cookieFrom"
Cohesion: 0.15
Nodes (14): register(), register(), register(), register(), register(), cookie, BAD_DAY, bench() (+6 more)

### Community 29 - "routes/coach.js"
Cohesion: 0.09
Nodes (59): streakFromDates(), shiftDate(), findUserByUsername(), getUser(), toPublicUser(), toUser(), getWeightLogSince(), acceptCoachInvite() (+51 more)

### Community 30 - "recovery-calibration.test.js"
Cohesion: 0.26
Nodes (12): curve(), dayOf(), ex(), legDay(), pad(), powerSession(), readinessOn(), sets() (+4 more)

### Community 31 - "FitTrack Pro README"
Cohesion: 0.50
Nodes (5): FitTrack Pro README, Check-in (two fill paths), Coach-athlete relationship (consent-based), Deployment (persistent volume, trust proxy), Recovery Engine (readiness)

### Community 32 - "records.js"
Cohesion: 0.13
Nodes (26): bodyweightFactors, effectiveLoad(), factorOf(), isBodyweightExercise(), VARIANT_FACTORS, AGE_FACTORS, ageFactor(), BODYWEIGHT_RANGE (+18 more)

### Community 33 - "training-load.js"
Cohesion: 0.12
Nodes (30): daysAgo(), eccentricClass(), emptyMuscleMap(), buildNoveltyIndex(), CARDIO_CNS_INTENSITIES, CARDIO_MUSCLE_UNITS, cardioMuscleUnits(), cardioSetAU() (+22 more)

### Community 34 - "recovery-view.js"
Cohesion: 0.15
Nodes (25): CNS_EXHAUSTED_BELOW, componentSummary(), dashboardQuote(), DETAILS_ON_RECOVERY, HELD_BACK_VERDICTS, MAP_COLUMNS, muscleNote(), RC_SPARE_BELOW (+17 more)

### Community 35 - "routes/nutrition.js"
Cohesion: 0.07
Nodes (69): parseNames(), parsePageParams(), addCustomFood(), addNutritionEntry(), addWaterEntry(), clearOwnNutritionGoal(), clearWaterGoal(), countCoachMeals() (+61 more)

### Community 36 - "index.js"
Cohesion: 0.10
Nodes (31): 5. feladat: `server/core/db` — indítási fázisok, Közös recept: „funkció átköltöztetése” (a 7–16. feladat ezt használja), buildFoodCatalog(), data, assertNoUndefined(), closeDatabase(), configureConnection(), db (+23 more)

### Community 37 - "program.js"
Cohesion: 0.17
Nodes (20): - [x] P7 — A 0 ismétléses AMRAP-szett elveszti a jelzőjét, EXERCISE_NAME_MAX, MAX_SETS_PER_EXERCISE, WORKOUT_NAME_MAX, checkAgainstLogLimits(), CMP_OPS, fail(), intIn() (+12 more)

### Community 38 - "timezone.test.js"
Cohesion: 0.36
Nodes (6): format(), lastWorkoutDate(), pad(), request(), SERVER_TODAY, shift()

### Community 39 - "users.test.js"
Cohesion: 0.10
Nodes (11): html, html, PUBLIC_DIR, roots, annaFood, annaPlan, annaWorkout, belaPlan (+3 more)

### Community 40 - "router.js"
Cohesion: 0.14
Nodes (19): currentPage(), PAGE_ICONS, PAGE_TITLES, pageFromHash(), pageSection(), pageShowHandlers, setupRouter(), showPage() (+11 more)

### Community 41 - "server/plan-week.js"
Cohesion: 0.17
Nodes (19): isWorkSet(), mondayOf(), volumeCharts(), volumeTrend(), daysBetween(), formatDate(), parseDate(), shiftDayKey() (+11 more)

### Community 42 - ".prettierrc.json"
Cohesion: 0.40
Nodes (4): arrowParens, printWidth, singleQuote, trailingComma

### Community 43 - "createBodyMap"
Cohesion: 0.14
Nodes (22): clamp(), createBodyMap(), bindRegion(), clearValue(), paintRegion(), renderRows(), renderStage(), restoreFocus() (+14 more)

### Community 44 - "dom.js"
Cohesion: 0.16
Nodes (20): 3. feladat: Navigáció és fejléc, animateCoachRatings(), refreshNavRing(), coachBadgeCounts(), createChatController(), acknowledge(), load(), feedNotice() (+12 more)

### Community 45 - "notif-categories.test.js"
Cohesion: 0.43
Nodes (4): buildNotifications(), coachTarget(), NOTIF_CATEGORY, preview()

### Community 46 - "server.js"
Cohesion: 0.14
Nodes (13): purgeBarcodeCache(), CSP, securityHeaders(), isSecureRequest(), createRateLimiter(), parseTrustProxy(), app, deps (+5 more)

### Community 48 - "showToast"
Cohesion: 0.13
Nodes (31): navigate(), onPageShow(), finish(), setupNutrition(), openPortionEditor(), afterProgramChange(), planCardEl(), plansData (+23 more)

### Community 49 - "dashboard.js"
Cohesion: 0.14
Nodes (27): lockReadinessWidth(), migrateLocalName(), paintCharts(), paintDashboard(), paintTodayToggle(), paintUserName(), refreshDailyStats(), refreshDashboardIfStale() (+19 more)

### Community 54 - "db/training.js"
Cohesion: 0.22
Nodes (18): weightForDate(), transaction(), deleteWorkout(), findRepeatedWorkout(), getExerciseMax(), getUserPlans(), getWorkout(), insertWorkoutOnce() (+10 more)

### Community 56 - "Kódbázis-átrendezés — tervdokumentum"
Cohesion: 0.11
Nodes (17): 10. Kockázatok, 1. Miért, 2. Sikerkritérium, 3. Célok, nem-célok, anti-célok, 4. Kényszerek, 5. Döntések, 6.1 Egy funkciómappa szerződése, 6.2 Az `index.html` összefűzése (+9 more)

### Community 57 - "api.js"
Cohesion: 0.20
Nodes (15): authRequest(), clientDate(), del(), getJson(), getJsonCached(), getJsonDetailed(), handleUnauthorized(), postJson() (+7 more)

### Community 58 - "shortcuts-guard.test.js"
Cohesion: 0.17
Nodes (6): created, event, keyListeners, press(), event, target()

### Community 59 - "Fájlszerkezet (cél)"
Cohesion: 0.12
Nodes (15): 0. feladat: Beolvasztás, alapértékek, sorvégek és formázás (2026-11-17: T4, T6), 17. feladat: A `server/db.js` shim megszüntetése, 19. feladat: Oldal-összefűzés (`server/core/page.js`), 1. feladat: Ág, alapvonal és db-dump eszköz, 20. feladat: Az `index.html` szétbontása a funkciómappákba, 21. feladat: Takarítás, dokumentáció, végső ellenőrzés, 2. feladat: A gyökér rendbetétele, 3. feladat: `server/core/lib` és `server/core/http` (tiszta segédmodulok) (+7 more)

### Community 60 - "run"
Cohesion: 0.22
Nodes (13): compositeFrag(), CONFIG, mountBackgroundWaves(), run(), adapt(), frame(), initGL(), pickFieldFormat() (+5 more)

### Community 61 - "workout-body.js"
Cohesion: 0.13
Nodes (23): - [x] A1 — Nincs felső korlát a súlyra és az ismétlésre, DEFAULT_INTENSITY, DEFAULT_LOG_MODE, DURATION_NAME_PATTERNS, INTENSITY_KEYS, INTENSITY_LEVELS, LOG_MODES, normalizeDuration() (+15 more)

### Community 62 - "server/program-run.test.js"
Cohesion: 0.21
Nodes (10): activate(), BURNOUT, D(), num(), PAIN, pctTm(), program(), setup() (+2 more)

### Community 63 - "ITDK-dokumentáció: előlap, főfejezet-szerkezet, szakirodalom, rezümé — terv"
Cohesion: 0.15
Nodes (12): A készítőre bízott döntések, Anti-célok (ettől lenne rossz, még ha „kész” is), Az új fejezetek tartalma, Célok, Ellenőrzés, Hivatkozási formátum, ITDK-dokumentáció: előlap, főfejezet-szerkezet, szakirodalom, rezümé — terv, Nem cél (+4 more)

### Community 64 - "scripts"
Cohesion: 0.14
Nodes (14): scripts, dev, exdb:build, exdb:media, format, format:check, graph, lint (+6 more)

### Community 65 - "errors.test.js"
Cohesion: 0.24
Nodes (8): 6. feladat: A `server.js` a jegyzékben szereplő funkciókra áll át, plusz az őr-teszt, apiErrorHandler(), clientMessage(), guardAsyncRoutes(), guardHandler(), installProcessGuards(), ROUTE_METHODS, startApp()

### Community 66 - "DOKUMENTACIO-ITDK.md"
Cohesion: 0.17
Nodes (11): **1.1 A projekt célja**, **1.2 Megoldandó problémák**, **1.3 Célfelhasználó csoport**, **1.4 Fő funkciók listája**, **1\. Bevezetés**, **2\. Célkitűzés**, **5.1 Következtetések**, **5.2 Javaslatok** (+3 more)

### Community 67 - "**4.5.2 API végpontok**"
Cohesion: 0.17
Nodes (12): **4.5.1 Szerver felépítése**, **4.5.2 API végpontok**, **4.5.3 Hitelesítés / jogosultságkezelés**, **4.5.4 Hibakezelés**, **4.5 Backend**, **a) Hitelesítés**, **b) Fiók és profil**, **c) Katalógus és ételek** (+4 more)

### Community 68 - "paged-list.test.js"
Cohesion: 0.23
Nodes (8): createPagedQuery(), load(), deferred(), fakeElement(), fakeFetch(), fakeObserverEnv(), env, setup()

### Community 69 - "server/recovery-backtest.js"
Cohesion: 0.17
Nodes (21): engineBaseLoad(), exerciseReadiness(), recommend(), clamp(), mean(), median(), epley1RM(), estimate1RM() (+13 more)

### Community 70 - "fetch-exdb-media.js"
Cohesion: 0.27
Nodes (9): __dirname, fetchOne(), main(), mediaPaths(), ROOT, runPool(), TARGET_DIR, exdbExercises (+1 more)

### Community 71 - "catalog.js"
Cohesion: 0.21
Nodes (12): buildExerciseCatalog(), MEDIA_ROOT, validateExercises(), withAvailableMedia(), exercises, GROUPS, RENAMED_FROM, FOOD_GROUPS (+4 more)

### Community 72 - "exdb.map.js"
Cohesion: 0.18
Nodes (10): BODY_PART_TO_GROUP, CARDIO_FALLBACK_LOAD, COMPOUND_PATTERNS, deriveTag(), EQUIPMENT_LABEL_HU, ISOLATION_FIRST_PATTERNS, ISOLATION_PATTERNS, MOBILITY_PATTERNS (+2 more)

### Community 73 - "ownership-sweep.test.js"
Cohesion: 0.10
Nodes (15): EXERCISES, id, L, MEAL, NOT_OWNED, P, PROGRAM, REFERENCE (+7 more)

### Community 74 - "check-imports.js"
Cohesion: 0.33
Nodes (8): cache, DIRS, exportsOf(), missingImports(), relative(), ROOT, stripComments(), walk()

### Community 75 - "services/program-run.js"
Cohesion: 0.21
Nodes (26): Kiegészítés kell: F1 „Előző nap", getLatestWeight(), getCycleWorkouts(), getProgramState(), setProgramPos(), tagProgramWorkout(), untagProgramWorkouts(), buildDayWorkout() (+18 more)

### Community 76 - "Review Focus"
Cohesion: 0.22
Nodes (8): Global Constraints, ITDK-dokumentáció Implementation Plan, Review Focus, Task 1: Váz és ellenőrző, Task 2: Szakirodalmi áttekintés (3.) és irodalomjegyzék (6.), Task 3: Célkitűzés (2.), az Eredmények bevezetője (4.), Következtetések és Javaslatok (5.1–5.2), Task 4: Rezümé, Task 5: Átadás

### Community 77 - "exercise-advice.js"
Cohesion: 0.12
Nodes (25): LAYOFF_STEPS, LOW_MUSCLE_READINESS, MAIN_LIFTS, PLATE_STEPS_KG, reduceWeight(), weightReduction(), workingMuscles(), PAIN_BLOCK (+17 more)

### Community 78 - "check-exports.js"
Cohesion: 0.33
Nodes (7): exportedNames(), REFERENCE_DIRS, ROOT, SOURCE_DIRS, stripComments(), unusedExports(), walk()

### Community 79 - "**4\. Eredmények**"
Cohesion: 0.25
Nodes (8): **4.1.1 Funkcionális követelmények**, **4.1.2 Felhasználói szerepkörök**, **4.1 Követelmények**, **4.8.1 Tesztelési stratégia**, **4.8.2 Tesztesetek**, **4.8.3 Automatizált tesztek**, **4.8 Tesztelés**, **4\. Eredmények**

### Community 80 - "nutrition-goal-revert.test.js"
Cohesion: 0.25
Nodes (4): calls, DEFAULT, OWN, revertBtn

### Community 81 - "**3\. Szakirodalmi áttekintés**"
Cohesion: 0.33
Nodes (6): **3.1 Meglévő megoldások**, **3.2 Fejlesztői környezet és szoftverek**, **3.3 Adatforrások**, **3.4 Szakmai módszerek**, **3.5 Mesterséges intelligencián alapuló segédeszköz**, **3\. Szakirodalmi áttekintés**

### Community 82 - "**4.2 Rendszerterv**"
Cohesion: 0.33
Nodes (6): **4.2.1 Architektúra**, **4.2.2 A rendszer komponensei**, **4.2.3 Kommunikáció a komponensek között**, **4.2.4 REST API**, **4.2.5 Alkalmazott technológiák**, **4.2 Rendszerterv**

### Community 83 - "**4.3 Adatbázis**"
Cohesion: 0.33
Nodes (6): **4.3.1 Adatmodell**, **4.3.2 ER-diagram**, **4.3.3 Táblák részletes leírása**, **4.3.4 Kapcsolatok**, **4.3.5 Adatbázis létrehozása / dump**, **4.3 Adatbázis**

### Community 84 - "**4.7 Telepítés és üzemeltetés**"
Cohesion: 0.33
Nodes (6): **4.7.1 Szükséges környezet**, **4.7.2 Telepítés**, **4.7.3 Konfiguráció**, **4.7.4 Adatbázis létrehozása**, **4.7.5 Indítás**, **4.7 Telepítés és üzemeltetés**

### Community 85 - "devDependencies"
Cohesion: 0.18
Nodes (12): GENERATED, devDependencies, eslint@^10.10.0, eslint-config-prettier@^10.1.8, @eslint/js@^10.0.1, globals@^17.12.0, prettier@^3.9.6, eslint (+4 more)

### Community 87 - "session-plan.js"
Cohesion: 0.12
Nodes (28): Blokkos programok — első szakasz — megvalósítási terv, Fájlszerkezet, Global Constraints, Review Focus, Task 2: Vizsgáló példány és a kész heti nap próbája, Súlyos, - [x] H1 — A befejezett heti nap új edzésként jön vissza, és másodszor is naplózható, - [x] H25 — Éjfél után a laphoz visszatérve eltűnt a megkezdett edzés (+20 more)

### Community 88 - "**4.10 Csapatmunka**"
Cohesion: 0.40
Nodes (5): **4.10.1 Csapattagok**, **4.10.2 Feladatmegosztás**, **4.10.3 Használt projektmenedzsment eszközök**, **4.10.4 Saját feladat / hozzájárulás**, **4.10 Csapatmunka**

### Community 89 - "**4.4 Felhasználói felület**"
Cohesion: 0.40
Nodes (5): **4.4.1 Képernyők**, **4.4.2 Navigáció**, **4.4.3 Reszponzív működés**, **4.4.4 Felhasználói szerepkörök**, **4.4 Felhasználói felület**

### Community 90 - "shared/plan-week.js"
Cohesion: 0.26
Nodes (15): weekText(), weekStrip(), cycleDay(), dayAdjective(), dayEntry(), dayLabel(), dayLetter(), dayNumber() (+7 more)

### Community 91 - "dashboard.test.js"
Cohesion: 0.50
Nodes (3): elementFor(), elements, fakeElement()

### Community 93 - "**4.6 Frontend**"
Cohesion: 0.50
Nodes (4): **4.6.1 Felépítés**, **4.6.2 Fontosabb funkciók**, **4.6.3 API használata**, **4.6 Frontend**

### Community 94 - "**4.9 Forráskód és projektstruktúra**"
Cohesion: 0.50
Nodes (4): **4.9.1 Repository**, **4.9.2 Könyvtárstruktúra**, **4.9.3 Fontosabb modulok**, **4.9 Forráskód és projektstruktúra**

### Community 96 - "cloneTemplate"
Cohesion: 0.22
Nodes (18): GOAL_RANGE, macroText(), scaleFood(), setupCoachMeals(), addItemRow(), closeForm(), mealRow(), openForm() (+10 more)

### Community 97 - "modal-stack.test.js"
Cohesion: 0.29
Nodes (6): focusable(), keyListeners, makeModal(), pressKey(), event, trigger

### Community 102 - "Fájlszerkezet"
Cohesion: 0.11
Nodes (17): 10. feladat: Edző, 11. feladat: Profil, 12. feladat: Folyamat-oldalak, 13. feladat: Belépő, ablakok, értesítések, 14. feladat: Takarítás és záró ellenőrzés, 1. feladat: Védőháló, 2. feladat: Közös alap, 5. feladat: Áttekintés (+9 more)

### Community 103 - "Blokkos, automatikusan progresszáló edzésprogramok — terv"
Cohesion: 0.11
Nodes (17): 1. Miért, 2. Fogalmak, 3. Hatókör, 4.1 Megjelenés: Notion-szerű sorszerkesztő, 4.2 Blokkfajták, 4.3 Súlyképlet: blokkok a súly helyén, 4.4 Szabály-blokkok, 4. A programozó oldal (a felhasználó döntései) (+9 more)

### Community 104 - "Podium — az ITDK-előadás szövege"
Cohesion: 0.11
Nodes (17): 10. 09 · A mai edzés · kb. 0:45 (eddig 7:50), 11. 10 · Szabályok · kb. 0:50 (eddig 8:40), 12. 11 · Edzői panel · kb. 0:45 (eddig 9:25), 13. 12 · Technika · kb. 0:45 (eddig 10:10), 14. 13 · Ütemezés · kb. 0:40 (eddig 10:50), 15. 14 · Következő lépés · kb. 0:45 (eddig 11:35), 16. Zárás · kb. 0:15 (eddig 11:50), 1. Címdia · kb. 0:30 (eddig 0:30) (+9 more)

### Community 105 - "workout.js"
Cohesion: 0.24
Nodes (15): baseLoadFor(), createContentLoader(), clampSetInput(), confirmRemoveExercise(), countDoneSets(), enableExtraMenu(), enableOrderSelect(), SET_FIELD_RULES (+7 more)

### Community 106 - "recovery-inputs.test.js"
Cohesion: 0.17
Nodes (15): isAxialLift(), benchLog, cardio(), catalog, checkin(), eaten(), fortnight(), GOAL (+7 more)

### Community 107 - "nutrition-stale.test.js"
Cohesion: 0.10
Nodes (8): detail, errors, GOAL, chat, feed, form, input, calls

### Community 108 - "tmExercises"
Cohesion: 0.18
Nodes (16): Adatformák (minden task ezekre hivatkozik), Task 10: Szabályszerkesztő, Task 11: Futtatás a felületen — aktiválás, mai edzés, ugratás, áttekintés, Task 12: Végső ellenőrzés, Task 1: Képlet-modul, Task 2: Programszerkezet-modul, Task 4: Adatbázis — séma, tárolás, AMRAP a naplóban, Task 6: API (+8 more)

### Community 109 - "plan-builder.js"
Cohesion: 0.26
Nodes (12): 6. feladat: Edzés, freshDays(), setupPlanBuilder(), copyExercises(), inlineSameDays(), matchesQuery(), handleStepClick(), enableIntensitySelect() (+4 more)

### Community 110 - "recovery-rules.test.js"
Cohesion: 0.23
Nodes (14): assertNotHigher(), check(), checkRule(), chestAfterOneSet(), createRandom(), dayRandom, DAYS, GROUPS (+6 more)

### Community 111 - "popup-menu.js"
Cohesion: 0.34
Nodes (13): bindMoreMenus(), bindPopupMenu(), close(), closeAll(), enabledOptions(), entryOf(), focusOption(), focusSelected() (+5 more)

### Community 112 - "A javítási menetrend (minden talált hibára)"
Cohesion: 0.15
Nodes (12): A javítási menetrend (minden talált hibára), Globális kényszerek, Review-fókusz, Task 10: Záró kör, Task 3: Út 1 – check-in, edzés, regeneráció, Task 4: Út 2 – tervek és blokkos program, Task 5: Út 3 – edző és kliens, Task 6: Út 4 – étkezés (+4 more)

### Community 113 - "server/plan-week.test.js"
Cohesion: 0.18
Nodes (10): getPlanForDay(), allWeekExercises(), cycleDay(), dayLabel(), dayName(), dayWorkoutName(), roundSuffix(), PULL (+2 more)

### Community 114 - "program-step-back.test.js"
Cohesion: 0.22
Nodes (8): BURNOUT, D(), day(), num(), pctTm(), program(), setup(), workDir

### Community 115 - "training-flow-safety.test.js"
Cohesion: 0.22
Nodes (8): day(), finished(), halfWeekly(), num(), startProgram(), template(), user(), weekly()

### Community 116 - "Podium – teljes hibakeresés, 2. kör"
Cohesion: 0.17
Nodes (11): 0. Fix kiindulópont, 1. Élő bejárás, 2. Célzott kódolvasás, 3. Záró kör, Cél, Kiindulás, Kész, ha, Megközelítések (+3 more)

### Community 117 - "style-rules.test.js"
Cohesion: 0.14
Nodes (7): cssFiles, publicDir, source(), WIRING, html, publicDir, sources

### Community 118 - "program-draft-flow.test.js"
Cohesion: 0.24
Nodes (9): activeProgram(), BURNOUT, day(), draftToday(), num(), pctTm(), program(), register() (+1 more)

### Community 119 - "Podium – új kinézet (reszponzív redesign)"
Cohesion: 0.18
Nodes (10): A megvalósítóra bízva, Cél, Közös stílus, Megközelítések, Mikor van kész, Navigáció, Oldalak, Podium – új kinézet (reszponzív redesign) (+2 more)

### Community 120 - "scripts/recovery-backtest.js"
Cohesion: 0.20
Nodes (9): athletes, catalog, db, DEFAULT_DB, LABELS, rows(), VERDICTS, MIN_DAYS (+1 more)

### Community 121 - "program-rules-no-sets.test.js"
Cohesion: 0.22
Nodes (7): ALL_DONE, BURNOUT, catalog, day(), pctTm(), program(), TMS

### Community 122 - "programs-api.test.js"
Cohesion: 0.24
Nodes (8): activeProgram(), BURNOUT, num(), pctTm(), program(), register(), TMS, VIKTOR_RULE

### Community 123 - "after-save-errors.test.js"
Cohesion: 0.22
Nodes (7): clickHistory(), created, editing, list, saved, settle(), titleInput

### Community 124 - "recovery-review.test.js"
Cohesion: 0.29
Nodes (7): adviceOn(), bench, day(), NOTHING, planned(), run(), workout()

### Community 125 - "1. Blokkos program"
Cohesion: 0.25
Nodes (8): 1. Blokkos program, - [x] P10 — A képlet-előnézet nem ismeri a testsúlyt, - [x] P3 — Nyitott javaslat mellett mentett edzés után a határ-szabályok végleg kimaradnak, - [x] P4 — Ugratás vagy kikapcsolás után a régi nap a szerkesztőben marad, - [x] P5 — Újratöltés után a programnap piszkozata már nem „programnap", - [x] P6 — A 60 karakteres névkorlát 9 katalógus-gyakorlatot megcsonkít, - [x] P8 — Új programnál a kiírt lépésköz nem az, amit a szerver alkalmaz, - [x] P9 — Érvényes program generálhat olyan napot, amit a mentés elutasít

### Community 126 - "readSetRow"
Cohesion: 0.36
Nodes (7): - [x] P2 — A „+ Szett hozzáadása" az AMRAP-jelzőt is másolja, createPrIndicators(), estimate1RM(), nextSetValues(), isCardioRow(), parseDurationInput(), readSetRow()

### Community 127 - "createReturnRefresh"
Cohesion: 0.43
Nodes (5): createReturnRefresh(), hasDone(), signature(), text(), setup()

### Community 128 - "coach.test.js"
Cohesion: 0.25
Nodes (4): athlete, coach, outsider, register()

### Community 129 - "recovery-model.test.js"
Cohesion: 0.38
Nodes (6): LOW_READINESS, checkin(), fortnight(), fourWeeks(), run(), sets()

### Community 130 - "decimal-comma.js"
Cohesion: 0.53
Nodes (3): replaceDecimalComma(), setupDecimalComma(), type()

### Community 131 - "bodyweight-records.test.js"
Cohesion: 0.40
Nodes (4): asYesterday, recordOf(), records(), register()

### Community 132 - "program-structure.test.js"
Cohesion: 0.53
Nodes (4): ctx, fixture(), num(), pctTm()

### Community 135 - "security.test.js"
Cohesion: 0.60
Nodes (3): login(), register(), request()

### Community 138 - "exercise-notes-delete.test.js"
Cohesion: 0.50
Nodes (3): calls, findDelete(), NOTE

## Knowledge Gaps
- **14 isolated node(s):** `Nutrition page`, `Recovery page`, `Coach-athlete relationship (consent-based)`, `Deployment (persistent volume, trust proxy)`, `TEENDOK.txt (to-do list)` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 934 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `workoutTemplate()` connect `session-plan.js` to `5. Megjegyzések a kódbázis-átrendezési tervhez`, `Blokkos, automatikusan progresszáló edzésprogramok — terv`, `services/program-run.js`, `routes/programs.js`, `server/plan-week.test.js`, `routes/training.js`, `routes/coach.js`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `installFakeDom()` (e.g. with `4. feladat: Navsáv / navkarika választó` and `A javítási menetrend (minden talált hibára)`) actually correct?**
  _`installFakeDom()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Nutrition page`, `Recovery page`, `Coach-athlete relationship (consent-based)` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `setupProgramBuilder` be split into smaller, more focused modules?**
  _Cohesion score 0.05002422480620155 - nodes in this community are weakly interconnected._
- **Why does `installFakeDom()` connect `ref_node_test` to `elementFor`, `modal-stack.test.js`, `coach-client-refresh.test.js`, `init.js`, `exercise-notes-delete.test.js`, `nutrition-stale.test.js`, `A javítási menetrend (minden talált hibára)`, `nutrition-goal-revert.test.js`, `FakeElement`, `shortcuts-guard.test.js`, `after-save-errors.test.js`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `elementFor` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Why does `showToast()` connect `showToast` to `cloneTemplate`, `setupProgramBuilder`, `router.js`, `init.js`, `workout.js`, `dom.js`, `workout.js`, `plan-builder.js`, `dashboard.js`, `client.js`, `cloneTemplate`, `formatNumber`, `recovery/recovery.js`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._