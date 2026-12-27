(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var THEME_STORAGE_KEY = 'temel-devre-theme';
  var MIN_COUNT = 1;
  var MAX_COUNT = 20;

  var UNIT_FACTORS = {
    'Ω': 1,
    'kΩ': 1e3,
    'MΩ': 1e6,
  };

  var SI_PREFIXES = [
    { factor: 1e9, prefix: 'G' },
    { factor: 1e6, prefix: 'M' },
    { factor: 1e3, prefix: 'k' },
    { factor: 1, prefix: '' },
    { factor: 1e-3, prefix: 'm' },
    { factor: 1e-6, prefix: 'µ' },
  ];

  var state = {
    theme: 'light',
    activePanel: 'sp', // 'sp' | 'ohm' | 'tn'
    count: 3,
    mode: 'series', // 'series' | 'parallel'
    resistors: [
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
    ],
    hasCalculated: false,
    lastEquivalentOhms: null,
    ohm: {
      selected: ['V', 'R'], // Her zaman 2 büyüklük: V, I, R, P
      values: {
        V: { raw: '', unit: 'V' },
        I: { raw: '', unit: 'mA' },
        R: { raw: '', unit: 'Ω' },
        P: { raw: '', unit: 'W' },
      },
      hasCalculated: false,
      lastResult: null,
    },
    div: {
      mode: 'voltage', // 'voltage' | 'current'
      values: {
        Vs: { raw: '', unit: 'V' },
        Is: { raw: '', unit: 'mA' },
        R1: { raw: '', unit: 'Ω' },
        R2: { raw: '', unit: 'Ω' },
      },
      hasCalculated: false,
      lastResult: null,
    },
    tn: {
      mode: 'th-to-no', // 'th-to-no' | 'no-to-th' | 'from-circuit'
      values: {
        Vth: { raw: '', unit: 'V' },
        Rth: { raw: '', unit: 'Ω' },
        IN: { raw: '', unit: 'mA' },
        RN: { raw: '', unit: 'Ω' },
        Vs: { raw: '', unit: 'V' },
        R1: { raw: '', unit: 'Ω' },
        R2: { raw: '', unit: 'Ω' },
        RL: { raw: '', unit: 'Ω' },
      },
      hasCalculated: false,
      lastResult: null,
    },
    yd: {
      mode: 'delta-to-star', // 'delta-to-star' | 'star-to-delta'
      delta: [
        { raw: '', unit: 'Ω' },
        { raw: '', unit: 'Ω' },
        { raw: '', unit: 'Ω' },
      ],
      star: [
        { raw: '', unit: 'Ω' },
        { raw: '', unit: 'Ω' },
        { raw: '', unit: 'Ω' },
      ],
      hasCalculated: false,
      lastResult: null,
    },
  };

  var TN_FIELD_META = {
    Vth: { base: 'V', sub: 'th', name: 'Thévenin gerilimi', type: 'V', placeholder: 'ör. 12' },
    Rth: { base: 'R', sub: 'th', name: 'Thévenin direnci', type: 'R', placeholder: 'ör. 100' },
    IN: { base: 'I', sub: 'N', name: 'Norton akımı', type: 'I', placeholder: 'ör. 120' },
    RN: { base: 'R', sub: 'N', name: 'Norton direnci', type: 'R', placeholder: 'ör. 100' },
    Vs: { base: 'V', sub: 's', name: 'Kaynak gerilimi', type: 'V', placeholder: 'ör. 12' },
    R1: { base: 'R', sub: '1', name: 'R1 direnci', type: 'R', placeholder: 'ör. 200' },
    R2: { base: 'R', sub: '2', name: 'R2 direnci', type: 'R', placeholder: 'ör. 200' },
  };

  var TN_MODE_FIELDS = {
    'th-to-no': ['Vth', 'Rth'],
    'no-to-th': ['IN', 'RN'],
    'from-circuit': ['Vs', 'R1', 'R2'],
  };

  var TN_MODE_LABELS = {
    'th-to-no': 'Thévenin → Norton',
    'no-to-th': 'Norton → Thévenin',
    'from-circuit': 'Devreden Bul (Vs, R₁, R₂)',
  };

  var OHM_META = {
    V: {
      sym: 'V',
      name: 'Gerilim',
      baseUnit: 'V',
      placeholder: 'ör. 12',
      units: [
        { label: 'V', factor: 1 },
        { label: 'mV', factor: 1e-3 },
        { label: 'kV', factor: 1e3 },
      ],
    },
    I: {
      sym: 'I',
      name: 'Akım',
      baseUnit: 'A',
      placeholder: 'ör. 50',
      units: [
        { label: 'A', factor: 1 },
        { label: 'mA', factor: 1e-3 },
        { label: 'µA', factor: 1e-6 },
      ],
    },
    R: {
      sym: 'R',
      name: 'Direnç',
      baseUnit: 'Ω',
      placeholder: 'ör. 220',
      units: [
        { label: 'Ω', factor: 1 },
        { label: 'kΩ', factor: 1e3 },
        { label: 'MΩ', factor: 1e6 },
      ],
    },
    P: {
      sym: 'P',
      name: 'Güç',
      baseUnit: 'W',
      placeholder: 'ör. 0,5',
      units: [
        { label: 'W', factor: 1 },
        { label: 'mW', factor: 1e-3 },
        { label: 'kW', factor: 1e3 },
      ],
    },
  };

  var dom = {};

  function cacheDom() {
    dom.btnThemeToggle = document.getElementById('btn-theme-toggle');
    dom.iconMoon = document.getElementById('icon-moon');
    dom.iconSun = document.getElementById('icon-sun');
    dom.btnReset = document.getElementById('btn-reset');
    dom.inputCount = document.getElementById('input-count');
    dom.btnCountDec = document.getElementById('btn-count-dec');
    dom.btnCountInc = document.getElementById('btn-count-inc');
    dom.countError = document.getElementById('count-error');
    dom.quickCountBtns = document.querySelectorAll('[data-quick-count]');

    dom.btnModeSeries = document.getElementById('btn-mode-series');
    dom.btnModeParallel = document.getElementById('btn-mode-parallel');

    dom.form = document.getElementById('resistor-form');
    dom.resistorList = document.getElementById('resistor-list');
    dom.formError = document.getElementById('form-error');
    dom.btnClearValues = document.getElementById('btn-clear-values');

    dom.resultValue = document.getElementById('result-value');
    dom.resultModeBadge = document.getElementById('result-mode-badge');
    dom.resultRawOhms = document.getElementById('result-raw-ohms');
    dom.shortBanner = document.getElementById('short-circuit-banner');
    dom.formulaContent = document.getElementById('formula-content');

    dom.schematicCaption = document.getElementById('schematic-caption');
    dom.schematicContainer = document.getElementById('schematic-container');

    // Sekme çubuğu ve Panel 2 (Ohm Yasası)
    dom.tabBtnSp = document.getElementById('tab-btn-sp');
    dom.tabBtnOhm = document.getElementById('tab-btn-ohm');
    dom.tabBtnDiv = document.getElementById('tab-btn-div');
    dom.tabBtnTn = document.getElementById('tab-btn-tn');
    dom.tabBtnYd = document.getElementById('tab-btn-yd');
    dom.panelSp = document.getElementById('panel-sp');
    dom.panelOhm = document.getElementById('panel-ohm');
    dom.panelDiv = document.getElementById('panel-div');
    dom.panelTn = document.getElementById('panel-tn');
    dom.panelYd = document.getElementById('panel-yd');

    dom.ohmVarBtns = document.querySelectorAll('[data-ohm-var]');
    dom.ohmForm = document.getElementById('ohm-form');
    dom.ohmInputsList = document.getElementById('ohm-inputs-list');
    dom.ohmBridgeWrap = document.getElementById('ohm-bridge-wrap');
    dom.btnOhmImportReq = document.getElementById('btn-ohm-import-req');
    dom.ohmImportReqVal = document.getElementById('ohm-import-req-val');
    dom.ohmFormError = document.getElementById('ohm-form-error');
    dom.btnOhmClear = document.getElementById('btn-ohm-clear');
    dom.ohmModeBadge = document.getElementById('ohm-mode-badge');
    dom.ohmWarnBanner = document.getElementById('ohm-warn-banner');
    dom.ohmFormulaContent = document.getElementById('ohm-formula-content');
    dom.ohmSchematicCaption = document.getElementById('ohm-schematic-caption');
    dom.ohmSchematicContainer = document.getElementById('ohm-schematic-container');
    dom.ohmOutVals = {
      V: document.getElementById('ohm-val-V'),
      I: document.getElementById('ohm-val-I'),
      R: document.getElementById('ohm-val-R'),
      P: document.getElementById('ohm-val-P'),
    };
    dom.ohmOutBoxes = {
      V: document.querySelector('[data-ohm-out="V"]'),
      I: document.querySelector('[data-ohm-out="I"]'),
      R: document.querySelector('[data-ohm-out="R"]'),
      P: document.querySelector('[data-ohm-out="P"]'),
    };

    // Panel: Gerilim-Akım Bölücü
    dom.divModeBtns = document.querySelectorAll('[data-div-mode]');
    dom.divStepTitle = document.getElementById('div-step-title');
    dom.divForm = document.getElementById('div-form');
    dom.divInputsList = document.getElementById('div-inputs-list');
    dom.divFormError = document.getElementById('div-form-error');
    dom.btnDivClear = document.getElementById('btn-div-clear');
    dom.divModeBadge = document.getElementById('div-mode-badge');
    dom.divWarnBanner = document.getElementById('div-warn-banner');
    dom.divFormulaContent = document.getElementById('div-formula-content');
    dom.divSchematicCaption = document.getElementById('div-schematic-caption');
    dom.divSchematicContainer = document.getElementById('div-schematic-container');
    dom.divBoxes = [
      document.getElementById('div-box-0'),
      document.getElementById('div-box-1'),
      document.getElementById('div-box-2'),
    ];
    dom.divOutLabels = [
      document.getElementById('div-out-label-0'),
      document.getElementById('div-out-label-1'),
      document.getElementById('div-out-label-2'),
    ];
    dom.divOutVals = [
      document.getElementById('div-val-0'),
      document.getElementById('div-val-1'),
      document.getElementById('div-val-2'),
    ];

    // Panel 3 (Thévenin-Norton)
    dom.tnModeBtns = document.querySelectorAll('[data-tn-mode]');
    dom.tnForm = document.getElementById('tn-form');
    dom.tnInputsList = document.getElementById('tn-inputs-list');
    dom.tnInRL = document.getElementById('tn-in-RL');
    dom.tnUnitRL = document.getElementById('tn-unit-RL');
    dom.tnErrRL = document.getElementById('tn-err-RL');
    dom.tnFormError = document.getElementById('tn-form-error');
    dom.btnTnClear = document.getElementById('btn-tn-clear');
    dom.tnModeBadge = document.getElementById('tn-mode-badge');
    dom.tnWarnBanner = document.getElementById('tn-warn-banner');
    dom.tnFormulaContent = document.getElementById('tn-formula-content');
    dom.tnLoadResults = document.getElementById('tn-load-results');
    dom.tnMaxPowerTag = document.getElementById('tn-max-power-tag');
    dom.tnSchematicCaption = document.getElementById('tn-schematic-caption');
    dom.tnSchematicContainer = document.getElementById('tn-schematic-container');
    dom.tnOutVals = {
      Vth: document.getElementById('tn-val-Vth'),
      Rth: document.getElementById('tn-val-Rth'),
      IN: document.getElementById('tn-val-IN'),
      VL: document.getElementById('tn-val-VL'),
      IL: document.getElementById('tn-val-IL'),
      PL: document.getElementById('tn-val-PL'),
    };
    dom.tnOutBoxes = {
      Vth: document.querySelector('[data-tn-out="Vth"]'),
      Rth: document.querySelector('[data-tn-out="Rth"]'),
      IN: document.querySelector('[data-tn-out="IN"]'),
    };

    // Panel 4 (Yıldız-Üçgen)
    dom.ydModeBtns = document.querySelectorAll('[data-yd-mode]');
    dom.ydStepTitle = document.getElementById('yd-step-title');
    dom.ydForm = document.getElementById('yd-form');
    dom.ydInputsList = document.getElementById('yd-inputs-list');
    dom.ydFormError = document.getElementById('yd-form-error');
    dom.btnYdClear = document.getElementById('btn-yd-clear');
    dom.ydModeBadge = document.getElementById('yd-mode-badge');
    dom.ydWarnBanner = document.getElementById('yd-warn-banner');
    dom.ydFormulaContent = document.getElementById('yd-formula-content');
    dom.ydSchematicCaption = document.getElementById('yd-schematic-caption');
    dom.ydSchematicContainer = document.getElementById('yd-schematic-container');
    dom.ydBoxes = [
      document.getElementById('yd-box-0'),
      document.getElementById('yd-box-1'),
      document.getElementById('yd-box-2'),
    ];
    dom.ydOutLabels = [
      document.getElementById('yd-out-label-0'),
      document.getElementById('yd-out-label-1'),
      document.getElementById('yd-out-label-2'),
    ];
    dom.ydOutVals = [
      document.getElementById('yd-val-0'),
      document.getElementById('yd-val-1'),
      document.getElementById('yd-val-2'),
    ];
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Mühendislik notasyonuyla genel birim biçimlendirme (ör. 1500, 'Ω' -> "1.50 kΩ")
   */
  function formatMetric(value, baseUnit) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '—';
    }
    if (Math.abs(value) < 1e-12) {
      return '0 ' + baseUnit;
    }

    var abs = Math.abs(value);
    var chosen = SI_PREFIXES[SI_PREFIXES.length - 1];
    for (var i = 0; i < SI_PREFIXES.length; i++) {
      if (abs >= SI_PREFIXES[i].factor * 0.999999999) {
        chosen = SI_PREFIXES[i];
        break;
      }
    }

    var scaled = abs / chosen.factor;
    var formatted;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) {
      formatted = String(Math.round(scaled));
    } else if (scaled >= 100) {
      formatted = scaled.toFixed(1);
    } else {
      formatted = scaled.toFixed(2);
    }
    return formatted + ' ' + chosen.prefix + baseUnit;
  }

  function formatOhms(ohms) {
    return formatMetric(ohms, 'Ω');
  }

  /**
   * Bir giriş metnini doğrular (nokta ve virgül destekli, negatif/harf reddedilir).
   */
  function parseResistorEntry(rawText, unit) {
    var trimmed = String(rawText || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Lütfen bir değer girin.' };
    }
    if (trimmed.charAt(0) === '-') {
      return { ok: false, error: 'Negatif direnç değeri girilemez.' };
    }
    var normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(normalized)) {
      return { ok: false, error: 'Geçerli bir pozitif sayı girin (ör. 100 veya 4,7).' };
    }
    var num = parseFloat(normalized);
    if (!Number.isFinite(num) || num < 0) {
      return { ok: false, error: 'Geçerli bir sayı girin.' };
    }
    var factor = UNIT_FACTORS[unit] || 1;
    return {
      ok: true,
      value: num,
      unit: unit,
      ohms: num * factor,
    };
  }

  /**
   * Eşdeğer direnç hesaplama çekirdeği
   */
  function calculateEquivalent(ohmsList, mode) {
    if (!ohmsList || ohmsList.length === 0) {
      return { ohms: null, isShortCircuit: false };
    }
    if (ohmsList.length === 1) {
      return { ohms: ohmsList[0], isShortCircuit: ohmsList[0] === 0 };
    }

    if (mode === 'series') {
      var sum = 0;
      for (var i = 0; i < ohmsList.length; i++) {
        sum += ohmsList[i];
      }
      return { ohms: sum, isShortCircuit: sum === 0 };
    }

    // Paralel bağlantı: herhangi biri 0 Ω ise kısa devre -> 0 Ω (NaN / Infinity koruması)
    for (var j = 0; j < ohmsList.length; j++) {
      if (ohmsList[j] === 0) {
        return { ohms: 0, isShortCircuit: true };
      }
    }

    var invSum = 0;
    for (var k = 0; k < ohmsList.length; k++) {
      invSum += 1 / ohmsList[k];
    }
    return {
      ohms: invSum > 0 ? 1 / invSum : 0,
      isShortCircuit: false,
    };
  }

  /**
   * Direnç sayısını günceller, mevcut girilen değerleri korur.
   */
  function setResistorCount(nextCount) {
    var n = parseInt(nextCount, 10);
    if (!Number.isFinite(n) || n < MIN_COUNT || n > MAX_COUNT) {
      dom.countError.textContent =
        'Lütfen ' + MIN_COUNT + ' ile ' + MAX_COUNT + ' arasında bir direnç sayısı girin.';
      dom.countError.classList.remove('hidden');
      return;
    }

    dom.countError.classList.add('hidden');
    state.count = n;
    dom.inputCount.value = String(n);

    while (state.resistors.length < n) {
      state.resistors.push({ raw: '', unit: 'Ω' });
    }
    if (state.resistors.length > n) {
      state.resistors = state.resistors.slice(0, n);
    }

    updateQuickCountButtons();
    renderResistorInputs();
    updateModeBadge();
    renderSchematic();

    if (state.hasCalculated) {
      tryAutoRecalculate();
    }
  }

  function updateQuickCountButtons() {
    for (var i = 0; i < dom.quickCountBtns.length; i++) {
      var val = parseInt(dom.quickCountBtns[i].getAttribute('data-quick-count'), 10);
      dom.quickCountBtns[i].classList.toggle('is-active', val === state.count);
    }
  }

  function setMode(nextMode) {
    state.mode = nextMode === 'parallel' ? 'parallel' : 'series';
    var isSeries = state.mode === 'series';

    dom.btnModeSeries.classList.toggle('is-active', isSeries);
    dom.btnModeSeries.setAttribute('aria-checked', isSeries ? 'true' : 'false');
    dom.btnModeParallel.classList.toggle('is-active', !isSeries);
    dom.btnModeParallel.setAttribute('aria-checked', !isSeries ? 'true' : 'false');

    updateModeBadge();
    renderSchematic();

    if (state.hasCalculated) {
      tryAutoRecalculate();
    }
  }

  function updateModeBadge() {
    var modeText = state.mode === 'series' ? 'Seri' : 'Paralel';
    dom.resultModeBadge.textContent = modeText + ' · ' + state.count + ' Direnç';
    dom.schematicCaption.textContent =
      modeText + ' bağlantı (' + state.count + ' direnç)';
  }

  /**
   * N adet direnç giriş satırını DOM'a çizer.
   */
  function renderResistorInputs() {
    var html = [];
    for (var i = 0; i < state.count; i++) {
      var item = state.resistors[i];
      var idx = i + 1;
      html.push(
        '<div class="resistor-row" data-row-index="' +
          i +
          '">' +
          '<div class="resistor-row-main">' +
          '<label for="res-val-' +
          i +
          '" class="resistor-label"><var class="math-var">R</var><sub class="math-sub">' +
          idx +
          '</sub></label>' +
          '<input type="text" inputmode="decimal" id="res-val-' +
          i +
          '" class="resistor-input num-mono" data-res-index="' +
          i +
          '" value="' +
          escapeHtml(item.raw) +
          '" placeholder="ör. 100" autocomplete="off" aria-label="R' +
          idx +
          ' direnç değeri" />' +
          '<select id="res-unit-' +
          i +
          '" class="resistor-unit num-mono" data-unit-index="' +
          i +
          '" aria-label="R' +
          idx +
          ' direnç birimi">' +
          '<option value="Ω"' +
          (item.unit === 'Ω' ? ' selected' : '') +
          '>Ω</option>' +
          '<option value="kΩ"' +
          (item.unit === 'kΩ' ? ' selected' : '') +
          '>kΩ</option>' +
          '<option value="MΩ"' +
          (item.unit === 'MΩ' ? ' selected' : '') +
          '>MΩ</option>' +
          '</select>' +
          '</div>' +
          '<div class="row-error hidden" id="res-err-' +
          i +
          '"></div>' +
          '</div>'
      );
    }
    dom.resistorList.innerHTML = html.join('');
  }

  function clearRowErrors() {
    dom.formError.classList.add('hidden');
    dom.formError.textContent = '';
    for (var i = 0; i < state.count; i++) {
      var inp = document.getElementById('res-val-' + i);
      var err = document.getElementById('res-err-' + i);
      if (inp) inp.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    }
  }

  function validateAndCalculate(showErrors) {
    if (showErrors) {
      clearRowErrors();
    }

    var parsedList = [];
    var firstInvalidInput = null;
    var hasError = false;

    for (var i = 0; i < state.count; i++) {
      var entry = state.resistors[i];
      var parsed = parseResistorEntry(entry.raw, entry.unit);
      if (!parsed.ok) {
        hasError = true;
        if (showErrors) {
          var inp = document.getElementById('res-val-' + i);
          var err = document.getElementById('res-err-' + i);
          if (inp) {
            inp.classList.add('is-invalid');
            if (!firstInvalidInput) firstInvalidInput = inp;
          }
          if (err) {
            err.textContent = parsed.error;
            err.classList.remove('hidden');
          }
        }
      } else {
        parsedList.push(parsed);
      }
    }

    if (hasError) {
      if (showErrors) {
        dom.formError.textContent =
          'Hesaplama için lütfen işaretli direnç değerlerini kontrol edin.';
        dom.formError.classList.remove('hidden');
        if (firstInvalidInput) firstInvalidInput.focus();
      }
      return false;
    }

    state.hasCalculated = true;
    var ohmsList = parsedList.map(function (p) {
      return p.ohms;
    });
    var result = calculateEquivalent(ohmsList, state.mode);
    state.lastEquivalentOhms = result.ohms;
    updateOhmBridgeButton();
    renderResult(result, ohmsList);
    renderSchematic();
    return true;
  }

  function tryAutoRecalculate() {
    var allFilled = true;
    for (var i = 0; i < state.count; i++) {
      if (!parseResistorEntry(state.resistors[i].raw, state.resistors[i].unit).ok) {
        allFilled = false;
        break;
      }
    }
    if (allFilled) {
      validateAndCalculate(false);
    } else {
      resetResultDisplay();
    }
  }

  function resetResultDisplay() {
    dom.resultValue.textContent = '—';
    dom.resultValue.classList.remove('is-short');
    dom.resultRawOhms.classList.add('hidden');
    dom.resultRawOhms.textContent = '';
    dom.shortBanner.classList.add('hidden');
    dom.formulaContent.innerHTML =
      '<p class="formula-placeholder">Direnç değerlerini girip <strong>Eşdeğer Direnci Hesapla</strong> düğmesine basın.</p>';
  }

  function symHtml(index) {
    return (
      '<span class="math-sym"><var class="math-var">R</var><sub class="math-sub">' +
      index +
      '</sub></span>'
    );
  }

  function fracHtml(numHtml, denHtml) {
    return (
      '<span class="math-frac"><span class="math-num">' +
      numHtml +
      '</span><span class="math-den">' +
      denHtml +
      '</span></span>'
    );
  }

  function renderResult(result, ohmsList) {
    var formatted = formatOhms(result.ohms);
    dom.resultValue.textContent = formatted;
    dom.resultValue.classList.toggle('is-short', Boolean(result.isShortCircuit));

    // Ohm cinsinden ham değer büyük/küçük birimlerde yardımcı olarak görünsün
    if (result.ohms >= 1000 || (result.ohms > 0 && result.ohms < 1)) {
      var rawStr =
        Math.abs(result.ohms - Math.round(result.ohms)) < 1e-6
          ? String(Math.round(result.ohms))
          : Number(result.ohms.toPrecision(6)).toString();
      dom.resultRawOhms.textContent = 'Tam değer: ' + rawStr + ' Ω';
      dom.resultRawOhms.classList.remove('hidden');
    } else {
      dom.resultRawOhms.classList.add('hidden');
    }

    var showShortParallel = state.mode === 'parallel' && result.isShortCircuit && ohmsList.length > 1;
    dom.shortBanner.classList.toggle('hidden', !showShortParallel);

    // Ders kitabı tarzı sade formül gösterimi
    var reqSym = '<span class="math-sym"><var class="math-var">R</var><sub class="math-sub">eş</sub></span>';
    var n = ohmsList.length;

    if (n === 1) {
      dom.formulaContent.innerHTML =
        '<div class="math-line">' +
        reqSym +
        ' <span class="math-op">=</span> ' +
        symHtml(1) +
        ' <span class="math-op">=</span> <strong class="num-mono">' +
        escapeHtml(formatted) +
        '</strong></div>';
      return;
    }

    if (state.mode === 'series') {
      var syms = [];
      var vals = [];
      for (var i = 0; i < n; i++) {
        syms.push(symHtml(i + 1));
        vals.push('<span class="num-mono">' + escapeHtml(formatOhms(ohmsList[i])) + '</span>');
      }
      dom.formulaContent.innerHTML =
        '<div class="math-line">' +
        reqSym +
        ' <span class="math-op">=</span> ' +
        syms.join(' <span class="math-op">+</span> ') +
        '</div>' +
        '<div class="math-line"><span class="math-op">=</span> ' +
        vals.join(' <span class="math-op">+</span> ') +
        ' <span class="math-op">=</span> <strong class="num-mono">' +
        escapeHtml(formatted) +
        '</strong></div>';
      return;
    }

    // Paralel bağlantı
    if (result.isShortCircuit) {
      var pSymsShort = [];
      for (var s = 0; s < n; s++) {
        pSymsShort.push(symHtml(s + 1));
      }
      dom.formulaContent.innerHTML =
        '<div class="math-line">' +
        reqSym +
        ' <span class="math-op">=</span> ' +
        pSymsShort.join(' <span class="math-op">∥</span> ') +
        ' <span class="math-op">=</span> <strong class="num-mono">0 Ω</strong></div>';
      return;
    }

    if (n === 2) {
      var f1 = escapeHtml(formatOhms(ohmsList[0]));
      var f2 = escapeHtml(formatOhms(ohmsList[1]));
      dom.formulaContent.innerHTML =
        '<div class="math-line">' +
        reqSym +
        ' <span class="math-op">=</span> ' +
        fracHtml(
          symHtml(1) + ' <span class="math-op">·</span> ' + symHtml(2),
          symHtml(1) + ' <span class="math-op">+</span> ' + symHtml(2)
        ) +
        ' <span class="math-op">=</span> ' +
        fracHtml(
          '<span class="num-mono">' + f1 + '</span> <span class="math-op">·</span> <span class="num-mono">' + f2 + '</span>',
          '<span class="num-mono">' + f1 + '</span> <span class="math-op">+</span> <span class="num-mono">' + f2 + '</span>'
        ) +
        ' <span class="math-op">=</span> <strong class="num-mono">' +
        escapeHtml(formatted) +
        '</strong></div>';
      return;
    }

    var invSyms = [];
    var invVals = [];
    for (var m = 0; m < n; m++) {
      invSyms.push(fracHtml('1', symHtml(m + 1)));
      invVals.push(
        fracHtml('1', '<span class="num-mono">' + escapeHtml(formatOhms(ohmsList[m])) + '</span>')
      );
    }

    dom.formulaContent.innerHTML =
      '<div class="math-line">' +
      fracHtml('1', reqSym) +
      ' <span class="math-op">=</span> ' +
      invSyms.join(' <span class="math-op">+</span> ') +
      '</div>' +
      '<div class="math-line">' +
      reqSym +
      ' <span class="math-op">=</span> ' +
      fracHtml('1', invVals.join(' <span class="math-op">+</span> ')) +
      ' <span class="math-op">=</span> <strong class="num-mono">' +
      escapeHtml(formatted) +
      '</strong></div>';
  }

  /**
   * Saf SVG Eleman Yardımcıları
   */
  function svgEl(tag, attrs, text) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function svgResistorName(x, y, index) {
    var t = svgEl('text', {
      x: x,
      y: y,
      'text-anchor': 'middle',
      class: 'svg-resistor-name',
    });
    t.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'R'));
    t.appendChild(svgEl('tspan', { dy: '3', 'font-size': '0.72em' }, String(index)));
    return t;
  }

  function drawResistorBox(parent, x, y, width, index, displayVal, isShort) {
    var midX = x + width / 2;
    var bodyW = 64;
    var bodyH = 18;
    var bx = midX - bodyW / 2;
    var by = y - bodyH / 2;

    parent.appendChild(svgEl('line', { x1: x, y1: y, x2: bx, y2: y, class: 'svg-wire' }));
    parent.appendChild(svgEl('line', { x1: bx + bodyW, y1: y, x2: x + width, y2: y, class: 'svg-wire' }));

    parent.appendChild(
      svgEl('rect', {
        x: bx,
        y: by,
        width: bodyW,
        height: bodyH,
        rx: 2,
        class: isShort ? 'svg-resistor-body is-short' : 'svg-resistor-body',
      })
    );

    if (isShort) {
      parent.appendChild(
        svgEl('line', { x1: bx + 4, y1: y, x2: bx + bodyW - 4, y2: y, class: 'svg-short-line' })
      );
    }

    parent.appendChild(svgResistorName(midX, by - 8, index));
    parent.appendChild(
      svgEl(
        'text',
        {
          x: midX,
          y: by + bodyH + 16,
          'text-anchor': 'middle',
          class: isShort ? 'svg-resistor-val is-short' : 'svg-resistor-val',
        },
        displayVal
      )
    );
  }

  function getResistorDisplayInfo(index) {
    var item = state.resistors[index];
    var parsed = parseResistorEntry(item.raw, item.unit);
    if (!parsed.ok) {
      return { text: '?', isShort: false };
    }
    return { text: formatOhms(parsed.ohms), isShort: parsed.ohms === 0 };
  }

  /**
   * Dinamik Saf SVG Devre Şeması (Seri veya Paralel)
   */
  function renderSchematic() {
    var n = state.count;
    dom.schematicContainer.innerHTML = '';

    if (state.mode === 'series') {
      renderSeriesSvg(n);
    } else {
      renderParallelSvg(n);
    }
  }

  function renderSeriesSvg(n) {
    var maxPerRow = 5;
    var cols = Math.min(n, maxPerRow);
    var rows = Math.ceil(n / maxPerRow);
    var cellW = 104;
    var rowH = 88;
    var padX = 48;
    var padY = 44;

    var innerW = cols * cellW;
    var totalW = Math.max(300, innerW + padX * 2);
    var totalH = Math.max(126, rows * rowH + padY);

    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + totalW + ' ' + totalH,
      width: totalW,
      height: totalH,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': n + ' dirençli seri devre şeması',
    });

    var startX = (totalW - innerW) / 2;

    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / maxPerRow);
      var c = i % maxPerRow;
      // Zikzak (yılan) satır akışı: tek satırlarda sağdan sola devam eder
      var isReversed = r % 2 === 1;
      var drawCol = isReversed ? cols - 1 - c : c;
      var x = startX + drawCol * cellW;
      var y = padY + r * rowH;

      var info = getResistorDisplayInfo(i);
      drawResistorBox(svg, x, y, cellW, i + 1, info.text, info.isShort);

      // Satır sonundan bir sonraki satıra dönüş teli
      if (c === maxPerRow - 1 && i < n - 1) {
        var edgeX = isReversed ? startX - 14 : startX + innerW + 14;
        var connectX = isReversed ? startX : startX + innerW;
        var nextY = y + rowH;
        svg.appendChild(
          svgEl('polyline', {
            points:
              connectX +
              ',' +
              y +
              ' ' +
              edgeX +
              ',' +
              y +
              ' ' +
              edgeX +
              ',' +
              nextY +
              ' ' +
              connectX +
              ',' +
              nextY,
            class: 'svg-wire',
          })
        );
      }
    }

    // Giriş terminali A (sol üst)
    var aY = padY;
    svg.appendChild(svgEl('line', { x1: startX - 24, y1: aY, x2: startX, y2: aY, class: 'svg-wire' }));
    svg.appendChild(svgEl('circle', { cx: startX - 24, cy: aY, r: 4.5, class: 'svg-terminal' }));
    svg.appendChild(
      svgEl('text', { x: startX - 36, y: aY + 4, 'text-anchor': 'end', class: 'svg-terminal-text' }, 'A')
    );

    // Çıkış terminali B (son direncin açık ucu)
    var lastRow = rows - 1;
    var lastInRow = (n - 1) % maxPerRow;
    var lastRev = lastRow % 2 === 1;
    var lastCol = lastRev ? cols - 1 - lastInRow : lastInRow;
    var bY = padY + lastRow * rowH;
    var bStartX = lastRev ? startX + lastCol * cellW : startX + (lastCol + 1) * cellW;
    var bEndX = lastRev ? bStartX - 24 : bStartX + 24;

    svg.appendChild(svgEl('line', { x1: bStartX, y1: bY, x2: bEndX, y2: bY, class: 'svg-wire' }));
    svg.appendChild(svgEl('circle', { cx: bEndX, cy: bY, r: 4.5, class: 'svg-terminal' }));
    svg.appendChild(
      svgEl(
        'text',
        {
          x: lastRev ? bEndX - 12 : bEndX + 12,
          y: bY + 4,
          'text-anchor': lastRev ? 'end' : 'start',
          class: 'svg-terminal-text',
        },
        'B'
      )
    );

    dom.schematicContainer.appendChild(svg);
  }

  function renderParallelSvg(n) {
    var branchH = 66;
    var topPad = 38;
    var bottomPad = 32;
    var totalW = 360;
    var totalH = Math.max(130, topPad + (n - 1) * branchH + bottomPad);

    var busLeftX = 88;
    var busRightX = totalW - 88;
    var firstY = topPad;
    var lastY = topPad + (n - 1) * branchH;
    var midY = (firstY + lastY) / 2;

    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + totalW + ' ' + totalH,
      width: totalW,
      height: totalH,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': n + ' dirençli paralel devre şeması',
    });

    // Sol ve sağ ana toplama baraları
    if (n > 1) {
      svg.appendChild(
        svgEl('line', { x1: busLeftX, y1: firstY, x2: busLeftX, y2: lastY, class: 'svg-wire' })
      );
      svg.appendChild(
        svgEl('line', { x1: busRightX, y1: firstY, x2: busRightX, y2: lastY, class: 'svg-wire' })
      );
    }

    // Dış A ve B bağlantı uçları
    svg.appendChild(svgEl('line', { x1: 38, y1: midY, x2: busLeftX, y2: midY, class: 'svg-wire' }));
    svg.appendChild(
      svgEl('line', { x1: busRightX, y1: midY, x2: totalW - 38, y2: midY, class: 'svg-wire' })
    );

    // Her paralel kol
    for (var i = 0; i < n; i++) {
      var y = topPad + i * branchH;
      var info = getResistorDisplayInfo(i);
      drawResistorBox(svg, busLeftX, y, busRightX - busLeftX, i + 1, info.text, info.isShort);

      if (n > 1) {
        svg.appendChild(svgEl('circle', { cx: busLeftX, cy: y, r: 3.2, class: 'svg-junction' }));
        svg.appendChild(svgEl('circle', { cx: busRightX, cy: y, r: 3.2, class: 'svg-junction' }));
      }
    }

    if (n > 1) {
      svg.appendChild(svgEl('circle', { cx: busLeftX, cy: midY, r: 3.5, class: 'svg-junction' }));
      svg.appendChild(svgEl('circle', { cx: busRightX, cy: midY, r: 3.5, class: 'svg-junction' }));
    }

    // A ve B terminalleri
    svg.appendChild(svgEl('circle', { cx: 38, cy: midY, r: 4.5, class: 'svg-terminal' }));
    svg.appendChild(
      svgEl('text', { x: 26, y: midY + 4, 'text-anchor': 'end', class: 'svg-terminal-text' }, 'A')
    );
    svg.appendChild(svgEl('circle', { cx: totalW - 38, cy: midY, r: 4.5, class: 'svg-terminal' }));
    svg.appendChild(
      svgEl(
        'text',
        { x: totalW - 26, y: midY + 4, 'text-anchor': 'start', class: 'svg-terminal-text' },
        'B'
      )
    );

    dom.schematicContainer.appendChild(svg);
  }

  function resetAll() {
    state.count = 3;
    state.mode = 'series';
    state.hasCalculated = false;
    state.lastEquivalentOhms = null;
    state.resistors = [
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
    ];
    dom.inputCount.value = '3';
    dom.countError.classList.add('hidden');
    updateQuickCountButtons();
    setMode('series');
    renderResistorInputs();
    clearRowErrors();
    resetResultDisplay();
    updateOhmBridgeButton();
    renderSchematic();
  }

  function clearOnlyValues() {
    state.hasCalculated = false;
    state.lastEquivalentOhms = null;
    for (var i = 0; i < state.resistors.length; i++) {
      state.resistors[i].raw = '';
      state.resistors[i].unit = 'Ω';
    }
    renderResistorInputs();
    clearRowErrors();
    resetResultDisplay();
    updateOhmBridgeButton();
    renderSchematic();
  }

  /* ==========================================================================
     PANEL 2: Ohm Yasası & Güç Hesaplayıcı (V · I · R · P)
     ========================================================================== */

  function setActivePanel(panelKey) {
    var next =
      panelKey === 'ohm' || panelKey === 'div' || panelKey === 'tn' || panelKey === 'yd'
        ? panelKey
        : 'sp';
    state.activePanel = next;

    var panels = [
      { key: 'sp', btn: dom.tabBtnSp, el: dom.panelSp },
      { key: 'ohm', btn: dom.tabBtnOhm, el: dom.panelOhm },
      { key: 'div', btn: dom.tabBtnDiv, el: dom.panelDiv },
      { key: 'tn', btn: dom.tabBtnTn, el: dom.panelTn },
      { key: 'yd', btn: dom.tabBtnYd, el: dom.panelYd },
    ];

    for (var i = 0; i < panels.length; i++) {
      var active = panels[i].key === next;
      if (panels[i].el) panels[i].el.classList.toggle('hidden', !active);
      if (panels[i].btn) {
        panels[i].btn.classList.toggle('is-active', active);
        panels[i].btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    }

    if (next === 'ohm') {
      updateOhmBridgeButton();
      renderOhmSchematic();
    } else if (next === 'div') {
      renderDivSchematic();
    } else if (next === 'tn') {
      renderTnSchematic();
    } else if (next === 'yd') {
      renderYdSchematic();
    }
  }

  function getOhmUnitFactor(varKey, unitLabel) {
    var units = OHM_META[varKey].units;
    for (var i = 0; i < units.length; i++) {
      if (units[i].label === unitLabel) return units[i].factor;
    }
    return 1;
  }

  function parseOhmEntry(varKey) {
    var entry = state.ohm.values[varKey];
    var trimmed = String(entry.raw || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Lütfen ' + OHM_META[varKey].name.toLowerCase() + ' değerini girin.' };
    }
    if (trimmed.charAt(0) === '-') {
      return { ok: false, error: 'Negatif değer girilemez.' };
    }
    var normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(normalized)) {
      return { ok: false, error: 'Geçerli bir pozitif sayı girin.' };
    }
    var num = parseFloat(normalized);
    if (!Number.isFinite(num) || num < 0) {
      return { ok: false, error: 'Geçerli bir sayı girin.' };
    }
    return {
      ok: true,
      value: num,
      unit: entry.unit,
      baseValue: num * getOhmUnitFactor(varKey, entry.unit),
    };
  }

  function selectOhmVariable(varKey) {
    var sel = state.ohm.selected;
    if (sel.indexOf(varKey) !== -1) {
      return;
    }
    // En eski seçimi çıkarıp yeni seçileni ekle (her zaman 2 değişken seçili kalır)
    state.ohm.selected = [sel[1], varKey];
    state.ohm.hasCalculated = false;
    state.ohm.lastResult = null;
    updateOhmVarCards();
    renderOhmInputs();
    resetOhmResultDisplay();
    updateOhmBridgeButton();
    renderOhmSchematic();
  }

  function updateOhmVarCards() {
    for (var i = 0; i < dom.ohmVarBtns.length; i++) {
      var k = dom.ohmVarBtns[i].getAttribute('data-ohm-var');
      var active = state.ohm.selected.indexOf(k) !== -1;
      dom.ohmVarBtns[i].classList.toggle('is-active', active);
      dom.ohmVarBtns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    dom.ohmModeBadge.textContent = 'Bilinen: ' + state.ohm.selected.join(', ');
  }

  function renderOhmInputs() {
    var html = [];
    for (var i = 0; i < state.ohm.selected.length; i++) {
      var k = state.ohm.selected[i];
      var meta = OHM_META[k];
      var entry = state.ohm.values[k];
      var optionsHtml = meta.units
        .map(function (u) {
          return (
            '<option value="' +
            u.label +
            '"' +
            (entry.unit === u.label ? ' selected' : '') +
            '>' +
            u.label +
            '</option>'
          );
        })
        .join('');

      html.push(
        '<div class="resistor-row">' +
          '<div class="resistor-row-main">' +
          '<label for="ohm-in-' +
          k +
          '" class="resistor-label"><var class="math-var">' +
          meta.sym +
          '</var></label>' +
          '<input type="text" inputmode="decimal" id="ohm-in-' +
          k +
          '" class="resistor-input num-mono" data-ohm-input="' +
          k +
          '" value="' +
          escapeHtml(entry.raw) +
          '" placeholder="' +
          meta.placeholder +
          '" autocomplete="off" aria-label="' +
          meta.name +
          ' değeri" />' +
          '<select id="ohm-unit-' +
          k +
          '" class="resistor-unit num-mono" data-ohm-unit="' +
          k +
          '" aria-label="' +
          meta.name +
          ' birimi">' +
          optionsHtml +
          '</select>' +
          '</div>' +
          '<div class="row-error hidden" id="ohm-err-' +
          k +
          '"></div>' +
          '</div>'
      );
    }
    dom.ohmInputsList.innerHTML = html.join('');
  }

  function updateOhmBridgeButton() {
    if (!dom.ohmBridgeWrap) return;
    if (state.lastEquivalentOhms !== null && Number.isFinite(state.lastEquivalentOhms)) {
      dom.ohmImportReqVal.textContent = formatOhms(state.lastEquivalentOhms);
      dom.ohmBridgeWrap.classList.remove('hidden');
    } else {
      dom.ohmBridgeWrap.classList.add('hidden');
    }
  }

  function importEquivalentResistanceToOhm() {
    if (state.lastEquivalentOhms === null || !Number.isFinite(state.lastEquivalentOhms)) return;
    var ohms = state.lastEquivalentOhms;
    var unit = 'Ω';
    var val = ohms;
    if (ohms >= 1e6) {
      unit = 'MΩ';
      val = ohms / 1e6;
    } else if (ohms >= 1e3) {
      unit = 'kΩ';
      val = ohms / 1e3;
    }
    var cleanStr =
      Math.abs(val - Math.round(val)) < 1e-6
        ? String(Math.round(val))
        : String(Number(val.toPrecision(4)));

    state.ohm.values.R.raw = cleanStr;
    state.ohm.values.R.unit = unit;

    if (state.ohm.selected.indexOf('R') === -1) {
      state.ohm.selected = [state.ohm.selected[0], 'R'];
    }

    updateOhmVarCards();
    renderOhmInputs();
    tryAutoRecalculateOhm();
    renderOhmSchematic();
  }

  function ohmSym(k) {
    return '<span class="math-sym"><var class="math-var">' + k + '</var></span>';
  }

  function sqrtHtml(innerHtml) {
    return (
      '<span class="math-sqrt"><span class="math-sqrt-rad">√</span><span class="math-sqrt-body">' +
      innerHtml +
      '</span></span>'
    );
  }

  function solveOhmLaw(knownMap) {
    var hasV = knownMap.V !== undefined;
    var hasI = knownMap.I !== undefined;
    var hasR = knownMap.R !== undefined;
    var hasP = knownMap.P !== undefined;

    var vals = {
      V: hasV ? knownMap.V : null,
      I: hasI ? knownMap.I : null,
      R: hasR ? knownMap.R : null,
      P: hasP ? knownMap.P : null,
    };
    var labels = { V: null, I: null, R: null, P: null };
    var warning = '';
    var formulas = [];

    function fv(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'V')) + '</span>';
    }
    function fi(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'A')) + '</span>';
    }
    function fr(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'Ω')) + '</span>';
    }
    function fp(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'W')) + '</span>';
    }

    // 1) V ve R biliniyor
    if (hasV && hasR) {
      if (vals.R === 0) {
        if (vals.V > 0) {
          labels.I = 'Kısa Devre';
          labels.P = 'Kısa Devre';
          warning =
            'Kısa Devre (R = 0 Ω): Direnç 0 Ω iken gerilim uygulandığında akım ve güç teorik olarak sonsuza gider; sıfıra bölme engellendi.';
          formulas.push(
            '<div class="math-line">' +
              ohmSym('I') +
              ' <span class="math-op">=</span> ' +
              fracHtml(ohmSym('V'), ohmSym('R')) +
              ' <span class="math-op">=</span> ' +
              fracHtml(fv(vals.V), fr(0)) +
              ' <span class="math-op">→</span> <strong>Kısa Devre</strong></div>'
          );
        } else {
          vals.I = 0;
          vals.P = 0;
          formulas.push(
            '<div class="math-line">' +
              ohmSym('I') +
              ' <span class="math-op">=</span> <strong class="num-mono">0 A</strong>, ' +
              ohmSym('P') +
              ' <span class="math-op">=</span> <strong class="num-mono">0 W</strong></div>'
          );
        }
      } else {
        vals.I = vals.V / vals.R;
        vals.P = vals.V * vals.I;
        formulas.push(
          '<div class="math-line">' +
            ohmSym('I') +
            ' <span class="math-op">=</span> ' +
            fracHtml(ohmSym('V'), ohmSym('R')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fv(vals.V), fr(vals.R)) +
            ' <span class="math-op">=</span> <strong>' +
            fi(vals.I) +
            '</strong></div>'
        );
        formulas.push(
          '<div class="math-line">' +
            ohmSym('P') +
            ' <span class="math-op">=</span> ' +
            ohmSym('V') +
            ' <span class="math-op">·</span> ' +
            ohmSym('I') +
            ' <span class="math-op">=</span> ' +
            fv(vals.V) +
            ' <span class="math-op">·</span> ' +
            fi(vals.I) +
            ' <span class="math-op">=</span> <strong>' +
            fp(vals.P) +
            '</strong></div>'
        );
      }
    }
    // 2) V ve I biliniyor
    else if (hasV && hasI) {
      vals.P = vals.V * vals.I;
      if (vals.I === 0) {
        if (vals.V > 0) {
          labels.R = 'Açık Devre';
          warning =
            'Açık Devre (I = 0 A): Gerilim varken akım 0 A ise devre açıktır (direnç sonsuz); sıfıra bölme engellendi.';
          formulas.push(
            '<div class="math-line">' +
              ohmSym('R') +
              ' <span class="math-op">=</span> ' +
              fracHtml(ohmSym('V'), ohmSym('I')) +
              ' <span class="math-op">→</span> <strong>Açık Devre</strong></div>'
          );
        } else {
          vals.R = 0;
        }
      } else {
        vals.R = vals.V / vals.I;
        formulas.push(
          '<div class="math-line">' +
            ohmSym('R') +
            ' <span class="math-op">=</span> ' +
            fracHtml(ohmSym('V'), ohmSym('I')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fv(vals.V), fi(vals.I)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(vals.R) +
            '</strong></div>'
        );
      }
      formulas.push(
        '<div class="math-line">' +
          ohmSym('P') +
          ' <span class="math-op">=</span> ' +
          ohmSym('V') +
          ' <span class="math-op">·</span> ' +
          ohmSym('I') +
          ' <span class="math-op">=</span> ' +
          fv(vals.V) +
          ' <span class="math-op">·</span> ' +
          fi(vals.I) +
          ' <span class="math-op">=</span> <strong>' +
          fp(vals.P) +
          '</strong></div>'
      );
    }
    // 3) I ve R biliniyor
    else if (hasI && hasR) {
      vals.V = vals.I * vals.R;
      vals.P = vals.I * vals.I * vals.R;
      formulas.push(
        '<div class="math-line">' +
          ohmSym('V') +
          ' <span class="math-op">=</span> ' +
          ohmSym('I') +
          ' <span class="math-op">·</span> ' +
          ohmSym('R') +
          ' <span class="math-op">=</span> ' +
          fi(vals.I) +
          ' <span class="math-op">·</span> ' +
          fr(vals.R) +
          ' <span class="math-op">=</span> <strong>' +
          fv(vals.V) +
          '</strong></div>'
      );
      formulas.push(
        '<div class="math-line">' +
          ohmSym('P') +
          ' <span class="math-op">=</span> ' +
          ohmSym('I') +
          '<sup>2</sup> <span class="math-op">·</span> ' +
          ohmSym('R') +
          ' <span class="math-op">=</span> (' +
          fi(vals.I) +
          ')<sup>2</sup> <span class="math-op">·</span> ' +
          fr(vals.R) +
          ' <span class="math-op">=</span> <strong>' +
          fp(vals.P) +
          '</strong></div>'
      );
    }
    // 4) P ve V biliniyor
    else if (hasP && hasV) {
      if (vals.V === 0) {
        if (vals.P > 0) {
          labels.I = 'Tanımsız (÷0)';
          labels.R = 'Tanımsız (÷0)';
          warning =
            'Gerilim 0 V iken güç sıfırdan büyük olamaz; sıfıra bölme engellendi.';
        } else {
          vals.I = 0;
          vals.R = 0;
        }
      } else {
        vals.I = vals.P / vals.V;
        formulas.push(
          '<div class="math-line">' +
            ohmSym('I') +
            ' <span class="math-op">=</span> ' +
            fracHtml(ohmSym('P'), ohmSym('V')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fp(vals.P), fv(vals.V)) +
            ' <span class="math-op">=</span> <strong>' +
            fi(vals.I) +
            '</strong></div>'
        );
        if (vals.P === 0) {
          labels.R = 'Açık Devre';
          warning = 'Güç 0 W ve gerilim sıfırdan büyük olduğu için devre açık (R → ∞) durumundadır.';
        } else {
          vals.R = (vals.V * vals.V) / vals.P;
          formulas.push(
            '<div class="math-line">' +
              ohmSym('R') +
              ' <span class="math-op">=</span> ' +
              fracHtml(ohmSym('V') + '<sup>2</sup>', ohmSym('P')) +
              ' <span class="math-op">=</span> ' +
              fracHtml('(' + fv(vals.V) + ')<sup>2</sup>', fp(vals.P)) +
              ' <span class="math-op">=</span> <strong>' +
              fr(vals.R) +
              '</strong></div>'
          );
        }
      }
    }
    // 5) P ve I biliniyor
    else if (hasP && hasI) {
      if (vals.I === 0) {
        if (vals.P > 0) {
          labels.V = 'Tanımsız (÷0)';
          labels.R = 'Tanımsız (÷0)';
          warning =
            'Akım 0 A iken güç sıfırdan büyük olamaz; sıfıra bölme engellendi.';
        } else {
          vals.V = 0;
          vals.R = 0;
        }
      } else {
        vals.V = vals.P / vals.I;
        vals.R = vals.P / (vals.I * vals.I);
        formulas.push(
          '<div class="math-line">' +
            ohmSym('V') +
            ' <span class="math-op">=</span> ' +
            fracHtml(ohmSym('P'), ohmSym('I')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fp(vals.P), fi(vals.I)) +
            ' <span class="math-op">=</span> <strong>' +
            fv(vals.V) +
            '</strong></div>'
        );
        formulas.push(
          '<div class="math-line">' +
            ohmSym('R') +
            ' <span class="math-op">=</span> ' +
            fracHtml(ohmSym('P'), ohmSym('I') + '<sup>2</sup>') +
            ' <span class="math-op">=</span> ' +
            fracHtml(fp(vals.P), '(' + fi(vals.I) + ')<sup>2</sup>') +
            ' <span class="math-op">=</span> <strong>' +
            fr(vals.R) +
            '</strong></div>'
        );
      }
    }
    // 6) P ve R biliniyor
    else if (hasP && hasR) {
      vals.V = Math.sqrt(vals.P * vals.R);
      formulas.push(
        '<div class="math-line">' +
          ohmSym('V') +
          ' <span class="math-op">=</span> ' +
          sqrtHtml(ohmSym('P') + ' <span class="math-op">·</span> ' + ohmSym('R')) +
          ' <span class="math-op">=</span> ' +
          sqrtHtml(fp(vals.P) + ' <span class="math-op">·</span> ' + fr(vals.R)) +
          ' <span class="math-op">=</span> <strong>' +
          fv(vals.V) +
          '</strong></div>'
      );
      if (vals.R === 0) {
        if (vals.P > 0) {
          labels.I = 'Kısa Devre';
          warning = 'Direnç 0 Ω iken güç sıfırdan büyük olamaz; sıfıra bölme engellendi.';
        } else {
          vals.I = 0;
        }
      } else {
        vals.I = Math.sqrt(vals.P / vals.R);
        formulas.push(
          '<div class="math-line">' +
            ohmSym('I') +
            ' <span class="math-op">=</span> ' +
            sqrtHtml(fracHtml(ohmSym('P'), ohmSym('R'))) +
            ' <span class="math-op">=</span> ' +
            sqrtHtml(fracHtml(fp(vals.P), fr(vals.R))) +
            ' <span class="math-op">=</span> <strong>' +
            fi(vals.I) +
            '</strong></div>'
        );
      }
    }

    return {
      vals: vals,
      labels: labels,
      warning: warning,
      formulasHtml: formulas.join(''),
    };
  }

  function clearOhmRowErrors() {
    dom.ohmFormError.classList.add('hidden');
    dom.ohmFormError.textContent = '';
    var keys = ['V', 'I', 'R', 'P'];
    for (var i = 0; i < keys.length; i++) {
      var inp = document.getElementById('ohm-in-' + keys[i]);
      var err = document.getElementById('ohm-err-' + keys[i]);
      if (inp) inp.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    }
  }

  function resetOhmResultDisplay() {
    var keys = ['V', 'I', 'R', 'P'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (dom.ohmOutVals[k]) dom.ohmOutVals[k].textContent = '—';
      if (dom.ohmOutBoxes[k]) {
        dom.ohmOutBoxes[k].classList.remove('is-computed');
        dom.ohmOutBoxes[k].classList.remove('is-warn');
      }
    }
    dom.ohmWarnBanner.classList.add('hidden');
    dom.ohmWarnBanner.textContent = '';
    dom.ohmFormulaContent.innerHTML =
      '<p class="formula-placeholder">Bilinen iki değeri girip <strong>Hesapla</strong> düğmesine basın.</p>';
  }

  function validateAndCalculateOhm(showErrors) {
    if (showErrors) {
      clearOhmRowErrors();
    }

    var knownMap = {};
    var firstInvalid = null;
    var hasError = false;

    for (var i = 0; i < state.ohm.selected.length; i++) {
      var k = state.ohm.selected[i];
      var parsed = parseOhmEntry(k);
      if (!parsed.ok) {
        hasError = true;
        if (showErrors) {
          var inp = document.getElementById('ohm-in-' + k);
          var err = document.getElementById('ohm-err-' + k);
          if (inp) {
            inp.classList.add('is-invalid');
            if (!firstInvalid) firstInvalid = inp;
          }
          if (err) {
            err.textContent = parsed.error;
            err.classList.remove('hidden');
          }
        }
      } else {
        knownMap[k] = parsed.baseValue;
      }
    }

    if (hasError) {
      if (showErrors) {
        dom.ohmFormError.textContent =
          'Hesaplama için lütfen bilinen iki değeri geçerli sayılarla doldurun.';
        dom.ohmFormError.classList.remove('hidden');
        if (firstInvalid) firstInvalid.focus();
      }
      return false;
    }

    state.ohm.hasCalculated = true;
    var res = solveOhmLaw(knownMap);
    state.ohm.lastResult = res;
    renderOhmResult(res);
    renderOhmSchematic();
    return true;
  }

  function tryAutoRecalculateOhm() {
    for (var i = 0; i < state.ohm.selected.length; i++) {
      if (!parseOhmEntry(state.ohm.selected[i]).ok) {
        state.ohm.lastResult = null;
        resetOhmResultDisplay();
        return;
      }
    }
    validateAndCalculateOhm(false);
  }

  function renderOhmResult(res) {
    var keys = ['V', 'I', 'R', 'P'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var isKnown = state.ohm.selected.indexOf(k) !== -1;
      var box = dom.ohmOutBoxes[k];
      var valEl = dom.ohmOutVals[k];

      box.classList.toggle('is-computed', !isKnown && !res.labels[k]);
      box.classList.toggle('is-warn', Boolean(res.labels[k]));

      if (res.labels[k]) {
        valEl.textContent = res.labels[k];
      } else {
        valEl.textContent = formatMetric(res.vals[k], OHM_META[k].baseUnit);
      }
    }

    if (res.warning) {
      dom.ohmWarnBanner.textContent = res.warning;
      dom.ohmWarnBanner.classList.remove('hidden');
    } else {
      dom.ohmWarnBanner.classList.add('hidden');
      dom.ohmWarnBanner.textContent = '';
    }

    dom.ohmFormulaContent.innerHTML =
      res.formulasHtml || 'Değerler hesaplandı.';
  }

  /**
   * Panel 2 için sade tek döngülü DC devre saf SVG şeması (V, I oku, R, P)
   */
  function renderOhmSchematic() {
    if (!dom.ohmSchematicContainer) return;
    dom.ohmSchematicContainer.innerHTML = '';

    var res = state.ohm.lastResult;
    function getText(k) {
      if (res) {
        if (res.labels[k]) return res.labels[k];
        if (res.vals[k] !== null) return formatMetric(res.vals[k], OHM_META[k].baseUnit);
      }
      if (state.ohm.selected.indexOf(k) !== -1) {
        var p = parseOhmEntry(k);
        if (p.ok) return formatMetric(p.baseValue, OHM_META[k].baseUnit);
      }
      return '?';
    }

    var vTxt = getText('V');
    var iTxt = getText('I');
    var rTxt = getText('R');
    var pTxt = getText('P');
    var isShort = Boolean(
      (res && res.vals.R === 0 && res.vals.V > 0) ||
        (state.ohm.selected.indexOf('R') !== -1 &&
          parseOhmEntry('R').ok &&
          parseOhmEntry('R').baseValue === 0)
    );

    var w = 390;
    var h = 190;
    var leftX = 102;
    var rightX = 296;
    var topY = 44;
    var botY = 148;
    var midY = (topY + botY) / 2;

    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + w + ' ' + h,
      width: w,
      height: h,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': 'Ohm yasası tek dirençli DC devre şeması',
    });

    // Üst, alt ve yan bağlantı telleri
    svg.appendChild(svgEl('line', { x1: leftX, y1: topY, x2: rightX, y2: topY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: leftX, y1: botY, x2: rightX, y2: botY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: leftX, y1: topY, x2: leftX, y2: midY - 22, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: leftX, y1: midY + 22, x2: leftX, y2: botY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: rightX, y1: topY, x2: rightX, y2: midY - 30, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: rightX, y1: midY + 30, x2: rightX, y2: botY, class: 'svg-wire' }));

    // Sol DC gerilim kaynağı (V)
    svg.appendChild(svgEl('circle', { cx: leftX, cy: midY, r: 22, class: 'svg-source-circle' }));
    svg.appendChild(svgEl('text', { x: leftX, y: midY - 6, 'text-anchor': 'middle', class: 'svg-source-sign' }, '+'));
    svg.appendChild(svgEl('text', { x: leftX, y: midY + 14, 'text-anchor': 'middle', class: 'svg-source-sign' }, '−'));

    var vLabel = svgEl('text', { x: leftX - 32, y: midY - 4, 'text-anchor': 'end', class: 'svg-resistor-name' });
    vLabel.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'V'));
    svg.appendChild(vLabel);
    svg.appendChild(svgEl('text', { x: leftX - 32, y: midY + 13, 'text-anchor': 'end', class: 'svg-resistor-val' }, vTxt));

    // Sağ dikey direnç (R)
    svg.appendChild(
      svgEl('rect', {
        x: rightX - 10,
        y: midY - 30,
        width: 20,
        height: 60,
        rx: 2,
        class: isShort ? 'svg-resistor-body is-short' : 'svg-resistor-body',
      })
    );
    if (isShort) {
      svg.appendChild(svgEl('line', { x1: rightX, y1: midY - 26, x2: rightX, y2: midY + 26, class: 'svg-short-line' }));
    }

    var rLabel = svgEl('text', { x: rightX + 18, y: midY - 4, 'text-anchor': 'start', class: 'svg-resistor-name' });
    rLabel.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'R'));
    svg.appendChild(rLabel);
    svg.appendChild(
      svgEl(
        'text',
        { x: rightX + 18, y: midY + 13, 'text-anchor': 'start', class: isShort ? 'svg-resistor-val is-short' : 'svg-resistor-val' },
        rTxt
      )
    );

    // Üst hatta akım yönü oku ve etiketi (I)
    var midX = (leftX + rightX) / 2;
    svg.appendChild(
      svgEl('polygon', {
        points: midX - 5 + ',' + (topY - 5) + ' ' + (midX + 6) + ',' + topY + ' ' + (midX - 5) + ',' + (topY + 5),
        class: 'svg-current-arrow',
      })
    );
    var iLabel = svgEl('text', { x: midX, y: topY - 12, 'text-anchor': 'middle', class: 'svg-current-text' });
    iLabel.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'I'));
    iLabel.appendChild(svgEl('tspan', {}, ' = ' + iTxt));
    svg.appendChild(iLabel);

    // Alt hatta güç bilgisi (P)
    var pLabel = svgEl('text', { x: midX, y: botY + 24, 'text-anchor': 'middle', class: 'svg-power-tag' });
    pLabel.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'P'));
    pLabel.appendChild(svgEl('tspan', {}, ' = ' + pTxt));
    svg.appendChild(pLabel);

    dom.ohmSchematicContainer.appendChild(svg);
  }

  function resetOhmAll() {
    state.ohm.selected = ['V', 'R'];
    state.ohm.values = {
      V: { raw: '', unit: 'V' },
      I: { raw: '', unit: 'mA' },
      R: { raw: '', unit: 'Ω' },
      P: { raw: '', unit: 'W' },
    };
    state.ohm.hasCalculated = false;
    state.ohm.lastResult = null;
    updateOhmVarCards();
    renderOhmInputs();
    clearOhmRowErrors();
    resetOhmResultDisplay();
    renderOhmSchematic();
  }

  function clearOhmOnlyValues() {
    for (var i = 0; i < state.ohm.selected.length; i++) {
      state.ohm.values[state.ohm.selected[i]].raw = '';
    }
    state.ohm.hasCalculated = false;
    state.ohm.lastResult = null;
    renderOhmInputs();
    clearOhmRowErrors();
    resetOhmResultDisplay();
    renderOhmSchematic();
  }

  /* ==========================================================================
     PANEL: Gerilim–Akım Bölücü
     ========================================================================== */

  function getDivFieldSpecs() {
    if (state.div.mode === 'voltage') {
      return [
        { key: 'Vs', base: 'V', sub: 's', name: 'Kaynak gerilimi', type: 'V', placeholder: 'ör. 12' },
        { key: 'R1', base: 'R', sub: '1', name: 'R1 direnci', type: 'R', placeholder: 'ör. 1' },
        { key: 'R2', base: 'R', sub: '2', name: 'R2 direnci', type: 'R', placeholder: 'ör. 2' },
      ];
    }
    return [
      { key: 'Is', base: 'I', sub: 's', name: 'Kaynak akımı', type: 'I', placeholder: 'ör. 30' },
      { key: 'R1', base: 'R', sub: '1', name: 'R1 direnci', type: 'R', placeholder: 'ör. 100' },
      { key: 'R2', base: 'R', sub: '2', name: 'R2 direnci', type: 'R', placeholder: 'ör. 200' },
    ];
  }

  function setDivMode(mode) {
    state.div.mode = mode === 'current' ? 'current' : 'voltage';
    state.div.hasCalculated = false;
    state.div.lastResult = null;
    var isVolt = state.div.mode === 'voltage';

    for (var i = 0; i < dom.divModeBtns.length; i++) {
      var m = dom.divModeBtns[i].getAttribute('data-div-mode');
      var active = m === state.div.mode;
      dom.divModeBtns[i].classList.toggle('is-active', active);
      dom.divModeBtns[i].setAttribute('aria-checked', active ? 'true' : 'false');
    }

    dom.divModeBadge.textContent = isVolt ? 'Gerilim Bölücü' : 'Akım Bölücü';
    dom.divSchematicCaption.textContent = isVolt
      ? 'Seri gerilim bölücü devresi'
      : 'Paralel akım bölücü devresi';

    var labels = isVolt
      ? [
          tnSym('V', '1') + ' · R₁ gerilimi',
          tnSym('V', '2') + ' · Çıkış (R₂)',
          tnSym('I', '') + ' · Devre akımı',
        ]
      : [
          tnSym('I', '1') + ' · R₁ kolu akımı',
          tnSym('I', '2') + ' · R₂ kolu akımı',
          tnSym('V', '') + ' · Ortak gerilim',
        ];
    for (var j = 0; j < 3; j++) {
      dom.divOutLabels[j].innerHTML = labels[j];
    }

    renderDivInputs();
    clearDivErrors();
    resetDivResultDisplay();
    renderDivSchematic();
  }

  function renderDivInputs() {
    var specs = getDivFieldSpecs();
    var html = [];
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var entry = state.div.values[sp.key];
      var unitMeta = OHM_META[sp.type];
      var optionsHtml = unitMeta.units
        .map(function (u) {
          return (
            '<option value="' +
            u.label +
            '"' +
            (entry.unit === u.label ? ' selected' : '') +
            '>' +
            u.label +
            '</option>'
          );
        })
        .join('');

      html.push(
        '<div class="resistor-row">' +
          '<div class="resistor-row-main">' +
          '<label for="div-in-' +
          sp.key +
          '" class="resistor-label">' +
          tnSym(sp.base, sp.sub) +
          '</label>' +
          '<input type="text" inputmode="decimal" id="div-in-' +
          sp.key +
          '" class="resistor-input num-mono" data-div-input="' +
          sp.key +
          '" value="' +
          escapeHtml(entry.raw) +
          '" placeholder="' +
          sp.placeholder +
          '" autocomplete="off" aria-label="' +
          sp.name +
          '" />' +
          '<select id="div-unit-' +
          sp.key +
          '" class="resistor-unit num-mono" data-div-unit="' +
          sp.key +
          '" aria-label="' +
          sp.name +
          ' birimi">' +
          optionsHtml +
          '</select>' +
          '</div>' +
          '<div class="row-error hidden" id="div-err-' +
          sp.key +
          '"></div>' +
          '</div>'
      );
    }
    dom.divInputsList.innerHTML = html.join('');
  }

  function parseDivEntry(spec) {
    var entry = state.div.values[spec.key];
    var trimmed = String(entry.raw || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Lütfen ' + spec.name.toLowerCase() + ' girin.' };
    }
    if (trimmed.charAt(0) === '-') {
      return { ok: false, error: 'Negatif değer girilemez.' };
    }
    var normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(normalized)) {
      return { ok: false, error: 'Geçerli bir pozitif sayı girin.' };
    }
    var num = parseFloat(normalized);
    if (!Number.isFinite(num) || num < 0) {
      return { ok: false, error: 'Geçerli bir sayı girin.' };
    }
    return {
      ok: true,
      baseValue: num * getOhmUnitFactor(spec.type, entry.unit),
    };
  }

  function clearDivErrors() {
    dom.divFormError.classList.add('hidden');
    dom.divFormError.textContent = '';
    var keys = ['Vs', 'Is', 'R1', 'R2'];
    for (var i = 0; i < keys.length; i++) {
      var inp = document.getElementById('div-in-' + keys[i]);
      var err = document.getElementById('div-err-' + keys[i]);
      if (inp) inp.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    }
  }

  function resetDivResultDisplay() {
    for (var i = 0; i < 3; i++) {
      dom.divOutVals[i].textContent = '—';
      dom.divBoxes[i].classList.remove('is-computed');
      dom.divBoxes[i].classList.remove('is-warn');
    }
    dom.divWarnBanner.classList.add('hidden');
    dom.divWarnBanner.textContent = '';
    dom.divFormulaContent.innerHTML =
      '<p class="formula-placeholder">Değerleri girip <strong>Hesapla</strong> düğmesine basın.</p>';
  }

  function solveDivider(mode, map) {
    var r1 = map.R1;
    var r2 = map.R2;
    var sumR = r1 + r2;

    var fv = function (x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'V')) + '</span>';
    };
    var fi = function (x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'A')) + '</span>';
    };
    var fr = function (x) {
      return '<span class="num-mono">' + escapeHtml(formatOhms(x)) + '</span>';
    };

    if (mode === 'voltage') {
      var vs = map.Vs;
      if (sumR === 0) {
        var shortCurrent = vs > 0;
        return {
          mode: mode,
          source: vs,
          R1: r1,
          R2: r2,
          outputs: [
            { val: 0, text: '0 V', isWarn: false },
            { val: 0, text: '0 V', isWarn: false },
            { val: shortCurrent ? null : 0, text: shortCurrent ? 'Kısa Devre' : '0 A', isWarn: shortCurrent },
          ],
          warning: shortCurrent
            ? 'Kısa Devre (R₁ + R₂ = 0 Ω): Toplam direnç 0 Ω olduğu için akım teorik olarak sonsuza gider; sıfıra bölme engellendi.'
            : '',
          formulasHtml:
            '<div class="math-line">' +
            tnSym('R', '1') +
            ' <span class="math-op">+</span> ' +
            tnSym('R', '2') +
            ' <span class="math-op">=</span> <strong class="num-mono">0 Ω</strong>' +
            (shortCurrent ? ' (Kısa devre)' : '') +
            '</div>',
        };
      }

      var v1 = (vs * r1) / sumR;
      var v2 = (vs * r2) / sumR;
      var curr = vs / sumR;

      var fVolt = [
        '<div class="math-line">' +
          tnSym('V', '1') +
          ' <span class="math-op">=</span> ' +
          tnSym('V', 's') +
          ' <span class="math-op">·</span> ' +
          fracHtml(tnSym('R', '1'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
          ' <span class="math-op">=</span> ' +
          fv(vs) +
          ' <span class="math-op">·</span> ' +
          fracHtml(fr(r1), fr(sumR)) +
          ' <span class="math-op">=</span> <strong>' +
          fv(v1) +
          '</strong></div>',
        '<div class="math-line">' +
          tnSym('V', '2') +
          ' <span class="math-op">=</span> ' +
          tnSym('V', 's') +
          ' <span class="math-op">·</span> ' +
          fracHtml(tnSym('R', '2'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
          ' <span class="math-op">=</span> ' +
          fv(vs) +
          ' <span class="math-op">·</span> ' +
          fracHtml(fr(r2), fr(sumR)) +
          ' <span class="math-op">=</span> <strong>' +
          fv(v2) +
          '</strong></div>',
        '<div class="math-line">' +
          tnSym('I', '') +
          ' <span class="math-op">=</span> ' +
          fracHtml(tnSym('V', 's'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
          ' <span class="math-op">=</span> ' +
          fracHtml(fv(vs), fr(sumR)) +
          ' <span class="math-op">=</span> <strong>' +
          fi(curr) +
          '</strong></div>',
      ];

      return {
        mode: mode,
        source: vs,
        R1: r1,
        R2: r2,
        outputs: [
          { val: v1, text: formatMetric(v1, 'V'), isWarn: false },
          { val: v2, text: formatMetric(v2, 'V'), isWarn: false },
          { val: curr, text: formatMetric(curr, 'A'), isWarn: false },
        ],
        warning: '',
        formulasHtml: fVolt.join(''),
      };
    }

    // Akım Bölücü
    var isrc = map.Is;
    if (sumR === 0) {
      var half = isrc / 2;
      return {
        mode: mode,
        source: isrc,
        R1: r1,
        R2: r2,
        outputs: [
          { val: half, text: formatMetric(half, 'A'), isWarn: false },
          { val: half, text: formatMetric(half, 'A'), isWarn: false },
          { val: 0, text: '0 V', isWarn: false },
        ],
        warning:
          'Kısa Devre (R₁ = R₂ = 0 Ω): Her iki paralel kol da 0 Ω olduğu için akım eşit paylaşılır ve ortak gerilim 0 V olur.',
        formulasHtml:
          '<div class="math-line">' +
          tnSym('I', '1') +
          ' <span class="math-op">=</span> ' +
          tnSym('I', '2') +
          ' <span class="math-op">=</span> ' +
          fracHtml(tnSym('I', 's'), '2') +
          ' <span class="math-op">=</span> <strong>' +
          fi(half) +
          '</strong></div>',
      };
    }

    var i1 = (isrc * r2) / sumR;
    var i2 = (isrc * r1) / sumR;
    var vCommon = i1 * r1;
    var warnMsg = '';
    if (r1 === 0) {
      warnMsg = 'Kısa Devre (R₁ = 0 Ω): Akımın tamamı kısa devre olan R₁ kolundan geçer ve ortak gerilim 0 V olur.';
    } else if (r2 === 0) {
      warnMsg = 'Kısa Devre (R₂ = 0 Ω): Akımın tamamı kısa devre olan R₂ kolundan geçer ve ortak gerilim 0 V olur.';
    }

    var fCurr = [
      '<div class="math-line">' +
        tnSym('I', '1') +
        ' <span class="math-op">=</span> ' +
        tnSym('I', 's') +
        ' <span class="math-op">·</span> ' +
        fracHtml(tnSym('R', '2'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
        ' <span class="math-op">=</span> ' +
        fi(isrc) +
        ' <span class="math-op">·</span> ' +
        fracHtml(fr(r2), fr(sumR)) +
        ' <span class="math-op">=</span> <strong>' +
        fi(i1) +
        '</strong></div>',
      '<div class="math-line">' +
        tnSym('I', '2') +
        ' <span class="math-op">=</span> ' +
        tnSym('I', 's') +
        ' <span class="math-op">·</span> ' +
        fracHtml(tnSym('R', '1'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
        ' <span class="math-op">=</span> ' +
        fi(isrc) +
        ' <span class="math-op">·</span> ' +
        fracHtml(fr(r1), fr(sumR)) +
        ' <span class="math-op">=</span> <strong>' +
        fi(i2) +
        '</strong></div>',
      '<div class="math-line">' +
        tnSym('V', '') +
        ' <span class="math-op">=</span> ' +
        tnSym('I', '1') +
        ' <span class="math-op">·</span> ' +
        tnSym('R', '1') +
        ' <span class="math-op">=</span> <strong>' +
        fv(vCommon) +
        '</strong></div>',
    ];

    return {
      mode: mode,
      source: isrc,
      R1: r1,
      R2: r2,
      outputs: [
        { val: i1, text: formatMetric(i1, 'A'), isWarn: false },
        { val: i2, text: formatMetric(i2, 'A'), isWarn: false },
        { val: vCommon, text: formatMetric(vCommon, 'V'), isWarn: false },
      ],
      warning: warnMsg,
      formulasHtml: fCurr.join(''),
    };
  }

  function validateAndCalculateDiv(showErrors) {
    if (showErrors) clearDivErrors();
    var specs = getDivFieldSpecs();
    var map = {};
    var firstInvalid = null;
    var hasError = false;

    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var parsed = parseDivEntry(sp);
      if (!parsed.ok) {
        hasError = true;
        if (showErrors) {
          var inp = document.getElementById('div-in-' + sp.key);
          var err = document.getElementById('div-err-' + sp.key);
          if (inp) {
            inp.classList.add('is-invalid');
            if (!firstInvalid) firstInvalid = inp;
          }
          if (err) {
            err.textContent = parsed.error;
            err.classList.remove('hidden');
          }
        }
      } else {
        map[sp.key] = parsed.baseValue;
      }
    }

    if (hasError) {
      if (showErrors) {
        dom.divFormError.textContent = 'Hesaplama için lütfen işaretli alanları geçerli sayılarla doldurun.';
        dom.divFormError.classList.remove('hidden');
        if (firstInvalid) firstInvalid.focus();
      }
      return false;
    }

    state.div.hasCalculated = true;
    var res = solveDivider(state.div.mode, map);
    state.div.lastResult = res;

    for (var j = 0; j < 3; j++) {
      var out = res.outputs[j];
      dom.divOutVals[j].textContent = out.text;
      dom.divBoxes[j].classList.toggle('is-computed', !out.isWarn);
      dom.divBoxes[j].classList.toggle('is-warn', Boolean(out.isWarn));
    }

    if (res.warning) {
      dom.divWarnBanner.textContent = res.warning;
      dom.divWarnBanner.classList.remove('hidden');
    } else {
      dom.divWarnBanner.classList.add('hidden');
      dom.divWarnBanner.textContent = '';
    }

    dom.divFormulaContent.innerHTML = res.formulasHtml;
    renderDivSchematic();
    return true;
  }

  function tryAutoRecalculateDiv() {
    var specs = getDivFieldSpecs();
    for (var i = 0; i < specs.length; i++) {
      if (!parseDivEntry(specs[i]).ok) {
        state.div.lastResult = null;
        resetDivResultDisplay();
        return;
      }
    }
    validateAndCalculateDiv(false);
  }

  function renderDivSchematic() {
    if (!dom.divSchematicContainer) return;
    dom.divSchematicContainer.innerHTML = '';

    var isVolt = state.div.mode === 'voltage';
    var res = state.div.lastResult;
    var specs = getDivFieldSpecs();
    var pSrc = parseDivEntry(specs[0]);
    var pR1 = parseDivEntry(specs[1]);
    var pR2 = parseDivEntry(specs[2]);

    var srcTxt = pSrc.ok ? formatMetric(pSrc.baseValue, isVolt ? 'V' : 'A') : '?';
    var r1Txt = pR1.ok ? formatOhms(pR1.baseValue) : '?';
    var r2Txt = pR2.ok ? formatOhms(pR2.baseValue) : '?';
    var r1Short = pR1.ok && pR1.baseValue === 0;
    var r2Short = pR2.ok && pR2.baseValue === 0;

    var w = 440;
    var h = 232;
    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + w + ' ' + h,
      width: w,
      height: h,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': isVolt ? 'Gerilim bölücü devre şeması' : 'Akım bölücü devre şeması',
    });

    if (isVolt) {
      var sx = 96;
      var rx = 224;
      var outX = 330;
      var topY = 36;
      var midY = 120;
      var botY = 204;

      // Teller
      svg.appendChild(svgEl('line', { x1: sx, y1: topY, x2: rx, y2: topY, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: sx, y1: topY, x2: sx, y2: midY - 21, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: sx, y1: midY + 21, x2: sx, y2: botY, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: sx, y1: botY, x2: outX, y2: botY, class: 'svg-wire' }));

      // R1 ve R2 dikey hat
      svg.appendChild(svgEl('line', { x1: rx, y1: topY, x2: rx, y2: 56, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: rx, y1: 102, x2: rx, y2: 138, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: rx, y1: 184, x2: rx, y2: botY, class: 'svg-wire' }));

      // Orta düğümden çıkış ucu (V2)
      svg.appendChild(svgEl('line', { x1: rx, y1: midY, x2: outX, y2: midY, class: 'svg-wire' }));
      svg.appendChild(svgEl('circle', { cx: rx, cy: midY, r: 3.3, class: 'svg-junction' }));
      svg.appendChild(svgEl('circle', { cx: rx, cy: botY, r: 3.3, class: 'svg-junction' }));

      // Kaynak (Vs)
      svg.appendChild(svgEl('circle', { cx: sx, cy: midY, r: 21, class: 'svg-source-circle' }));
      svg.appendChild(svgEl('text', { x: sx, y: midY - 5, 'text-anchor': 'middle', class: 'svg-source-sign' }, '+'));
      svg.appendChild(svgEl('text', { x: sx, y: midY + 13, 'text-anchor': 'middle', class: 'svg-source-sign' }, '−'));
      svg.appendChild(svgSymText(sx - 30, midY - 4, 'end', 'V', 's'));
      svg.appendChild(svgEl('text', { x: sx - 30, y: midY + 13, 'text-anchor': 'end', class: 'svg-resistor-val' }, srcTxt));

      // Üst akım oku (I)
      var ix = (sx + rx) / 2;
      svg.appendChild(
        svgEl('polygon', {
          points: ix - 5 + ',' + (topY - 4.5) + ' ' + (ix + 6) + ',' + topY + ' ' + (ix - 5) + ',' + (topY + 4.5),
          class: 'svg-current-arrow',
        })
      );
      var iTxt = res ? res.outputs[2].text : '?';
      var iLbl = svgEl('text', { x: ix, y: topY - 10, 'text-anchor': 'middle', class: 'svg-current-text' });
      iLbl.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'I'));
      iLbl.appendChild(svgEl('tspan', {}, ' = ' + iTxt));
      svg.appendChild(iLbl);

      // R1 gövdesi ve etiketi
      svg.appendChild(
        svgEl('rect', {
          x: rx - 9,
          y: 56,
          width: 18,
          height: 46,
          rx: 2,
          class: r1Short ? 'svg-resistor-body is-short' : 'svg-resistor-body',
        })
      );
      if (r1Short) {
        svg.appendChild(svgEl('line', { x1: rx, y1: 59, x2: rx, y2: 99, class: 'svg-short-line' }));
      }
      svg.appendChild(svgSymText(rx - 16, 75, 'end', 'R', '1'));
      svg.appendChild(svgEl('text', { x: rx - 16, y: 91, 'text-anchor': 'end', class: 'svg-resistor-val' }, r1Txt));
      var v1Txt = res ? res.outputs[0].text : '?';
      svg.appendChild(svgSymText(rx + 16, 75, 'start', 'V', '1', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: rx + 16, y: 91, 'text-anchor': 'start', class: 'svg-current-text' }, v1Txt));

      // R2 gövdesi ve etiketi
      svg.appendChild(
        svgEl('rect', {
          x: rx - 9,
          y: 138,
          width: 18,
          height: 46,
          rx: 2,
          class: r2Short ? 'svg-resistor-body is-short' : 'svg-resistor-body',
        })
      );
      if (r2Short) {
        svg.appendChild(svgEl('line', { x1: rx, y1: 141, x2: rx, y2: 181, class: 'svg-short-line' }));
      }
      svg.appendChild(svgSymText(rx - 16, 157, 'end', 'R', '2'));
      svg.appendChild(svgEl('text', { x: rx - 16, y: 173, 'text-anchor': 'end', class: 'svg-resistor-val' }, r2Txt));

      // Çıkış terminalleri ve V2 etiketi
      svg.appendChild(svgEl('circle', { cx: outX, cy: midY, r: 4.2, class: 'svg-terminal' }));
      svg.appendChild(svgEl('circle', { cx: outX, cy: botY, r: 4.2, class: 'svg-terminal' }));
      svg.appendChild(svgEl('text', { x: outX, y: midY - 10, 'text-anchor': 'middle', class: 'svg-terminal-text' }, '+'));
      svg.appendChild(svgEl('text', { x: outX, y: botY + 18, 'text-anchor': 'middle', class: 'svg-terminal-text' }, '−'));

      var v2Txt = res ? res.outputs[1].text : '?';
      svg.appendChild(svgSymText(outX + 16, 158, 'start', 'V', '2', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: outX + 16, y: 174, 'text-anchor': 'start', class: 'svg-current-text' }, v2Txt));
    } else {
      // Akım Bölücü Şeması
      var csx = 92;
      var b1x = 222;
      var b2x = 342;
      var cTopY = 42;
      var cBotY = 192;
      var cMidY = (cTopY + cBotY) / 2;

      svg.appendChild(svgEl('line', { x1: csx, y1: cTopY, x2: b2x, y2: cTopY, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: csx, y1: cBotY, x2: b2x, y2: cBotY, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: csx, y1: cTopY, x2: csx, y2: cMidY - 21, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: csx, y1: cMidY + 21, x2: csx, y2: cBotY, class: 'svg-wire' }));

      // Kol 1 ve Kol 2 telleri
      svg.appendChild(svgEl('line', { x1: b1x, y1: cTopY, x2: b1x, y2: 96, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: b1x, y1: 148, x2: b1x, y2: cBotY, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: b2x, y1: cTopY, x2: b2x, y2: 96, class: 'svg-wire' }));
      svg.appendChild(svgEl('line', { x1: b2x, y1: 148, x2: b2x, y2: cBotY, class: 'svg-wire' }));

      svg.appendChild(svgEl('circle', { cx: b1x, cy: cTopY, r: 3.3, class: 'svg-junction' }));
      svg.appendChild(svgEl('circle', { cx: b1x, cy: cBotY, r: 3.3, class: 'svg-junction' }));

      // Akım kaynağı (Is)
      svg.appendChild(svgEl('circle', { cx: csx, cy: cMidY, r: 21, class: 'svg-source-circle' }));
      svg.appendChild(svgEl('line', { x1: csx, y1: cMidY + 11, x2: csx, y2: cMidY - 8, class: 'svg-wire' }));
      svg.appendChild(
        svgEl('polygon', {
          points: csx + ',' + (cMidY - 13) + ' ' + (csx - 4.5) + ',' + (cMidY - 4) + ' ' + (csx + 4.5) + ',' + (cMidY - 4),
          class: 'svg-current-arrow',
        })
      );
      svg.appendChild(svgSymText(csx - 30, cMidY - 4, 'end', 'I', 's'));
      svg.appendChild(svgEl('text', { x: csx - 30, y: cMidY + 13, 'text-anchor': 'end', class: 'svg-resistor-val' }, srcTxt));

      // Kol 1 (R1 + I1 aşağı ok)
      svg.appendChild(
        svgEl('polygon', {
          points: (b1x - 4.5) + ',68 ' + (b1x + 4.5) + ',68 ' + b1x + ',78',
          class: 'svg-current-arrow',
        })
      );
      var i1Txt = res ? res.outputs[0].text : '?';
      svg.appendChild(svgSymText(b1x + 12, 66, 'start', 'I', '1', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: b1x + 12, y: 80, 'text-anchor': 'start', class: 'svg-current-text' }, i1Txt));

      svg.appendChild(
        svgEl('rect', {
          x: b1x - 9,
          y: 96,
          width: 18,
          height: 52,
          rx: 2,
          class: r1Short ? 'svg-resistor-body is-short' : 'svg-resistor-body',
        })
      );
      if (r1Short) {
        svg.appendChild(svgEl('line', { x1: b1x, y1: 99, x2: b1x, y2: 145, class: 'svg-short-line' }));
      }
      svg.appendChild(svgSymText(b1x - 16, 118, 'end', 'R', '1'));
      svg.appendChild(svgEl('text', { x: b1x - 16, y: 134, 'text-anchor': 'end', class: 'svg-resistor-val' }, r1Txt));

      // Kol 2 (R2 + I2 aşağı ok)
      svg.appendChild(
        svgEl('polygon', {
          points: (b2x - 4.5) + ',68 ' + (b2x + 4.5) + ',68 ' + b2x + ',78',
          class: 'svg-current-arrow',
        })
      );
      var i2Txt = res ? res.outputs[1].text : '?';
      svg.appendChild(svgSymText(b2x + 12, 66, 'start', 'I', '2', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: b2x + 12, y: 80, 'text-anchor': 'start', class: 'svg-current-text' }, i2Txt));

      svg.appendChild(
        svgEl('rect', {
          x: b2x - 9,
          y: 96,
          width: 18,
          height: 52,
          rx: 2,
          class: r2Short ? 'svg-resistor-body is-short' : 'svg-resistor-body',
        })
      );
      if (r2Short) {
        svg.appendChild(svgEl('line', { x1: b2x, y1: 99, x2: b2x, y2: 145, class: 'svg-short-line' }));
      }
      svg.appendChild(svgSymText(b2x + 16, 118, 'start', 'R', '2'));
      svg.appendChild(svgEl('text', { x: b2x + 16, y: 134, 'text-anchor': 'start', class: 'svg-resistor-val' }, r2Txt));

      // Alt hatta ortak gerilim (V)
      var vTxt = res ? res.outputs[2].text : '?';
      var vLbl = svgEl('text', { x: (b1x + b2x) / 2, y: cBotY + 22, 'text-anchor': 'middle', class: 'svg-power-tag' });
      vLbl.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, 'V'));
      vLbl.appendChild(svgEl('tspan', {}, ' = ' + vTxt));
      svg.appendChild(vLbl);
    }

    dom.divSchematicContainer.appendChild(svg);
  }

  function resetDivAll() {
    state.div.values = {
      Vs: { raw: '', unit: 'V' },
      Is: { raw: '', unit: 'mA' },
      R1: { raw: '', unit: 'Ω' },
      R2: { raw: '', unit: 'Ω' },
    };
    setDivMode('voltage');
  }

  function clearDivOnlyValues() {
    var specs = getDivFieldSpecs();
    for (var i = 0; i < specs.length; i++) {
      state.div.values[specs[i].key].raw = '';
    }
    state.div.hasCalculated = false;
    state.div.lastResult = null;
    renderDivInputs();
    clearDivErrors();
    resetDivResultDisplay();
    renderDivSchematic();
  }

  /* ==========================================================================
     PANEL 3: Thévenin–Norton Eşdeğer Devre Hesaplayıcı
     ========================================================================== */

  function tnSym(base, sub) {
    return (
      '<span class="math-sym"><var class="math-var">' +
      base +
      '</var>' +
      (sub ? '<sub class="math-sub">' + sub + '</sub>' : '') +
      '</span>'
    );
  }

  function setTnMode(mode) {
    state.tn.mode = TN_MODE_FIELDS[mode] ? mode : 'th-to-no';
    state.tn.hasCalculated = false;
    state.tn.lastResult = null;

    for (var i = 0; i < dom.tnModeBtns.length; i++) {
      var m = dom.tnModeBtns[i].getAttribute('data-tn-mode');
      var active = m === state.tn.mode;
      dom.tnModeBtns[i].classList.toggle('is-active', active);
      dom.tnModeBtns[i].setAttribute('aria-checked', active ? 'true' : 'false');
    }

    dom.tnModeBadge.textContent = TN_MODE_LABELS[state.tn.mode];
    renderTnInputs();
    clearTnErrors();
    resetTnResultDisplay();
    renderTnSchematic();
  }

  function renderTnInputs() {
    var fields = TN_MODE_FIELDS[state.tn.mode];
    var html = [];

    for (var i = 0; i < fields.length; i++) {
      var key = fields[i];
      var meta = TN_FIELD_META[key];
      var unitMeta = OHM_META[meta.type];
      var entry = state.tn.values[key];

      var optionsHtml = unitMeta.units
        .map(function (u) {
          return (
            '<option value="' +
            u.label +
            '"' +
            (entry.unit === u.label ? ' selected' : '') +
            '>' +
            u.label +
            '</option>'
          );
        })
        .join('');

      html.push(
        '<div class="resistor-row">' +
          '<div class="resistor-row-main">' +
          '<label for="tn-in-' +
          key +
          '" class="resistor-label">' +
          tnSym(meta.base, meta.sub) +
          '</label>' +
          '<input type="text" inputmode="decimal" id="tn-in-' +
          key +
          '" class="resistor-input num-mono" data-tn-input="' +
          key +
          '" value="' +
          escapeHtml(entry.raw) +
          '" placeholder="' +
          meta.placeholder +
          '" autocomplete="off" aria-label="' +
          meta.name +
          '" />' +
          '<select id="tn-unit-' +
          key +
          '" class="resistor-unit num-mono" data-tn-unit="' +
          key +
          '" aria-label="' +
          meta.name +
          ' birimi">' +
          optionsHtml +
          '</select>' +
          '</div>' +
          '<div class="row-error hidden" id="tn-err-' +
          key +
          '"></div>' +
          '</div>'
      );
    }

    dom.tnInputsList.innerHTML = html.join('');
    dom.tnInRL.value = state.tn.values.RL.raw;
    dom.tnUnitRL.value = state.tn.values.RL.unit;
  }

  function parseTnEntry(key, optional) {
    var entry = state.tn.values[key];
    var trimmed = String(entry.raw || '').trim();
    if (!trimmed) {
      if (optional) return { ok: true, empty: true, baseValue: null };
      var name = TN_FIELD_META[key] ? TN_FIELD_META[key].name : 'değer';
      return { ok: false, error: 'Lütfen ' + name.toLowerCase() + ' girin.' };
    }
    if (trimmed.charAt(0) === '-') {
      return { ok: false, error: 'Negatif değer girilemez.' };
    }
    var normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(normalized)) {
      return { ok: false, error: 'Geçerli bir pozitif sayı girin.' };
    }
    var num = parseFloat(normalized);
    if (!Number.isFinite(num) || num < 0) {
      return { ok: false, error: 'Geçerli bir sayı girin.' };
    }
    var typeKey = key === 'RL' ? 'R' : TN_FIELD_META[key].type;
    return {
      ok: true,
      empty: false,
      value: num,
      unit: entry.unit,
      baseValue: num * getOhmUnitFactor(typeKey, entry.unit),
    };
  }

  function solveTheveninNorton(mode, inputs, rlOhms) {
    var vth = null;
    var rth = null;
    var inor = null;
    var labels = { Vth: null, Rth: null, IN: null, VL: null, IL: null, PL: null };
    var warnings = [];
    var formulas = [];
    var computedKeys = [];

    function fv(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'V')) + '</span>';
    }
    function fi(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'A')) + '</span>';
    }
    function fr(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'Ω')) + '</span>';
    }
    function fp(x) {
      return '<span class="num-mono">' + escapeHtml(formatMetric(x, 'W')) + '</span>';
    }

    if (mode === 'th-to-no') {
      vth = inputs.Vth;
      rth = inputs.Rth;
      computedKeys = ['IN'];

      if (rth === 0) {
        if (vth > 0) {
          labels.IN = 'Kısa Devre';
          warnings.push(
            'Thévenin direnci 0 Ω iken gerilim sıfırdan büyük olduğundan Norton akımı teorik olarak sonsuza gider; sıfıra bölme engellendi.'
          );
          formulas.push(
            '<div class="math-line">' +
              tnSym('I', 'N') +
              ' <span class="math-op">=</span> ' +
              fracHtml(tnSym('V', 'th'), tnSym('R', 'th')) +
              ' <span class="math-op">=</span> ' +
              fracHtml(fv(vth), fr(0)) +
              ' <span class="math-op">→</span> <strong>Kısa Devre</strong></div>'
          );
        } else {
          inor = 0;
          formulas.push(
            '<div class="math-line">' + tnSym('I', 'N') + ' <span class="math-op">=</span> <strong>0 A</strong></div>'
          );
        }
      } else {
        inor = vth / rth;
        formulas.push(
          '<div class="math-line">' +
            tnSym('I', 'N') +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('V', 'th'), tnSym('R', 'th')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fv(vth), fr(rth)) +
            ' <span class="math-op">=</span> <strong>' +
            fi(inor) +
            '</strong></div>'
        );
      }
      formulas.push(
        '<div class="math-line">' +
          tnSym('R', 'N') +
          ' <span class="math-op">=</span> ' +
          tnSym('R', 'th') +
          ' <span class="math-op">=</span> <strong>' +
          fr(rth) +
          '</strong></div>'
      );
    } else if (mode === 'no-to-th') {
      inor = inputs.IN;
      rth = inputs.RN;
      vth = inor * rth;
      computedKeys = ['Vth'];

      formulas.push(
        '<div class="math-line">' +
          tnSym('V', 'th') +
          ' <span class="math-op">=</span> ' +
          tnSym('I', 'N') +
          ' <span class="math-op">·</span> ' +
          tnSym('R', 'N') +
          ' <span class="math-op">=</span> ' +
          fi(inor) +
          ' <span class="math-op">·</span> ' +
          fr(rth) +
          ' <span class="math-op">=</span> <strong>' +
          fv(vth) +
          '</strong></div>'
      );
      formulas.push(
        '<div class="math-line">' +
          tnSym('R', 'th') +
          ' <span class="math-op">=</span> ' +
          tnSym('R', 'N') +
          ' <span class="math-op">=</span> <strong>' +
          fr(rth) +
          '</strong></div>'
      );
    } else {
      // Devreden Bul: Vs, R1 (seri), R2 (çıkışa paralel)
      var vs = inputs.Vs;
      var r1 = inputs.R1;
      var r2 = inputs.R2;
      var sumR = r1 + r2;
      computedKeys = ['Vth', 'Rth', 'IN'];

      if (sumR === 0) {
        vth = 0;
        rth = 0;
        if (vs > 0) {
          labels.IN = 'Kısa Devre';
          warnings.push('R₁ ve R₂ birlikte 0 Ω (kısa devre) olduğu için Norton akımı tanımsızdır.');
        } else {
          inor = 0;
        }
        formulas.push(
          '<div class="math-line">' +
            tnSym('R', '1') +
            ' <span class="math-op">+</span> ' +
            tnSym('R', '2') +
            ' <span class="math-op">=</span> <strong class="num-mono">0 Ω</strong> (Kısa devre)</div>'
        );
      } else {
        vth = (vs * r2) / sumR;
        rth = (r1 * r2) / sumR;

        formulas.push(
          '<div class="math-line">' +
            tnSym('V', 'th') +
            ' <span class="math-op">=</span> ' +
            tnSym('V', 's') +
            ' <span class="math-op">·</span> ' +
            fracHtml(tnSym('R', '2'), tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')) +
            ' <span class="math-op">=</span> ' +
            fv(vs) +
            ' <span class="math-op">·</span> ' +
            fracHtml(fr(r2), fr(r1) + ' <span class="math-op">+</span> ' + fr(r2)) +
            ' <span class="math-op">=</span> <strong>' +
            fv(vth) +
            '</strong></div>'
        );

        formulas.push(
          '<div class="math-line">' +
            tnSym('R', 'th') +
            ' <span class="math-op">=</span> ' +
            tnSym('R', 'N') +
            ' <span class="math-op">=</span> ' +
            fracHtml(
              tnSym('R', '1') + ' <span class="math-op">·</span> ' + tnSym('R', '2'),
              tnSym('R', '1') + ' <span class="math-op">+</span> ' + tnSym('R', '2')
            ) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fr(r1) + ' <span class="math-op">·</span> ' + fr(r2), fr(sumR)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(rth) +
            '</strong></div>'
        );

        if (rth === 0) {
          if (vth > 0) {
            labels.IN = 'Kısa Devre';
            warnings.push('R₁ = 0 Ω olduğu için eşdeğer direnç 0 Ω ve Norton akımı kısa devredir.');
          } else {
            inor = 0;
          }
          formulas.push(
            '<div class="math-line">' +
              tnSym('I', 'N') +
              ' <span class="math-op">=</span> ' +
              (labels.IN ? '<strong>Kısa Devre</strong>' : '<strong>0 A</strong>') +
              '</div>'
          );
        } else {
          inor = vth / rth;
          formulas.push(
            '<div class="math-line">' +
              tnSym('I', 'N') +
              ' <span class="math-op">=</span> ' +
              fracHtml(tnSym('V', 'th'), tnSym('R', 'th')) +
              ' <span class="math-op">=</span> ' +
              fracHtml(fv(vth), fr(rth)) +
              ' <span class="math-op">=</span> <strong>' +
              fi(inor) +
              '</strong></div>'
          );
        }
      }
    }

    // Opsiyonel yük direnci (RL) hesabı
    var load = null;
    if (rlOhms !== null && Number.isFinite(rlOhms)) {
      var totalLoadR = rth + rlOhms;
      var isMaxPower = rth > 0 && Math.abs(rlOhms - rth) / rth < 0.01;
      if (totalLoadR === 0) {
        if (vth > 0) {
          labels.IL = 'Kısa Devre';
          labels.PL = 'Kısa Devre';
          load = { RL: rlOhms, VL: 0, IL: null, PL: null, isMaxPower: false };
          warnings.push('R_th + R_L = 0 Ω olduğu için yük akımı kısa devre durumundadır.');
        } else {
          load = { RL: rlOhms, VL: 0, IL: 0, PL: 0, isMaxPower: false };
        }
      } else {
        var il = vth / totalLoadR;
        var vl = il * rlOhms;
        var pl = vl * il;
        load = { RL: rlOhms, VL: vl, IL: il, PL: pl, isMaxPower: isMaxPower };
        formulas.push(
          '<div class="math-line">' +
            tnSym('I', 'L') +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('V', 'th'), tnSym('R', 'th') + ' <span class="math-op">+</span> ' + tnSym('R', 'L')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fv(vth), fr(rth) + ' <span class="math-op">+</span> ' + fr(rlOhms)) +
            ' <span class="math-op">=</span> <strong>' +
            fi(il) +
            '</strong>' +
            ' &nbsp;·&nbsp; ' +
            tnSym('V', 'L') +
            ' <span class="math-op">=</span> <strong>' +
            fv(vl) +
            '</strong>' +
            ' &nbsp;·&nbsp; ' +
            tnSym('P', 'L') +
            ' <span class="math-op">=</span> <strong>' +
            fp(pl) +
            '</strong></div>'
        );
      }
    }

    return {
      mode: mode,
      Vth: vth,
      Rth: rth,
      IN: inor,
      load: load,
      labels: labels,
      computedKeys: computedKeys,
      warning: warnings.join(' '),
      formulasHtml: formulas.join(''),
    };
  }

  function clearTnErrors() {
    dom.tnFormError.classList.add('hidden');
    dom.tnFormError.textContent = '';
    var allKeys = ['Vth', 'Rth', 'IN', 'RN', 'Vs', 'R1', 'R2', 'RL'];
    for (var i = 0; i < allKeys.length; i++) {
      var inp = document.getElementById('tn-in-' + allKeys[i]);
      var err = document.getElementById('tn-err-' + allKeys[i]);
      if (inp) inp.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    }
  }

  function resetTnResultDisplay() {
    var mainKeys = ['Vth', 'Rth', 'IN'];
    for (var i = 0; i < mainKeys.length; i++) {
      var k = mainKeys[i];
      if (dom.tnOutVals[k]) dom.tnOutVals[k].textContent = '—';
      if (dom.tnOutBoxes[k]) {
        dom.tnOutBoxes[k].classList.remove('is-computed');
        dom.tnOutBoxes[k].classList.remove('is-warn');
      }
    }
    dom.tnLoadResults.classList.add('hidden');
    dom.tnMaxPowerTag.classList.add('hidden');
    dom.tnWarnBanner.classList.add('hidden');
    dom.tnWarnBanner.textContent = '';
    dom.tnFormulaContent.innerHTML =
      '<p class="formula-placeholder">Değerleri girip <strong>Hesapla</strong> düğmesine basın.</p>';
  }

  function validateAndCalculateTn(showErrors) {
    if (showErrors) {
      clearTnErrors();
    }

    var fields = TN_MODE_FIELDS[state.tn.mode];
    var parsedMap = {};
    var firstInvalid = null;
    var hasError = false;

    for (var i = 0; i < fields.length; i++) {
      var k = fields[i];
      var parsed = parseTnEntry(k, false);
      if (!parsed.ok) {
        hasError = true;
        if (showErrors) {
          var inp = document.getElementById('tn-in-' + k);
          var err = document.getElementById('tn-err-' + k);
          if (inp) {
            inp.classList.add('is-invalid');
            if (!firstInvalid) firstInvalid = inp;
          }
          if (err) {
            err.textContent = parsed.error;
            err.classList.remove('hidden');
          }
        }
      } else {
        parsedMap[k] = parsed.baseValue;
      }
    }

    var rlParsed = parseTnEntry('RL', true);
    if (!rlParsed.ok) {
      hasError = true;
      if (showErrors) {
        dom.tnInRL.classList.add('is-invalid');
        dom.tnErrRL.textContent = rlParsed.error;
        dom.tnErrRL.classList.remove('hidden');
        if (!firstInvalid) firstInvalid = dom.tnInRL;
      }
    }

    if (hasError) {
      if (showErrors) {
        dom.tnFormError.textContent = 'Hesaplama için lütfen işaretli alanları kontrol edin.';
        dom.tnFormError.classList.remove('hidden');
        if (firstInvalid) firstInvalid.focus();
      }
      return false;
    }

    state.tn.hasCalculated = true;
    var res = solveTheveninNorton(
      state.tn.mode,
      parsedMap,
      rlParsed.empty ? null : rlParsed.baseValue
    );
    state.tn.lastResult = res;
    renderTnResult(res);
    renderTnSchematic();
    return true;
  }

  function tryAutoRecalculateTn() {
    var fields = TN_MODE_FIELDS[state.tn.mode];
    for (var i = 0; i < fields.length; i++) {
      if (!parseTnEntry(fields[i], false).ok) {
        state.tn.lastResult = null;
        resetTnResultDisplay();
        return;
      }
    }
    if (!parseTnEntry('RL', true).ok) {
      state.tn.lastResult = null;
      resetTnResultDisplay();
      return;
    }
    validateAndCalculateTn(false);
  }

  function renderTnResult(res) {
    var specs = [
      { key: 'Vth', val: res.Vth, unit: 'V' },
      { key: 'Rth', val: res.Rth, unit: 'Ω' },
      { key: 'IN', val: res.IN, unit: 'A' },
    ];

    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var box = dom.tnOutBoxes[sp.key];
      var valEl = dom.tnOutVals[sp.key];
      var isComp = res.computedKeys.indexOf(sp.key) !== -1;
      var hasWarnLabel = Boolean(res.labels[sp.key]);

      box.classList.toggle('is-computed', isComp && !hasWarnLabel);
      box.classList.toggle('is-warn', hasWarnLabel);
      valEl.textContent = hasWarnLabel ? res.labels[sp.key] : formatMetric(sp.val, sp.unit);
    }

    if (res.load) {
      dom.tnLoadResults.classList.remove('hidden');
      dom.tnMaxPowerTag.classList.toggle('hidden', !res.load.isMaxPower);
      dom.tnOutVals.VL.textContent = res.labels.VL || formatMetric(res.load.VL, 'V');
      dom.tnOutVals.IL.textContent = res.labels.IL || formatMetric(res.load.IL, 'A');
      dom.tnOutVals.PL.textContent = res.labels.PL || formatMetric(res.load.PL, 'W');
    } else {
      dom.tnLoadResults.classList.add('hidden');
      dom.tnMaxPowerTag.classList.add('hidden');
    }

    if (res.warning) {
      dom.tnWarnBanner.textContent = res.warning;
      dom.tnWarnBanner.classList.remove('hidden');
    } else {
      dom.tnWarnBanner.classList.add('hidden');
      dom.tnWarnBanner.textContent = '';
    }

    dom.tnFormulaContent.innerHTML = res.formulasHtml || 'Değerler hesaplandı.';
  }

  function svgSymText(x, y, anchor, base, sub, cls) {
    var t = svgEl('text', {
      x: x,
      y: y,
      'text-anchor': anchor,
      class: cls || 'svg-resistor-name',
    });
    t.appendChild(svgEl('tspan', { 'font-style': 'italic', 'font-family': 'Georgia, serif' }, base));
    if (sub) {
      t.appendChild(svgEl('tspan', { dy: '3', 'font-size': '0.72em' }, sub));
    }
    return t;
  }

  /**
   * Yan yana Thévenin ⇄ Norton saf SVG eşdeğer devre şeması (opsiyonel RL yüküyle)
   */
  function renderTnSchematic() {
    if (!dom.tnSchematicContainer) return;
    dom.tnSchematicContainer.innerHTML = '';

    var res = state.tn.lastResult;
    var rlParsed = parseTnEntry('RL', true);
    var hasLoad = rlParsed.ok && !rlParsed.empty;
    var rlTxt = hasLoad ? formatMetric(rlParsed.baseValue, 'Ω') : '';

    var vthTxt = '?';
    var rthTxt = '?';
    var inTxt = '?';
    var isShort = false;

    if (res) {
      vthTxt = res.labels.Vth || formatMetric(res.Vth, 'V');
      rthTxt = res.labels.Rth || formatMetric(res.Rth, 'Ω');
      inTxt = res.labels.IN || formatMetric(res.IN, 'A');
      isShort = res.Rth === 0;
    } else if (state.tn.mode === 'th-to-no') {
      var pV = parseTnEntry('Vth', false);
      var pR = parseTnEntry('Rth', false);
      if (pV.ok) vthTxt = formatMetric(pV.baseValue, 'V');
      if (pR.ok) {
        rthTxt = formatMetric(pR.baseValue, 'Ω');
        isShort = pR.baseValue === 0;
      }
    } else if (state.tn.mode === 'no-to-th') {
      var pI = parseTnEntry('IN', false);
      var pRN = parseTnEntry('RN', false);
      if (pI.ok) inTxt = formatMetric(pI.baseValue, 'A');
      if (pRN.ok) {
        rthTxt = formatMetric(pRN.baseValue, 'Ω');
        isShort = pRN.baseValue === 0;
      }
    }

    dom.tnSchematicCaption.textContent = hasLoad
      ? 'Thévenin ⇄ Norton (RL = ' + rlTxt + ' bağlı)'
      : 'Thévenin ⇄ Norton eşdeğeri (A–B uçları)';

    var w = 680;
    var h = 212;
    var topY = 56;
    var botY = 172;
    var midY = (topY + botY) / 2;

    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + w + ' ' + h,
      width: w,
      height: h,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': 'Thévenin ve Norton eşdeğer devre şeması',
    });

    // ==================== SOL: THÉVENİN EŞDEĞERİ ====================
    var thSrcX = 78;
    var thResL = 114;
    var thResR = 170;
    var thTermX = 204;

    svg.appendChild(
      svgEl('text', { x: 146, y: 20, 'text-anchor': 'middle', class: 'svg-panel-title' }, 'THÉVENİN EŞDEĞERİ')
    );

    // Teller
    svg.appendChild(svgEl('line', { x1: thSrcX, y1: topY, x2: thResL, y2: topY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: thResR, y1: topY, x2: thTermX, y2: topY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: thSrcX, y1: topY, x2: thSrcX, y2: midY - 20, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: thSrcX, y1: midY + 20, x2: thSrcX, y2: botY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: thSrcX, y1: botY, x2: thTermX, y2: botY, class: 'svg-wire' }));

    // Gerilim kaynağı (Vth)
    svg.appendChild(svgEl('circle', { cx: thSrcX, cy: midY, r: 20, class: 'svg-source-circle' }));
    svg.appendChild(svgEl('text', { x: thSrcX, y: midY - 5, 'text-anchor': 'middle', class: 'svg-source-sign' }, '+'));
    svg.appendChild(svgEl('text', { x: thSrcX, y: midY + 13, 'text-anchor': 'middle', class: 'svg-source-sign' }, '−'));
    svg.appendChild(svgSymText(thSrcX - 28, midY - 4, 'end', 'V', 'th'));
    svg.appendChild(svgEl('text', { x: thSrcX - 28, y: midY + 13, 'text-anchor': 'end', class: 'svg-resistor-val' }, vthTxt));

    // Seri direnç (Rth)
    svg.appendChild(
      svgEl('rect', {
        x: thResL,
        y: topY - 8,
        width: thResR - thResL,
        height: 16,
        rx: 2,
        class: isShort ? 'svg-resistor-body is-short' : 'svg-resistor-body',
      })
    );
    if (isShort) {
      svg.appendChild(svgEl('line', { x1: thResL + 3, y1: topY, x2: thResR - 3, y2: topY, class: 'svg-short-line' }));
    }
    var thResMid = (thResL + thResR) / 2;
    svg.appendChild(svgSymText(thResMid, topY - 14, 'middle', 'R', 'th'));
    svg.appendChild(
      svgEl(
        'text',
        { x: thResMid, y: topY + 23, 'text-anchor': 'middle', class: isShort ? 'svg-resistor-val is-short' : 'svg-resistor-val' },
        rthTxt
      )
    );

    // Opsiyonel RL yükü (Thévenin tarafı)
    if (hasLoad) {
      var thLoadX = 240;
      svg.appendChild(svgEl('polyline', { points: thTermX + ',' + topY + ' ' + thLoadX + ',' + topY + ' ' + thLoadX + ',' + (midY - 26), class: 'svg-load-wire' }));
      svg.appendChild(svgEl('polyline', { points: thLoadX + ',' + (midY + 26) + ' ' + thLoadX + ',' + botY + ' ' + thTermX + ',' + botY, class: 'svg-load-wire' }));
      svg.appendChild(svgEl('rect', { x: thLoadX - 8, y: midY - 26, width: 16, height: 52, rx: 2, class: 'svg-load-body' }));
      svg.appendChild(svgSymText(thLoadX + 14, midY - 4, 'start', 'R', 'L', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: thLoadX + 14, y: midY + 12, 'text-anchor': 'start', class: 'svg-resistor-val' }, rlTxt));
    }

    // A ve B terminalleri
    svg.appendChild(svgEl('circle', { cx: thTermX, cy: topY, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('circle', { cx: thTermX, cy: botY, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: thTermX, y: topY - 11, 'text-anchor': 'middle', class: 'svg-terminal-text' }, 'A'));
    svg.appendChild(svgEl('text', { x: thTermX, y: botY + 19, 'text-anchor': 'middle', class: 'svg-terminal-text' }, 'B'));

    // ==================== ORTA: VEKTÖR DÖNÜŞÜM OKU ====================
    if (state.tn.mode === 'th-to-no') {
      svg.appendChild(svgEl('line', { x1: 318, y1: midY, x2: 350, y2: midY, class: 'svg-arrow-line' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '348,' + (midY - 5) + ' 358,' + midY + ' 348,' + (midY + 5),
          class: 'svg-current-arrow',
        })
      );
    } else if (state.tn.mode === 'no-to-th') {
      svg.appendChild(svgEl('line', { x1: 326, y1: midY, x2: 358, y2: midY, class: 'svg-arrow-line' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '328,' + (midY - 5) + ' 318,' + midY + ' 328,' + (midY + 5),
          class: 'svg-current-arrow',
        })
      );
    } else {
      svg.appendChild(svgEl('line', { x1: 325, y1: midY, x2: 351, y2: midY, class: 'svg-arrow-line' }));
      svg.appendChild(
        svgEl('polygon', {
          points: '327,' + (midY - 4.5) + ' 318,' + midY + ' 327,' + (midY + 4.5),
          class: 'svg-current-arrow',
        })
      );
      svg.appendChild(
        svgEl('polygon', {
          points: '349,' + (midY - 4.5) + ' 358,' + midY + ' 349,' + (midY + 4.5),
          class: 'svg-current-arrow',
        })
      );
    }

    // ==================== SAĞ: NORTON EŞDEĞERİ ====================
    var noSrcX = 440;
    var noResX = 506;
    var noTermX = 584;

    svg.appendChild(
      svgEl('text', { x: 520, y: 20, 'text-anchor': 'middle', class: 'svg-panel-title' }, 'NORTON EŞDEĞERİ')
    );

    // Teller
    svg.appendChild(svgEl('line', { x1: noSrcX, y1: topY, x2: noTermX, y2: topY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: noSrcX, y1: botY, x2: noTermX, y2: botY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: noSrcX, y1: topY, x2: noSrcX, y2: midY - 20, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: noSrcX, y1: midY + 20, x2: noSrcX, y2: botY, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: noResX, y1: topY, x2: noResX, y2: midY - 28, class: 'svg-wire' }));
    svg.appendChild(svgEl('line', { x1: noResX, y1: midY + 28, x2: noResX, y2: botY, class: 'svg-wire' }));

    // Akım kaynağı (IN) + yukarı ok
    svg.appendChild(svgEl('circle', { cx: noSrcX, cy: midY, r: 20, class: 'svg-source-circle' }));
    svg.appendChild(svgEl('line', { x1: noSrcX, y1: midY + 11, x2: noSrcX, y2: midY - 8, class: 'svg-wire' }));
    svg.appendChild(
      svgEl('polygon', {
        points: noSrcX + ',' + (midY - 13) + ' ' + (noSrcX - 4.5) + ',' + (midY - 4) + ' ' + (noSrcX + 4.5) + ',' + (midY - 4),
        class: 'svg-current-arrow',
      })
    );
    svg.appendChild(svgSymText(noSrcX - 28, midY - 4, 'end', 'I', 'N'));
    svg.appendChild(svgEl('text', { x: noSrcX - 28, y: midY + 13, 'text-anchor': 'end', class: 'svg-resistor-val' }, inTxt));

    // Paralel direnç (RN) + düğümler
    svg.appendChild(
      svgEl('rect', {
        x: noResX - 8,
        y: midY - 28,
        width: 16,
        height: 56,
        rx: 2,
        class: isShort ? 'svg-resistor-body is-short' : 'svg-resistor-body',
      })
    );
    if (isShort) {
      svg.appendChild(svgEl('line', { x1: noResX, y1: midY - 24, x2: noResX, y2: midY + 24, class: 'svg-short-line' }));
    }
    svg.appendChild(svgEl('circle', { cx: noResX, cy: topY, r: 3.2, class: 'svg-junction' }));
    svg.appendChild(svgEl('circle', { cx: noResX, cy: botY, r: 3.2, class: 'svg-junction' }));
    svg.appendChild(svgSymText(noResX + 15, midY - 4, 'start', 'R', 'N'));
    svg.appendChild(
      svgEl(
        'text',
        { x: noResX + 15, y: midY + 13, 'text-anchor': 'start', class: isShort ? 'svg-resistor-val is-short' : 'svg-resistor-val' },
        rthTxt
      )
    );

    // Opsiyonel RL yükü (Norton tarafı)
    if (hasLoad) {
      var noLoadX = 616;
      svg.appendChild(svgEl('polyline', { points: noTermX + ',' + topY + ' ' + noLoadX + ',' + topY + ' ' + noLoadX + ',' + (midY - 26), class: 'svg-load-wire' }));
      svg.appendChild(svgEl('polyline', { points: noLoadX + ',' + (midY + 26) + ' ' + noLoadX + ',' + botY + ' ' + noTermX + ',' + botY, class: 'svg-load-wire' }));
      svg.appendChild(svgEl('rect', { x: noLoadX - 8, y: midY - 26, width: 16, height: 52, rx: 2, class: 'svg-load-body' }));
      svg.appendChild(svgSymText(noLoadX + 13, midY - 4, 'start', 'R', 'L', 'svg-current-text'));
      svg.appendChild(svgEl('text', { x: noLoadX + 13, y: midY + 12, 'text-anchor': 'start', class: 'svg-resistor-val' }, rlTxt));
    }

    // A ve B terminalleri
    svg.appendChild(svgEl('circle', { cx: noTermX, cy: topY, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('circle', { cx: noTermX, cy: botY, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: noTermX, y: topY - 11, 'text-anchor': 'middle', class: 'svg-terminal-text' }, 'A'));
    svg.appendChild(svgEl('text', { x: noTermX, y: botY + 19, 'text-anchor': 'middle', class: 'svg-terminal-text' }, 'B'));

    dom.tnSchematicContainer.appendChild(svg);
  }

  function resetTnAll() {
    state.tn.mode = 'th-to-no';
    state.tn.values = {
      Vth: { raw: '', unit: 'V' },
      Rth: { raw: '', unit: 'Ω' },
      IN: { raw: '', unit: 'mA' },
      RN: { raw: '', unit: 'Ω' },
      Vs: { raw: '', unit: 'V' },
      R1: { raw: '', unit: 'Ω' },
      R2: { raw: '', unit: 'Ω' },
      RL: { raw: '', unit: 'Ω' },
    };
    setTnMode('th-to-no');
  }

  function clearTnOnlyValues() {
    var fields = TN_MODE_FIELDS[state.tn.mode];
    for (var i = 0; i < fields.length; i++) {
      state.tn.values[fields[i]].raw = '';
    }
    state.tn.values.RL.raw = '';
    state.tn.hasCalculated = false;
    state.tn.lastResult = null;
    renderTnInputs();
    clearTnErrors();
    resetTnResultDisplay();
    renderTnSchematic();
  }

  /* ==========================================================================
     PANEL 4: Yıldız–Üçgen (Y–Δ / Δ–Y) Dönüştürücü
     ========================================================================== */

  function getYdItems() {
    return state.yd.mode === 'delta-to-star' ? state.yd.delta : state.yd.star;
  }

  function formatOhmSquared(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    if (Math.abs(val) < 1e-12) return '0 Ω²';
    var abs = Math.abs(val);
    if (abs >= 1e12) return (val / 1e12).toFixed(2) + ' MΩ²';
    if (abs >= 1e6) return (val / 1e6).toFixed(2) + ' kΩ²';
    if (abs >= 100) {
      return Math.abs(val - Math.round(val)) < 1e-6
        ? String(Math.round(val)) + ' Ω²'
        : val.toFixed(1) + ' Ω²';
    }
    return val.toFixed(2) + ' Ω²';
  }

  function setYdMode(mode) {
    state.yd.mode = mode === 'star-to-delta' ? 'star-to-delta' : 'delta-to-star';
    state.yd.hasCalculated = false;
    state.yd.lastResult = null;
    var isD2Y = state.yd.mode === 'delta-to-star';

    for (var i = 0; i < dom.ydModeBtns.length; i++) {
      var m = dom.ydModeBtns[i].getAttribute('data-yd-mode');
      var active = m === state.yd.mode;
      dom.ydModeBtns[i].classList.toggle('is-active', active);
      dom.ydModeBtns[i].setAttribute('aria-checked', active ? 'true' : 'false');
    }

    dom.ydStepTitle.textContent = isD2Y
      ? 'Üçgen (Δ) direnç değerlerini girin'
      : 'Yıldız (Y) direnç değerlerini girin';
    dom.ydModeBadge.textContent = isD2Y ? 'Δ → Y' : 'Y → Δ';
    dom.ydSchematicCaption.textContent = isD2Y
      ? 'Üçgen (Δ) → Yıldız (Y) eşdeğeri'
      : 'Yıldız (Y) → Üçgen (Δ) eşdeğeri';

    var outLabels = isD2Y
      ? [
          tnSym('R', '1') + ' · A ucu',
          tnSym('R', '2') + ' · B ucu',
          tnSym('R', '3') + ' · C ucu',
        ]
      : [
          tnSym('R', 'a') + ' · B–C arası',
          tnSym('R', 'b') + ' · A–C arası',
          tnSym('R', 'c') + ' · A–B arası',
        ];
    for (var j = 0; j < 3; j++) {
      dom.ydOutLabels[j].innerHTML = outLabels[j];
    }

    renderYdInputs();
    clearYdErrors();
    resetYdResultDisplay();
    renderYdSchematic();
  }

  function renderYdInputs() {
    var isD2Y = state.yd.mode === 'delta-to-star';
    var items = getYdItems();
    var meta = isD2Y
      ? [
          { sub: 'a', hint: 'B–C arası (A ucunun karşısı)', placeholder: 'ör. 300' },
          { sub: 'b', hint: 'A–C arası (B ucunun karşısı)', placeholder: 'ör. 300' },
          { sub: 'c', hint: 'A–B arası (C ucunun karşısı)', placeholder: 'ör. 300' },
        ]
      : [
          { sub: '1', hint: 'A ucuna bağlı kol', placeholder: 'ör. 100' },
          { sub: '2', hint: 'B ucuna bağlı kol', placeholder: 'ör. 100' },
          { sub: '3', hint: 'C ucuna bağlı kol', placeholder: 'ör. 100' },
        ];

    var html = [];
    for (var i = 0; i < 3; i++) {
      var item = items[i];
      html.push(
        '<div class="resistor-row">' +
          '<div class="resistor-row-main">' +
          '<label for="yd-in-' +
          i +
          '" class="resistor-label">' +
          tnSym('R', meta[i].sub) +
          '</label>' +
          '<input type="text" inputmode="decimal" id="yd-in-' +
          i +
          '" class="resistor-input num-mono" data-yd-input="' +
          i +
          '" value="' +
          escapeHtml(item.raw) +
          '" placeholder="' +
          meta[i].placeholder +
          '" autocomplete="off" aria-label="R' +
          meta[i].sub +
          ' direnç değeri" />' +
          '<select id="yd-unit-' +
          i +
          '" class="resistor-unit num-mono" data-yd-unit="' +
          i +
          '" aria-label="R' +
          meta[i].sub +
          ' direnç birimi">' +
          '<option value="Ω"' +
          (item.unit === 'Ω' ? ' selected' : '') +
          '>Ω</option>' +
          '<option value="kΩ"' +
          (item.unit === 'kΩ' ? ' selected' : '') +
          '>kΩ</option>' +
          '<option value="MΩ"' +
          (item.unit === 'MΩ' ? ' selected' : '') +
          '>MΩ</option>' +
          '</select>' +
          '</div>' +
          '<div class="yd-row-hint">' +
          meta[i].hint +
          '</div>' +
          '<div class="row-error hidden" id="yd-err-' +
          i +
          '"></div>' +
          '</div>'
      );
    }
    dom.ydInputsList.innerHTML = html.join('');
  }

  function clearYdErrors() {
    dom.ydFormError.classList.add('hidden');
    dom.ydFormError.textContent = '';
    for (var i = 0; i < 3; i++) {
      var inp = document.getElementById('yd-in-' + i);
      var err = document.getElementById('yd-err-' + i);
      if (inp) inp.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    }
  }

  function resetYdResultDisplay() {
    for (var i = 0; i < 3; i++) {
      dom.ydOutVals[i].textContent = '—';
      dom.ydBoxes[i].classList.remove('is-computed');
      dom.ydBoxes[i].classList.remove('is-warn');
    }
    dom.ydWarnBanner.classList.add('hidden');
    dom.ydWarnBanner.textContent = '';
    dom.ydFormulaContent.innerHTML =
      '<p class="formula-placeholder">3 direnç değerini girip <strong>Dönüştür ve Hesapla</strong> düğmesine basın.</p>';
  }

  function solveStarDelta(mode, ohmsArr) {
    var a = ohmsArr[0];
    var b = ohmsArr[1];
    var c = ohmsArr[2];
    var fr = function (x) {
      return '<span class="num-mono">' + escapeHtml(formatOhms(x)) + '</span>';
    };

    if (mode === 'delta-to-star') {
      var sum = a + b + c;
      var isZeroSum = sum === 0;
      var r1 = isZeroSum ? 0 : (b * c) / sum;
      var r2 = isZeroSum ? 0 : (a * c) / sum;
      var r3 = isZeroSum ? 0 : (a * b) / sum;

      var formulasD2Y = [
        '<div class="math-line">' +
          tnSym('R', 'top') +
          ' <span class="math-op">=</span> ' +
          tnSym('R', 'a') +
          ' <span class="math-op">+</span> ' +
          tnSym('R', 'b') +
          ' <span class="math-op">+</span> ' +
          tnSym('R', 'c') +
          ' <span class="math-op">=</span> ' +
          fr(a) +
          ' <span class="math-op">+</span> ' +
          fr(b) +
          ' <span class="math-op">+</span> ' +
          fr(c) +
          ' <span class="math-op">=</span> <strong>' +
          fr(sum) +
          '</strong></div>',
      ];

      if (isZeroSum) {
        formulasD2Y.push(
          '<div class="math-line">' +
            tnSym('R', '1') +
            ' <span class="math-op">=</span> ' +
            tnSym('R', '2') +
            ' <span class="math-op">=</span> ' +
            tnSym('R', '3') +
            ' <span class="math-op">=</span> <strong class="num-mono">0 Ω</strong></div>'
        );
      } else {
        formulasD2Y.push(
          '<div class="math-line">' +
            tnSym('R', '1') +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('R', 'b') + ' <span class="math-op">·</span> ' + tnSym('R', 'c'), tnSym('R', 'top')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fr(b) + ' <span class="math-op">·</span> ' + fr(c), fr(sum)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(r1) +
            '</strong></div>'
        );
        formulasD2Y.push(
          '<div class="math-line">' +
            tnSym('R', '2') +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('R', 'a') + ' <span class="math-op">·</span> ' + tnSym('R', 'c'), tnSym('R', 'top')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fr(a) + ' <span class="math-op">·</span> ' + fr(c), fr(sum)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(r2) +
            '</strong></div>'
        );
        formulasD2Y.push(
          '<div class="math-line">' +
            tnSym('R', '3') +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('R', 'a') + ' <span class="math-op">·</span> ' + tnSym('R', 'b'), tnSym('R', 'top')) +
            ' <span class="math-op">=</span> ' +
            fracHtml(fr(a) + ' <span class="math-op">·</span> ' + fr(b), fr(sum)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(r3) +
            '</strong></div>'
        );
      }

      return {
        mode: mode,
        inputs: [a, b, c],
        outputs: [
          { ohms: r1, isZeroDiv: false, text: formatOhms(r1) },
          { ohms: r2, isZeroDiv: false, text: formatOhms(r2) },
          { ohms: r3, isZeroDiv: false, text: formatOhms(r3) },
        ],
        warning: isZeroSum
          ? 'Üçgen kollarının toplamı 0 Ω (kısa devre): tüm eşdeğer yıldız kolları 0 Ω olarak hesaplandı.'
          : '',
        formulasHtml: formulasD2Y.join(''),
      };
    }

    // Yıldız -> Üçgen (Y -> Δ)
    var s = a * b + b * c + c * a;
    var sTxt = '<span class="num-mono">' + escapeHtml(formatOhmSquared(s)) + '</span>';
    var outs = [];
    var zeroNames = [];
    var subs = ['a', 'b', 'c'];
    var inSubs = ['1', '2', '3'];
    var formulasY2D = [
      '<div class="math-line">' +
        tnSym('S', '') +
        ' <span class="math-op">=</span> ' +
        tnSym('R', '1') +
        '·' +
        tnSym('R', '2') +
        ' <span class="math-op">+</span> ' +
        tnSym('R', '2') +
        '·' +
        tnSym('R', '3') +
        ' <span class="math-op">+</span> ' +
        tnSym('R', '3') +
        '·' +
        tnSym('R', '1') +
        ' <span class="math-op">=</span> <strong>' +
        sTxt +
        '</strong></div>',
    ];

    for (var i = 0; i < 3; i++) {
      var denom = ohmsArr[i];
      if (denom === 0) {
        zeroNames.push('R' + inSubs[i]);
        outs.push({ ohms: null, isZeroDiv: true, text: 'Kısa Devre (÷0)' });
        formulasY2D.push(
          '<div class="math-line">' +
            tnSym('R', subs[i]) +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('S', ''), tnSym('R', inSubs[i])) +
            ' <span class="math-op">=</span> ' +
            fracHtml(sTxt, fr(0)) +
            ' <span class="math-op">→</span> <strong>Kısa Devre (÷0)</strong></div>'
        );
      } else {
        var val = s / denom;
        outs.push({ ohms: val, isZeroDiv: false, text: formatOhms(val) });
        formulasY2D.push(
          '<div class="math-line">' +
            tnSym('R', subs[i]) +
            ' <span class="math-op">=</span> ' +
            fracHtml(tnSym('S', ''), tnSym('R', inSubs[i])) +
            ' <span class="math-op">=</span> ' +
            fracHtml(sTxt, fr(denom)) +
            ' <span class="math-op">=</span> <strong>' +
            fr(val) +
            '</strong></div>'
        );
      }
    }

    return {
      mode: mode,
      inputs: [a, b, c],
      outputs: outs,
      warning:
        zeroNames.length > 0
          ? 'Kısa Devre Uyarısı: Yıldız kollarından ' +
            zeroNames.join(', ') +
            ' = 0 Ω olduğu için sıfıra bölme engellendi.'
          : '',
      formulasHtml: formulasY2D.join(''),
    };
  }

  function validateAndCalculateYd(showErrors) {
    if (showErrors) clearYdErrors();
    var items = getYdItems();
    var ohmsList = [];
    var firstInvalid = null;
    var hasError = false;

    for (var i = 0; i < 3; i++) {
      var parsed = parseResistorEntry(items[i].raw, items[i].unit);
      if (!parsed.ok) {
        hasError = true;
        if (showErrors) {
          var inp = document.getElementById('yd-in-' + i);
          var err = document.getElementById('yd-err-' + i);
          if (inp) {
            inp.classList.add('is-invalid');
            if (!firstInvalid) firstInvalid = inp;
          }
          if (err) {
            err.textContent = parsed.error;
            err.classList.remove('hidden');
          }
        }
      } else {
        ohmsList.push(parsed.ohms);
      }
    }

    if (hasError) {
      if (showErrors) {
        dom.ydFormError.textContent = 'Dönüşüm için lütfen 3 direnç değerini de geçerli sayılarla girin.';
        dom.ydFormError.classList.remove('hidden');
        if (firstInvalid) firstInvalid.focus();
      }
      return false;
    }

    state.yd.hasCalculated = true;
    var res = solveStarDelta(state.yd.mode, ohmsList);
    state.yd.lastResult = res;

    for (var j = 0; j < 3; j++) {
      var out = res.outputs[j];
      dom.ydOutVals[j].textContent = out.text;
      dom.ydBoxes[j].classList.toggle('is-computed', !out.isZeroDiv);
      dom.ydBoxes[j].classList.toggle('is-warn', Boolean(out.isZeroDiv));
    }

    if (res.warning) {
      dom.ydWarnBanner.textContent = res.warning;
      dom.ydWarnBanner.classList.remove('hidden');
    } else {
      dom.ydWarnBanner.classList.add('hidden');
      dom.ydWarnBanner.textContent = '';
    }

    dom.ydFormulaContent.innerHTML = res.formulasHtml;
    renderYdSchematic();
    return true;
  }

  function tryAutoRecalculateYd() {
    var items = getYdItems();
    for (var i = 0; i < 3; i++) {
      if (!parseResistorEntry(items[i].raw, items[i].unit).ok) {
        state.yd.lastResult = null;
        resetYdResultDisplay();
        return;
      }
    }
    validateAndCalculateYd(false);
  }

  function drawYdOrientedResistor(parent, x1, y1, x2, y2, isShort, isWarn) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    var bodyLen = Math.min(54, Math.max(34, len - 28));
    var halfLen = len / 2;
    var bs = -bodyLen / 2;
    var be = bodyLen / 2;
    var mx = (x1 + x2) / 2;
    var my = (y1 + y2) / 2;

    var g = svgEl('g', {
      transform: 'translate(' + mx.toFixed(2) + ',' + my.toFixed(2) + ') rotate(' + angle.toFixed(2) + ')',
    });
    g.appendChild(svgEl('line', { x1: -halfLen, y1: 0, x2: bs, y2: 0, class: 'svg-wire' }));
    g.appendChild(svgEl('line', { x1: be, y1: 0, x2: halfLen, y2: 0, class: 'svg-wire' }));
    g.appendChild(
      svgEl('rect', {
        x: bs,
        y: -7.5,
        width: bodyLen,
        height: 15,
        rx: 2,
        class: isShort || isWarn ? 'svg-resistor-body is-short' : 'svg-resistor-body',
      })
    );
    if (isShort) {
      g.appendChild(svgEl('line', { x1: bs + 3, y1: 0, x2: be - 3, y2: 0, class: 'svg-short-line' }));
    }
    parent.appendChild(g);
  }

  function drawYdDeltaSide(svg, cx, cy, title, vals, isOutput) {
    svg.appendChild(svgEl('text', { x: cx, y: 20, 'text-anchor': 'middle', class: 'svg-panel-title' }, title));

    var ax = cx;
    var ay = cy - 72;
    var bx = cx - 88;
    var by = cy + 62;
    var cxPt = cx + 88;
    var cyPt = cy + 62;

    // Rc (A-B), Rb (A-C), Ra (B-C)
    drawYdOrientedResistor(svg, bx, by, ax, ay, vals[2].isShort, vals[2].isZeroDiv);
    drawYdOrientedResistor(svg, ax, ay, cxPt, cyPt, vals[1].isShort, vals[1].isZeroDiv);
    drawYdOrientedResistor(svg, bx, by, cxPt, cyPt, vals[0].isShort, vals[0].isZeroDiv);

    svg.appendChild(svgEl('circle', { cx: ax, cy: ay, r: 3.2, class: 'svg-junction' }));
    svg.appendChild(svgEl('circle', { cx: bx, cy: by, r: 3.2, class: 'svg-junction' }));
    svg.appendChild(svgEl('circle', { cx: cxPt, cy: cyPt, r: 3.2, class: 'svg-junction' }));

    // A, B, C uçları
    svg.appendChild(svgEl('line', { x1: ax, y1: ay, x2: ax, y2: ay - 22, class: 'svg-wire' }));
    svg.appendChild(svgEl('circle', { cx: ax, cy: ay - 22, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: ax + 11, y: ay - 18, 'text-anchor': 'start', class: 'svg-terminal-text' }, 'A'));

    svg.appendChild(svgEl('line', { x1: bx, y1: by, x2: bx - 20, y2: by + 12, class: 'svg-wire' }));
    svg.appendChild(svgEl('circle', { cx: bx - 20, cy: by + 12, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: bx - 31, y: by + 17, 'text-anchor': 'end', class: 'svg-terminal-text' }, 'B'));

    svg.appendChild(svgEl('line', { x1: cxPt, y1: cyPt, x2: cxPt + 20, y2: cyPt + 12, class: 'svg-wire' }));
    svg.appendChild(svgEl('circle', { cx: cxPt + 20, cy: cyPt + 12, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: cxPt + 31, y: cyPt + 17, 'text-anchor': 'start', class: 'svg-terminal-text' }, 'C'));

    var valCls = isOutput ? 'svg-current-text' : 'svg-resistor-val';
    svg.appendChild(svgSymText(cx - 62, cy - 10, 'end', 'R', 'c'));
    svg.appendChild(svgEl('text', { x: cx - 62, y: cy + 6, 'text-anchor': 'end', class: vals[2].isZeroDiv ? 'svg-resistor-val is-short' : valCls }, vals[2].text));

    svg.appendChild(svgSymText(cx + 62, cy - 10, 'start', 'R', 'b'));
    svg.appendChild(svgEl('text', { x: cx + 62, y: cy + 6, 'text-anchor': 'start', class: vals[1].isZeroDiv ? 'svg-resistor-val is-short' : valCls }, vals[1].text));

    svg.appendChild(svgSymText(cx, by + 24, 'middle', 'R', 'a'));
    svg.appendChild(svgEl('text', { x: cx, y: by + 40, 'text-anchor': 'middle', class: vals[0].isZeroDiv ? 'svg-resistor-val is-short' : valCls }, vals[0].text));
  }

  function drawYdStarSide(svg, cx, cy, title, vals, isOutput) {
    svg.appendChild(svgEl('text', { x: cx, y: 20, 'text-anchor': 'middle', class: 'svg-panel-title' }, title));

    var nx = cx;
    var ny = cy + 12;
    var ax = cx;
    var ay = cy - 94;
    var bx = cx - 106;
    var by = cy + 74;
    var cxPt = cx + 106;
    var cyPt = cy + 74;

    drawYdOrientedResistor(svg, nx, ny, ax, ay, vals[0].isShort, vals[0].isZeroDiv);
    drawYdOrientedResistor(svg, bx, by, nx, ny, vals[1].isShort, vals[1].isZeroDiv);
    drawYdOrientedResistor(svg, nx, ny, cxPt, cyPt, vals[2].isShort, vals[2].isZeroDiv);

    svg.appendChild(svgEl('circle', { cx: nx, cy: ny, r: 3.4, class: 'svg-junction' }));
    svg.appendChild(svgEl('circle', { cx: ax, cy: ay, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: ax + 11, y: ay + 4, 'text-anchor': 'start', class: 'svg-terminal-text' }, 'A'));
    svg.appendChild(svgEl('circle', { cx: bx, cy: by, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: bx - 11, y: by + 5, 'text-anchor': 'end', class: 'svg-terminal-text' }, 'B'));
    svg.appendChild(svgEl('circle', { cx: cxPt, cy: cyPt, r: 4.2, class: 'svg-terminal' }));
    svg.appendChild(svgEl('text', { x: cxPt + 11, y: cyPt + 5, 'text-anchor': 'start', class: 'svg-terminal-text' }, 'C'));

    var valCls = isOutput ? 'svg-current-text' : 'svg-resistor-val';
    svg.appendChild(svgSymText(nx + 16, cy - 42, 'start', 'R', '1'));
    svg.appendChild(svgEl('text', { x: nx + 16, y: cy - 26, 'text-anchor': 'start', class: valCls }, vals[0].text));

    svg.appendChild(svgSymText(cx - 48, cy + 84, 'middle', 'R', '2'));
    svg.appendChild(svgEl('text', { x: cx - 48, y: cy + 100, 'text-anchor': 'middle', class: valCls }, vals[1].text));

    svg.appendChild(svgSymText(cx + 48, cy + 84, 'middle', 'R', '3'));
    svg.appendChild(svgEl('text', { x: cx + 48, y: cy + 100, 'text-anchor': 'middle', class: valCls }, vals[2].text));
  }

  function renderYdSchematic() {
    if (!dom.ydSchematicContainer) return;
    dom.ydSchematicContainer.innerHTML = '';

    var isD2Y = state.yd.mode === 'delta-to-star';
    var items = getYdItems();
    var res = state.yd.lastResult;

    var inDisp = items.map(function (it) {
      var p = parseResistorEntry(it.raw, it.unit);
      if (!p.ok) return { text: '?', isShort: false, isZeroDiv: false };
      return { text: formatOhms(p.ohms), isShort: p.ohms === 0, isZeroDiv: false };
    });

    var outDisp = res
      ? res.outputs.map(function (o) {
          return { text: o.text, isShort: o.ohms === 0, isZeroDiv: Boolean(o.isZeroDiv) };
        })
      : [
          { text: '?', isShort: false, isZeroDiv: false },
          { text: '?', isShort: false, isZeroDiv: false },
          { text: '?', isShort: false, isZeroDiv: false },
        ];

    var w = 680;
    var h = 266;
    var cy = 148;
    var svg = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + w + ' ' + h,
      width: w,
      height: h,
      class: 'schematic-svg',
      role: 'img',
      'aria-label': 'Yıldız-Üçgen eşdeğer devre şeması',
    });

    if (isD2Y) {
      drawYdDeltaSide(svg, 168, cy, 'GİRİŞ · ÜÇGEN (Δ)', inDisp, false);
      drawYdStarSide(svg, 512, cy, 'EŞDEĞER · YILDIZ (Y)', outDisp, true);
    } else {
      drawYdStarSide(svg, 168, cy, 'GİRİŞ · YILDIZ (Y)', inDisp, false);
      drawYdDeltaSide(svg, 512, cy, 'EŞDEĞER · ÜÇGEN (Δ)', outDisp, true);
    }

    svg.appendChild(
      svgEl('text', { x: 340, y: cy - 12, 'text-anchor': 'middle', class: 'svg-current-text' }, isD2Y ? 'Δ → Y' : 'Y → Δ')
    );
    svg.appendChild(svgEl('line', { x1: 316, y1: cy + 2, x2: 356, y2: cy + 2, class: 'svg-arrow-line' }));
    svg.appendChild(
      svgEl('polygon', {
        points: '354,' + (cy - 3) + ' 365,' + (cy + 2) + ' 354,' + (cy + 7),
        class: 'svg-current-arrow',
      })
    );

    dom.ydSchematicContainer.appendChild(svg);
  }

  function fillYdExample() {
    var val = state.yd.mode === 'delta-to-star' ? '300' : '100';
    var items = getYdItems();
    for (var i = 0; i < 3; i++) {
      items[i].raw = val;
      items[i].unit = 'Ω';
    }
    renderYdInputs();
    validateAndCalculateYd(true);
  }

  function resetYdAll() {
    state.yd.delta = [
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
    ];
    state.yd.star = [
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
      { raw: '', unit: 'Ω' },
    ];
    setYdMode('delta-to-star');
  }

  function clearYdOnlyValues() {
    var items = getYdItems();
    for (var i = 0; i < 3; i++) {
      items[i].raw = '';
      items[i].unit = 'Ω';
    }
    state.yd.hasCalculated = false;
    state.yd.lastResult = null;
    renderYdInputs();
    clearYdErrors();
    resetYdResultDisplay();
    renderYdSchematic();
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    var isDark = state.theme === 'dark';
    if (dom.iconMoon) dom.iconMoon.classList.toggle('hidden', isDark);
    if (dom.iconSun) dom.iconSun.classList.toggle('hidden', !isDark);
    if (dom.btnThemeToggle) {
      var label = isDark ? 'Açık Temaya Geç' : 'Koyu Temaya Geç';
      dom.btnThemeToggle.title = label;
      dom.btnThemeToggle.setAttribute('aria-label', label);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    } catch (e) {
      // file:// ortamında sessizce geç
    }
  }

  function loadInitialTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        applyTheme(saved);
        return;
      }
    } catch (e) {
      // sessizce geç
    }
    applyTheme('light');
  }

  function bindEvents() {
    if (dom.btnThemeToggle) {
      dom.btnThemeToggle.addEventListener('click', function () {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }

    dom.btnReset.addEventListener('click', function () {
      if (state.activePanel === 'ohm') {
        resetOhmAll();
      } else if (state.activePanel === 'div') {
        resetDivAll();
      } else if (state.activePanel === 'tn') {
        resetTnAll();
      } else if (state.activePanel === 'yd') {
        resetYdAll();
      } else {
        resetAll();
      }
    });
    dom.btnClearValues.addEventListener('click', clearOnlyValues);

    // Panel sekmeleri
    dom.tabBtnSp.addEventListener('click', function () {
      setActivePanel('sp');
    });
    dom.tabBtnOhm.addEventListener('click', function () {
      setActivePanel('ohm');
    });
    dom.tabBtnDiv.addEventListener('click', function () {
      setActivePanel('div');
    });
    dom.tabBtnTn.addEventListener('click', function () {
      setActivePanel('tn');
    });
    dom.tabBtnYd.addEventListener('click', function () {
      setActivePanel('yd');
    });

    dom.btnCountDec.addEventListener('click', function () {
      if (state.count > MIN_COUNT) {
        setResistorCount(state.count - 1);
      }
    });

    dom.btnCountInc.addEventListener('click', function () {
      if (state.count < MAX_COUNT) {
        setResistorCount(state.count + 1);
      }
    });

    dom.inputCount.addEventListener('input', function () {
      if (dom.inputCount.value.trim() === '') return;
      setResistorCount(dom.inputCount.value);
    });

    dom.inputCount.addEventListener('blur', function () {
      var val = parseInt(dom.inputCount.value, 10);
      if (!Number.isFinite(val) || val < MIN_COUNT || val > MAX_COUNT) {
        dom.inputCount.value = String(state.count);
        dom.countError.classList.add('hidden');
      }
    });

    for (var i = 0; i < dom.quickCountBtns.length; i++) {
      dom.quickCountBtns[i].addEventListener('click', function () {
        setResistorCount(this.getAttribute('data-quick-count'));
      });
    }

    dom.btnModeSeries.addEventListener('click', function () {
      setMode('series');
    });
    dom.btnModeParallel.addEventListener('click', function () {
      setMode('parallel');
    });

    dom.resistorList.addEventListener('input', function (ev) {
      var idxAttr = ev.target.getAttribute('data-res-index');
      if (idxAttr === null) return;
      var idx = parseInt(idxAttr, 10);
      if (!state.resistors[idx]) return;

      state.resistors[idx].raw = ev.target.value;

      // Geçerli girilince hata stilini hemen temizle
      var parsed = parseResistorEntry(ev.target.value, state.resistors[idx].unit);
      var errEl = document.getElementById('res-err-' + idx);
      if (parsed.ok) {
        ev.target.classList.remove('is-invalid');
        if (errEl) {
          errEl.textContent = '';
          errEl.classList.add('hidden');
        }
      } else if (ev.target.value.trim().charAt(0) === '-') {
        ev.target.classList.add('is-invalid');
        if (errEl) {
          errEl.textContent = 'Negatif direnç değeri girilemez.';
          errEl.classList.remove('hidden');
        }
      }

      renderSchematic();
      if (state.hasCalculated) {
        tryAutoRecalculate();
      }
    });

    dom.resistorList.addEventListener('change', function (ev) {
      var idxAttr = ev.target.getAttribute('data-unit-index');
      if (idxAttr === null) return;
      var idx = parseInt(idxAttr, 10);
      if (!state.resistors[idx]) return;

      state.resistors[idx].unit = ev.target.value;
      renderSchematic();
      if (state.hasCalculated) {
        tryAutoRecalculate();
      }
    });

    dom.form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      validateAndCalculate(true);
    });

    // Panel 2: Ohm Yasası olayları
    for (var j = 0; j < dom.ohmVarBtns.length; j++) {
      dom.ohmVarBtns[j].addEventListener('click', function () {
        selectOhmVariable(this.getAttribute('data-ohm-var'));
      });
    }

    dom.ohmInputsList.addEventListener('input', function (ev) {
      var k = ev.target.getAttribute('data-ohm-input');
      if (!k || !state.ohm.values[k]) return;
      state.ohm.values[k].raw = ev.target.value;

      var parsed = parseOhmEntry(k);
      var errEl = document.getElementById('ohm-err-' + k);
      if (parsed.ok) {
        ev.target.classList.remove('is-invalid');
        if (errEl) {
          errEl.textContent = '';
          errEl.classList.add('hidden');
        }
      } else if (ev.target.value.trim().charAt(0) === '-') {
        ev.target.classList.add('is-invalid');
        if (errEl) {
          errEl.textContent = 'Negatif değer girilemez.';
          errEl.classList.remove('hidden');
        }
      }

      if (state.ohm.hasCalculated) {
        tryAutoRecalculateOhm();
      } else {
        renderOhmSchematic();
      }
    });

    dom.ohmInputsList.addEventListener('change', function (ev) {
      var k = ev.target.getAttribute('data-ohm-unit');
      if (!k || !state.ohm.values[k]) return;
      state.ohm.values[k].unit = ev.target.value;
      if (state.ohm.hasCalculated) {
        tryAutoRecalculateOhm();
      } else {
        renderOhmSchematic();
      }
    });

    dom.ohmForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      validateAndCalculateOhm(true);
    });

    dom.btnOhmClear.addEventListener('click', clearOhmOnlyValues);
    dom.btnOhmImportReq.addEventListener('click', importEquivalentResistanceToOhm);

    // Panel: Gerilim–Akım Bölücü olayları
    for (var d = 0; d < dom.divModeBtns.length; d++) {
      dom.divModeBtns[d].addEventListener('click', function () {
        setDivMode(this.getAttribute('data-div-mode'));
      });
    }

    dom.divInputsList.addEventListener('input', function (ev) {
      var k = ev.target.getAttribute('data-div-input');
      if (!k || !state.div.values[k]) return;
      state.div.values[k].raw = ev.target.value;

      var specs = getDivFieldSpecs();
      var spec = null;
      for (var s = 0; s < specs.length; s++) {
        if (specs[s].key === k) {
          spec = specs[s];
          break;
        }
      }
      if (spec) {
        var parsed = parseDivEntry(spec);
        var errEl = document.getElementById('div-err-' + k);
        if (parsed.ok) {
          ev.target.classList.remove('is-invalid');
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
        } else if (ev.target.value.trim().charAt(0) === '-') {
          ev.target.classList.add('is-invalid');
          if (errEl) {
            errEl.textContent = 'Negatif değer girilemez.';
            errEl.classList.remove('hidden');
          }
        }
      }

      if (state.div.hasCalculated) {
        tryAutoRecalculateDiv();
      } else {
        renderDivSchematic();
      }
    });

    dom.divInputsList.addEventListener('change', function (ev) {
      var k = ev.target.getAttribute('data-div-unit');
      if (!k || !state.div.values[k]) return;
      state.div.values[k].unit = ev.target.value;
      if (state.div.hasCalculated) {
        tryAutoRecalculateDiv();
      } else {
        renderDivSchematic();
      }
    });

    dom.divForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      validateAndCalculateDiv(true);
    });

    dom.btnDivClear.addEventListener('click', clearDivOnlyValues);

    // Panel 3: Thévenin–Norton olayları
    for (var t = 0; t < dom.tnModeBtns.length; t++) {
      dom.tnModeBtns[t].addEventListener('click', function () {
        setTnMode(this.getAttribute('data-tn-mode'));
      });
    }

    dom.tnInputsList.addEventListener('input', function (ev) {
      var k = ev.target.getAttribute('data-tn-input');
      if (!k || !state.tn.values[k]) return;
      state.tn.values[k].raw = ev.target.value;

      var parsed = parseTnEntry(k, false);
      var errEl = document.getElementById('tn-err-' + k);
      if (parsed.ok) {
        ev.target.classList.remove('is-invalid');
        if (errEl) {
          errEl.textContent = '';
          errEl.classList.add('hidden');
        }
      } else if (ev.target.value.trim().charAt(0) === '-') {
        ev.target.classList.add('is-invalid');
        if (errEl) {
          errEl.textContent = 'Negatif değer girilemez.';
          errEl.classList.remove('hidden');
        }
      }

      if (state.tn.hasCalculated) {
        tryAutoRecalculateTn();
      } else {
        renderTnSchematic();
      }
    });

    dom.tnInputsList.addEventListener('change', function (ev) {
      var k = ev.target.getAttribute('data-tn-unit');
      if (!k || !state.tn.values[k]) return;
      state.tn.values[k].unit = ev.target.value;
      if (state.tn.hasCalculated) {
        tryAutoRecalculateTn();
      } else {
        renderTnSchematic();
      }
    });

    dom.tnInRL.addEventListener('input', function () {
      state.tn.values.RL.raw = dom.tnInRL.value;
      var parsed = parseTnEntry('RL', true);
      if (parsed.ok) {
        dom.tnInRL.classList.remove('is-invalid');
        dom.tnErrRL.textContent = '';
        dom.tnErrRL.classList.add('hidden');
      } else if (dom.tnInRL.value.trim().charAt(0) === '-') {
        dom.tnInRL.classList.add('is-invalid');
        dom.tnErrRL.textContent = 'Negatif değer girilemez.';
        dom.tnErrRL.classList.remove('hidden');
      }
      if (state.tn.hasCalculated) {
        tryAutoRecalculateTn();
      } else {
        renderTnSchematic();
      }
    });

    dom.tnUnitRL.addEventListener('change', function () {
      state.tn.values.RL.unit = dom.tnUnitRL.value;
      if (state.tn.hasCalculated) {
        tryAutoRecalculateTn();
      } else {
        renderTnSchematic();
      }
    });

    dom.tnForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      validateAndCalculateTn(true);
    });

    dom.btnTnClear.addEventListener('click', clearTnOnlyValues);

    // Panel 4: Yıldız–Üçgen olayları
    for (var y = 0; y < dom.ydModeBtns.length; y++) {
      dom.ydModeBtns[y].addEventListener('click', function () {
        setYdMode(this.getAttribute('data-yd-mode'));
      });
    }

    dom.btnYdClear.addEventListener('click', clearYdOnlyValues);

    dom.ydInputsList.addEventListener('input', function (ev) {
      var idxAttr = ev.target.getAttribute('data-yd-input');
      if (idxAttr === null) return;
      var idx = parseInt(idxAttr, 10);
      var items = getYdItems();
      if (!items[idx]) return;
      items[idx].raw = ev.target.value;

      var parsed = parseResistorEntry(ev.target.value, items[idx].unit);
      var errEl = document.getElementById('yd-err-' + idx);
      if (parsed.ok) {
        ev.target.classList.remove('is-invalid');
        if (errEl) {
          errEl.textContent = '';
          errEl.classList.add('hidden');
        }
      } else if (ev.target.value.trim().charAt(0) === '-') {
        ev.target.classList.add('is-invalid');
        if (errEl) {
          errEl.textContent = 'Negatif direnç değeri girilemez.';
          errEl.classList.remove('hidden');
        }
      }

      if (state.yd.hasCalculated) {
        tryAutoRecalculateYd();
      } else {
        renderYdSchematic();
      }
    });

    dom.ydInputsList.addEventListener('change', function (ev) {
      var idxAttr = ev.target.getAttribute('data-yd-unit');
      if (idxAttr === null) return;
      var idx = parseInt(idxAttr, 10);
      var items = getYdItems();
      if (!items[idx]) return;
      items[idx].unit = ev.target.value;
      if (state.yd.hasCalculated) {
        tryAutoRecalculateYd();
      } else {
        renderYdSchematic();
      }
    });

    dom.ydForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      validateAndCalculateYd(true);
    });
  }

  function init() {
    cacheDom();
    loadInitialTheme();
    bindEvents();
    updateQuickCountButtons();
    updateModeBadge();
    renderResistorInputs();
    renderSchematic();
    updateOhmVarCards();
    renderOhmInputs();
    renderOhmSchematic();
    setDivMode('voltage');
    setTnMode('th-to-no');
    setYdMode('delta-to-star');
    setActivePanel('sp');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
