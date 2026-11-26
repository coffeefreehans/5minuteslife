import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArchivedLife,
  CollectionStats,
  DecisionDef,
  DisplayCurrency,
  EraMode,
  GameMode,
  GamePace,
  GamePhase,
  GlobalVillageStats,
  LifeState,
  MemorialRecord,
  ReflectionDef,
  RelationActionType,
  ThemeMode,
  WorldMarketPulse,
  YearlyFocus,
} from './types/game';
import {
  COUNTRIES,
  GRAINS,
  SPEND_ACTIONS,
  WORLD_YEAR_BENCHMARKS,
  YEARLY_FOCUSES,
} from './data';
import {
  addMemorialTribute,
  addPersonalNote,
  advanceYear,
  applySpendAction,
  archiveLife,
  autoPickDecision,
  clearActiveLife,
  computeSurvivalCurve,
  createHeirLife,
  createNewLife,
  enshrineLife,
  fetchWorldMarketPulse,
  formatLocalMoney,
  getCollectionStats,
  getDailyChallengePreview,
  getDailySeed,
  getGlobalVillageStats,
  getPaceYearMs,
  getWorldYearSnapshot,
  interactWithPerson,
  lightMemorialCandle,
  loadActiveLife,
  loadArchivedLives,
  loadMemorials,
  loadPrefs,
  resolveDecision,
  resolveReflection,
  saveActiveLife,
  savePrefs,
  setFarewellNote,
  setYearlyFocus,
  soundscape,
  toggleLogStar,
} from './engine';
import { LandingScreen } from './components/LandingScreen';
import { BirthCertificate } from './components/BirthCertificate';
import { TimelineScreen, type PlaybackSpeed } from './components/TimelineScreen';
import { EpilogueScreen } from './components/EpilogueScreen';
import { ArchiveModal } from './components/ArchiveModal';
import { SpendInvestModal } from './components/SpendInvestModal';
import { MemorialHallModal } from './components/MemorialHallModal';
import { CountryStatsModal } from './components/CountryStatsModal';
import { CareModal } from './components/CareModal';
import { EraExplorerModal } from './components/EraExplorerModal';
import { GlobalVillageModal } from './components/GlobalVillageModal';
import { LanguageModal } from './components/LanguageModal';
import { DynastyModal } from './components/DynastyModal';
import { loadDynasty, recordLifeEndInDynasty, createInitialDynasty } from './engine/dynasty';
import type { DynastyState } from './types/game';

function sanitizeSpeed(val: number): PlaybackSpeed {
  if (val === 1 || val === 2 || val === 4 || val === 8 || val === 12 || val === 16) {
    return val;
  }
  return 2;
}

