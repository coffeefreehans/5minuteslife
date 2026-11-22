export type LanguageCode =
  | 'zh-Hans' // 简体中文
  | 'zh-Hant' // 繁體中文
  | 'en'      // English
  | 'es'      // Español
  | 'ja'      // 日本語
  | 'ko'      // 한국어
  | 'fr'      // Français
  | 'de'      // Deutsch
  | 'pt'      // Português
  | 'ru'      // Русский
  | 'ar'      // العربية
  | 'hi';     // हिन्दी

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  nativeName: string;
  flag: string;
  dir: 'ltr' | 'rtl';
}

export type TranslationDictionary = {
  nav: {
    brand: string;
    brandSubtitle: string;
    returnHome: string;
    close: string;
    globalVillage: string;
    memorialHall: string;
    archive: string;
    countryAtlas: string;
    sound: string;
    theme: string;
    language: string;
    onlineCount: string;
  };
  landing: {
    heroTitle: string;
    heroSubtitle: string;
    startCta: string;
    resumeCta: string;
    earthLiveTitle: string;
    birthPulse: string;
    deathPulse: string;
    eraTitle: string;
    eraPast: string;
    eraNow: string;
    eraFuture: string;
    eraAny: string;
    eraPastHint: string;
    eraNowHint: string;
    eraFutureHint: string;
    eraAnyHint: string;
    samplingTitle: string;
    sampleBirth: string;
    samplePop: string;
    sampleBirthHint: string;
    samplePopHint: string;
    paceTitle: string;
    pace5m: string;
    pace15m: string;
    pace30m: string;
    paceHint: string;
    dailyTitle: string;
    dailyDesc: string;
    dailyBadge: string;
    capsuleTitle: string;
    capsuleDesc: string;
    memorialVillageTitle: string;
    memorialVillageDesc: string;
    oddsTitle: string;
    oddsSubtitle: string;
    viewAllCountries: string;
    baselineTitle: string;
    homeCountry: string;
    displayCurrency: string;
    softMode: string;
    softModeDesc: string;
    careLink: string;
    footerDisclaimer: string;
  };
  birth: {
    chapter0: string;
    birthTitle: string;
    rollingTitle: string;
    skipRoll: string;
    wealthQuintile: string;
    wealthQDesc: string;
    initialIncome: string;
    birthProb: string;
    mother: string;
    father: string;
    housingSiblings: string;
    religionLanguages: string;
    lifeExpectancy: string;
    u5Mortality: string;
    placeOnEarth: string;
    realityComparison: string;
    comparisonSubtitle: string;
    sameSecondPeers: string;
    shareBirthCard: string;
    startLife: string;
    generationBanner: string;
    inheritedWealth: string;
    deceased: string;
    siblingsCount: string;
  };
  timeline: {
    ageSuffix: string;
    yearSuffix: string;
    play: string;
    pause: string;
    stepYear: string;
    speedTitle: string;
    fastForward: string;
    autoDecide: string;
    writeNote: string;
    waitingChoice: string;
    yearlyFocus: string;
    focusPopoverTitle: string;
    health: string;
    happiness: string;
    knowledge: string;
    social: string;
    netWorth: string;
    annualIncome: string;
    spendInvest: string;
    cashflowDetail: string;
    income: string;
    livingExpenses: string;
    housingExpenses: string;
    medicalExpenses: string;
    educationExpenses: string;
    netSavings: string;
    skillsTitle: string;
    skillLanguage: string;
    skillCraft: string;
    skillDigital: string;
    skillNetwork: string;
    familyFriends: string;
    interact: string;
    interactContact: string;
    interactCare: string;
    interactSupport: string;
    interactReconcile: string;
    tabStory: string;
    tabAtlas: string;
    tabCountry: string;
    lifeMapTitle: string;
    lifeMapSubtitle: string;
    survivalCurveTitle: string;
    survivalCurveSubtitle: string;
    collapseChoice: string;
    choiceWaiting: string;
    reopenChoice: string;
    milestoneReflectionTitle: string;
    peersMilestone: string;
    compareWithHome: string;
  };
  epilogue: {
    epilogueTitle: string;
    obituaryKicker: string;
    ageAtDeath: string;
    causeOfDeath: string;
    grainFlowerTitle: string;
    grainFlowerSubtitle: string;
    unlivedLivesTitle: string;
    unlivedLivesSubtitle: string;
    starredMemoriesTitle: string;
    farewellPlaceholder: string;
    enshrineButton: string;
    enshrinedTag: string;
    heirButton: string;
    heirSubtitle: string;
    savePosterButton: string;
    playAgainButton: string;
  };
  modals: {
    countryAtlasTitle: string;
    countrySearchPlaceholder: string;
    globalVillageTitle: string;
    globalVillageSubtitle: string;
    memorialTitle: string;
    memorialSubtitle: string;
    lightCandle: string;
    leaveTribute: string;
    randomSoul: string;
    eraExplorerTitle: string;
    eraExplorerSubtitle: string;
    birthInThisYear: string;
    spendTitle: string;
    availableCash: string;
    buy: string;
    alreadyMax: string;
    insufficientFunds: string;
    archiveTitle: string;
    archiveSubtitle: string;
    careTitle: string;
    careSubtitle: string;
    peerDrawerTitle: string;
  };
};
