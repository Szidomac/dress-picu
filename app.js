/**
 * DRESS-PICU – Frontend Alkalmazáslogika (PWA)
 * - Bevonás űrlap (A–Q oszlopok, 0 Braden Q validáció, randomizációs modal)
 * - Napi követés űrlap (kereshető beteglista doGet-tel, 5 fotóslot, Canvas tömörítés)
 * - Dupla beküldés elleni védelem, hálózati hibatűrés, Service Worker regisztráció
 */

(function () {
  'use strict';

  const CONFIG = window.DRESS_PICU_CONFIG || {};
  const PHOTO_REGIONS = CONFIG.PHOTO_REGIONS || [];

  // Hivatalos gyermekgyógyászati Braden Q skála (Quigley & Curley, 7 alskála, 1–4 pont)
  const BRADEN_Q_SUBSCALES = [
    {
      key: 'mobilitas',
      title: '1. Mobilitás',
      options: [
        { pts: 1, label: 'Teljesen mozdulatlan', desc: 'Segítség nélkül kismértékű test- vagy végtaghelyzet-változtatásra sem képes.' },
        { pts: 2, label: 'Nagyon korlátozott', desc: 'Alkalmanként kis mozdulatot végez, de gyakori vagy jelentős helyzetváltoztatásra önállóan nem képes.' },
        { pts: 3, label: 'Enyhén korlátozott', desc: 'Önállóan, gyakran végez kisebb test- vagy végtaghelyzet-változtatásokat.' },
        { pts: 4, label: 'Nincs korlátozottság', desc: 'Segítség nélkül jelentős és gyakori helyzetváltoztatásra képes.' }
      ]
    },
    {
      key: 'aktivitas',
      title: '2. Aktivitás',
      options: [
        { pts: 1, label: 'Ágyhoz kötött', desc: 'Teljes mértékben ágyhoz kötött.' },
        { pts: 2, label: 'Székhez kötött', desc: 'Járásképessége súlyosan korlátozott vagy nincs; testsúlyát nem bírja el, csak segítséggel ültethető ki.' },
        { pts: 3, label: 'Alkalmanként jár', desc: 'Napközben rövid távokat jár (segítséggel vagy anélkül), az idő nagy részét ágyban/székben tölti.' },
        { pts: 4, label: 'Gyakran jár / koránál fogva még nem jár', desc: 'Naponta legalább 2× járkál, vagy életkora miatt még nem járó csecsemő/kisgyermek.' }
      ]
    },
    {
      key: 'erzekeles',
      title: '3. Érzékelés',
      options: [
        { pts: 1, label: 'Teljesen korlátozott', desc: 'Csökkent tudatállapot vagy szedáció miatt fájdalomingerre sem reagál, vagy szinte az egész testen érzészavara van.' },
        { pts: 2, label: 'Nagyon korlátozott', desc: 'Csak fájdalomingerre reagál (nyögés, nyugtalanság), vagy a test legalább felén csökkent a fájdalomérzés.' },
        { pts: 3, label: 'Enyhén korlátozott', desc: 'Szóbeli felszólításra reagál, de nem mindig tudja jelezni a kényelmetlenséget; vagy 1–2 végtagon érzészavara van.' },
        { pts: 4, label: 'Nincs korlátozottság', desc: 'Megfelelően reagál, nincs érzészavar, amely akadályozná a fájdalom vagy kényelmetlenség jelzését.' }
      ]
    },
    {
      key: 'nedvesseg',
      title: '4. Nedvesség',
      options: [
        { pts: 1, label: 'Állandóan nedves', desc: 'A bőr szinte folyamatosan nedves (izzadás, vizelet, váladék); minden mozgatáskor nedvesség észlelhető.' },
        { pts: 2, label: 'Gyakran nedves', desc: 'Gyakran, de nem állandóan nedves; műszakonként legalább 1× ágyneműcsere szükséges.' },
        { pts: 3, label: 'Alkalmanként nedves', desc: 'Időnként nedves; naponta kb. 1× extra ágyneműcsere szükséges.' },
        { pts: 4, label: 'Ritkán nedves', desc: 'A bőr általában száraz; csak rutin ágynemű- vagy pelenkacsere szükséges.' }
      ]
    },
    {
      key: 'surlodas',
      title: '5. Súrlódás és nyíróerő',
      options: [
        { pts: 1, label: 'Jelentős probléma', desc: 'Spaszticitás, kontraktúra, viszketés vagy nyugtalanság miatt szinte állandó súrlódás; mozgatáskor a bőr dörzsölődik.' },
        { pts: 2, label: 'Probléma', desc: 'Mozgatáshoz mérsékelt vagy maximális segítség kell, csúsztatás nélkül nem emelhető meg; gyakran lecsúszik.' },
        { pts: 3, label: 'Lehetséges probléma', desc: 'Gyengén mozog vagy minimális segítség kell; mozgatáskor kis mértékű súrlódás előfordulhat.' },
        { pts: 4, label: 'Nincs nyilvánvaló probléma', desc: 'Önállóan mozog és teljesen megemeli magát, végig megtartja testhelyzetét.' }
      ]
    },
    {
      key: 'taplalkozas',
      title: '6. Táplálkozás',
      options: [
        { pts: 1, label: 'Nagyon gyenge', desc: 'Per os semmit nem kap (NPO) / >5 napja csak iv. folyadék, vagy albumin < 25 g/L (2,5 g/dL), ill. étkezés ≤1/3-át eszi meg.' },
        { pts: 2, label: 'Valószínűleg elégtelen', desc: 'Folyékony étrend vagy szonda/TPN az életkori igény alatt, vagy albumin < 30 g/L (3,0 g/dL).' },
        { pts: 3, label: 'Megfelelő', desc: 'Szondatáplálás/TPN fedezi az életkori kalória- és fehérjeigényt, vagy az étkezések több mint felét elfogyasztja.' },
        { pts: 4, label: 'Kiváló', desc: 'Normál étrend, az életkornak megfelelő kalória- és fehérjebevitellel.' }
      ]
    },
    {
      key: 'perfuzio',
      title: '7. Szöveti perfúzió és oxigenizáció',
      options: [
        { pts: 1, label: 'Súlyosan károsodott', desc: 'Hipotenziós (MAP < 50 Hgmm; újszülöttnél < 40 Hgmm) vagy fiziológiásan nem tolerálja a helyzetváltoztatást.' },
        { pts: 2, label: 'Károsodott', desc: 'Normotenziós; SpO₂ < 95%, vagy Hgb < 100 g/L (10 g/dL), vagy kapilláris újratelődés > 2 mp, és szérum pH < 7,40.' },
        { pts: 3, label: 'Megfelelő', desc: 'Normotenziós; SpO₂ < 95%, vagy Hgb < 100 g/L (10 g/dL), vagy kapilláris újratelődés > 2 mp, de a szérum pH normál.' },
        { pts: 4, label: 'Kiváló', desc: 'Normotenziós; SpO₂ > 95%, normál Hgb és kapilláris újratelődés < 2 mp.' }
      ]
    }
  ];

  // Hivatalos gyermekgyógyászati COMFORT-B skála (van Dijk & Ista, 6 alskála, 1–5 pont, 6–30 összpontszám)
  // A 3. alskála lélegeztetett betegnél a Légzési válasz, spontán légző betegnél a Sírás.
  const COMFORT_B_SUBSCALES = {
    commonBefore: [
      {
        key: 'ebersseg',
        title: '1. Éberség',
        options: [
          { pts: 1, label: 'Mélyen alszik', desc: 'Csukott szemek, a környezeti változásokra nincs reakció.' },
          { pts: 2, label: 'Felszínesen alszik', desc: 'Többnyire csukott szemek, alkalmanként enyhe reakció.' },
          { pts: 3, label: 'Álmos / szendereg', desc: 'Gyakran lecsukja a szemét, csökkent környezeti válaszkészség.' },
          { pts: 4, label: 'Éber és figyelő', desc: 'Nyitott szemek, megfelelően reagál a környezetére.' },
          { pts: 5, label: 'Túlzottan éber (hipervigil)', desc: 'Tágra nyílt szemek, fokozott, riadt reakciók a környezeti ingerekre.' }
        ]
      },
      {
        key: 'nyugalom',
        title: '2. Nyugalom / Nyugtalanság',
        options: [
          { pts: 1, label: 'Nyugodt', desc: 'A gyermek békésnek, ellazultnak tűnik.' },
          { pts: 2, label: 'Enyhén nyugtalan / szorongó', desc: 'Enyhe nyugtalanság vagy szorongás jelei, könnyen megnyugtatható.' },
          { pts: 3, label: 'Nyugtalan / szorongó', desc: 'Nyugtalannak tűnik, de még kontrollálható / megnyugtatható.' },
          { pts: 4, label: 'Nagyon nyugtalan / szorongó', desc: 'Kifejezett nyugtalanság, nehezen megnyugtatható.' },
          { pts: 5, label: 'Pánikszerű / súlyosan agitált', desc: 'Kontrollvesztéssel járó súlyos izgatottság, pánik.' }
        ]
      }
    ],
    ventilatedItem: {
      key: 'legzes_vagy_siras',
      title: '3. Légzési válasz (géppel lélegeztetett)',
      options: [
        { pts: 1, label: 'Nincs spontán légzés és nincs köhögés', desc: 'Teljesen gépi vezérlésű légzés, spontán légvétel nélkül.' },
        { pts: 2, label: 'Spontán és gépi légzés összhangban', desc: 'Spontán légvétel észlelhető, a lélegeztetőgéppel szemben alig vagy nincs ellenállás.' },
        { pts: 3, label: 'Alkalmanként köhög vagy ellenáll', desc: 'Időszakos köhögés vagy enyhe ellenállás a lélegeztetőgéppel szemben.' },
        { pts: 4, label: 'Aktívan a gép ellen lélegzik vagy rendszeresen köhög', desc: 'Gyakori ellenlégzés, rendszeres köhögési rohamok.' },
        { pts: 5, label: 'Küzd a lélegeztetőgép ellen', desc: 'Folyamatos ellenállás, köhögés vagy fuldoklás, megzavart lélegeztetés.' }
      ]
    },
    spontaneousItem: {
      key: 'legzes_vagy_siras',
      title: '3. Sírás (spontán légző)',
      options: [
        { pts: 1, label: 'Csendes légzés, nem sír', desc: 'Nyugodt, hangtalan légzés, sírási hang nélkül.' },
        { pts: 2, label: 'Alkalmanként szipog vagy nyöszörög', desc: 'Időszakos halk nyögés vagy szipogás.' },
        { pts: 3, label: 'Monoton nyöszörgés / nyafogás', desc: 'Folyamatosabb, halk, monoton síró hang.' },
        { pts: 4, label: 'Sír', desc: 'Egyértelmű, aktív sírás.' },
        { pts: 5, label: 'Sikít vagy keservesen sír', desc: 'Hangos sikítás, zokogás vagy erős fájdalomsírás.' }
      ]
    },
    commonAfter: [
      {
        key: 'mozgas',
        title: '4. Fizikai mozgás',
        options: [
          { pts: 1, label: 'Nincs mozgás', desc: 'Teljesen mozdulatlan.' },
          { pts: 2, label: 'Alkalmankénti enyhe mozgás', desc: 'Legfeljebb 3 alkalommal megfigyelhető enyhe mozgás (2 perc alatt).' },
          { pts: 3, label: 'Gyakori enyhe mozgás', desc: 'Több mint 3 alkalommal jelentkező enyhe mozgás.' },
          { pts: 4, label: 'Erőteljes végtagmozgás', desc: 'Élénk, erőteljes mozgás, amely a végtagokra korlátozódik.' },
          { pts: 5, label: 'Erőteljes mozgás a törzs és a fej bevonásával', desc: 'Egész testre kiterjedő erőteljes mozgás, dobálózás.' }
        ]
      },
      {
        key: 'izomtonus',
        title: '5. Izomtónus',
        options: [
          { pts: 1, label: 'Teljesen ellazult izmok', desc: 'Izomtónus nem észlelhető (petyhüdt).' },
          { pts: 2, label: 'Csökkent izomtónus', desc: 'A normálisnál kisebb ellenállás passzív mozgatáskor.' },
          { pts: 3, label: 'Normál izomtónus', desc: 'Életkornak megfelelő, élettani izomtónus.' },
          { pts: 4, label: 'Fokozott izomtónus', desc: 'Feszes izmok, ujjak és lábujjak behajlítása (flexiója).' },
          { pts: 5, label: 'Extrém izommerevség', desc: 'Kifejezett rigiditás, az ujjak és lábujjak erős behajlítása.' }
        ]
      },
      {
        key: 'arcfeszultseg',
        title: '6. Arcfeszültség',
        options: [
          { pts: 1, label: 'Teljesen ellazult arcizmok', desc: 'Semmilyen feszültség nincs az arcon.' },
          { pts: 2, label: 'Normál arckifejezés / tónus', desc: 'Nyugodt, élettani arcmimika, feszültség nélkül.' },
          { pts: 3, label: 'Enyhe, nem tartós feszültség egyes arcizmokban', desc: 'Alkalmankénti homlokráncolás vagy szemösszehúzás.' },
          { pts: 4, label: 'Tartós feszültség több arcizomban', desc: 'Tartósan megfeszült mimikai izmok, ráncolt homlok.' },
          { pts: 5, label: 'Torzult arckifejezés, grimaszolás', desc: 'Kifejezett fájdalomgrimasz, összeszorított szemek és száj.' }
        ]
      }
    ]
  };

  // Alkalmazás állapot
  const state = {
    activeTab: 'bevonas',
    isSubmitting: false,
    patients: [],
    patientUnits: {}, // { [id.toLowerCase()]: 'T' | 'B' | '' }
    unitFilter: '',   // '' (Mind), 'T' (Tűzoltó), 'B' (Bókay)
    patientsLoaded: false,
    patientsLoading: false,
    dropdownOpen: false,
    lastRandomizedId: '',
    lastRandomizedUnit: '',
    deferredInstallPrompt: null,
    bradenSelections: {},
    comfortMode: 'ventilated',
    comfortSelections: {},
    activeCameraRegion: null,
    cameraStream: null,
    cameraTorchOn: false,
    cameraTorchSupported: false,
    cameraTorchNoticeTimer: null,
    // Feltöltésre előkészített, tömörített fotók kulcs szerint:
    // { [key]: { dataUrl, base64, width, height, sizeKB, region, label } }
    photos: {}
  };

  // DOM elemek gyűjtése
  const el = {
    // Hálózat & bannerek
    networkStatus: document.getElementById('network-status'),
    networkStatusText: document.getElementById('network-status-text'),
    configWarning: document.getElementById('config-warning'),
    installBanner: document.getElementById('install-banner'),
    btnInstallPwa: document.getElementById('btn-install-pwa'),
    btnDismissInstall: document.getElementById('btn-dismiss-install'),
    globalAlert: document.getElementById('global-alert'),

    // Fülek
    tabBevonas: document.getElementById('tab-bevonas'),
    tabKovetes: document.getElementById('tab-kovetes'),
    panelBevonas: document.getElementById('panel-bevonas'),
    panelKovetes: document.getElementById('panel-kovetes'),

    // Bevonás űrlap (a Beteg ID automatikusan generálódik mentéskor: 001, 002...)
    formBevonas: document.getElementById('form-bevonas'),
    bevEgysegGroup: document.getElementById('bev-egyseg-group'),
    bevDatum: document.getElementById('bev-datum'),
    bevEletkor: document.getElementById('bev-eletkor'),
    bevBmi: document.getElementById('bev-bmi'),
    bevHemoglobin: document.getElementById('bev-hemoglobin'),
    bevAlbumin: document.getElementById('bev-albumin'),
    bevKeringes: document.getElementById('bev-keringes'),
    bevRelaxans: document.getElementById('bev-relaxans'),
    bevVazopresszor: document.getElementById('bev-vazopresszor'),
    bevSzedacio: document.getElementById('bev-szedacio'),
    btnOpenComfortCalc: document.getElementById('btn-open-comfort-calc'),
    bevOdema: document.getElementById('bev-odema'),
    bevBraden: document.getElementById('bev-braden'),
    btnOpenBradenCalc: document.getElementById('btn-open-braden-calc'),
    btnSubmitBevonas: document.getElementById('btn-submit-bevonas'),
    btnResetBevonas: document.getElementById('btn-reset-bevonas'),

    // Napi követés űrlap
    formKovetes: document.getElementById('form-kovetes'),
    unitFilterBar: document.getElementById('unit-filter-bar'),
    patientCombobox: document.getElementById('patient-combobox'),
    kovId: document.getElementById('kov-id'),
    btnClearKovId: document.getElementById('btn-clear-kov-id'),
    btnToggleDropdown: document.getElementById('btn-toggle-dropdown'),
    patientListbox: document.getElementById('patient-listbox'),
    patientListStatus: document.getElementById('patient-list-status'),
    selectedUnitBadge: document.getElementById('selected-unit-badge'),
    customIdBadge: document.getElementById('custom-id-badge'),
    btnRefreshPatients: document.getElementById('btn-refresh-patients'),
    btnViewGroup: document.getElementById('btn-view-group'),
    btnViewGroupText: document.getElementById('btn-view-group-text'),
    kovDatum: document.getElementById('kov-datum'),
    photoSlotsContainer: document.getElementById('photo-slots-container'),
    photoSummaryBadge: document.getElementById('photo-summary-badge'),
    borpirDetailsPanel: document.getElementById('borpir-details-panel'),
    borpirRegionsGroup: document.getElementById('borpir-regions-group'),
    borpirBlanchGroup: document.getElementById('borpir-blanch-group'),
    kovTapasztalatok: document.getElementById('kov-tapasztalatok'),
    btnSubmitKovetes: document.getElementById('btn-submit-kovetes'),
    btnResetKovetes: document.getElementById('btn-reset-kovetes'),

    // Overlay & modalok
    loadingOverlay: document.getElementById('loading-overlay'),
    loadingTitle: document.getElementById('loading-title'),
    loadingSubtitle: document.getElementById('loading-subtitle'),

    modalRandomization: document.getElementById('modal-randomization'),
    randPatientId: document.getElementById('rand-patient-id'),
    randGroupBanner: document.getElementById('rand-group-banner'),
    randGroupName: document.getElementById('rand-group-name'),
    randDressingName: document.getElementById('rand-dressing-name'),
    btnRandGoFollowup: document.getElementById('btn-rand-go-followup'),
    btnRandClose: document.getElementById('btn-rand-close'),

    modalKovetesSuccess: document.getElementById('modal-kovetes-success'),
    kovResId: document.getElementById('kov-res-id'),
    kovResSorId: document.getElementById('kov-res-sorid'),
    kovResDatum: document.getElementById('kov-res-datum'),
    kovResPhotos: document.getElementById('kov-res-photos'),
    kovResNotes: document.getElementById('kov-res-notes'),
    kovResTimestamp: document.getElementById('kov-res-timestamp'),
    btnKovSuccessClose: document.getElementById('btn-kov-success-close'),

    modalGroupLookup: document.getElementById('modal-group-lookup'),
    lookupPatientId: document.getElementById('lookup-patient-id'),
    lookupGroupBanner: document.getElementById('lookup-group-banner'),
    lookupGroupName: document.getElementById('lookup-group-name'),
    lookupDressingName: document.getElementById('lookup-dressing-name'),
    btnLookupClose: document.getElementById('btn-lookup-close'),

    modalBradenCalc: document.getElementById('modal-braden-calc'),
    bradenSubscalesContainer: document.getElementById('braden-subscales-container'),
    bradenCalcProgress: document.getElementById('braden-calc-progress'),
    bradenCalcRisk: document.getElementById('braden-calc-risk'),
    bradenCalcTotal: document.getElementById('braden-calc-total'),
    btnBradenClose: document.getElementById('btn-braden-close'),
    btnBradenReset: document.getElementById('btn-braden-reset'),
    btnBradenApply: document.getElementById('btn-braden-apply'),

    modalComfortCalc: document.getElementById('modal-comfort-calc'),
    comfortModalScroll: document.getElementById('comfort-modal-scroll'),
    comfortModeToggle: document.getElementById('comfort-mode-toggle'),
    comfortSubscalesContainer: document.getElementById('comfort-subscales-container'),
    comfortCalcProgress: document.getElementById('comfort-calc-progress'),
    comfortCalcRisk: document.getElementById('comfort-calc-risk'),
    comfortCalcTotal: document.getElementById('comfort-calc-total'),
    btnComfortClose: document.getElementById('btn-comfort-close'),
    btnComfortReset: document.getElementById('btn-comfort-reset'),
    btnComfortApply: document.getElementById('btn-comfort-apply'),

    modalCamera: document.getElementById('modal-camera'),
    cameraRegionTitle: document.getElementById('camera-region-title'),
    cameraVideo: document.getElementById('camera-video'),
    cameraStatusMsg: document.getElementById('camera-status-msg'),
    cameraTorchNotice: document.getElementById('camera-torch-notice'),
    btnCameraClose: document.getElementById('btn-camera-close'),
    btnCameraTorch: document.getElementById('btn-camera-torch'),
    cameraTorchLabel: document.getElementById('camera-torch-label'),
    btnCameraCapture: document.getElementById('btn-camera-capture'),

    modalLightbox: document.getElementById('modal-lightbox'),
    lightboxTitle: document.getElementById('lightbox-title'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxMeta: document.getElementById('lightbox-meta'),
    btnLightboxClose: document.getElementById('btn-lightbox-close')
  };

  /* ========================================================================
   * Inicializálás
   * ====================================================================== */

  function init() {
    setDefaultDates();
    checkBackendConfiguration();
    setupNetworkStatusListeners();
    setupPwaSupport();
    setupTabs();
    setupQuickChips();
    setupBradenCalculator();
    setupComfortCalculator();
    setupPatientCombobox();
    setupErythemaFields();
    renderPhotoSlots();
    setupInAppCamera();
    setupForms();
    setupModals();

    // Ha a backend URL be van állítva, betöltjük a meglévő beteg-ID listát háttérben
    if (isBackendConfigured()) {
      loadPatientIds(false);
    } else {
      el.patientListStatus.textContent = 'Backend URL még nincs beállítva a config.js fájlban.';
    }
  }

  function getLocalTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function setDefaultDates() {
    const today = getLocalTodayISO();
    el.bevDatum.value = today;
    el.kovDatum.value = today;
  }

  function isBackendConfigured() {
    const url = String(CONFIG.APPS_SCRIPT_URL || '').trim();
    return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(\?.*)?$/i.test(url);
  }

  function checkBackendConfiguration() {
    if (!isBackendConfigured()) {
      el.configWarning.classList.remove('hidden');
    } else {
      el.configWarning.classList.add('hidden');
    }
  }

  /* ========================================================================
   * Hálózati állapot & PWA (Service Worker + Telepítés)
   * ====================================================================== */

  function setupNetworkStatusListeners() {
    const update = () => {
      const online = navigator.onLine;
      el.networkStatus.classList.toggle('status-online', online);
      el.networkStatus.classList.toggle('status-offline', !online);
      el.networkStatusText.textContent = online ? 'Online' : 'Offline';
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
  }

  function setupPwaSupport() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch((err) => {
          console.warn('Service Worker regisztráció sikertelen:', err);
        });
      });
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      el.installBanner.classList.remove('hidden');
    });

    el.btnInstallPwa.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      try {
        await state.deferredInstallPrompt.userChoice;
      } finally {
        state.deferredInstallPrompt = null;
        el.installBanner.classList.add('hidden');
      }
    });

    el.btnDismissInstall.addEventListener('click', () => {
      el.installBanner.classList.add('hidden');
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      el.installBanner.classList.add('hidden');
    });
  }

  /* ========================================================================
   * Fülváltás & Értesítések
   * ====================================================================== */

  function setupTabs() {
    el.tabBevonas.addEventListener('click', () => switchTab('bevonas'));
    el.tabKovetes.addEventListener('click', () => switchTab('kovetes'));
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    hideGlobalAlert();

    const isBevonas = tabName === 'bevonas';
    el.tabBevonas.classList.toggle('active', isBevonas);
    el.tabBevonas.setAttribute('aria-selected', String(isBevonas));
    el.panelBevonas.classList.toggle('active', isBevonas);
    el.panelBevonas.classList.toggle('hidden', !isBevonas);
    el.panelBevonas.hidden = !isBevonas;

    el.tabKovetes.classList.toggle('active', !isBevonas);
    el.tabKovetes.setAttribute('aria-selected', String(!isBevonas));
    el.panelKovetes.classList.toggle('active', !isBevonas);
    el.panelKovetes.classList.toggle('hidden', isBevonas);
    el.panelKovetes.hidden = isBevonas;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (!isBevonas && isBackendConfigured() && !state.patientsLoaded && !state.patientsLoading) {
      loadPatientIds(false);
    }
  }

  function showGlobalAlert(type, message) {
    el.globalAlert.className = `banner banner-${type}`;
    el.globalAlert.textContent = message;
    el.globalAlert.classList.remove('hidden');
    el.globalAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function hideGlobalAlert() {
    el.globalAlert.classList.add('hidden');
    el.globalAlert.textContent = '';
  }

  function setLoading(visible, title, subtitle) {
    if (visible) {
      el.loadingTitle.textContent = title || 'Mentés és képek feltöltése folyamatban...';
      el.loadingSubtitle.textContent = subtitle || 'Kérjük, várjon és ne zárja be az ablakot.';
      el.loadingOverlay.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    } else {
      el.loadingOverlay.classList.add('hidden');
      document.body.style.overflow = '';
    }
  }

  /* ========================================================================
   * Ödéma gyorsválasztó chipek
   * ====================================================================== */

  function setupQuickChips() {
    const chips = document.querySelectorAll('.chip-btn');
    const syncChips = () => {
      const current = el.bevOdema.value.trim().toLowerCase();
      chips.forEach((chip) => {
        const match = chip.dataset.value.toLowerCase() === current;
        chip.classList.toggle('active', match);
      });
    };

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        el.bevOdema.value = chip.dataset.value;
        syncChips();
      });
    });

    el.bevOdema.addEventListener('input', syncChips);
  }

  /* ========================================================================
   * Bőrpír kétlépcsős kérdéssor (Bőrpír -> Terület(ek) + Nyomáspróba)
   * ====================================================================== */

  function setupErythemaFields() {
    const borpirRadios = el.formKovetes.querySelectorAll('input[name="borpirVan"]');
    borpirRadios.forEach((radio) => {
      radio.addEventListener('change', syncErythemaPanelVisibility);
    });

    const regionChecks = el.formKovetes.querySelectorAll('input[name="borpirTeruletek"]');
    regionChecks.forEach((cb) => {
      cb.addEventListener('change', () => {
        el.borpirRegionsGroup.classList.remove('field-group-error');
      });
    });

    const blanchRadios = el.formKovetes.querySelectorAll('input[name="nyomasraElhalvanyodik"]');
    blanchRadios.forEach((r) => {
      r.addEventListener('change', () => {
        el.borpirBlanchGroup.classList.remove('field-group-error');
      });
    });

    syncErythemaPanelVisibility();
  }

  function syncErythemaPanelVisibility() {
    const hasErythema = getCheckedRadioValue(el.formKovetes, 'borpirVan', 'false') === 'true';
    el.borpirDetailsPanel.classList.toggle('hidden', !hasErythema);
    el.borpirDetailsPanel.hidden = !hasErythema;

    if (!hasErythema) {
      el.formKovetes.querySelectorAll('input[name="borpirTeruletek"]').forEach((cb) => {
        cb.checked = false;
      });
      el.formKovetes.querySelectorAll('input[name="nyomasraElhalvanyodik"]').forEach((r) => {
        r.checked = false;
      });
      el.borpirRegionsGroup.classList.remove('field-group-error');
      el.borpirBlanchGroup.classList.remove('field-group-error');
    }
  }

  function getSelectedErythemaRegions() {
    const checked = el.formKovetes.querySelectorAll('input[name="borpirTeruletek"]:checked');
    return Array.from(checked).map((cb) => cb.value);
  }

  /* ========================================================================
   * Beteg-ID lista betöltése (doGet) + Kereshető Combobox (Napi követés)
   * ====================================================================== */

  async function loadPatientIds(showFeedback) {
    if (!isBackendConfigured()) {
      el.patientListStatus.textContent = 'Backend URL nincs beállítva (config.js).';
      return;
    }
    if (!navigator.onLine) {
      el.patientListStatus.textContent = 'Offline mód – a beteglista nem frissíthető (kézzel beírható az ID).';
      return;
    }

    state.patientsLoading = true;
    el.btnRefreshPatients.classList.add('spinning');
    el.btnRefreshPatients.disabled = true;
    el.patientListStatus.textContent = 'Beteglista betöltése a táblázatból...';

    try {
      const sep = CONFIG.APPS_SCRIPT_URL.includes('?') ? '&' : '?';
      const url = `${CONFIG.APPS_SCRIPT_URL}${sep}action=patients&_t=${Date.now()}`;
      const data = await fetchJsonWithTimeout(url, { method: 'GET', redirect: 'follow' }, CONFIG.GET_TIMEOUT_MS || 25000);

      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'Ismeretlen hiba a beteglista betöltésekor.');
      }

      state.patients = Array.isArray(data.ids) ? data.ids : [];
      state.patientUnits = {};
      if (Array.isArray(data.patients)) {
        data.patients.forEach((rec) => {
          if (rec && rec.id) {
            state.patientUnits[String(rec.id).toLowerCase()] = String(rec.egyseg || '').trim().toUpperCase();
          }
        });
      }
      state.patientsLoaded = true;

      updatePatientListStatusText();
      renderPatientListbox(el.kovId.value);
      updateCustomIdBadge();

      if (showFeedback) {
        showGlobalAlert('success', `Beteglista frissítve (${state.patients.length} beteg).`);
      }
    } catch (err) {
      console.error('Beteglista betöltési hiba:', err);
      el.patientListStatus.textContent = 'Nem sikerült betölteni a beteglistát – az ID kézzel is beírható.';
      if (showFeedback) {
        showGlobalAlert('error', `Nem sikerült frissíteni a beteglistát: ${err.message}`);
      }
    } finally {
      state.patientsLoading = false;
      el.btnRefreshPatients.classList.remove('spinning');
      el.btnRefreshPatients.disabled = false;
    }
  }

  function formatUnitLabel(unitCode) {
    if (unitCode === 'T') return 'Tűzoltó (T)';
    if (unitCode === 'B') return 'Bókay (B)';
    return '';
  }

  function getFilteredPatientsByUnit() {
    if (!state.unitFilter) return state.patients;
    return state.patients.filter((id) => {
      const u = state.patientUnits[id.toLowerCase()] || '';
      return u === state.unitFilter;
    });
  }

  function updatePatientListStatusText() {
    if (!state.patientsLoaded) return;
    if (state.patients.length === 0) {
      el.patientListStatus.textContent = 'Még nincs bevont beteg a Bevonás táblázatban (ID kézzel is beírható).';
      return;
    }
    if (state.unitFilter) {
      const unitCount = getFilteredPatientsByUnit().length;
      el.patientListStatus.textContent = `${formatUnitLabel(state.unitFilter)}: ${unitCount} beteg (összesen ${state.patients.length}).`;
    } else {
      el.patientListStatus.textContent = `${state.patients.length} bevont beteg betöltve (legfrissebbek elöl).`;
    }
  }

  function setUnitFilter(unitCode, persist) {
    state.unitFilter = (unitCode === 'T' || unitCode === 'B') ? unitCode : '';
    if (el.unitFilterBar) {
      el.unitFilterBar.querySelectorAll('.unit-filter-btn').forEach((btn) => {
        btn.classList.toggle('active', (btn.dataset.unit || '') === state.unitFilter);
      });
    }
    if (persist) {
      try {
        window.localStorage.setItem('dress_picu_unit_filter', state.unitFilter);
      } catch (_e) {}
    }
    updatePatientListStatusText();
    renderPatientListbox(state.dropdownOpen ? '' : el.kovId.value);
  }

  function setupPatientCombobox() {
    // Mentett egység-szűrő visszaállítása (pl. osztályos telefonon kényelmes)
    try {
      const savedUnit = window.localStorage.getItem('dress_picu_unit_filter');
      if (savedUnit === 'T' || savedUnit === 'B') {
        setUnitFilter(savedUnit, false);
      }
    } catch (_e) {}

    if (el.unitFilterBar) {
      el.unitFilterBar.addEventListener('click', (event) => {
        const btn = event.target.closest('.unit-filter-btn');
        if (!btn) return;
        setUnitFilter(btn.dataset.unit || '', true);
      });
    }

    el.btnRefreshPatients.addEventListener('click', () => loadPatientIds(true));
    el.btnViewGroup.addEventListener('click', handleViewGroupClick);

    el.kovId.addEventListener('focus', () => {
      const current = el.kovId.value.trim().toLowerCase();
      const isExactMatch = current === '' || state.patients.some((id) => id.toLowerCase() === current);
      openDropdown(isExactMatch);
    });

    el.kovId.addEventListener('input', () => {
      el.kovId.classList.remove('input-error');
      openDropdown(false);
      updateClearButton();
      updateCustomIdBadge();
    });

    el.btnToggleDropdown.addEventListener('click', () => {
      if (state.dropdownOpen) {
        closeDropdown();
      } else {
        // A nyílra kattintva mindig az ÖSSZES beteg-ID jelenjen meg, még ha már be is van írva egy ID
        openDropdown(true);
      }
    });

    el.btnClearKovId.addEventListener('click', () => {
      el.kovId.value = '';
      updateClearButton();
      updateCustomIdBadge();
      el.kovId.focus();
      openDropdown(true);
    });

    // Kívülre kattintás bezárja a legördülő listát
    document.addEventListener('click', (event) => {
      if (!el.patientCombobox.contains(event.target)) {
        closeDropdown();
      }
    });

    // Escape billentyű bezárja a listát
    el.kovId.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeDropdown();
      }
    });
  }

  function openDropdown(showAll) {
    state.dropdownOpen = true;
    renderPatientListbox(showAll ? '' : el.kovId.value);
    el.patientListbox.classList.remove('hidden');
    el.kovId.setAttribute('aria-expanded', 'true');
  }

  function closeDropdown() {
    state.dropdownOpen = false;
    el.patientListbox.classList.add('hidden');
    el.kovId.setAttribute('aria-expanded', 'false');
  }

  function updateClearButton() {
    el.btnClearKovId.classList.toggle('hidden', el.kovId.value.trim() === '');
  }

  function updateCustomIdBadge() {
    const val = el.kovId.value.trim();
    if (!val || !state.patientsLoaded) {
      el.customIdBadge.classList.add('hidden');
      if (el.selectedUnitBadge) el.selectedUnitBadge.classList.add('hidden');
      return;
    }
    const lower = val.toLowerCase();
    const exists = state.patients.some((id) => id.toLowerCase() === lower);
    el.customIdBadge.classList.toggle('hidden', exists);

    if (el.selectedUnitBadge) {
      const unitCode = exists ? (state.patientUnits[lower] || '') : '';
      if (unitCode === 'T' || unitCode === 'B') {
        el.selectedUnitBadge.textContent = formatUnitLabel(unitCode);
        el.selectedUnitBadge.className = `pill-badge ${unitCode === 'T' ? 'pill-unit-t' : 'pill-unit-b'}`;
      } else {
        el.selectedUnitBadge.classList.add('hidden');
      }
    }
  }

  function renderPatientListbox(query) {
    const q = String(query || '').trim().toLowerCase();
    const baseList = getFilteredPatientsByUnit();
    const filtered = q
      ? baseList.filter((id) => id.toLowerCase().includes(q))
      : baseList;

    el.patientListbox.innerHTML = '';

    if (filtered.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'combobox-empty';
      if (q) {
        emptyLi.textContent = `Nincs találat a listában („${query.trim()}”).`;
      } else if (state.unitFilter) {
        emptyLi.textContent = `Nincs bevont beteg a(z) ${formatUnitLabel(state.unitFilter)} szűrőben – váltson „Mind”-re vagy frissítse a listát.`;
      } else {
        emptyLi.textContent = 'Nincs megjeleníthető betegkód. Frissítse a listát.';
      }
      el.patientListbox.appendChild(emptyLi);
      return;
    }

    const currentVal = el.kovId.value.trim().toLowerCase();
    const fragment = document.createDocumentFragment();

    filtered.forEach((id) => {
      const li = document.createElement('li');
      li.className = 'combobox-item';
      li.setAttribute('role', 'option');
      if (id.toLowerCase() === currentVal) {
        li.classList.add('selected');
        li.setAttribute('aria-selected', 'true');
      }

      const idSpan = document.createElement('span');
      idSpan.textContent = id;
      li.appendChild(idSpan);

      const unitCode = state.patientUnits[id.toLowerCase()] || '';
      if (unitCode === 'T' || unitCode === 'B') {
        const chip = document.createElement('span');
        chip.className = `unit-chip ${unitCode === 'T' ? 'unit-chip-t' : 'unit-chip-b'}`;
        chip.textContent = unitCode;
        li.appendChild(chip);
      }

      li.addEventListener('mousedown', (e) => e.preventDefault());
      li.addEventListener('click', () => {
        el.kovId.value = id;
        el.kovId.classList.remove('input-error');
        updateClearButton();
        updateCustomIdBadge();
        closeDropdown();
      });
      fragment.appendChild(li);
    });

    el.patientListbox.appendChild(fragment);
  }

  /* ========================================================================
   * 5 Fotófeltöltő slot + Kliensoldali Canvas képtömörítés (max 1600px, JPEG 0.8)
   * ====================================================================== */

  function renderPhotoSlots() {
    el.photoSlotsContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();

    PHOTO_REGIONS.forEach((def) => {
      const slot = document.createElement('div');
      slot.className = 'photo-slot';
      slot.id = `slot-${def.key}`;

      slot.innerHTML = `
        <div class="photo-slot-head">
          <div>
            <h3 class="photo-slot-title">${escapeHtml(def.label)}</h3>
            <p class="photo-slot-hint">${escapeHtml(def.hint)}</p>
          </div>
          <span class="photo-slot-status" id="status-${def.key}">Nincs fotó</span>
        </div>

        <!-- Tartalék közvetlen hátsó kamera bemenet (accept="image/*" capture="environment") -->
        <input
          type="file"
          id="cam-input-${def.key}"
          class="file-input-hidden"
          accept="image/*"
          capture="environment"
        />

        <div class="photo-capture-row" id="capture-row-${def.key}">
          <button type="button" class="btn-camera" data-action="camera" data-key="${def.key}">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>Fotózás (${escapeHtml(def.label)})</span>
          </button>
        </div>

        <div class="photo-preview-wrap hidden" id="preview-wrap-${def.key}">
          <button type="button" class="photo-thumb-btn" data-action="lightbox" data-key="${def.key}" aria-label="${escapeHtml(def.label)} fotó nagyítása">
            <img id="thumb-${def.key}" class="photo-thumb-img" src="" alt="${escapeHtml(def.label)} előnézet" />
          </button>
          <div class="photo-preview-info">
            <div class="photo-meta-text" id="meta-${def.key}">—</div>
            <div class="photo-preview-actions">
              <button type="button" class="btn-photo-retake" data-action="camera" data-key="${def.key}">Újrafotózás</button>
              <button type="button" class="btn-photo-delete" data-action="delete" data-key="${def.key}">Törlés</button>
            </div>
          </div>
        </div>
      `;

      fragment.appendChild(slot);
    });

    el.photoSlotsContainer.appendChild(fragment);

    // Tartalék file-input eseménykezelők (ha a beépített kamera nem érhető el)
    PHOTO_REGIONS.forEach((def) => {
      const camInput = document.getElementById(`cam-input-${def.key}`);
      camInput.addEventListener('change', async (event) => {
        const input = event.target;
        const file = input.files && input.files[0];
        if (!file) return;
        await processSelectedPhoto(def, file);
        // KRITIKUS iOS Safari-hoz: azonos fájlnév (image.jpg) újrafotózásához törölni kell a value-t
        input.value = '';
      });
    });

    el.photoSlotsContainer.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const key = btn.dataset.key;

      if (action === 'camera') {
        const def = PHOTO_REGIONS.find((r) => r.key === key);
        if (def) openInAppCamera(def);
      } else if (action === 'delete') {
        removePhoto(key);
      } else if (action === 'lightbox') {
        openLightbox(key);
      }
    });

    updatePhotoSummaryBadge();
  }

  /* ========================================================================
   * Beépített, Galéria-mentes kamera (getUserMedia -> Canvas, 0 helyi mentés)
   * ====================================================================== */

  function setupInAppCamera() {
    el.btnCameraClose.addEventListener('click', closeInAppCamera);
    el.btnCameraCapture.addEventListener('click', captureInAppPhoto);
    el.btnCameraTorch.addEventListener('click', toggleCameraTorch);

    // Háttérbe tételkor vagy oldal elhagyásakor azonnal leállítjuk a kamerát (és a vakut is)
    window.addEventListener('pagehide', closeInAppCamera);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.cameraStream) {
        closeInAppCamera();
      }
    });
  }

  function updateTorchButtonUI(unsupported) {
    if (!el.btnCameraTorch || !el.cameraTorchLabel) return;
    if (unsupported) {
      el.btnCameraTorch.classList.remove('torch-on');
      el.btnCameraTorch.setAttribute('aria-pressed', 'false');
      el.btnCameraTorch.disabled = true;
      el.cameraTorchLabel.textContent = 'Nincs vaku';
      return;
    }
    el.btnCameraTorch.classList.toggle('torch-on', state.cameraTorchOn);
    el.btnCameraTorch.setAttribute('aria-pressed', String(state.cameraTorchOn));
    el.cameraTorchLabel.textContent = state.cameraTorchOn ? 'Vaku: BE' : 'Vaku: KI';
  }

  function showCameraTorchNotice(message) {
    if (!el.cameraTorchNotice) return;
    if (state.cameraTorchNoticeTimer) {
      clearTimeout(state.cameraTorchNoticeTimer);
      state.cameraTorchNoticeTimer = null;
    }
    el.cameraTorchNotice.textContent = message;
    el.cameraTorchNotice.classList.remove('hidden');
    state.cameraTorchNoticeTimer = setTimeout(() => {
      el.cameraTorchNotice.classList.add('hidden');
      state.cameraTorchNoticeTimer = null;
    }, 4500);
  }

  function hideCameraTorchNotice() {
    if (state.cameraTorchNoticeTimer) {
      clearTimeout(state.cameraTorchNoticeTimer);
      state.cameraTorchNoticeTimer = null;
    }
    if (el.cameraTorchNotice) {
      el.cameraTorchNotice.classList.add('hidden');
      el.cameraTorchNotice.textContent = '';
    }
  }

  function initCameraTorchCapability(stream) {
    const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (!track || typeof track.applyConstraints !== 'function') {
      state.cameraTorchSupported = false;
      updateTorchButtonUI(true);
      return;
    }

    const inspect = () => {
      if (state.cameraStream !== stream) return;
      let caps = null;
      try {
        caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
      } catch (_e) {
        caps = null;
      }

      if (caps && caps.torch === true) {
        state.cameraTorchSupported = true;
        el.btnCameraTorch.disabled = false;
        updateTorchButtonUI(false);
        return true;
      }
      if (!caps || typeof caps.torch === 'undefined') {
        // Egyes mobil böngészők nem publikálják a getCapabilities().torch mezőt, de gombnyomásra működhet
        state.cameraTorchSupported = true;
        el.btnCameraTorch.disabled = false;
        updateTorchButtonUI(false);
        return true;
      }
      return false;
    };

    if (!inspect()) {
      // Néhány Android/iOS készüléken 150–300 ms után jelenik meg a torch képesség a stream indulása után
      setTimeout(() => {
        if (state.cameraStream !== stream) return;
        if (!inspect()) {
          state.cameraTorchSupported = false;
          updateTorchButtonUI(true);
        }
      }, 300);
    }
  }

  async function toggleCameraTorch() {
    const stream = state.cameraStream;
    const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (!track || typeof track.applyConstraints !== 'function') {
      state.cameraTorchSupported = false;
      updateTorchButtonUI(true);
      showCameraTorchNotice('Ez az eszköz vagy böngésző nem támogatja a beépített vakut.');
      return;
    }

    const nextState = !state.cameraTorchOn;
    el.btnCameraTorch.disabled = true;

    try {
      try {
        await track.applyConstraints({ advanced: [{ torch: nextState }] });
      } catch (_advErr) {
        await track.applyConstraints({ torch: nextState });
      }
      if (state.cameraStream !== stream) return;
      state.cameraTorchOn = nextState;
      el.btnCameraTorch.disabled = false;
      updateTorchButtonUI(false);
      hideCameraTorchNotice();
    } catch (err) {
      console.warn('Vaku vezérlés nem támogatott ezen a készüléken:', err);
      state.cameraTorchOn = false;
      state.cameraTorchSupported = false;
      updateTorchButtonUI(true);
      showCameraTorchNotice('Ez az eszköz vagy böngésző nem engedélyezi a vaku vezérlését (régebbi iOS vagy vaku nélküli tablet esetén).');
    }
  }

  async function openInAppCamera(def) {
    hideGlobalAlert();
    hideCameraTorchNotice();

    // Ha a böngésző nem támogatja a beépített élő kamerát, a közvetlen capture="environment" bemenetre esünk vissza
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      document.getElementById(`cam-input-${def.key}`).click();
      return;
    }

    stopCameraStream();
    state.activeCameraRegion = def;
    el.cameraRegionTitle.textContent = def.label;
    el.cameraStatusMsg.textContent = 'Hátsó kamera indítása...';
    el.cameraStatusMsg.classList.remove('hidden');
    el.btnCameraCapture.disabled = true;
    el.btnCameraTorch.disabled = true;
    updateTorchButtonUI(false);
    el.modalCamera.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      } catch (_highResErr) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false
        });
      }

      // Ha közben bezárta a felhasználó
      if (!state.activeCameraRegion || el.modalCamera.classList.contains('hidden')) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      state.cameraStream = stream;
      el.cameraVideo.srcObject = stream;
      await el.cameraVideo.play();

      el.cameraStatusMsg.classList.add('hidden');
      el.btnCameraCapture.disabled = false;
      initCameraTorchCapability(stream);
    } catch (err) {
      console.warn('Beépített kamera nem indítható, tartalék kamerára váltás:', err);
      closeInAppCamera();
      // Tartalék: közvetlen telefonos kamera (capture="environment", Galéria nélkül)
      document.getElementById(`cam-input-${def.key}`).click();
    }
  }

  function captureInAppPhoto() {
    const def = state.activeCameraRegion;
    const video = el.cameraVideo;
    if (!def || !video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = CONFIG.IMAGE_MAX_DIMENSION || 1600;
    const quality = CONFIG.IMAGE_JPEG_QUALITY || 0.8;
    const canvas = document.createElement('canvas');

    try {
      const sourceWidth = video.videoWidth;
      const sourceHeight = video.videoHeight;
      const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
      const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
      const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('A böngésző Canvas motorja nem elérhető.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const byteLength = Math.floor((base64.length * 3) / 4);
      const sizeKB = Math.max(1, Math.round(byteLength / 1024));

      applyCapturedPhotoToSlot(def, {
        dataUrl,
        base64,
        width: targetWidth,
        height: targetHeight,
        sizeKB
      });
    } catch (err) {
      console.error('Beépített kamera mentési hiba:', err);
      showGlobalAlert('error', `A(z) ${def.label} fotó készítése nem sikerült: ${err.message}`);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      closeInAppCamera();
    }
  }

  function stopCameraStream() {
    if (state.cameraStream) {
      const tracks = state.cameraStream.getTracks();
      if (state.cameraTorchOn) {
        const videoTrack = state.cameraStream.getVideoTracks ? state.cameraStream.getVideoTracks()[0] : null;
        if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
          try {
            Promise.resolve(videoTrack.applyConstraints({ advanced: [{ torch: false }] })).catch(() => {});
          } catch (_e) {}
        }
      }
      tracks.forEach((track) => track.stop());
      state.cameraStream = null;
    }
    state.cameraTorchOn = false;
    state.cameraTorchSupported = false;
    updateTorchButtonUI(false);
    if (el.btnCameraTorch) {
      el.btnCameraTorch.disabled = true;
    }
    hideCameraTorchNotice();
    if (el.cameraVideo) {
      el.cameraVideo.srcObject = null;
    }
  }

  function closeInAppCamera() {
    stopCameraStream();
    state.activeCameraRegion = null;
    el.btnCameraCapture.disabled = true;
    el.modalCamera.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function applyCapturedPhotoToSlot(def, compressed) {
    state.photos[def.key] = {
      ...compressed,
      region: def.region,
      label: def.label
    };

    const slot = document.getElementById(`slot-${def.key}`);
    const captureRow = document.getElementById(`capture-row-${def.key}`);
    const previewWrap = document.getElementById(`preview-wrap-${def.key}`);
    const thumbImg = document.getElementById(`thumb-${def.key}`);
    const statusEl = document.getElementById(`status-${def.key}`);
    const metaEl = document.getElementById(`meta-${def.key}`);

    slot.classList.add('has-photo');
    captureRow.classList.add('hidden');
    previewWrap.classList.remove('hidden');
    thumbImg.src = compressed.dataUrl;
    statusEl.textContent = `Csatolva • ${compressed.sizeKB} KB`;
    metaEl.textContent = `${compressed.width} × ${compressed.height} px • ${compressed.sizeKB} KB (JPEG)`;

    updatePhotoSummaryBadge();
  }

  async function processSelectedPhoto(def, file) {
    const statusEl = document.getElementById(`status-${def.key}`);
    statusEl.textContent = 'Tömörítés...';

    try {
      const maxDim = CONFIG.IMAGE_MAX_DIMENSION || 1600;
      const quality = CONFIG.IMAGE_JPEG_QUALITY || 0.8;
      const compressed = await compressImageToJpeg(file, maxDim, quality);
      applyCapturedPhotoToSlot(def, compressed);
    } catch (err) {
      console.error('Képtömörítési hiba:', err);
      statusEl.textContent = 'Hiba';
      showGlobalAlert('error', `A(z) ${def.label} fotó feldolgozása nem sikerült: ${err.message}`);
    }
  }

  function removePhoto(key) {
    delete state.photos[key];

    const slot = document.getElementById(`slot-${key}`);
    const captureRow = document.getElementById(`capture-row-${key}`);
    const previewWrap = document.getElementById(`preview-wrap-${key}`);
    const thumbImg = document.getElementById(`thumb-${key}`);
    const statusEl = document.getElementById(`status-${key}`);

    slot.classList.remove('has-photo');
    captureRow.classList.remove('hidden');
    previewWrap.classList.add('hidden');
    thumbImg.src = '';
    statusEl.textContent = 'Nincs fotó';

    updatePhotoSummaryBadge();
  }

  function clearAllPhotos() {
    PHOTO_REGIONS.forEach((def) => removePhoto(def.key));
  }

  function updatePhotoSummaryBadge() {
    const keys = Object.keys(state.photos);
    const count = keys.length;
    const totalKB = keys.reduce((sum, k) => sum + (state.photos[k].sizeKB || 0), 0);

    if (count > 0) {
      el.photoSummaryBadge.textContent = `${count} / ${PHOTO_REGIONS.length} fotó • ~${totalKB} KB`;
      el.photoSummaryBadge.classList.add('has-photos');
    } else {
      el.photoSummaryBadge.textContent = `0 / ${PHOTO_REGIONS.length} fotó`;
      el.photoSummaryBadge.classList.remove('has-photos');
    }
  }

  /**
   * Kliensoldali képtömörítés HTML5 Canvas-szal:
   * - Max 1600px szélesség / magasság (kisebb képet nem nagyít fel)
   * - JPEG 0.8 minőség
   * - iOS memória-biztos felszabadítás (canvas méret nullázása + objectURL/bitmap close)
   */
  async function compressImageToJpeg(file, maxDimension, quality) {
    if (!file.type || !file.type.startsWith('image/')) {
      // Egyes mobil böngészők üres file.type-ot adnak kamerafotóra -> engedjük tovább próbálkozni
      if (file.type && !file.type.startsWith('image/')) {
        throw new Error('Csak képfájl tölthető fel.');
      }
    }

    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawable = null;
    let cleanup = () => {};

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        drawable = bitmap;
        cleanup = () => bitmap.close();
      } catch (_bitmapErr) {
        // Fallback Image elemre
      }
    }

    if (!drawable) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await loadImageFromUrl(objectUrl);
        sourceWidth = img.naturalWidth || img.width;
        sourceHeight = img.naturalHeight || img.height;
        drawable = img;
        cleanup = () => URL.revokeObjectURL(objectUrl);
      } catch (imgErr) {
        URL.revokeObjectURL(objectUrl);
        throw new Error('A kiválasztott kép nem olvasható.');
      }
    }

    const canvas = document.createElement('canvas');
    try {
      const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
      const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
      const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('A böngésző Canvas motorja nem elérhető.');
      }

      // Fehér háttér átlátszó PNG-k esetére
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const byteLength = Math.floor((base64.length * 3) / 4);
      const sizeKB = Math.max(1, Math.round(byteLength / 1024));

      return {
        dataUrl,
        base64,
        width: targetWidth,
        height: targetHeight,
        sizeKB
      };
    } finally {
      cleanup();
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Képbetöltési hiba'));
      img.src = url;
    });
  }

  /* ========================================================================
   * Űrlap validációk és beküldés (CORS-barát text/plain JSON POST)
   * ====================================================================== */

  function setupForms() {
    el.formBevonas.addEventListener('submit', handleBevonasSubmit);
    el.formKovetes.addEventListener('submit', handleKovetesSubmit);

    el.bevBmi.addEventListener('input', () => el.bevBmi.classList.remove('input-error'));
    el.bevHemoglobin.addEventListener('input', () => el.bevHemoglobin.classList.remove('input-error'));
    el.bevAlbumin.addEventListener('input', () => el.bevAlbumin.classList.remove('input-error'));
    el.bevBraden.addEventListener('input', () => el.bevBraden.classList.remove('input-error'));
    el.formBevonas.querySelectorAll('input[name="egyseg"]').forEach((r) => {
      r.addEventListener('change', () => el.bevEgysegGroup.classList.remove('field-group-error'));
    });

    el.btnResetBevonas.addEventListener('click', () => {
      if (window.confirm('Biztosan törli a Bevonás űrlap összes kitöltött mezőjét?')) {
        resetBevonasForm();
        hideGlobalAlert();
      }
    });

    el.btnResetKovetes.addEventListener('click', () => {
      if (window.confirm('Biztosan törli a Napi követés mezőit és a csatolt fotókat?')) {
        resetKovetesForm();
        hideGlobalAlert();
      }
    });
  }

  function parseOptionalDecimalInput(inputEl, fieldLabel) {
    const raw = inputEl.value.trim();
    if (raw === '') {
      return { ok: true, value: '' };
    }
    const normalized = raw.replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
      inputEl.classList.add('input-error');
      inputEl.focus();
      return {
        ok: false,
        error: `A(z) „${fieldLabel}” mezőbe csak érvényes szám írható (pl. 16,4 vagy 0).`
      };
    }
    const num = Number(normalized);
    if (Number.isNaN(num)) {
      inputEl.classList.add('input-error');
      inputEl.focus();
      return { ok: false, error: `Érvénytelen szám a(z) „${fieldLabel}” mezőben.` };
    }
    return { ok: true, value: num };
  }

  function getCheckedRadioValue(formEl, name, fallback) {
    const checked = formEl.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
  }

  async function handleBevonasSubmit(event) {
    event.preventDefault();
    if (state.isSubmitting) return;
    hideGlobalAlert();

    if (!isBackendConfigured()) {
      showGlobalAlert('error', 'A Google Apps Script Web App URL még nincs beállítva a config.js fájlban.');
      return;
    }

    if (!navigator.onLine) {
      showGlobalAlert('error', 'Nincs internetkapcsolat! Kérjük, ellenőrizze a Wi-Fi / mobiladat kapcsolatot, majd próbálja újra.');
      return;
    }

    const egyseg = getCheckedRadioValue(el.formBevonas, 'egyseg', '');
    if (egyseg !== 'T' && egyseg !== 'B') {
      el.bevEgysegGroup.classList.add('field-group-error');
      el.bevEgysegGroup.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showGlobalAlert('error', 'Kérjük, válassza ki a részleget (Tűzoltó vagy Bókay)!');
      return;
    }

    // Numerikus mezők validációja (a 0 kifejezetten érvényes érték!)
    const bmiRes = parseOptionalDecimalInput(el.bevBmi, 'BMI');
    if (!bmiRes.ok) { showGlobalAlert('error', bmiRes.error); return; }

    const hgbRes = parseOptionalDecimalInput(el.bevHemoglobin, 'Hemoglobin');
    if (!hgbRes.ok) { showGlobalAlert('error', hgbRes.error); return; }

    const albRes = parseOptionalDecimalInput(el.bevAlbumin, 'Albumin');
    if (!albRes.ok) { showGlobalAlert('error', albRes.error); return; }

    const bradenRes = parseOptionalDecimalInput(el.bevBraden, 'Braden Q pontszám');
    if (!bradenRes.ok) { showGlobalAlert('error', bradenRes.error); return; }
    if (bradenRes.value === '') {
      el.bevBraden.classList.add('input-error');
      el.bevBraden.focus();
      showGlobalAlert('error', 'A Braden Q pontszám megadása kötelező! (A 0 is érvényes érték.)');
      return;
    }

    const payload = {
      action: 'bevonas',
      // ID üresen megy -> a backend generálja a következő egyedi sorszámot (001, 002...)
      egyseg: egyseg,
      datum: el.bevDatum.value || getLocalTodayISO(),
      nem: getCheckedRadioValue(el.formBevonas, 'nem', ''),
      eletkor: el.bevEletkor.value.trim(),
      bmi: bmiRes.value,
      hemoglobin: hgbRes.value,
      albumin: albRes.value,
      keringestamogatas: el.bevKeringes.value.trim(),
      relaxansok: el.bevRelaxans.value.trim(),
      vazopresszorok: el.bevVazopresszor.value.trim(),
      szedacioMelysege: el.bevSzedacio.value.trim(),
      odema: el.bevOdema.value.trim(),
      verzes: getCheckedRadioValue(el.formBevonas, 'verzes', 'Nem'),
      diabetes: getCheckedRadioValue(el.formBevonas, 'diabetes', 'Nem'),
      bradenQ: bradenRes.value // 0 esetén szám 0 marad!
    };

    state.isSubmitting = true;
    el.btnSubmitBevonas.disabled = true;
    setLoading(true, 'Bevonás mentése, ID-generálás és randomizáció...', 'Adatlap létrehozása és csoport kisorsolása...');

    try {
      const result = await postToAppsScript(payload, CONFIG.POST_BEVONAS_TIMEOUT_MS || 45000);
      if (!result || !result.ok) {
        throw new Error((result && result.error) || 'Ismeretlen hiba a mentés során.');
      }

      // Új beteg-ID (és egysége) azonnali hozzáadása a helyi listához a Napi követéshez
      if (!state.patients.some((p) => p.toLowerCase() === result.id.toLowerCase())) {
        state.patients.unshift(result.id);
      }
      if (result.egyseg) {
        state.patientUnits[String(result.id).toLowerCase()] = String(result.egyseg).toUpperCase();
      }
      state.patientsLoaded = true;
      updatePatientListStatusText();
      renderPatientListbox(el.kovId.value);

      resetBevonasForm();
      showRandomizationModal(result);
    } catch (err) {
      console.error('Bevonás mentési hiba:', err);
      showGlobalAlert('error', `Sikertelen mentés: ${err.message}`);
    } finally {
      state.isSubmitting = false;
      el.btnSubmitBevonas.disabled = false;
      setLoading(false);
    }
  }

  async function handleKovetesSubmit(event) {
    event.preventDefault();
    if (state.isSubmitting) return;
    hideGlobalAlert();

    if (!isBackendConfigured()) {
      showGlobalAlert('error', 'A Google Apps Script Web App URL még nincs beállítva a config.js fájlban.');
      return;
    }

    if (!navigator.onLine) {
      showGlobalAlert('error', 'Nincs internetkapcsolat! Kérjük, ellenőrizze a Wi-Fi / mobiladat kapcsolatot, majd próbálja újra.');
      return;
    }

    const id = el.kovId.value.trim();
    if (!id) {
      el.kovId.classList.add('input-error');
      el.kovId.focus();
      showGlobalAlert('error', 'Kérjük, válasszon ki egy Beteg ID-t a listából!');
      return;
    }

    // Ha betöltődött a bevont betegek listája, csak a listában szereplő ID-t engedjük beküldeni (elgépelés ellen)
    let resolvedId = id;
    if (state.patientsLoaded) {
      const matched = state.patients.find((p) => p.toLowerCase() === id.toLowerCase());
      if (!matched) {
        el.kovId.classList.add('input-error');
        el.kovId.focus();
        openDropdown(true);
        showGlobalAlert('error', `A(z) „${id}” azonosító nem szerepel a bevont betegek listájában. Kérjük, válasszon a listából (vagy frissítse a listát)!`);
        return;
      }
      resolvedId = matched;
    }

    if (/[\\/:*?"<>|]/.test(id)) {
      el.kovId.classList.add('input-error');
      el.kovId.focus();
      showGlobalAlert('error', 'A Beteg ID nem tartalmazhat speciális fájlnév-karaktereket (\\ / : * ? " < > |).');
      return;
    }

    const photosPayload = {};
    let photoCount = 0;
    PHOTO_REGIONS.forEach((def) => {
      if (state.photos[def.key] && state.photos[def.key].base64) {
        photosPayload[def.key] = state.photos[def.key].base64;
        photoCount += 1;
      }
    });

    const borpirVan = getCheckedRadioValue(el.formKovetes, 'borpirVan', 'false') === 'true';
    let borpirTeruletek = [];
    let nyomasraElhalvanyodik = null;

    if (borpirVan) {
      borpirTeruletek = getSelectedErythemaRegions();
      if (borpirTeruletek.length === 0) {
        el.borpirRegionsGroup.classList.add('field-group-error');
        el.borpirRegionsGroup.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showGlobalAlert('error', 'Bőrpír esetén kérjük, jelölje ki legalább egy érintett testterületet!');
        return;
      }

      const blanchVal = getCheckedRadioValue(el.formKovetes, 'nyomasraElhalvanyodik', '');
      if (blanchVal !== 'true' && blanchVal !== 'false') {
        el.borpirBlanchGroup.classList.add('field-group-error');
        el.borpirBlanchGroup.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showGlobalAlert('error', 'Bőrpír esetén kérjük, válaszoljon az „Enyhe nyomásra elhalványodik?” kérdésre!');
        return;
      }
      nyomasraElhalvanyodik = blanchVal === 'true';
    }

    const payload = {
      action: 'napi_kovetes',
      id: resolvedId,
      datum: el.kovDatum.value || getLocalTodayISO(),
      photos: photosPayload,
      borpirVan: borpirVan,
      borpirTeruletek: borpirTeruletek,
      nyomasraElhalvanyodik: nyomasraElhalvanyodik,
      egyebTapasztalatok: el.kovTapasztalatok.value.trim()
    };

    state.isSubmitting = true;
    el.btnSubmitKovetes.disabled = true;
    const subMsg = photoCount > 0
      ? `${photoCount} db tömörített fotó és az észrevételek feltöltése a Google Drive-ba...`
      : 'Észrevételek mentése a Google Táblázatba és a Drive-ba...';
    setLoading(true, 'Mentés és képek feltöltése folyamatban...', subMsg);

    try {
      const result = await postToAppsScript(payload, CONFIG.POST_KOVETES_TIMEOUT_MS || 90000);
      if (!result || !result.ok) {
        throw new Error((result && result.error) || 'Ismeretlen hiba a napi követés mentésekor.');
      }

      resetKovetesForm();
      showKovetesSuccessModal(result);
    } catch (err) {
      console.error('Napi követés mentési hiba:', err);
      showGlobalAlert('error', `Sikertelen mentés: ${err.message} (A rögzített adatok és fotók megmaradtak, próbálja újra.)`);
    } finally {
      state.isSubmitting = false;
      el.btnSubmitKovetes.disabled = false;
      setLoading(false);
    }
  }

  /**
   * CORS-barát `text/plain` JSON POST kérés Google Apps Script Web App felé.
   * Elkerüli a böngésző OPTIONS preflight kérését.
   */
  async function postToAppsScript(payload, timeoutMs) {
    return fetchJsonWithTimeout(
      CONFIG.APPS_SCRIPT_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(payload),
        redirect: 'follow'
      },
      timeoutMs
    );
  }

  async function fetchJsonWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const text = await response.text();

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} szerverhiba.`);
      }

      try {
        return JSON.parse(text);
      } catch (_parseErr) {
        if (text.includes('accounts.google.com') || text.includes('Sign in')) {
          throw new Error('A Google Apps Script Web App hozzáférése nincs „Bárki (Anyone)” értékre állítva!');
        }
        throw new Error('A szerver nem érvényes JSON választ küldött. Ellenőrizze az Apps Script üzembe helyezést.');
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Időtúllépés a szerverrel való kommunikáció során. Kérjük, próbálja újra.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ========================================================================
   * Űrlapok alaphelyzetbe állítása
   * ====================================================================== */

  function resetBevonasForm() {
    el.formBevonas.reset();
    el.bevDatum.value = getLocalTodayISO();
    el.formBevonas.querySelectorAll('.input-error').forEach((n) => n.classList.remove('input-error'));
    el.bevEgysegGroup.classList.remove('field-group-error');
    document.querySelectorAll('.chip-btn.active').forEach((c) => c.classList.remove('active'));
    resetBradenCalculatorState();
    resetComfortCalculatorState();
  }

  function resetKovetesForm() {
    el.formKovetes.reset();
    el.kovDatum.value = getLocalTodayISO();
    el.kovId.value = '';
    el.kovId.classList.remove('input-error');
    updateClearButton();
    updateCustomIdBadge();
    closeDropdown();
    syncErythemaPanelVisibility();
    clearAllPhotos();
  }

  /* ========================================================================
   * Modal ablakok (Randomizáció, Napi követés siker, Fotó Lightbox)
   * ====================================================================== */

  function setupModals() {
    el.btnRandClose.addEventListener('click', () => {
      el.modalRandomization.classList.add('hidden');
      document.body.style.overflow = '';
    });

    el.btnRandGoFollowup.addEventListener('click', () => {
      el.modalRandomization.classList.add('hidden');
      document.body.style.overflow = '';
      switchTab('kovetes');
      if (state.lastRandomizedId) {
        if (state.unitFilter && state.lastRandomizedUnit && state.unitFilter !== state.lastRandomizedUnit) {
          setUnitFilter(state.lastRandomizedUnit, false);
        }
        el.kovId.value = state.lastRandomizedId;
        updateClearButton();
        updateCustomIdBadge();
      }
    });

    el.btnKovSuccessClose.addEventListener('click', () => {
      el.modalKovetesSuccess.classList.add('hidden');
      document.body.style.overflow = '';
    });

    el.btnLookupClose.addEventListener('click', closeGroupLookupModal);
    el.modalGroupLookup.addEventListener('click', (event) => {
      if (event.target === el.modalGroupLookup) {
        closeGroupLookupModal();
      }
    });

    el.btnLightboxClose.addEventListener('click', closeLightbox);
    el.modalLightbox.addEventListener('click', (event) => {
      if (event.target === el.modalLightbox) {
        closeLightbox();
      }
    });
  }

  function showRandomizationModal(res) {
    state.lastRandomizedId = res.id || '';
    state.lastRandomizedUnit = String(res.egyseg || '').toUpperCase();
    const isIntervencios = String(res.csoport || '').toLowerCase().startsWith('intervenc');

    el.randPatientId.textContent = res.id || '—';
    el.randGroupName.textContent = res.csoport || '—';

    el.randGroupBanner.classList.remove('group-intervencios', 'group-kontroll');
    if (isIntervencios) {
      el.randGroupBanner.classList.add('group-intervencios');
      el.randDressingName.textContent = 'Kötszer: Mepilex Border Flex';
    } else {
      el.randGroupBanner.classList.add('group-kontroll');
      el.randDressingName.textContent = 'Kötszer: Permafoam Classic';
    }

    el.modalRandomization.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function showKovetesSuccessModal(res) {
    el.kovResId.textContent = res.id || '—';
    el.kovResSorId.textContent = res.sorId || '—';
    el.kovResDatum.textContent = res.datum || '—';
    const count = typeof res.photoCount === 'number' ? res.photoCount : 0;
    el.kovResPhotos.textContent = count > 0 ? `${count} db fotó feltöltve` : '0 db fotó';
    el.kovResNotes.textContent = res.notesFileName || '—';
    el.kovResTimestamp.textContent = res.feldolgozva || '—';

    el.modalKovetesSuccess.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function openLightbox(key) {
    const photo = state.photos[key];
    if (!photo) return;
    el.lightboxTitle.textContent = `${photo.label} – előnézet`;
    el.lightboxImg.src = photo.dataUrl;
    el.lightboxMeta.textContent = `${photo.width} × ${photo.height} px • ${photo.sizeKB} KB`;
    el.modalLightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    el.modalLightbox.classList.add('hidden');
    el.lightboxImg.src = '';
    document.body.style.overflow = '';
  }

  async function handleViewGroupClick() {
    hideGlobalAlert();

    if (!isBackendConfigured()) {
      showGlobalAlert('error', 'A Google Apps Script Web App URL még nincs beállítva a config.js fájlban.');
      return;
    }

    if (!navigator.onLine) {
      showGlobalAlert('error', 'Nincs internetkapcsolat! A csoport lekérdezéséhez internetkapcsolat szükséges.');
      return;
    }

    const id = el.kovId.value.trim();
    if (!id) {
      el.kovId.classList.add('input-error');
      el.kovId.focus();
      showGlobalAlert('error', 'Először válasszon ki vagy írjon be egy Beteg ID-t!');
      return;
    }

    el.btnViewGroup.disabled = true;
    el.btnViewGroupText.textContent = 'Lekérdezés...';

    try {
      const sep = CONFIG.APPS_SCRIPT_URL.includes('?') ? '&' : '?';
      const url = `${CONFIG.APPS_SCRIPT_URL}${sep}action=group&id=${encodeURIComponent(id)}&_t=${Date.now()}`;
      const res = await fetchJsonWithTimeout(url, { method: 'GET', redirect: 'follow' }, CONFIG.GET_TIMEOUT_MS || 25000);

      if (!res || !res.ok) {
        throw new Error((res && res.error) || 'Nem sikerült lekérdezni a beteg csoportját.');
      }

      showGroupLookupModal(res);
    } catch (err) {
      console.error('Csoport lekérdezési hiba:', err);
      showGlobalAlert('error', err.message || 'Hiba történt a csoport lekérdezése során.');
    } finally {
      el.btnViewGroup.disabled = false;
      el.btnViewGroupText.textContent = 'Csoport megtekintése';
    }
  }

  function showGroupLookupModal(res) {
    const csoport = String(res.csoport || '').trim();
    const isIntervencios = csoport.toLowerCase().startsWith('intervenc');
    const isKontroll = csoport.toLowerCase().startsWith('kontroll');

    el.lookupPatientId.textContent = res.id || '—';
    el.lookupGroupName.textContent = csoport || '—';

    el.lookupGroupBanner.classList.remove('group-intervencios', 'group-kontroll');
    if (isIntervencios) {
      el.lookupGroupBanner.classList.add('group-intervencios');
      el.lookupDressingName.textContent = 'Kötszer: Mepilex Border Flex';
      el.lookupDressingName.classList.remove('hidden');
    } else if (isKontroll) {
      el.lookupGroupBanner.classList.add('group-kontroll');
      el.lookupDressingName.textContent = 'Kötszer: Permafoam Classic';
      el.lookupDressingName.classList.remove('hidden');
    } else {
      el.lookupGroupBanner.classList.add('group-kontroll');
      el.lookupDressingName.classList.add('hidden');
    }

    el.modalGroupLookup.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeGroupLookupModal() {
    el.modalGroupLookup.classList.add('hidden');
    document.body.style.overflow = '';
  }

  /* ========================================================================
   * Interaktív Braden Q kalkulátor (7 alskála × 1–4 pont = 7–28 pont)
   * ====================================================================== */

  function setupBradenCalculator() {
    renderBradenSubscales();
    updateBradenCalculatorSummary();

    el.btnOpenBradenCalc.addEventListener('click', openBradenCalculator);
    el.btnBradenClose.addEventListener('click', closeBradenCalculator);
    el.modalBradenCalc.addEventListener('click', (event) => {
      if (event.target === el.modalBradenCalc) {
        closeBradenCalculator();
      }
    });

    el.btnBradenReset.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      resetBradenCalculatorState(true);
    });

    el.btnBradenApply.addEventListener('click', () => {
      const { answeredCount, total } = getBradenCalcStats();
      if (answeredCount < BRADEN_Q_SUBSCALES.length) return;
      el.bevBraden.value = String(total);
      el.bevBraden.classList.remove('input-error');
      closeBradenCalculator();
    });
  }

  function renderBradenSubscales() {
    el.bradenSubscalesContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();

    BRADEN_Q_SUBSCALES.forEach((sub) => {
      const card = document.createElement('div');
      card.className = 'braden-subscale';
      card.id = `braden-sub-${sub.key}`;

      const optionsHtml = sub.options.map((opt) => `
        <button type="button" class="braden-opt-btn" data-sub="${sub.key}" data-pts="${opt.pts}">
          <span class="braden-opt-pts">${opt.pts}</span>
          <span class="braden-opt-text">
            <span class="braden-opt-label">${escapeHtml(opt.label)}</span>
            <span class="braden-opt-desc">${escapeHtml(opt.desc)}</span>
          </span>
        </button>
      `).join('');

      card.innerHTML = `
        <div class="braden-subscale-head">
          <h3 class="braden-subscale-title">${escapeHtml(sub.title)}</h3>
          <span class="braden-subscale-picked" id="braden-picked-${sub.key}">Nincs kiválasztva</span>
        </div>
        <div class="braden-options">${optionsHtml}</div>
      `;

      fragment.appendChild(card);
    });

    el.bradenSubscalesContainer.appendChild(fragment);

    el.bradenSubscalesContainer.addEventListener('click', (event) => {
      const btn = event.target.closest('.braden-opt-btn');
      if (!btn) return;
      const subKey = btn.dataset.sub;
      const pts = Number(btn.dataset.pts);
      selectBradenOption(subKey, pts);
    });
  }

  function selectBradenOption(subKey, pts) {
    state.bradenSelections[subKey] = pts;

    const card = document.getElementById(`braden-sub-${subKey}`);
    const pickedBadge = document.getElementById(`braden-picked-${subKey}`);
    if (card) {
      card.classList.add('answered');
      card.querySelectorAll('.braden-opt-btn').forEach((btn) => {
        btn.classList.toggle('selected', Number(btn.dataset.pts) === pts);
      });
    }
    if (pickedBadge) {
      pickedBadge.textContent = `${pts} pont`;
    }

    updateBradenCalculatorSummary();
  }

  function getBradenCalcStats() {
    let answeredCount = 0;
    let total = 0;
    BRADEN_Q_SUBSCALES.forEach((sub) => {
      const val = state.bradenSelections[sub.key];
      if (typeof val === 'number') {
        answeredCount += 1;
        total += val;
      }
    });
    return { answeredCount, total };
  }

  function updateBradenCalculatorSummary() {
    const totalSubscales = BRADEN_Q_SUBSCALES.length;
    const { answeredCount, total } = getBradenCalcStats();
    const remaining = totalSubscales - answeredCount;

    el.bradenCalcProgress.textContent = `Kitöltve: ${answeredCount} / ${totalSubscales} kategória`;
    el.bradenCalcTotal.textContent = `${total} pont`;

    if (remaining === 0) {
      el.btnBradenApply.disabled = false;
      el.btnBradenApply.textContent = `Pontszám beírása: ${total} pont`;
      el.bradenCalcRisk.classList.remove('hidden', 'risk-high', 'risk-low');
      if (total <= 16) {
        el.bradenCalcRisk.textContent = 'Fokozott decubitus-kockázat (≤ 16 pont)';
        el.bradenCalcRisk.classList.add('risk-high');
      } else {
        el.bradenCalcRisk.textContent = 'Alacsonyabb kockázat (> 16 pont)';
        el.bradenCalcRisk.classList.add('risk-low');
      }
    } else {
      el.btnBradenApply.disabled = true;
      el.btnBradenApply.textContent = `Még ${remaining} kategória hiányzik`;
      el.bradenCalcRisk.classList.add('hidden');
      el.bradenCalcRisk.textContent = '';
    }
  }

  function resetBradenCalculatorState(clearInput) {
    state.bradenSelections = {};
    BRADEN_Q_SUBSCALES.forEach((sub) => {
      const card = document.getElementById(`braden-sub-${sub.key}`);
      const pickedBadge = document.getElementById(`braden-picked-${sub.key}`);
      if (card) {
        card.classList.remove('answered');
        card.querySelectorAll('.braden-opt-btn.selected').forEach((b) => b.classList.remove('selected'));
      }
      if (pickedBadge) {
        pickedBadge.textContent = 'Nincs kiválasztva';
      }
    });
    if (clearInput && el.bevBraden) {
      el.bevBraden.value = '';
      el.bevBraden.classList.remove('input-error');
    }
    if (el.bradenSubscalesContainer) {
      el.bradenSubscalesContainer.scrollTop = 0;
    }
    updateBradenCalculatorSummary();
  }

  function openBradenCalculator() {
    el.modalBradenCalc.classList.remove('hidden');
    el.bradenSubscalesContainer.scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }

  function closeBradenCalculator() {
    el.modalBradenCalc.classList.add('hidden');
    document.body.style.overflow = '';
  }

  /* ========================================================================
   * Interaktív COMFORT-B kalkulátor (6 alskála × 1–5 pont = 6–30 pont)
   * ====================================================================== */

  function getActiveComfortSubscales() {
    const thirdItem = (state.comfortMode === 'spontaneous')
      ? COMFORT_B_SUBSCALES.spontaneousItem
      : COMFORT_B_SUBSCALES.ventilatedItem;
    return [
      ...COMFORT_B_SUBSCALES.commonBefore,
      thirdItem,
      ...COMFORT_B_SUBSCALES.commonAfter
    ];
  }

  function setupComfortCalculator() {
    renderComfortSubscales();
    updateComfortCalculatorSummary();

    el.btnOpenComfortCalc.addEventListener('click', openComfortCalculator);
    el.btnComfortClose.addEventListener('click', closeComfortCalculator);
    el.modalComfortCalc.addEventListener('click', (event) => {
      if (event.target === el.modalComfortCalc) {
        closeComfortCalculator();
      }
    });

    el.comfortModeToggle.addEventListener('click', (event) => {
      const btn = event.target.closest('.comfort-mode-btn');
      if (!btn) return;
      const mode = btn.dataset.mode === 'spontaneous' ? 'spontaneous' : 'ventilated';
      setComfortMode(mode);
    });

    el.comfortSubscalesContainer.addEventListener('click', (event) => {
      const btn = event.target.closest('.braden-opt-btn');
      if (!btn) return;
      const subKey = btn.dataset.sub;
      const pts = Number(btn.dataset.pts);
      selectComfortOption(subKey, pts);
    });

    el.btnComfortReset.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      resetComfortCalculatorState(true);
    });

    el.btnComfortApply.addEventListener('click', () => {
      const subscales = getActiveComfortSubscales();
      const { answeredCount, total } = getComfortCalcStats();
      if (answeredCount < subscales.length) return;
      el.bevSzedacio.value = String(total);
      el.bevSzedacio.classList.remove('input-error');
      closeComfortCalculator();
    });
  }

  function setComfortMode(mode) {
    if (state.comfortMode === mode) return;
    state.comfortMode = mode;
    // Módváltáskor a 3. kategória (Légzési válasz <-> Sírás) választását töröljük a félrepontozás elkerülésére
    delete state.comfortSelections.legzes_vagy_siras;

    el.comfortModeToggle.querySelectorAll('.comfort-mode-btn').forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    renderComfortSubscales();
    updateComfortCalculatorSummary();
  }

  function renderComfortSubscales() {
    const subscales = getActiveComfortSubscales();
    el.comfortSubscalesContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();

    subscales.forEach((sub) => {
      const picked = state.comfortSelections[sub.key];
      const hasPicked = typeof picked === 'number';
      const card = document.createElement('div');
      card.className = hasPicked ? 'braden-subscale answered' : 'braden-subscale';
      card.id = `comfort-sub-${sub.key}`;

      const optionsHtml = sub.options.map((opt) => `
        <button type="button" class="braden-opt-btn${hasPicked && picked === opt.pts ? ' selected' : ''}" data-sub="${sub.key}" data-pts="${opt.pts}">
          <span class="braden-opt-pts">${opt.pts}</span>
          <span class="braden-opt-text">
            <span class="braden-opt-label">${escapeHtml(opt.label)}</span>
            <span class="braden-opt-desc">${escapeHtml(opt.desc)}</span>
          </span>
        </button>
      `).join('');

      card.innerHTML = `
        <div class="braden-subscale-head">
          <h3 class="braden-subscale-title">${escapeHtml(sub.title)}</h3>
          <span class="braden-subscale-picked" id="comfort-picked-${sub.key}">${hasPicked ? `${picked} pont` : 'Nincs kiválasztva'}</span>
        </div>
        <div class="braden-options">${optionsHtml}</div>
      `;

      fragment.appendChild(card);
    });

    el.comfortSubscalesContainer.appendChild(fragment);
  }

  function selectComfortOption(subKey, pts) {
    state.comfortSelections[subKey] = pts;

    const card = document.getElementById(`comfort-sub-${subKey}`);
    const pickedBadge = document.getElementById(`comfort-picked-${subKey}`);
    if (card) {
      card.classList.add('answered');
      card.querySelectorAll('.braden-opt-btn').forEach((btn) => {
        btn.classList.toggle('selected', Number(btn.dataset.pts) === pts);
      });
    }
    if (pickedBadge) {
      pickedBadge.textContent = `${pts} pont`;
    }

    updateComfortCalculatorSummary();
  }

  function getComfortCalcStats() {
    const subscales = getActiveComfortSubscales();
    let answeredCount = 0;
    let total = 0;
    subscales.forEach((sub) => {
      const val = state.comfortSelections[sub.key];
      if (typeof val === 'number') {
        answeredCount += 1;
        total += val;
      }
    });
    return { answeredCount, total };
  }

  function updateComfortCalculatorSummary() {
    const totalSubscales = getActiveComfortSubscales().length;
    const { answeredCount, total } = getComfortCalcStats();
    const remaining = totalSubscales - answeredCount;

    el.comfortCalcProgress.textContent = `Kitöltve: ${answeredCount} / ${totalSubscales} kategória`;
    el.comfortCalcTotal.textContent = `${total} pont`;

    if (remaining === 0) {
      el.btnComfortApply.disabled = false;
      el.btnComfortApply.textContent = `Pontszám beírása: ${total} pont`;
      el.comfortCalcRisk.classList.remove('hidden', 'risk-high', 'risk-low', 'risk-warn', 'risk-info');
      if (total <= 10) {
        el.comfortCalcRisk.textContent = 'Mély szedáció / túlszedáció veszélye (6–10 pont)';
        el.comfortCalcRisk.classList.add('risk-info');
      } else if (total <= 17) {
        el.comfortCalcRisk.textContent = 'Megfelelő szedáció / komfortos tartomány (11–17 pont)';
        el.comfortCalcRisk.classList.add('risk-low');
      } else if (total <= 22) {
        el.comfortCalcRisk.textContent = 'Köztes zóna – felületes szedáció / enyhe diszkomfort (18–22 pont)';
        el.comfortCalcRisk.classList.add('risk-warn');
      } else {
        el.comfortCalcRisk.textContent = 'Alulszedáció / kifejezett distressz (23–30 pont)';
        el.comfortCalcRisk.classList.add('risk-high');
      }
    } else {
      el.btnComfortApply.disabled = true;
      el.btnComfortApply.textContent = `Még ${remaining} kategória hiányzik`;
      el.comfortCalcRisk.classList.add('hidden');
      el.comfortCalcRisk.textContent = '';
    }
  }

  function resetComfortCalculatorState(clearInput) {
    state.comfortSelections = {};
    renderComfortSubscales();
    if (clearInput && el.bevSzedacio) {
      el.bevSzedacio.value = '';
      el.bevSzedacio.classList.remove('input-error');
    }
    if (el.comfortModalScroll) {
      el.comfortModalScroll.scrollTop = 0;
    }
    updateComfortCalculatorSummary();
  }

  function openComfortCalculator() {
    el.modalComfortCalc.classList.remove('hidden');
    if (el.comfortModalScroll) {
      el.comfortModalScroll.scrollTop = 0;
    }
    document.body.style.overflow = 'hidden';
  }

  function closeComfortCalculator() {
    el.modalComfortCalc.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Indítás
  init();
})();