function resolveThemeMode(theme: ThemeMode): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export const App: React.FC = () => {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [phase, setPhase] = useState<GamePhase>('INIT');
  const [mode, setMode] = useState<GameMode>('birth');
  const [era, setEra] = useState<EraMode>(initialPrefs.era ?? 'now');
  const [eraBirthYear, setEraBirthYear] = useState<number>(initialPrefs.eraBirthYear ?? 1970);
  const [pace, setPace] = useState<GamePace>(initialPrefs.pace);
  const [homeCountryId, setHomeCountryId] = useState<string>(initialPrefs.homeCountryId);
  const [currency, setCurrency] = useState<DisplayCurrency>(initialPrefs.displayCurrency);
  const [softMode, setSoftMode] = useState<boolean>(initialPrefs.softMode);
  const [autoDecide, setAutoDecide] = useState<boolean>(initialPrefs.autoDecide);
  const [themePref, setThemePref] = useState<ThemeMode>(initialPrefs.theme);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveThemeMode(initialPrefs.theme)
  );

  const [life, setLife] = useState<LifeState | null>(null);
  const [savedLife, setSavedLife] = useState<LifeState | null>(() => loadActiveLife());

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(() => sanitizeSpeed(initialPrefs.speed));
  const [yearProgress, setYearProgress] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => !initialPrefs.muted);
  const [volume, setVolume] = useState<number>(initialPrefs.volume);

  const [pendingDecision, setPendingDecision] = useState<DecisionDef | null>(null);
  const [pendingReflection, setPendingReflection] = useState<ReflectionDef | null>(null);
  const resumeAfterChoiceRef = useRef(false);
  const lifeRef = useRef<LifeState | null>(null);
  const isPlayingRef = useRef(false);
  const worldMarketRef = useRef<WorldMarketPulse | null>(null);

  // Modals state
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [spendOpen, setSpendOpen] = useState(false);
  const [countryStatsOpen, setCountryStatsOpen] = useState(false);
  const [careOpen, setCareOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [dynastyModalOpen, setDynastyModalOpen] = useState(false);
  const [worldMarket, setWorldMarket] = useState<WorldMarketPulse | null>(null);
  const [dynasty, setDynasty] = useState<DynastyState | null>(() => loadDynasty());

  lifeRef.current = life;
  isPlayingRef.current = isPlaying;
  worldMarketRef.current = worldMarket;
  const [eraExplorerOpen, setEraExplorerOpen] = useState(false);
  const [globalVillageOpen, setGlobalVillageOpen] = useState(false);
  const [memorialOpen, setMemorialOpen] = useState(false);
  const [selectedMemorialId, setSelectedMemorialId] = useState<string | null>(null);

  const [archivedLives, setArchivedLives] = useState<ArchivedLife[]>(() => loadArchivedLives());
  const [collectionStats, setCollectionStats] = useState<CollectionStats>(() =>
    getCollectionStats()
  );
  const [villageStats, setVillageStats] = useState<GlobalVillageStats>(() =>
    getGlobalVillageStats()
  );
  const [memorials, setMemorials] = useState<MemorialRecord[]>(() => loadMemorials());

  const dailyPreview = useMemo(() => getDailyChallengePreview(), []);

  const homeCountry = useMemo(
    () => COUNTRIES.find((c) => c.id === homeCountryId) ?? COUNTRIES.find((c) => c.id === 'CHN'),
    [homeCountryId]
  );

  const survivalCurve = useMemo(() => {
    if (!life) return [];
    return computeSurvivalCurve(life.country, life.sex, life.gompertzB);
  }, [life?.country.id, life?.sex, life?.gompertzB]);

  // Apply light/dark theme to <html data-theme="...">
  useEffect(() => {
    const resolved = resolveThemeMode(themePref);
    setResolvedTheme(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = resolved;
    }
  }, [themePref]);

  // Sync audio mute & volume
  useEffect(() => {
    soundscape.setMuted(!soundEnabled);
    soundscape.setVolume(volume);
  }, [soundEnabled, volume]);

  // Fetch daily shared world market pulse (cloud or deterministic local fallback)
  useEffect(() => {
    fetchWorldMarketPulse()
      .then((pulse) => setWorldMarket(pulse))
      .catch(() => {});
  }, []);

  const refreshArchive = useCallback(() => {
    const lives = loadArchivedLives();
    setArchivedLives(lives);
    setCollectionStats(getCollectionStats(lives));
    setVillageStats(getGlobalVillageStats(lives));
  }, []);

  const refreshMemorials = useCallback(() => {
    setMemorials(loadMemorials());
  }, []);

  const handleToggleTheme = useCallback(() => {
    setThemePref((prev) => {
      const next: ThemeMode = resolveThemeMode(prev) === 'dark' ? 'light' : 'dark';
      savePrefs({ theme: next });
      return next;
    });
  }, []);

  const handleToggleSound = useCallback(() => {
    soundscape.unlock();
    setSoundEnabled((prev) => {
      const next = !prev;
      soundscape.setMuted(!next);
      savePrefs({ muted: !next });
      return next;
    });
  }, []);

  const handleChangeVolume = useCallback((v: number) => {
    setVolume(v);
    soundscape.setVolume(v);
    savePrefs({ volume: v });
  }, []);

  const handleChangeEra = useCallback((nextEra: EraMode) => {
    setEra(nextEra);
    if (nextEra === 'past') {
      setEraBirthYear((prev) => {
        const y = prev >= 1900 && prev <= 2000 ? prev : 1970;
        savePrefs({ era: nextEra, eraBirthYear: y });
        return y;
      });
    } else if (nextEra === 'future') {
      setEraBirthYear((prev) => {
        const y = prev >= 2026 && prev <= 2075 ? prev : 2045;
        savePrefs({ era: nextEra, eraBirthYear: y });
        return y;
      });
    } else {
      savePrefs({ era: nextEra });
    }
  }, []);

  const handleChangeEraBirthYear = useCallback((year: number) => {
    setEraBirthYear(year);
    savePrefs({ eraBirthYear: year });
  }, []);

  const handleChangePace = useCallback((nextPace: GamePace) => {
    setPace(nextPace);
    savePrefs({ pace: nextPace });
  }, []);

  const handleChangeHomeCountry = useCallback((id: string) => {
    setHomeCountryId(id);
    savePrefs({ homeCountryId: id });
  }, []);

  const handleChangeCurrency = useCallback((cur: DisplayCurrency) => {
    setCurrency(cur);
    savePrefs({ displayCurrency: cur });
  }, []);

  const handleToggleSoftMode = useCallback(() => {
    setSoftMode((prev) => {
      const next = !prev;
      savePrefs({ softMode: next });
      setLife((curr) => (curr ? { ...curr, softMode: next } : curr));
      return next;
    });
  }, []);

  const handleToggleAutoDecide = useCallback(() => {
    setAutoDecide((prev) => {
      const next = !prev;
      savePrefs({ autoDecide: next });
      return next;
    });
  }, []);

  const handleChangeSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    setSpeed(nextSpeed);
    savePrefs({ speed: nextSpeed });
  }, []);

  const launchLife = useCallback(
    (isDaily: boolean, overrideEra?: EraMode, overrideYear?: number) => {
      soundscape.unlock();
      const targetEra = isDaily ? 'now' : overrideEra ?? era;
      const targetBirthYear = isDaily
        ? undefined
        : overrideYear !== undefined
          ? overrideYear
          : targetEra === 'past' || targetEra === 'future'
            ? eraBirthYear
            : undefined;
      const newLife = createNewLife(isDaily ? 'birth' : mode, {
        seed: isDaily ? getDailySeed() : undefined,
        isDaily,
        era: targetEra,
        birthYear: targetBirthYear,
        homeCountryId,
        softMode,
        pace,
      });

      const initialDyn = createInitialDynasty(newLife);
      setDynasty(initialDyn);
      newLife.dynastyName = initialDyn.name;
      newLife.totem = initialDyn.totem;

      lifeRef.current = newLife;
      setLife(newLife);
      setPendingDecision(null);
      setPendingReflection(null);
      setIsPlaying(false);
      setYearProgress(0);
      setPhase(isDaily ? 'CERTIFICATE' : 'BIRTH_LOTTERY');
      saveActiveLife(newLife);
      setSavedLife(newLife);
      soundscape.playChime('birth');
    },
    [mode, era, eraBirthYear, homeCountryId, softMode, pace]
  );

  const handleStartNewLife = useCallback(() => launchLife(false), [launchLife]);
  const handleStartDailyChallenge = useCallback(() => launchLife(true), [launchLife]);

  const handleBirthInYear = useCallback(
    (year: number, targetEra: EraMode) => {
      setEra(targetEra);
      setEraBirthYear(year);
      savePrefs({ era: targetEra, eraBirthYear: year });
      launchLife(false, targetEra, year);
    },
    [launchLife]
  );

  const handleStartHeirLife = useCallback(
    (
      childRelationId?: string,
      distributionMode?: 'affinity' | 'equal' | 'sole_heir' | 'custom',
      customShares?: Record<string, number>
    ) => {
      if (!life) return;
      soundscape.unlock();
      const updatedDynasty = recordLifeEndInDynasty(life, childRelationId);
      setDynasty(updatedDynasty);

      const heir = createHeirLife(life, childRelationId, distributionMode, customShares);
      lifeRef.current = heir;
      setLife(heir);
      setPendingDecision(null);
      setPendingReflection(null);
      setIsPlaying(false);
      setYearProgress(0);
      setPhase('CERTIFICATE');
      saveActiveLife(heir);
      setSavedLife(heir);
      soundscape.playChime('birth');
    },
    [life]
  );

  const handleRollComplete = useCallback(() => {
    setPhase('CERTIFICATE');
  }, []);

  const handleBeginLife = useCallback(() => {
    if (!life) return;
    soundscape.unlock();
    soundscape.start(life.age, false);
    resumeAfterChoiceRef.current = true;
    setPhase('TIMELINE');
    setIsPlaying(true);
    setYearProgress(0);
  }, [life]);

  const handleResumeLife = useCallback(() => {
    const loaded = loadActiveLife();
    if (!loaded || !loaded.alive) {
      setSavedLife(null);
      return;
    }
    soundscape.unlock();
    soundscape.start(loaded.age, false);
    setLife(loaded);
    setPendingDecision(null);
    setPendingReflection(null);
    setPhase('TIMELINE');
    setIsPlaying(false);
    setYearProgress(0);
  }, []);

  const handleReturnHome = useCallback(() => {
    setIsPlaying(false);
    soundscape.stop();
    if (life && life.alive) {
      saveActiveLife(life);
      setSavedLife(life);
    }
    setPhase('INIT');
  }, [life]);

  const finalizeDeath = useCallback(
    (deadLife: LifeState) => {
      setIsPlaying(false);
      setPendingDecision(null);
      setPendingReflection(null);
      setYearProgress(0);
      soundscape.setStage(deadLife.age, true);
      soundscape.playChime('death');
      archiveLife(deadLife);
      clearActiveLife();
      setSavedLife(null);
      refreshArchive();
      setPhase('EPILOGUE');
    },
    [refreshArchive]
  );

  const performYearStep = useCallback(() => {
    const current = lifeRef.current;
    if (!current || !current.alive) return;

    setYearProgress(0);
    const result = advanceYear(current, worldMarketRef.current);
    const nextLife = result.state;
    lifeRef.current = nextLife;
    setLife(nextLife);

    if (result.died) {
      finalizeDeath(nextLife);
      return;
    }

    soundscape.setStage(nextLife.age, false);
    saveActiveLife(nextLife);
    setSavedLife(nextLife);

    if (result.pendingReflection) {
      resumeAfterChoiceRef.current = isPlayingRef.current;
      setPendingReflection(result.pendingReflection);
      setPhase('REFLECTION_PAUSE');
      setIsPlaying(false);
      soundscape.playChime('milestone');
    } else if (result.pendingDecision) {
      resumeAfterChoiceRef.current = isPlayingRef.current;
      setPendingDecision(result.pendingDecision);
      setPhase('DECISION_PAUSE');
      setIsPlaying(false);
      soundscape.playChime('decision');
    }
  }, [finalizeDeath]);

  const handleFastForwardToDecision = useCallback(() => {
    if (!life || !life.alive || pendingDecision || pendingReflection) return;
    setYearProgress(0);
    let curr = life;
    let foundDecision: DecisionDef | null = null;
    let foundReflection: ReflectionDef | null = null;
    let died = false;

    for (let i = 0; i < 35; i++) {
      const res = advanceYear(curr, worldMarketRef.current);
      curr = res.state;
      if (res.died) {
        died = true;
        break;
      }
      if (res.pendingReflection) {
        foundReflection = res.pendingReflection;
        break;
      }
      if (res.pendingDecision) {
        foundDecision = res.pendingDecision;
        break;
      }
    }

    lifeRef.current = curr;
    setLife(curr);
    if (died) {
      finalizeDeath(curr);
      return;
    }

    soundscape.setStage(curr.age, false);
    saveActiveLife(curr);
    setSavedLife(curr);

    if (foundReflection) {
      setPendingReflection(foundReflection);
      setPhase('REFLECTION_PAUSE');
      resumeAfterChoiceRef.current = isPlaying;
      setIsPlaying(false);
      soundscape.playChime('milestone');
    } else if (foundDecision) {
      setPendingDecision(foundDecision);
      setPhase('DECISION_PAUSE');
      resumeAfterChoiceRef.current = isPlaying;
      setIsPlaying(false);
      soundscape.playChime('decision');
    }
  }, [life, pendingDecision, pendingReflection, isPlaying, finalizeDeath]);

  const handleResolveDecision = useCallback(
    (choiceId: string) => {
      const currentLife = lifeRef.current;
      if (!currentLife || !pendingDecision) return;
      const updated = resolveDecision(currentLife, pendingDecision, choiceId);
      lifeRef.current = updated;
      setLife(updated);
      saveActiveLife(updated);
      setSavedLife(updated);
      setPendingDecision(null);
      setPhase('TIMELINE');
      if (resumeAfterChoiceRef.current || autoDecide) {
        setIsPlaying(true);
      }
    },
    [pendingDecision, autoDecide]
  );

  const handleAutoPickDecision = useCallback(() => {
    const currentLife = lifeRef.current;
    if (!currentLife || !pendingDecision) return;
    const choice = autoPickDecision(currentLife, pendingDecision);
    handleResolveDecision(choice.id);
  }, [pendingDecision, handleResolveDecision]);

  const handleResolveReflection = useCallback(
    (choiceId: string) => {
      const currentLife = lifeRef.current;
      if (!currentLife || !pendingReflection) return;
      const updated = resolveReflection(currentLife, pendingReflection, choiceId);
      lifeRef.current = updated;
      setLife(updated);
      saveActiveLife(updated);
      setSavedLife(updated);
      setPendingReflection(null);
      setPhase('TIMELINE');
      if (resumeAfterChoiceRef.current || autoDecide) {
        setIsPlaying(true);
      }
    },
    [pendingReflection, autoDecide]
  );

  // Centralized, rock-solid auto-decide driver for BOTH decisions AND milestone reflections!
  // Works immediately across new lives / next-generation heirs without ever needing to toggle OFF & ON.
  useEffect(() => {
    if (!autoDecide || !life?.alive) return;

    if (pendingDecision) {
      const timer = window.setTimeout(() => {
        const curr = lifeRef.current;
        if (!curr || !curr.alive) return;
        const choice = autoPickDecision(curr, pendingDecision);
        handleResolveDecision(choice.id);
      }, 1600);
      return () => window.clearTimeout(timer);
    }

    if (pendingReflection && pendingReflection.choices.length > 0) {
      const timer = window.setTimeout(() => {
        const idx = Math.floor(Math.random() * pendingReflection.choices.length);
        const choice = pendingReflection.choices[idx] ?? pendingReflection.choices[0];
        if (choice) handleResolveReflection(choice.id);
      }, 1600);
      return () => window.clearTimeout(timer);
    }
  }, [autoDecide, life?.id, life?.alive, pendingDecision, pendingReflection, handleResolveDecision, handleResolveReflection]);

  const handleSelectFocus = useCallback((focus: YearlyFocus) => {
    setLife((curr) => {
      if (!curr) return curr;
      const updated = setYearlyFocus(curr, focus);
      saveActiveLife(updated);
      return updated;
    });
  }, []);

  const handleToggleStar = useCallback((logId: string) => {
    setLife((curr) => {
      if (!curr) return curr;
      const updated = toggleLogStar(curr, logId);
      saveActiveLife(updated);
      return updated;
    });
  }, []);

  const handleAddNote = useCallback((text: string) => {
    setLife((curr) => {
      if (!curr) return curr;
      const updated = addPersonalNote(curr, text);
      saveActiveLife(updated);
      return updated;
    });
  }, []);

  const handleInteractPerson = useCallback(
    (personId: string, actionType: RelationActionType) => {
      setLife((curr) => {
        if (!curr) return curr;
        const res = interactWithPerson(curr, personId, actionType);
        if (!res.success) return curr;
        saveActiveLife(res.state);
        setSavedLife(res.state);
        return res.state;
      });
    },
    []
  );

  const handleExecuteSpend = useCallback((actionId: string) => {
    setLife((curr) => {
      if (!curr) return curr;
      const res = applySpendAction(curr, actionId);
      if (!res.success) return curr;
      saveActiveLife(res.state);
      setSavedLife(res.state);
      return res.state;
    });
  }, []);

  const handleEnshrine = useCallback(
    (farewellNote: string) => {
      if (!life) return;
      const updated = setFarewellNote(life, farewellNote);
      setLife(updated);
      enshrineLife(updated, farewellNote);
      refreshMemorials();
    },
    [life, refreshMemorials]
  );

  const handleLightCandle = useCallback(
    (id: string) => {
      lightMemorialCandle(id);
      refreshMemorials();
    },
    [refreshMemorials]
  );

  const handleAddTribute = useCallback(
    (id: string, text: string) => {
      addMemorialTribute(id, text);
      refreshMemorials();
    },
    [refreshMemorials]
  );

  const handleOpenMemorials = useCallback(
    (selectedId?: string) => {
      refreshMemorials();
      setSelectedMemorialId(selectedId ?? null);
      setMemorialOpen(true);
    },
    [refreshMemorials]
  );

  const handleOpenRandomMemorial = useCallback(() => {
    const list = loadMemorials();
    setMemorials(list);
    if (list.length > 0) {
      const pick = list[Math.floor(Math.random() * list.length)];
      setSelectedMemorialId(pick.id);
    } else {
      setSelectedMemorialId(null);
    }
    setMemorialOpen(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (pendingDecision || pendingReflection) return;
    soundscape.unlock();
    setIsPlaying((prev) => !prev);
  }, [pendingDecision, pendingReflection]);

  // Smooth year progress & automatic stepping
  useEffect(() => {
    if (
      !isPlaying ||
      phase !== 'TIMELINE' ||
      pendingDecision ||
      pendingReflection ||
      !life?.alive
    ) {
      return;
    }

    const totalYearMs = Math.max(150, getPaceYearMs(life.pace) / speed);
    const tickMs = 60;
    let elapsed = 0;

    const id = window.setInterval(() => {
      elapsed += tickMs;
      if (elapsed >= totalYearMs) {
        elapsed = 0;
        performYearStep();
      } else {
        setYearProgress(Math.round((elapsed / totalYearMs) * 100));
      }
    }, tickMs);

    return () => window.clearInterval(id);
  }, [
    isPlaying,
    phase,
    speed,
    pendingDecision,
    pendingReflection,
    life?.alive,
    life?.pace,
    performYearStep,
  ]);

  const shellClass =
    phase === 'TIMELINE' || phase === 'DECISION_PAUSE' || phase === 'REFLECTION_PAUSE'
      ? 'app-shell app-shell--dashboard'
      : phase === 'CERTIFICATE' || phase === 'EPILOGUE'
        ? 'app-shell app-shell--reading'
        : 'app-shell';

  return (
    <div className={shellClass}>
      {phase === 'INIT' && (
        <LandingScreen
          mode={mode}
          era={era}
          eraBirthYear={eraBirthYear}
          pace={pace}
          homeCountryId={homeCountryId}
          currency={currency}
          softMode={softMode}
          resolvedTheme={resolvedTheme}
          soundEnabled={soundEnabled}
          countries={COUNTRIES}
          dailyPreview={dailyPreview}
          memorials={memorials}
          savedLife={savedLife}
          archivedCount={archivedLives.length}
          onModeChange={setMode}
          onEraChange={handleChangeEra}
          onEraBirthYearChange={handleChangeEraBirthYear}
          onPaceChange={handleChangePace}
          onHomeCountryChange={handleChangeHomeCountry}
          onCurrencyChange={handleChangeCurrency}
          onToggleSoftMode={handleToggleSoftMode}
          onToggleTheme={handleToggleTheme}
          onToggleSound={handleToggleSound}
          onStartNewLife={handleStartNewLife}
          onStartDailyChallenge={handleStartDailyChallenge}
          onResumeLife={handleResumeLife}
          onOpenArchive={() => {
            refreshArchive();
            setArchiveOpen(true);
          }}
          onOpenCountryStats={() => setCountryStatsOpen(true)}
          onOpenEraExplorer={() => setEraExplorerOpen(true)}
          onOpenGlobalVillage={() => {
            refreshArchive();
            setGlobalVillageOpen(true);
          }}
          onOpenMemorials={handleOpenMemorials}
          onOpenRandomMemorial={handleOpenRandomMemorial}
          onOpenCare={() => setCareOpen(true)}
          onOpenLanguage={() => setLanguageOpen(true)}
          onOpenDynasty={() => setDynastyModalOpen(true)}
        />
      )}

      {(phase === 'BIRTH_LOTTERY' || phase === 'CERTIFICATE') && life && (
        <BirthCertificate
          life={life}
          countries={COUNTRIES}
          homeCountry={homeCountry}
          currency={currency}
          formatMoney={formatLocalMoney}
          resolvedTheme={resolvedTheme}
          rolling={phase === 'BIRTH_LOTTERY'}
          onRollComplete={handleRollComplete}
          onBeginLife={handleBeginLife}
          onBack={handleReturnHome}
          onOpenLanguage={() => setLanguageOpen(true)}
        />
      )}

      {(phase === 'TIMELINE' ||
        phase === 'DECISION_PAUSE' ||
        phase === 'REFLECTION_PAUSE') &&
        life && (
          <TimelineScreen
            life={life}
            homeCountry={homeCountry}
            currency={currency}
            formatMoney={formatLocalMoney}
            resolvedTheme={resolvedTheme}
            isPlaying={isPlaying}
            speed={speed}
            yearProgress={yearProgress}
            autoDecide={autoDecide}
            soundEnabled={soundEnabled}
            volume={volume}
            focusDefs={YEARLY_FOCUSES}
            survivalCurve={survivalCurve}
            pendingDecision={pendingDecision}
            pendingReflection={pendingReflection}
            onTogglePlay={handleTogglePlay}
            onChangeSpeed={handleChangeSpeed}
            onStepYear={performYearStep}
            onFastForwardToDecision={handleFastForwardToDecision}
            onToggleAutoDecide={handleToggleAutoDecide}
            onSelectFocus={handleSelectFocus}
            onToggleStar={handleToggleStar}
            onAddNote={handleAddNote}
            onInteractPerson={handleInteractPerson}
            onResolveDecision={handleResolveDecision}
            onAutoPickDecision={handleAutoPickDecision}
            onResolveReflection={handleResolveReflection}
            onOpenSpend={() => setSpendOpen(true)}
            onOpenCare={() => setCareOpen(true)}
            onToggleSound={handleToggleSound}
            onChangeVolume={handleChangeVolume}
            onToggleTheme={handleToggleTheme}
            onReturnHome={handleReturnHome}
            onOpenLanguage={() => setLanguageOpen(true)}
            onOpenDynasty={() => setDynastyModalOpen(true)}
            dynasty={dynasty}
            worldMarket={worldMarket}
            onUpdateLife={(nextLife) => {
              setLife(nextLife);
              if (!nextLife.alive) {
                finalizeDeath(nextLife);
                return;
              }
              saveActiveLife(nextLife);
              setSavedLife(nextLife);
            }}
          />
        )}

      {phase === 'EPILOGUE' && life && (
        <EpilogueScreen
          life={life}
          homeCountry={homeCountry}
          currency={currency}
          resolvedTheme={resolvedTheme}
          onEnshrine={handleEnshrine}
          onStartHeirLife={handleStartHeirLife}
          onStartNewLife={handleStartNewLife}
          onReturnHome={handleReturnHome}
          onOpenMemorials={() => handleOpenMemorials()}
          onOpenArchive={() => {
            refreshArchive();
            setArchiveOpen(true);
          }}
          onOpenDynasty={() => setDynastyModalOpen(true)}
        />
      )}

      {/* Global Modals */}
      <ArchiveModal
        open={archiveOpen}
        lives={archivedLives}
        stats={collectionStats}
        countries={COUNTRIES}
        grains={GRAINS}
        onClose={() => setArchiveOpen(false)}
      />

      <EraExplorerModal
        open={eraExplorerOpen}
        initialYear={era === 'now' ? 2026 : eraBirthYear}
        benchmarks={WORLD_YEAR_BENCHMARKS}
        getSnapshot={getWorldYearSnapshot}
        resolvedTheme={resolvedTheme}
        onBirthInYear={handleBirthInYear}
        onClose={() => setEraExplorerOpen(false)}
      />

      <GlobalVillageModal
        open={globalVillageOpen}
        stats={villageStats}
        resolvedTheme={resolvedTheme}
        onClose={() => setGlobalVillageOpen(false)}
      />

      {life && (
        <SpendInvestModal
          open={spendOpen}
          life={life}
          actions={SPEND_ACTIONS}
          currency={currency}
          formatMoney={formatLocalMoney}
          onExecute={handleExecuteSpend}
          onClose={() => setSpendOpen(false)}
        />
      )}

      <MemorialHallModal
        open={memorialOpen}
        memorials={memorials}
        grains={GRAINS}
        initialSelectedId={selectedMemorialId}
        onLightCandle={handleLightCandle}
        onAddTribute={handleAddTribute}
        onClose={() => setMemorialOpen(false)}
      />

      <CountryStatsModal
        open={countryStatsOpen}
        countries={COUNTRIES}
        onClose={() => setCountryStatsOpen(false)}
      />

      <CareModal
        open={careOpen}
        softMode={softMode}
        onToggleSoftMode={handleToggleSoftMode}
        onClose={() => setCareOpen(false)}
      />

      <LanguageModal
        open={languageOpen}
        onClose={() => setLanguageOpen(false)}
      />

      <DynastyModal
        open={dynastyModalOpen}
        dynasty={dynasty}
        activeMemberId={life?.id}
        resolvedTheme={resolvedTheme}
        onClose={() => setDynastyModalOpen(false)}
        onUpdateDynasty={setDynasty}
      />
    </div>
  );
};

export default App;
