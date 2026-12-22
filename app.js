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

  // Alkalmazás állapot
  const state = {
    activeTab: 'bevonas',
    isSubmitting: false,
    patients: [],
    patientsLoaded: false,
    patientsLoading: false,
    dropdownOpen: false,
    lastRandomizedId: '',
    deferredInstallPrompt: null,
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

    // Bevonás űrlap
    formBevonas: document.getElementById('form-bevonas'),
    bevId: document.getElementById('bev-id'),
    bevDatum: document.getElementById('bev-datum'),
    bevEletkor: document.getElementById('bev-eletkor'),
    bevBmi: document.getElementById('bev-bmi'),
    bevHemoglobin: document.getElementById('bev-hemoglobin'),
    bevAlbumin: document.getElementById('bev-albumin'),
    bevKeringes: document.getElementById('bev-keringes'),
    bevRelaxans: document.getElementById('bev-relaxans'),
    bevVazopresszor: document.getElementById('bev-vazopresszor'),
    bevSzedacio: document.getElementById('bev-szedacio'),
    bevOdema: document.getElementById('bev-odema'),
    bevBraden: document.getElementById('bev-braden'),
    btnSubmitBevonas: document.getElementById('btn-submit-bevonas'),
    btnResetBevonas: document.getElementById('btn-reset-bevonas'),

    // Napi követés űrlap
    formKovetes: document.getElementById('form-kovetes'),
    patientCombobox: document.getElementById('patient-combobox'),
    kovId: document.getElementById('kov-id'),
    btnClearKovId: document.getElementById('btn-clear-kov-id'),
    btnToggleDropdown: document.getElementById('btn-toggle-dropdown'),
    patientListbox: document.getElementById('patient-listbox'),
    patientListStatus: document.getElementById('patient-list-status'),
    customIdBadge: document.getElementById('custom-id-badge'),
    btnRefreshPatients: document.getElementById('btn-refresh-patients'),
    btnViewGroup: document.getElementById('btn-view-group'),
    btnViewGroupText: document.getElementById('btn-view-group-text'),
    kovDatum: document.getElementById('kov-datum'),
    photoSlotsContainer: document.getElementById('photo-slots-container'),
    photoSummaryBadge: document.getElementById('photo-summary-badge'),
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
    setupPatientCombobox();
    renderPhotoSlots();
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
      state.patientsLoaded = true;

      if (state.patients.length === 0) {
        el.patientListStatus.textContent = 'Még nincs bevont beteg a Bevonás táblázatban (ID kézzel is beírható).';
      } else {
        el.patientListStatus.textContent = `${state.patients.length} bevont beteg betöltve (legfrissebbek elöl).`;
      }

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

  function setupPatientCombobox() {
    el.btnRefreshPatients.addEventListener('click', () => loadPatientIds(true));
    el.btnViewGroup.addEventListener('click', handleViewGroupClick);

    el.kovId.addEventListener('focus', () => {
      openDropdown();
    });

    el.kovId.addEventListener('input', () => {
      el.kovId.classList.remove('input-error');
      openDropdown();
      renderPatientListbox(el.kovId.value);
      updateClearButton();
      updateCustomIdBadge();
    });

    el.btnToggleDropdown.addEventListener('click', () => {
      if (state.dropdownOpen) {
        closeDropdown();
      } else {
        el.kovId.focus();
        openDropdown();
      }
    });

    el.btnClearKovId.addEventListener('click', () => {
      el.kovId.value = '';
      updateClearButton();
      updateCustomIdBadge();
      renderPatientListbox('');
      el.kovId.focus();
      openDropdown();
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

  function openDropdown() {
    state.dropdownOpen = true;
    renderPatientListbox(el.kovId.value);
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
      return;
    }
    const exists = state.patients.some((id) => id.toLowerCase() === val.toLowerCase());
    el.customIdBadge.classList.toggle('hidden', exists);
  }

  function renderPatientListbox(query) {
    const q = String(query || '').trim().toLowerCase();
    const filtered = q
      ? state.patients.filter((id) => id.toLowerCase().includes(q))
      : state.patients;

    el.patientListbox.innerHTML = '';

    if (filtered.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'combobox-empty';
      emptyLi.textContent = q
        ? `Nincs találat a listában („${query.trim()}”) – a beírt ID így is menthető.`
        : 'Nincs megjeleníthető betegkód. Írja be kézzel, vagy frissítse a listát.';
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
      li.textContent = id;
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

        <!-- Közvetlen hátsó kamera bemenet (accept="image/*" capture="environment") -->
        <input
          type="file"
          id="cam-input-${def.key}"
          class="file-input-hidden"
          accept="image/*"
          capture="environment"
        />
        <!-- Opcionális galéria bemenet -->
        <input
          type="file"
          id="gal-input-${def.key}"
          class="file-input-hidden"
          accept="image/*"
        />

        <div class="photo-capture-row" id="capture-row-${def.key}">
          <button type="button" class="btn-camera" data-action="camera" data-key="${def.key}">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>Fotózás (${escapeHtml(def.label)})</span>
          </button>
          <button type="button" class="btn-gallery" data-action="gallery" data-key="${def.key}" title="Kép kiválasztása galériából">
            Galéria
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

    // Eseménykezelők bekötése minden régióhoz
    PHOTO_REGIONS.forEach((def) => {
      const camInput = document.getElementById(`cam-input-${def.key}`);
      const galInput = document.getElementById(`gal-input-${def.key}`);

      const handleFileChange = async (event) => {
        const input = event.target;
        const file = input.files && input.files[0];
        if (!file) return;
        await processSelectedPhoto(def, file);
        // KRITIKUS iOS Safari-hoz: azonos fájlnév (image.jpg) újrafotózásához törölni kell a value-t
        input.value = '';
      };

      camInput.addEventListener('change', handleFileChange);
      galInput.addEventListener('change', handleFileChange);
    });

    el.photoSlotsContainer.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const key = btn.dataset.key;

      if (action === 'camera') {
        document.getElementById(`cam-input-${key}`).click();
      } else if (action === 'gallery') {
        document.getElementById(`gal-input-${key}`).click();
      } else if (action === 'delete') {
        removePhoto(key);
      } else if (action === 'lightbox') {
        openLightbox(key);
      }
    });

    updatePhotoSummaryBadge();
  }

  async function processSelectedPhoto(def, file) {
    const statusEl = document.getElementById(`status-${def.key}`);
    statusEl.textContent = 'Tömörítés...';

    try {
      const maxDim = CONFIG.IMAGE_MAX_DIMENSION || 1600;
      const quality = CONFIG.IMAGE_JPEG_QUALITY || 0.8;
      const compressed = await compressImageToJpeg(file, maxDim, quality);

      state.photos[def.key] = {
        ...compressed,
        region: def.region,
        label: def.label
      };

      const slot = document.getElementById(`slot-${def.key}`);
      const captureRow = document.getElementById(`capture-row-${def.key}`);
      const previewWrap = document.getElementById(`preview-wrap-${def.key}`);
      const thumbImg = document.getElementById(`thumb-${def.key}`);
      const metaEl = document.getElementById(`meta-${def.key}`);

      slot.classList.add('has-photo');
      captureRow.classList.add('hidden');
      previewWrap.classList.remove('hidden');
      thumbImg.src = compressed.dataUrl;
      statusEl.textContent = `Csatolva • ${compressed.sizeKB} KB`;
      metaEl.textContent = `${compressed.width} × ${compressed.height} px • ${compressed.sizeKB} KB (JPEG)`;

      updatePhotoSummaryBadge();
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

    el.bevId.addEventListener('input', () => el.bevId.classList.remove('input-error'));
    el.bevBmi.addEventListener('input', () => el.bevBmi.classList.remove('input-error'));
    el.bevHemoglobin.addEventListener('input', () => el.bevHemoglobin.classList.remove('input-error'));
    el.bevAlbumin.addEventListener('input', () => el.bevAlbumin.classList.remove('input-error'));
    el.bevBraden.addEventListener('input', () => el.bevBraden.classList.remove('input-error'));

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

    const id = el.bevId.value.trim();
    if (!id) {
      el.bevId.classList.add('input-error');
      el.bevId.focus();
      showGlobalAlert('error', 'A Beteg ID megadása kötelező!');
      return;
    }

    if (/[\\/:*?"<>|]/.test(id)) {
      el.bevId.classList.add('input-error');
      el.bevId.focus();
      showGlobalAlert('error', 'A Beteg ID nem tartalmazhat speciális fájlnév-karaktereket (\\ / : * ? " < > |).');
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

    const payload = {
      action: 'bevonas',
      id,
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
    setLoading(true, 'Bevonás mentése és randomizáció folyamatban...', 'Adatlap létrehozása és csoport kisorsolása...');

    try {
      const result = await postToAppsScript(payload, CONFIG.POST_BEVONAS_TIMEOUT_MS || 45000);
      if (!result || !result.ok) {
        throw new Error((result && result.error) || 'Ismeretlen hiba a mentés során.');
      }

      // Új beteg-ID azonnali hozzáadása a helyi listához a Napi követéshez
      if (!state.patients.some((p) => p.toLowerCase() === result.id.toLowerCase())) {
        state.patients.unshift(result.id);
        state.patientsLoaded = true;
        el.patientListStatus.textContent = `${state.patients.length} bevont beteg betöltve (legfrissebbek elöl).`;
        renderPatientListbox(el.kovId.value);
      }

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
      showGlobalAlert('error', 'A Beteg ID kiválasztása vagy megadása kötelező!');
      return;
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

    const nyomasraStr = getCheckedRadioValue(el.formKovetes, 'nyomasraElhalvanyodo', 'false');
    const payload = {
      action: 'napi_kovetes',
      id,
      datum: el.kovDatum.value || getLocalTodayISO(),
      photos: photosPayload,
      nyomasraElhalvanyodo: nyomasraStr === 'true',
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
    document.querySelectorAll('.chip-btn.active').forEach((c) => c.classList.remove('active'));
  }

  function resetKovetesForm() {
    el.formKovetes.reset();
    el.kovDatum.value = getLocalTodayISO();
    el.kovId.value = '';
    el.kovId.classList.remove('input-error');
    updateClearButton();
    updateCustomIdBadge();
    closeDropdown();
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
