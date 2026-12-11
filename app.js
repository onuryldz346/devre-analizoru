(function (global) {
  'use strict';

  var CircuitApp = (global.CircuitApp = global.CircuitApp || {});
  var Engine = CircuitApp.Engine;
  var Renderer = CircuitApp.Renderer;

  var STORAGE_STATE_KEY = 'circuit-analyzer-state-v2';
  var STORAGE_THEME_KEY = 'circuit-analyzer-theme';
  var STORAGE_SYMBOL_KEY = 'circuit-analyzer-symbol';
  var STORAGE_TOLERANCE_KEY = 'circuit-analyzer-tolerance';
  var STORAGE_LAYOUT_KEY = 'circuit-analyzer-layout-v1';
  var MAX_HISTORY = 50;

  var uidCounter = 300;
  function nextId(prefix) {
    uidCounter += 1;
    return (prefix || 'n') + '-' + uidCounter;
  }

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * 3 Hazır Devre Şablonu (Örnek Yükle açılır menüsü)
   */
  var PRESETS = {
    'voltage-divider': {
      title: 'Gerilim Bölücü',
      sourceVoltageText: '12',
      tree: {
        id: 'root-vd',
        type: 'series',
        name: 'Gerilim Bölücü',
        children: [
          { id: 'r-vd-1', type: 'resistor', name: 'R1', value: 1, unit: 'kΩ' },
          { id: 'r-vd-2', type: 'resistor', name: 'R2', value: 2, unit: 'kΩ' },
        ],
      },
    },
    'current-divider': {
      title: 'Paralel Akım Bölücü',
      sourceVoltageText: '12',
      tree: {
        id: 'root-cd',
        type: 'parallel',
        name: 'Paralel Akım Bölücü',
        children: [
          { id: 'r-cd-1', type: 'resistor', name: 'R1', value: 10, unit: 'kΩ' },
          { id: 'r-cd-2', type: 'resistor', name: 'R2', value: 10, unit: 'kΩ' },
          { id: 'r-cd-3', type: 'resistor', name: 'R3', value: 5, unit: 'kΩ' },
        ],
      },
    },
    'mixed-nested': {
      title: 'Karma Devre',
      sourceVoltageText: '24',
      tree: {
        id: 'root-mx',
        type: 'series',
        name: 'Ana Seri Hat',
        children: [
          { id: 'r-mx-1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' },
          {
            id: 'g-mx-p1',
            type: 'parallel',
            name: 'Paralel Blok A',
            children: [
              { id: 'r-mx-2', type: 'resistor', name: 'R2', value: 300, unit: 'Ω' },
              {
                id: 'g-mx-s1',
                type: 'series',
                name: 'Seri Alt Kol B',
                children: [
                  { id: 'r-mx-3', type: 'resistor', name: 'R3', value: 200, unit: 'Ω' },
                  {
                    id: 'g-mx-p2',
                    type: 'parallel',
                    name: 'İç Paralel Kol C',
                    children: [
                      { id: 'r-mx-4', type: 'resistor', name: 'R4', value: 200, unit: 'Ω' },
                      { id: 'r-mx-5', type: 'resistor', name: 'R5', value: 200, unit: 'Ω' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  };

  function createCleanStarter() {
    return {
      sourceVoltageText: '',
      tree: {
        id: 'root-clean',
        type: 'series',
        name: 'Ana Seri Hat',
        children: [{ id: 'r-clean-1', type: 'resistor', name: 'R1', value: 1, unit: 'kΩ' }],
      },
    };
  }

  /**
   * Uygulama Durumu ve Geçmiş Yığını (Undo / Redo)
   */
  var state = {
    tree: cloneData(PRESETS['voltage-divider'].tree),
    sourceVoltageText: PRESETS['voltage-divider'].sourceVoltageText,
    powerPackageWatts: 0.25, // Varsayılan: 1/4 W
    symbolStandard: 'ANSI', // 'IEC' | 'ANSI'
    bandTolerance: 5, // 5 (4 bant) | 1 (5 bant)
    activeTab: 'steps', // 'steps' | 'table' | 'finder'
    presetMenuOpen: false,
    testDrawerOpen: false,
    showSvgMetrics: true,
    zoom: 1,
    hoveredId: null,
    hoveredGroupId: null,
    draggedId: null,
    theme: 'dark',
    lastAnalysis: null,
    finderCandidates: [],
  };

  var history = {
    stack: [],
    index: -1,
  };

  /**
   * Metin Kaçışı ve Ders Kitabı Matematik Tipografisi Yardımcıları
   */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSymHtml(sym) {
    if (!sym) return '<var class="math-var">R</var>';
    var base = '<var class="math-var">' + escapeHtml(sym.base) + '</var>';
    var sub = sym.sub ? '<sub class="math-sub">' + escapeHtml(sym.sub) + '</sub>' : '';
    return '<span class="math-sym">' + base + sub + '</span>';
  }

  function renderFracHtml(numHtml, denHtml, isNested) {
    return (
      '<span class="math-frac' +
      (isNested ? ' is-nested' : '') +
      '">' +
      '<span class="math-num">' +
      numHtml +
      '</span>' +
      '<span class="math-den">' +
      denHtml +
      '</span>' +
      '</span>'
    );
  }

  function renderOpHtml(symbol) {
    return '<span class="math-op">' + symbol + '</span>';
  }

  function renderValHtml(text) {
    return '<span class="num-tabular">' + escapeHtml(text) + '</span>';
  }

  /**
   * Adım için saf HTML/CSS yatay kesirli ve alt indisli denklem üretir.
   */
  function buildStepEquationsHtml(step) {
    var lhs = renderSymHtml(step.resultSym);
    var resVal = '<strong>' + renderValHtml(step.formattedResult) + '</strong>';
    var members = step.members || [];

    // Tek elemanlı grup
    if (step.type === 'single' && members.length === 1) {
      return (
        '<div class="math-eq">' +
        lhs +
        renderOpHtml('=') +
        renderSymHtml(members[0].sym) +
        renderOpHtml('=') +
        resVal +
        '</div>'
      );
    }

    // Kısa devre (0 Ω)
    if (step.isShortCircuit) {
      var opShort = step.formula.indexOf('∥') !== -1 ? '∥' : '+';
      var symJoin = members
        .map(function (m) {
          return renderSymHtml(m.sym);
        })
        .join(renderOpHtml(opShort));
      return (
        '<div class="math-eq">' +
        lhs +
        renderOpHtml('=') +
        symJoin +
        renderOpHtml('=') +
        resVal +
        '</div>'
      );
    }

    // Seri birleştirme
    if (step.type === 'series') {
      var symLine = members
        .map(function (m) {
          return renderSymHtml(m.sym);
        })
        .join(renderOpHtml('+'));
      var numLine = members
        .map(function (m) {
          return renderValHtml(m.formatted);
        })
        .join(renderOpHtml('+'));
      return (
        '<div class="math-eq">' +
        lhs +
        renderOpHtml('=') +
        symLine +
        '</div>' +
        '<div class="math-eq">' +
        renderOpHtml('=') +
        numLine +
        renderOpHtml('=') +
        resVal +
        '</div>'
      );
    }

    // Paralel birleştirme (2 kol: çarpım / toplam kesri)
    if (step.type === 'parallel' && members.length === 2) {
      var a = members[0];
      var b = members[1];
      var symFrac = renderFracHtml(
        renderSymHtml(a.sym) + renderOpHtml('·') + renderSymHtml(b.sym),
        renderSymHtml(a.sym) + renderOpHtml('+') + renderSymHtml(b.sym),
        false
      );
      var numFrac = renderFracHtml(
        renderValHtml(a.formatted) + renderOpHtml('·') + renderValHtml(b.formatted),
        renderValHtml(a.formatted) + renderOpHtml('+') + renderValHtml(b.formatted),
        false
      );
      return (
        '<div class="math-eq">' +
        lhs +
        renderOpHtml('=') +
        renderSymHtml(a.sym) +
        renderOpHtml('∥') +
        renderSymHtml(b.sym) +
        renderOpHtml('=') +
        symFrac +
        renderOpHtml('=') +
        numFrac +
        renderOpHtml('=') +
        resVal +
        '</div>'
      );
    }

    // Paralel birleştirme (3+ kol: gerçek yatay kesirli ters toplam)
    var symReciprocals = members
      .map(function (m) {
        return renderFracHtml('1', renderSymHtml(m.sym), true);
      })
      .join(renderOpHtml('+'));

    var numReciprocals = members
      .map(function (m) {
        return renderFracHtml('1', renderValHtml(m.formatted), true);
      })
      .join(renderOpHtml('+'));

    return (
      '<div class="math-eq">' +
      lhs +
      renderOpHtml('=') +
      renderFracHtml('1', symReciprocals, false) +
      renderOpHtml('=') +
      renderFracHtml('1', numReciprocals, false) +
      renderOpHtml('=') +
      resVal +
      '</div>'
    );
  }

  /**
   * Vs metin girişini sayıya veya null'a çevirir.
   */
  function parseSourceVoltageText(raw) {
    if (raw === null || raw === undefined) return null;
    var trimmed = String(raw).trim();
    if (!trimmed) return null;
    if (trimmed.charAt(0) === '-') return NaN;
    var normalized = trimmed.replace(',', '.');
    if (!/^\d+(?:\.\d+)?$|^\.\d+$/.test(normalized)) {
      return NaN;
    }
    var num = parseFloat(normalized);
    return Number.isFinite(num) && num >= 0 ? num : NaN;
  }

  function getEffectiveSourceVoltage() {
    var parsed = parseSourceVoltageText(state.sourceVoltageText);
    if (parsed === null || Number.isNaN(parsed)) {
      return null;
    }
    return parsed;
  }

  /**
   * localStorage Otomatik Kaydetme & Tercih Yükleme
   */
  function saveToStorage() {
    try {
      var payload = JSON.stringify({
        tree: state.tree,
        sourceVoltageText: state.sourceVoltageText,
        powerPackageWatts: state.powerPackageWatts,
      });
      global.localStorage.setItem(STORAGE_STATE_KEY, payload);
    } catch (e) {
      // file:// ortamında kısıtlıysa sessizce geç
    }
  }

  function loadFromStorage() {
    try {
      var raw = global.localStorage.getItem(STORAGE_STATE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.tree &&
        typeof parsed.tree.id === 'string' &&
        (parsed.tree.type === 'series' || parsed.tree.type === 'parallel') &&
        Array.isArray(parsed.tree.children)
      ) {
        return {
          tree: parsed.tree,
          sourceVoltageText:
            typeof parsed.sourceVoltageText === 'string' ? parsed.sourceVoltageText : '',
          powerPackageWatts:
            parsed.powerPackageWatts === null
              ? null
              : typeof parsed.powerPackageWatts === 'number' && parsed.powerPackageWatts > 0
              ? parsed.powerPackageWatts
              : 0.25,
        };
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function savePreference(key, val) {
    try {
      global.localStorage.setItem(key, String(val));
    } catch (e) {
      // sessizce geç
    }
  }

  function loadPreference(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  /**
   * 50 Adımlık Geri Al / Yinele (Undo / Redo)
   */
  function serializeSnapshot() {
    return JSON.stringify({
      tree: state.tree,
      sourceVoltageText: state.sourceVoltageText,
      powerPackageWatts: state.powerPackageWatts,
    });
  }

  function updateUndoRedoButtons() {
    if (!dom.btnUndo || !dom.btnRedo) return;
    dom.btnUndo.disabled = history.index <= 0;
    dom.btnRedo.disabled = history.index >= history.stack.length - 1;
  }

  function pushHistory() {
    var snap = serializeSnapshot();
    if (history.index >= 0 && history.stack[history.index] === snap) {
      updateUndoRedoButtons();
      return;
    }
    if (history.index < history.stack.length - 1) {
      history.stack = history.stack.slice(0, history.index + 1);
    }
    history.stack.push(snap);
    if (history.stack.length > MAX_HISTORY) {
      history.stack.shift();
    }
    history.index = history.stack.length - 1;
    updateUndoRedoButtons();
  }

  function applySnapshotAt(targetIndex) {
    if (targetIndex < 0 || targetIndex >= history.stack.length) return false;
    var snap = JSON.parse(history.stack[targetIndex]);
    history.index = targetIndex;
    state.tree = snap.tree;
    state.sourceVoltageText = snap.sourceVoltageText;
    if (snap.powerPackageWatts === null || typeof snap.powerPackageWatts === 'number') {
      state.powerPackageWatts = snap.powerPackageWatts;
      dom.selectPowerLimit.value =
        state.powerPackageWatts === null ? 'none' : String(state.powerPackageWatts);
    }
    dom.inputVs.value = state.sourceVoltageText;
    saveToStorage();
    recalculateAndRenderOutputs();
    renderTreeEditor();
    updateUndoRedoButtons();
    return true;
  }

  function undo() {
    return applySnapshotAt(history.index - 1);
  }

  function redo() {
    return applySnapshotAt(history.index + 1);
  }

  /**
   * Ağaç Yardımcıları
   */
  function findNodeById(node, id) {
    if (!node) return null;
    if (node.id === id) return node;
    if (Array.isArray(node.children)) {
      for (var i = 0; i < node.children.length; i++) {
        var found = findNodeById(node.children[i], id);
        if (found) return found;
      }
    }
    return null;
  }

  function deleteNodeById(parent, targetId) {
    if (!parent || !Array.isArray(parent.children)) return false;
    for (var i = 0; i < parent.children.length; i++) {
      if (parent.children[i].id === targetId) {
        parent.children.splice(i, 1);
        return true;
      }
      if (deleteNodeById(parent.children[i], targetId)) {
        return true;
      }
    }
    return false;
  }

  function getNextResistorName(root) {
    var maxNum = 0;
    function walk(node) {
      if (!node) return;
      if (node.type === 'resistor' && typeof node.name === 'string') {
        var m = /^R(\d+)$/i.exec(node.name.trim());
        if (m) {
          var n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      if (Array.isArray(node.children)) {
        for (var i = 0; i < node.children.length; i++) {
          walk(node.children[i]);
        }
      }
    }
    walk(root);
    return 'R' + (maxNum + 1);
  }

  function countGroups(root) {
    var count = 0;
    function walk(node) {
      if (!node || node.type === 'resistor') return;
      count += 1;
      if (Array.isArray(node.children)) {
        for (var i = 0; i < node.children.length; i++) {
          walk(node.children[i]);
        }
      }
    }
    walk(root);
    return count;
  }

  /**
   * DOM Referansları
   */
  var dom = {};

  function cacheDom() {
    dom.presetDropdown = document.getElementById('preset-dropdown');
    dom.btnPresetToggle = document.getElementById('btn-preset-toggle');
    dom.presetMenu = document.getElementById('preset-menu');
    dom.btnReset = document.getElementById('btn-reset-circuit');
    dom.btnUndo = document.getElementById('btn-undo');
    dom.btnRedo = document.getElementById('btn-redo');

    dom.btnRunTests = document.getElementById('btn-run-tests');
    dom.btnCloseTests = document.getElementById('btn-close-tests');
    dom.testDrawer = document.getElementById('self-test-drawer');
    dom.testSummaryTitle = document.getElementById('test-summary-title');
    dom.testResultsList = document.getElementById('test-results-list');

    dom.btnThemeToggle = document.getElementById('btn-theme-toggle');
    dom.iconMoon = document.getElementById('icon-moon');
    dom.iconSun = document.getElementById('icon-sun');

    dom.inputVs = document.getElementById('input-source-voltage');
    dom.btnClearVs = document.getElementById('btn-clear-vs');
    dom.powerLimitWrap = document.getElementById('power-limit-wrap');
    dom.selectPowerLimit = document.getElementById('select-power-limit');
    dom.sourceEmptyHint = document.getElementById('source-empty-hint');

    dom.treeRoot = document.getElementById('circuit-tree-root');
    dom.treeMetaBadge = document.getElementById('tree-meta-badge');
    dom.alertsContainer = document.getElementById('alerts-container');

    dom.schematicViewport = document.getElementById('schematic-viewport');
    dom.schematicCanvas = document.getElementById('schematic-canvas');
    dom.btnZoomOut = document.getElementById('btn-zoom-out');
    dom.btnZoomFit = document.getElementById('btn-zoom-fit');
    dom.btnZoomIn = document.getElementById('btn-zoom-in');
    dom.btnToggleSymbol = document.getElementById('btn-toggle-symbol');
    dom.floatViDivider = document.getElementById('float-vi-divider');
    dom.btnToggleSvgMetrics = document.getElementById('btn-toggle-svg-metrics');
    dom.btnExportSvg = document.getElementById('btn-export-svg');
    dom.btnExportPng = document.getElementById('btn-export-png');

    dom.stripReq = document.getElementById('strip-req');
    dom.stripItotalWrap = document.getElementById('strip-itotal-wrap');
    dom.stripItotal = document.getElementById('strip-itotal');
    dom.stripPtotalWrap = document.getElementById('strip-ptotal-wrap');
    dom.stripPtotal = document.getElementById('strip-ptotal');
    dom.stripStructure = document.getElementById('strip-structure');

    dom.tabBtnSteps = document.getElementById('tab-btn-steps');
    dom.tabBtnTable = document.getElementById('tab-btn-table');
    dom.tabBtnFinder = document.getElementById('tab-btn-finder');
    dom.tabPanelSteps = document.getElementById('tab-panel-steps');
    dom.tabPanelTable = document.getElementById('tab-panel-table');
    dom.tabPanelFinder = document.getElementById('tab-panel-finder');
    dom.stepsCountBadge = document.getElementById('steps-count-badge');
    dom.tableCountBadge = document.getElementById('table-count-badge');

    dom.analysisTable = document.getElementById('analysis-table');
    dom.tableBody = document.getElementById('resistor-table-body');
    dom.tableFoot = document.getElementById('resistor-table-foot');
    dom.stepsList = document.getElementById('reduction-steps-list');

    dom.inputTargetOhms = document.getElementById('input-target-ohms');
    dom.finderParsedBadge = document.getElementById('finder-parsed-badge');
    dom.btnUseCurrentReq = document.getElementById('btn-use-current-req');
    dom.selectESeries = document.getElementById('select-e-series');
    dom.finderResultsBody = document.getElementById('finder-results-body');

    dom.paneLeft = document.querySelector('.pane-left');
    dom.paneRight = document.querySelector('.pane-right');
    dom.schematicSection = document.querySelector('.schematic-section');
    dom.readoutStrip = document.querySelector('.readout-strip');
    dom.splitterV = document.getElementById('splitter-v');
    dom.splitterH = document.getElementById('splitter-h');
  }

  /**
   * Tema, Sembol Standardı (IEC / ANSI) ve Tolerans Yönetimi
   */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    if (state.theme === 'dark') {
      dom.iconMoon.classList.add('hidden');
      dom.iconSun.classList.remove('hidden');
      dom.btnThemeToggle.title = 'Açık Temaya Geç';
    } else {
      dom.iconMoon.classList.remove('hidden');
      dom.iconSun.classList.add('hidden');
      dom.btnThemeToggle.title = 'Koyu Temaya Geç';
    }
    savePreference(STORAGE_THEME_KEY, state.theme);
  }

  function applySymbolStandard(standard) {
    state.symbolStandard = standard === 'IEC' ? 'IEC' : 'ANSI';
    dom.btnToggleSymbol.textContent = state.symbolStandard;
    dom.btnToggleSymbol.classList.toggle('is-active', state.symbolStandard === 'IEC');
    dom.btnToggleSymbol.title =
      state.symbolStandard === 'IEC'
        ? 'Aktif: IEC (Avrupa dikdörtgen) — ANSI zikzak için tıklayın'
        : 'Aktif: ANSI (Amerikan zikzak) — IEC dikdörtgen için tıklayın';
    savePreference(STORAGE_SYMBOL_KEY, state.symbolStandard);
  }

  function applyBandTolerance(tol) {
    state.bandTolerance = Number(tol) === 1 ? 1 : 5;
    var btns = document.querySelectorAll('[data-tolerance]');
    for (var i = 0; i < btns.length; i++) {
      var val = Number(btns[i].getAttribute('data-tolerance'));
      btns[i].classList.toggle('is-active', val === state.bandTolerance);
    }
    savePreference(STORAGE_TOLERANCE_KEY, state.bandTolerance);
  }

  function loadInitialPreferences() {
    var savedTheme = loadPreference(STORAGE_THEME_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      applyTheme(savedTheme);
    } else {
      // Varsayılan Tema: Nötr Koyu (CAD / Ölçüm Cihazı)
      applyTheme('dark');
    }

    var savedSym = loadPreference(STORAGE_SYMBOL_KEY);
    applySymbolStandard(savedSym === 'IEC' ? 'IEC' : 'ANSI');

    var savedTol = loadPreference(STORAGE_TOLERANCE_KEY);
    applyBandTolerance(savedTol === '1' ? 1 : 5);

    loadLayoutSizes();
  }

  /**
   * Sürüklenebilir Panel Ayırıcılar (Dikey: Sol↔Sağ, Yatay: Şema↕Alt Panel)
   */
  var layoutState = {
    leftWidthPx: null,
    schematicHeightPx: null,
  };

  function saveLayoutSizes() {
    try {
      global.localStorage.setItem(STORAGE_LAYOUT_KEY, JSON.stringify(layoutState));
    } catch (e) {
      // file:// ortamında sessizce geç
    }
  }

  function clampLeftWidth(px) {
    var maxW = Math.min(680, Math.max(280, global.innerWidth - 360));
    return Math.max(260, Math.min(maxW, Math.round(px)));
  }

  function clampSchematicHeight(px) {
    if (!dom.paneRight) return Math.max(150, Math.round(px));
    var rightH = dom.paneRight.clientHeight || global.innerHeight - 44;
    var alertsH =
      dom.alertsContainer && !dom.alertsContainer.classList.contains('hidden')
        ? dom.alertsContainer.offsetHeight
        : 0;
    var readoutH = dom.readoutStrip ? dom.readoutStrip.offsetHeight : 44;
    var maxH = Math.max(180, rightH - alertsH - readoutH - 140);
    return Math.max(150, Math.min(maxH, Math.round(px)));
  }

  function applyLayoutSizes() {
    if (layoutState.leftWidthPx !== null) {
      var w = clampLeftWidth(layoutState.leftWidthPx);
      layoutState.leftWidthPx = w;
      document.documentElement.style.setProperty('--left-pane-w', w + 'px');
    } else {
      document.documentElement.style.removeProperty('--left-pane-w');
    }

    if (layoutState.schematicHeightPx !== null) {
      var h = clampSchematicHeight(layoutState.schematicHeightPx);
      layoutState.schematicHeightPx = h;
      document.documentElement.style.setProperty('--schematic-h', h + 'px');
    } else {
      document.documentElement.style.removeProperty('--schematic-h');
    }
  }

  function loadLayoutSizes() {
    try {
      var raw = global.localStorage.getItem(STORAGE_LAYOUT_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.leftWidthPx === 'number' && parsed.leftWidthPx > 0) {
          layoutState.leftWidthPx = parsed.leftWidthPx;
        }
        if (
          parsed &&
          typeof parsed.schematicHeightPx === 'number' &&
          parsed.schematicHeightPx > 0
        ) {
          layoutState.schematicHeightPx = parsed.schematicHeightPx;
        }
      }
    } catch (e) {
      // sessizce geç
    }
    applyLayoutSizes();
  }

  function bindSplitterEvents() {
    if (dom.splitterV) {
      dom.splitterV.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        dom.splitterV.classList.add('is-dragging');
        document.body.classList.add('is-resizing-col');

        function onMove(moveEv) {
          layoutState.leftWidthPx = clampLeftWidth(moveEv.clientX);
          document.documentElement.style.setProperty(
            '--left-pane-w',
            layoutState.leftWidthPx + 'px'
          );
        }

        function onUp() {
          dom.splitterV.classList.remove('is-dragging');
          document.body.classList.remove('is-resizing-col');
          global.removeEventListener('mousemove', onMove);
          global.removeEventListener('mouseup', onUp);
          saveLayoutSizes();
        }

        global.addEventListener('mousemove', onMove);
        global.addEventListener('mouseup', onUp);
      });

      dom.splitterV.addEventListener('dblclick', function () {
        layoutState.leftWidthPx = null;
        applyLayoutSizes();
        saveLayoutSizes();
      });
    }

    if (dom.splitterH) {
      dom.splitterH.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        dom.splitterH.classList.add('is-dragging');
        document.body.classList.add('is-resizing-row');

        function onMove(moveEv) {
          if (!dom.schematicSection) return;
          var topY = dom.schematicSection.getBoundingClientRect().top;
          layoutState.schematicHeightPx = clampSchematicHeight(moveEv.clientY - topY);
          document.documentElement.style.setProperty(
            '--schematic-h',
            layoutState.schematicHeightPx + 'px'
          );
        }

        function onUp() {
          dom.splitterH.classList.remove('is-dragging');
          document.body.classList.remove('is-resizing-row');
          global.removeEventListener('mousemove', onMove);
          global.removeEventListener('mouseup', onUp);
          saveLayoutSizes();
        }

        global.addEventListener('mousemove', onMove);
        global.addEventListener('mouseup', onUp);
      });

      dom.splitterH.addEventListener('dblclick', function () {
        layoutState.schematicHeightPx = null;
        applyLayoutSizes();
        saveLayoutSizes();
      });
    }

    global.addEventListener('resize', applyLayoutSizes);
  }

  function setDropdownOpen(isOpen) {
    state.presetMenuOpen = Boolean(isOpen);
    dom.presetMenu.classList.toggle('is-open', state.presetMenuOpen);
    dom.btnPresetToggle.setAttribute('aria-expanded', state.presetMenuOpen ? 'true' : 'false');
  }

  function setTestDrawerOpen(isOpen) {
    state.testDrawerOpen = Boolean(isOpen);
    dom.testDrawer.classList.toggle('is-open', state.testDrawerOpen);
  }

  /**
   * 3 Sekmeli Panel Kontrolü
   */
  function setActiveTab(tabName) {
    if (tabName !== 'steps' && tabName !== 'table' && tabName !== 'finder') {
      tabName = 'steps';
    }
    state.activeTab = tabName;

    var tabs = [
      { key: 'steps', btn: dom.tabBtnSteps, panel: dom.tabPanelSteps },
      { key: 'table', btn: dom.tabBtnTable, panel: dom.tabPanelTable },
      { key: 'finder', btn: dom.tabBtnFinder, panel: dom.tabPanelFinder },
    ];

    for (var i = 0; i < tabs.length; i++) {
      var active = tabs[i].key === state.activeTab;
      tabs[i].btn.classList.toggle('is-active', active);
      tabs[i].btn.setAttribute('aria-selected', active ? 'true' : 'false');
      tabs[i].panel.classList.toggle('hidden', !active);
    }

    if (state.activeTab === 'finder') {
      renderFinderResults();
    }
  }

  /**
   * Sol Panel Devre Ağacı Editörü
   */
  function renderTreeEditor() {
    dom.treeRoot.innerHTML = '';
    dom.treeRoot.appendChild(buildGroupElement(state.tree, 1, true));
    updateTreeLiveReadouts(state.lastAnalysis);
  }

  function buildGroupElement(groupNode, depth, isRoot) {
    var wrapper = document.createElement('div');
    wrapper.className =
      'tree-group ' +
      (groupNode.type === 'series' ? 'is-series' : 'is-parallel') +
      (isRoot ? ' is-root' : '');
    wrapper.setAttribute('data-group-id', groupNode.id);
    if (!isRoot) {
      wrapper.setAttribute('draggable', 'true');
      wrapper.setAttribute('data-drag-id', groupNode.id);
    }

    var header = document.createElement('div');
    header.className = 'tree-group-header';

    var titleArea = document.createElement('div');
    titleArea.className = 'tree-group-title-area';

    if (!isRoot) {
      var groupHandle = document.createElement('span');
      groupHandle.className = 'drag-handle';
      groupHandle.textContent = '⋮⋮';
      groupHandle.title = 'Grubu sürükleyip başka bir bloğa taşıyın';
      groupHandle.setAttribute('aria-label', 'Grubu sürükle');
      titleArea.appendChild(groupHandle);
    }

    var typeBtn = document.createElement('button');
    typeBtn.type = 'button';
    typeBtn.className = 'group-type-toggle';
    typeBtn.textContent = groupNode.type === 'series' ? 'SERİ' : 'PARALEL';
    typeBtn.title = 'Seri / Paralel türünü değiştirmek için tıklayın (Seviye ' + depth + ')';
    typeBtn.setAttribute('data-action', 'toggle-type');
    typeBtn.setAttribute('data-id', groupNode.id);

    var eqPill = document.createElement('span');
    eqPill.className = 'group-eq-pill';
    eqPill.setAttribute('data-group-eq', groupNode.id);
    eqPill.textContent = '—';

    titleArea.appendChild(typeBtn);
    titleArea.appendChild(eqPill);

    var actions = document.createElement('div');
    actions.className = 'tree-group-actions';

    var addRBtn = document.createElement('button');
    addRBtn.type = 'button';
    addRBtn.className = 'tree-action-btn';
    addRBtn.textContent = '+ R';
    addRBtn.title = 'Direnç ekle';
    addRBtn.setAttribute('data-action', 'add-resistor');
    addRBtn.setAttribute('data-id', groupNode.id);

    var addSBtn = document.createElement('button');
    addSBtn.type = 'button';
    addSBtn.className = 'tree-action-btn';
    addSBtn.textContent = '+ Seri';
    addSBtn.title = 'İç içe seri grup ekle';
    addSBtn.setAttribute('data-action', 'add-series');
    addSBtn.setAttribute('data-id', groupNode.id);

    var addPBtn = document.createElement('button');
    addPBtn.type = 'button';
    addPBtn.className = 'tree-action-btn';
    addPBtn.textContent = '+ Paralel';
    addPBtn.title = 'İç içe paralel kol ekle';
    addPBtn.setAttribute('data-action', 'add-parallel');
    addPBtn.setAttribute('data-id', groupNode.id);

    actions.appendChild(addRBtn);
    actions.appendChild(addSBtn);
    actions.appendChild(addPBtn);

    if (!isRoot) {
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger-icon';
      delBtn.innerHTML = '✕';
      delBtn.title = 'Grubu sil';
      delBtn.setAttribute('aria-label', 'Grubu sil');
      delBtn.setAttribute('data-action', 'delete-node');
      delBtn.setAttribute('data-id', groupNode.id);
      actions.appendChild(delBtn);
    }

    header.appendChild(titleArea);
    header.appendChild(actions);
    wrapper.appendChild(header);

    var childrenBox = document.createElement('div');
    childrenBox.className = 'tree-children';

    if (!groupNode.children || groupNode.children.length === 0) {
      var emptyHint = document.createElement('div');
      emptyHint.className = 'tree-empty-hint';
      emptyHint.textContent = 'Boş grup — yukarıdan direnç veya alt kol ekleyin.';
      childrenBox.appendChild(emptyHint);
    } else {
      for (var i = 0; i < groupNode.children.length; i++) {
        var child = groupNode.children[i];
        if (child.type === 'resistor') {
          childrenBox.appendChild(buildResistorElement(child));
        } else {
          childrenBox.appendChild(buildGroupElement(child, depth + 1, false));
        }
      }
    }

    wrapper.appendChild(childrenBox);
    return wrapper;
  }

  function buildResistorElement(rNode) {
    var row = document.createElement('div');
    row.className = 'tree-resistor';
    row.setAttribute('data-node-id', rNode.id);
    row.setAttribute('data-drag-id', rNode.id);
    row.setAttribute('draggable', 'true');

    var mainRow = document.createElement('div');
    mainRow.className = 'resistor-main-row';

    var handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.textContent = '⋮⋮';
    handle.title = 'Direnci sürükleyip başka bir gruba taşıyın';
    handle.setAttribute('aria-label', rNode.name + ' sürükle');

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'resistor-name-input';
    nameInput.value = rNode.name;
    nameInput.maxLength = 10;
    nameInput.setAttribute('aria-label', 'Direnç adı');
    nameInput.setAttribute('data-field', 'name');
    nameInput.setAttribute('data-id', rNode.id);

    var valInput = document.createElement('input');
    valInput.type = 'text';
    valInput.setAttribute('inputmode', 'decimal');
    valInput.autocomplete = 'off';
    valInput.className = 'resistor-value-input';
    valInput.value = String(rNode.value);
    valInput.placeholder = 'ör. 4,7k';
    valInput.setAttribute('aria-label', rNode.name + ' direnç değeri');
    valInput.setAttribute('data-field', 'value');
    valInput.setAttribute('data-id', rNode.id);

    var unitSelect = document.createElement('select');
    unitSelect.className = 'resistor-unit-select';
    unitSelect.setAttribute('aria-label', rNode.name + ' birimi');
    unitSelect.setAttribute('data-field', 'unit');
    unitSelect.setAttribute('data-id', rNode.id);

    ['Ω', 'kΩ', 'MΩ'].forEach(function (u) {
      var opt = document.createElement('option');
      opt.value = u;
      opt.textContent = u;
      if (u === rNode.unit) opt.selected = true;
      unitSelect.appendChild(opt);
    });

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-danger-icon';
    delBtn.innerHTML = '✕';
    delBtn.title = 'Direnci sil';
    delBtn.setAttribute('aria-label', rNode.name + ' direncini sil');
    delBtn.setAttribute('data-action', 'delete-node');
    delBtn.setAttribute('data-id', rNode.id);

    mainRow.appendChild(handle);
    mainRow.appendChild(nameInput);
    mainRow.appendChild(valInput);
    mainRow.appendChild(unitSelect);
    mainRow.appendChild(delBtn);

    var subRow = document.createElement('div');
    subRow.className = 'resistor-sub-row';

    var subLeft = document.createElement('div');
    subLeft.className = 'resistor-sub-left';

    var bandsSlot = document.createElement('span');
    bandsSlot.setAttribute('data-resistor-bands', rNode.id);

    var formattedSpan = document.createElement('span');
    formattedSpan.className = 'num-tabular';
    formattedSpan.setAttribute('data-resistor-formatted', rNode.id);

    subLeft.appendChild(bandsSlot);
    subLeft.appendChild(formattedSpan);

    var metricsSpan = document.createElement('span');
    metricsSpan.className = 'resistor-live-metrics';
    metricsSpan.setAttribute('data-resistor-metrics', rNode.id);

    subRow.appendChild(subLeft);
    subRow.appendChild(metricsSpan);

    row.appendChild(mainRow);
    row.appendChild(subRow);
    return row;
  }

  function updateTreeLiveReadouts(analysis) {
    if (!analysis) return;

    var eqPills = dom.treeRoot.querySelectorAll('[data-group-eq]');
    for (var i = 0; i < eqPills.length; i++) {
      var gId = eqPills[i].getAttribute('data-group-eq');
      var info = analysis.nodeAnalysis[gId];
      if (!info || info.isEmpty || info.equivalentOhms === null) {
        eqPills[i].textContent = 'Boş';
        eqPills[i].classList.remove('is-short');
      } else {
        eqPills[i].textContent = '= ' + Engine.formatResistance(info.equivalentOhms);
        eqPills[i].classList.toggle('is-short', Boolean(info.isShortCircuit));
      }
    }

    var resRows = dom.treeRoot.querySelectorAll('.tree-resistor[data-node-id]');
    for (var r = 0; r < resRows.length; r++) {
      var rId = resRows[r].getAttribute('data-node-id');
      var rInfo = analysis.nodeAnalysis[rId];
      if (!rInfo) continue;

      var ratingStatus =
        analysis.hasSource && rInfo.powerRating ? rInfo.powerRating.status : 'none';
      resRows[r].classList.toggle('is-short', Boolean(rInfo.isShortCircuit));
      resRows[r].classList.toggle('is-overload', ratingStatus === 'overload');

      var bandsEl = resRows[r].querySelector('[data-resistor-bands]');
      if (bandsEl) {
        var colorInfo = Engine.computeColorBands(rInfo.equivalentOhms, state.bandTolerance);
        bandsEl.innerHTML = Renderer.createColorBandSvg(colorInfo);
      }

      var fmtEl = resRows[r].querySelector('[data-resistor-formatted]');
      if (fmtEl) {
        if (rInfo.isShortCircuit) {
          fmtEl.innerHTML = '<span class="tag tag-accent">0 Ω Köprü</span>';
        } else {
          fmtEl.textContent = Engine.formatResistance(rInfo.equivalentOhms);
        }
      }

      var metEl = resRows[r].querySelector('[data-resistor-metrics]');
      if (metEl) {
        metEl.classList.remove('is-overload', 'is-derating');
        metEl.removeAttribute('title');
        if (!analysis.hasSource) {
          metEl.textContent = '';
        } else if (rInfo.isShortedOut) {
          metEl.textContent = 'Şönt (0 A)';
        } else if (analysis.isSourceShorted && rInfo.isShortCircuit) {
          metEl.textContent = 'Kısa Devre';
        } else {
          metEl.textContent =
            Engine.formatVoltage(rInfo.voltage) + ' · ' + Engine.formatCurrent(rInfo.current);
          if (ratingStatus === 'overload') {
            metEl.classList.add('is-overload');
            metEl.textContent += ' · !';
            metEl.title =
              'Aşırı güç: ' +
              Engine.formatPower(rInfo.power) +
              ' (Önerilen kılıf: ' +
              rInfo.powerRating.recommendedLabel +
              ')';
          } else if (ratingStatus === 'derating') {
            metEl.classList.add('is-derating');
            metEl.title =
              '%50 güvenli sınır aşıldı: ' +
              Engine.formatPower(rInfo.power) +
              ' (Önerilen kılıf: ' +
              rInfo.powerRating.recommendedLabel +
              ')';
          }
        }
      }
    }
  }

  /**
   * Tüm Analiz Çıktılarını Yeniden Hesaplar ve Günceller
   */
  function recalculateAndRenderOutputs() {
    var vs = getEffectiveSourceVoltage();
    var analysis = Engine.analyzeCircuit(state.tree, vs, {
      powerPackageWatts: state.powerPackageWatts,
    });
    state.lastAnalysis = analysis;

    var hasVsText = state.sourceVoltageText.trim() !== '';
    dom.btnClearVs.classList.toggle('hidden', !hasVsText);
    dom.powerLimitWrap.classList.toggle('hidden', !analysis.hasSource);
    dom.sourceEmptyHint.classList.toggle('hidden', analysis.hasSource);

    dom.treeMetaBadge.textContent =
      analysis.resistorCount + ' direnç · ' + analysis.maxDepth + ' seviye';
    updateTreeLiveReadouts(analysis);

    renderAlerts(analysis);

    dom.floatViDivider.classList.toggle('hidden', !analysis.hasSource);
    dom.btnToggleSvgMetrics.classList.toggle('hidden', !analysis.hasSource);
    dom.btnToggleSvgMetrics.classList.toggle('is-active', state.showSvgMetrics);
    dom.btnToggleSvgMetrics.setAttribute('aria-pressed', state.showSvgMetrics ? 'true' : 'false');

    Renderer.renderSchematic(dom.schematicCanvas, state.tree, analysis, {
      showMetrics: state.showSvgMetrics,
      hoveredId: state.hoveredId,
      hoveredGroupId: state.hoveredGroupId,
      symbolStandard: state.symbolStandard,
      zoom: state.zoom,
    });
    dom.btnZoomFit.textContent = Math.round(state.zoom * 100) + '%';

    renderSummaryStrip(analysis);
    updateUseCurrentReqButton(analysis);
    renderReductionSteps(analysis);
    renderResistorTable(analysis);
  }

  /**
   * "Mevcut R_eş'i Kullan" düğmesini aktif/pasif durumuna ve kısa devre kenar durumuna göre günceller.
   */
  function formatOhmsForSmartInput(ohms) {
    if (ohms >= 1e6) {
      return Number((ohms / 1e6).toPrecision(4)) + 'M';
    }
    if (ohms >= 1e3) {
      return Number((ohms / 1e3).toPrecision(4)) + 'k';
    }
    return String(Number(ohms.toPrecision(4)));
  }

  function updateUseCurrentReqButton(analysis) {
    if (!dom.btnUseCurrentReq) return;
    if (
      !analysis ||
      analysis.isEmpty ||
      analysis.totalResistanceOhms === null ||
      !Number.isFinite(analysis.totalResistanceOhms)
    ) {
      dom.btnUseCurrentReq.disabled = true;
      dom.btnUseCurrentReq.title = 'Devrede geçerli bir eşdeğer direnç bulunmuyor';
      return;
    }

    if (analysis.totalResistanceOhms === 0) {
      dom.btnUseCurrentReq.disabled = true;
      dom.btnUseCurrentReq.title = 'Kısa devre (0 Ω) için hedef aranamaz';
      return;
    }

    dom.btnUseCurrentReq.disabled = false;
    dom.btnUseCurrentReq.title =
      'Mevcut eşdeğer direnci (' +
      Engine.formatResistance(analysis.totalResistanceOhms) +
      ') hedef kutusuna aktar';
  }

  function renderAlerts(analysis) {
    var banners = [];

    if (analysis.isEmpty) {
      banners.push(
        '<div class="alert-banner is-warn">' +
          '<div class="alert-banner-title">Devre Boş</div>' +
          '<div>Hesaplama için sol panelden en az bir direnç ekleyin.</div>' +
          '</div>'
      );
    } else {
      if (analysis.hasShortCircuit || analysis.isSourceShorted) {
        var cls = analysis.isSourceShorted ? 'is-danger' : 'is-warn';
        var title = analysis.isSourceShorted
          ? '⚡ Kaynak Kısa Devre Uyarısı'
          : 'ℹ Kısa Devre Kolu Tespit Edildi (0 Ω)';
        var listHtml = analysis.shortCircuitMessages
          .map(function (msg) {
            return '<li>' + escapeHtml(msg) + '</li>';
          })
          .join('');
        banners.push(
          '<div class="alert-banner ' +
            cls +
            '">' +
            '<div class="alert-banner-title">' +
            title +
            '</div><ul class="alert-banner-list">' +
            listHtml +
            '</ul></div>'
        );
      }

      if (analysis.hasSource && !analysis.isSourceShorted && analysis.overloadCount > 0) {
        var overloaded = analysis.resistorMetrics.filter(function (m) {
          return m.powerRating && m.powerRating.status === 'overload';
        });
        var overloadItems = overloaded
          .map(function (m) {
            return (
              '<li>' +
              renderSymHtml(m.sym) +
              ': ' +
              escapeHtml(Engine.formatPower(m.power)) +
              ' harcıyor (seçili kılıf nominal sınırını aştı — öneri: <strong>' +
              escapeHtml(m.powerRating.recommendedLabel) +
              '</strong>)</li>'
            );
          })
          .join('');
        banners.push(
          '<div class="alert-banner is-danger">' +
            '<div class="alert-banner-title">🔥 Aşırı Güç / Isınma Uyarısı</div>' +
            '<ul class="alert-banner-list">' +
            overloadItems +
            '</ul></div>'
        );
      }
    }

    if (banners.length === 0) {
      dom.alertsContainer.classList.add('hidden');
      dom.alertsContainer.innerHTML = '';
    } else {
      dom.alertsContainer.classList.remove('hidden');
      dom.alertsContainer.innerHTML = banners.join('');
    }
  }

  function renderSummaryStrip(analysis) {
    dom.stripReq.classList.remove('is-warn', 'is-danger');
    dom.stripItotal.classList.remove('is-warn', 'is-danger');
    dom.stripPtotal.classList.remove('is-warn', 'is-danger');

    if (analysis.isEmpty) {
      dom.stripReq.textContent = '—';
    } else {
      dom.stripReq.textContent = Engine.formatResistance(analysis.totalResistanceOhms);
      if (analysis.totalResistanceOhms === 0) {
        dom.stripReq.classList.add('is-warn');
      }
    }

    var showDc = analysis.hasSource;
    dom.stripItotalWrap.classList.toggle('hidden', !showDc);
    dom.stripPtotalWrap.classList.toggle('hidden', !showDc);

    if (showDc) {
      if (analysis.isEmpty) {
        dom.stripItotal.textContent = '0 A';
        dom.stripPtotal.textContent = '0 W';
      } else if (analysis.isSourceShorted) {
        dom.stripItotal.textContent = '∞ (Kısa)';
        dom.stripItotal.classList.add('is-danger');
        dom.stripPtotal.textContent = 'Sınırsız';
        dom.stripPtotal.classList.add('is-danger');
      } else {
        dom.stripItotal.textContent = Engine.formatCurrent(analysis.totalCurrentAmps);
        dom.stripPtotal.textContent = Engine.formatPower(analysis.totalPowerWatts);
      }
    }

    dom.stripStructure.textContent =
      analysis.resistorCount + ' direnç · ' + analysis.maxDepth + ' seviye';
  }

  function renderResistorTable(analysis) {
    dom.tableCountBadge.textContent = String(analysis.resistorMetrics.length);
    dom.analysisTable.classList.toggle('no-dc', !analysis.hasSource);
    dom.analysisTable.classList.toggle('no-power-limit', analysis.powerPackageWatts === null);

    if (analysis.resistorMetrics.length === 0) {
      var colSpan = analysis.hasSource ? 7 : 2;
      dom.tableBody.innerHTML =
        '<tr><td colspan="' +
        colSpan +
        '" class="empty-state-msg">Henüz direnç eklenmedi.</td></tr>';
      dom.tableFoot.innerHTML = '';
      return;
    }

    dom.tableBody.innerHTML = analysis.resistorMetrics
      .map(function (m) {
        var rowCls = [];
        if (m.isShortedOut) rowCls.push('is-shorted-out');
        if (state.hoveredId === m.id) rowCls.push('is-hovered');

        var statusPill = '';
        if (m.isShortCircuit) {
          statusPill = ' <span class="tag tag-accent">Köprü</span>';
        } else if (m.isShortedOut && analysis.hasSource) {
          statusPill = ' <span class="tag">Şönt</span>';
        }

        var vText = !analysis.hasSource ? '—' : Engine.formatVoltage(m.voltage);
        var iText = !analysis.hasSource
          ? '—'
          : analysis.isSourceShorted && m.isShortCircuit
          ? '∞'
          : Engine.formatCurrent(m.current);
        var pText = !analysis.hasSource
          ? '—'
          : analysis.isSourceShorted && m.isShortCircuit
          ? '—'
          : Engine.formatPower(m.power);

        var rating = m.powerRating;
        var fillCls = 'power-bar-fill';
        var ratingHtml = '<span class="tag">—</span>';

        if (analysis.hasSource && rating && rating.status !== 'none') {
          if (rating.status === 'overload') {
            fillCls += ' is-overload';
            ratingHtml =
              '<span class="tag tag-danger" title="Nominal kılıf sınırı aşıldı!">Aşırı Yük · ' +
              escapeHtml(rating.recommendedLabel) +
              '</span>';
          } else if (rating.status === 'derating') {
            ratingHtml =
              '<span class="tag tag-accent" title="%50 güvenli çalışma sınırı aşıldı">Öneri: ' +
              escapeHtml(rating.recommendedLabel) +
              '</span>';
          } else {
            ratingHtml =
              '<span class="tag tag-success" title="%50 derating içinde güvenli">' +
              escapeHtml(rating.recommendedLabel) +
              '</span>';
          }
        }

        var pct = m.sharePercent !== null ? Math.min(100, Math.max(0, m.sharePercent)) : null;
        var barHtml =
          pct === null
            ? '<span style="color:var(--text-muted)">—</span>'
            : '<div class="power-bar-cell">' +
              '<div class="power-bar-track"><div class="' +
              fillCls +
              '" style="width:' +
              pct.toFixed(1) +
              '%"></div></div>' +
              '<span class="power-pct">' +
              pct.toFixed(1) +
              '%</span></div>';

        return (
          '<tr data-node-id="' +
          escapeHtml(m.id) +
          '" class="' +
          rowCls.join(' ') +
          '">' +
          '<td>' +
          renderSymHtml(m.sym) +
          statusPill +
          '</td>' +
          '<td class="num">' +
          escapeHtml(Engine.formatResistance(m.resistanceOhms)) +
          '</td>' +
          '<td class="num dc-only-col">' +
          escapeHtml(vText) +
          '</td>' +
          '<td class="num dc-only-col">' +
          escapeHtml(iText) +
          '</td>' +
          '<td class="num dc-only-col">' +
          escapeHtml(pText) +
          '</td>' +
          '<td class="bar-col dc-only-col">' +
          barHtml +
          '</td>' +
          '<td class="dc-only-col power-limit-col">' +
          ratingHtml +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    if (analysis.hasSource && !analysis.isSourceShorted && !analysis.isEmpty) {
      var sumPower = analysis.resistorMetrics.reduce(function (acc, item) {
        return acc + (item.power || 0);
      }, 0);
      dom.tableFoot.innerHTML =
        '<tr>' +
        '<td>Toplam</td>' +
        '<td class="num">' +
        escapeHtml(Engine.formatResistance(analysis.totalResistanceOhms)) +
        '</td>' +
        '<td class="num dc-only-col">' +
        escapeHtml(Engine.formatVoltage(analysis.sourceVoltage)) +
        '</td>' +
        '<td class="num dc-only-col">' +
        escapeHtml(Engine.formatCurrent(analysis.totalCurrentAmps)) +
        '</td>' +
        '<td class="num dc-only-col">' +
        escapeHtml(Engine.formatPower(sumPower)) +
        '</td>' +
        '<td class="bar-col dc-only-col"><span class="power-pct">100.0%</span></td>' +
        '<td class="dc-only-col power-limit-col"></td>' +
        '</tr>';
    } else if (!analysis.isEmpty) {
      dom.tableFoot.innerHTML =
        '<tr>' +
        '<td>Eşdeğer (' +
        renderSymHtml({ base: 'R', sub: 'eş' }) +
        ')</td>' +
        '<td class="num">' +
        escapeHtml(Engine.formatResistance(analysis.totalResistanceOhms)) +
        '</td>' +
        '<td class="dc-only-col"></td><td class="dc-only-col"></td><td class="dc-only-col"></td><td class="dc-only-col"></td><td class="dc-only-col power-limit-col"></td>' +
        '</tr>';
    } else {
      dom.tableFoot.innerHTML = '';
    }
  }

  function renderReductionSteps(analysis) {
    dom.stepsCountBadge.textContent = String(analysis.steps.length);

    if (analysis.steps.length === 0) {
      dom.stepsList.innerHTML =
        '<li class="empty-state-msg">İndirgeme adımlarını görmek için devreye direnç ekleyin.</li>';
      return;
    }

    var badgeMap = {
      series: { text: 'SERİ', itemCls: '' },
      parallel: { text: 'PARALEL', itemCls: '' },
      short: { text: 'KISA DEVRE', itemCls: 'is-short' },
      single: { text: 'TEK ELEMAN', itemCls: '' },
    };

    dom.stepsList.innerHTML = analysis.steps
      .map(function (step) {
        var b = badgeMap[step.type] || badgeMap.single;
        var numStr = step.stepNumber < 10 ? '0' + step.stepNumber : String(step.stepNumber);
        return (
          '<li class="step-item ' +
          b.itemCls +
          '" data-step-group-id="' +
          escapeHtml(step.groupId) +
          '">' +
          '<div class="step-top">' +
          '<div class="step-meta">' +
          '<span class="step-num">' +
          numStr +
          '</span>' +
          '<span class="step-op-label">' +
          b.text +
          '</span>' +
          '<span class="step-group-name">' +
          escapeHtml(step.groupName) +
          '</span>' +
          '</div>' +
          '<span class="step-result-pill num-mono">' +
          renderSymHtml(step.resultSym) +
          renderOpHtml('=') +
          renderValHtml(step.formattedResult) +
          '</span>' +
          '</div>' +
          '<div class="step-math-block">' +
          buildStepEquationsHtml(step) +
          '</div>' +
          (step.note ? '<div class="step-note">' + escapeHtml(step.note) + '</div>' : '') +
          '</li>'
        );
      })
      .join('');
  }

  /**
   * 3. Sekme: E12 / E24 Hedef Direnç Bulucu
   */
  function renderFinderResults() {
    var raw = dom.inputTargetOhms.value;
    var parsed = Engine.parseSmartResistanceInput(raw, 'Ω');
    var series = dom.selectESeries.value === 'E12' ? 'E12' : 'E24';

    if (!parsed || Engine.toOhms(parsed.value, parsed.unit) <= 0) {
      dom.finderParsedBadge.textContent = 'Geçersiz';
      state.finderCandidates = [];
      dom.finderResultsBody.innerHTML =
        '<tr><td colspan="6" class="empty-state-msg">Pozitif bir hedef direnç girin (ör. 3,35k veya 680).</td></tr>';
      return;
    }

    var targetOhms = Engine.toOhms(parsed.value, parsed.unit);
    dom.finderParsedBadge.textContent = Engine.formatResistance(targetOhms);

    var report = Engine.findStandardCombinations(targetOhms, series);
    state.finderCandidates = report.top5;

    if (report.top5.length === 0) {
      dom.finderResultsBody.innerHTML =
        '<tr><td colspan="6" class="empty-state-msg">Bu aralıkta standart eşleşme bulunamadı (1 Ω – 10 MΩ).</td></tr>';
      return;
    }

    var typeMeta = {
      single: { cls: 'tag', text: 'TEK' },
      series: { cls: 'tag', text: 'SERİ' },
      parallel: { cls: 'tag', text: 'PARALEL' },
    };

    dom.finderResultsBody.innerHTML = report.top5
      .map(function (c, idx) {
        var tm = typeMeta[c.type] || typeMeta.single;
        var comboHtml;
        if (c.type === 'single') {
          comboHtml = renderValHtml(Engine.formatResistance(c.values[0]));
        } else {
          var op = c.type === 'series' ? '+' : '∥';
          comboHtml =
            renderValHtml(Engine.formatResistance(c.values[0])) +
            renderOpHtml(op) +
            renderValHtml(Engine.formatResistance(c.values[1]));
        }

        var bandsHtml =
          '<div class="finder-bands-cell">' +
          c.colorBands
            .map(function (cb) {
              return Renderer.createColorBandSvg(cb);
            })
            .join('') +
          '</div>';

        var errSign = c.errorPercent > 0.0005 ? '+' : c.errorPercent < -0.0005 ? '−' : '';
        var errText = errSign + Math.abs(c.errorPercent).toFixed(2) + '%';
        var errCls =
          c.absErrorPercent < 1
            ? 'finder-err-good'
            : c.absErrorPercent <= 5
            ? 'finder-err-mid'
            : 'finder-err-high';

        return (
          '<tr>' +
          '<td><span class="' +
          tm.cls +
          '">' +
          tm.text +
          '</span></td>' +
          '<td>' +
          comboHtml +
          '</td>' +
          '<td>' +
          bandsHtml +
          '</td>' +
          '<td class="num"><strong>' +
          escapeHtml(c.formattedAchieved) +
          '</strong></td>' +
          '<td class="num"><span class="' +
          errCls +
          '">' +
          errText +
          '</span></td>' +
          '<td class="num"><button type="button" class="btn btn-xs btn-outline" data-apply-finder-idx="' +
          idx +
          '">Devreye Aktar</button></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function applyFinderCandidateToCircuit(index) {
    var cand = state.finderCandidates[index];
    if (!cand) return;

    var groupType = cand.type === 'parallel' ? 'parallel' : 'series';
    var groupName =
      cand.type === 'single'
        ? 'Standart Tek Direnç'
        : cand.type === 'series'
        ? 'Seri Eşleşme (' + dom.selectESeries.value + ')'
        : 'Paralel Eşleşme (' + dom.selectESeries.value + ')';

    var children = cand.values.map(function (ohms, idx) {
      var spec = Engine.ohmsToNodeValueUnit(ohms);
      return {
        id: nextId('r'),
        type: 'resistor',
        name: 'R' + (idx + 1),
        value: spec.value,
        unit: spec.unit,
      };
    });

    state.tree = {
      id: nextId('root'),
      type: groupType,
      name: groupName,
      children: children,
    };
    state.zoom = 1;

    saveToStorage();
    pushHistory();
    recalculateAndRenderOutputs();
    renderTreeEditor();
  }

  /**
   * Hover Senkronizasyonu: Direnç (Ağaç/SVG/Tablo) ve Adım → SVG Grup Vurgusu
   */
  function setHoveredResistor(nodeId) {
    if (state.hoveredId === nodeId) return;
    state.hoveredId = nodeId;

    var allTargets = document.querySelectorAll('[data-node-id]');
    for (var i = 0; i < allTargets.length; i++) {
      var elId = allTargets[i].getAttribute('data-node-id');
      allTargets[i].classList.toggle('is-hovered', Boolean(nodeId && elId === nodeId));
    }
  }

  function setHoveredGroup(groupId) {
    if (state.hoveredGroupId === groupId) return;
    state.hoveredGroupId = groupId;

    var svgGroups = dom.schematicCanvas.querySelectorAll('[data-group-id]');
    for (var i = 0; i < svgGroups.length; i++) {
      var gId = svgGroups[i].getAttribute('data-group-id');
      svgGroups[i].classList.toggle('is-step-hovered', Boolean(groupId && gId === groupId));
    }
  }

  /**
   * Şemadan Doğrudan Düzenleme: SVG'deki bir dirence tıklandığında sol ağaçtaki değer kutusuna odaklanır.
   */
  function focusResistorInTree(nodeId) {
    if (!nodeId) return;
    var row = dom.treeRoot.querySelector('.tree-resistor[data-node-id="' + nodeId + '"]');
    if (!row) return;

    row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    row.classList.remove('is-focused-from-svg');
    // Animasyonu tekrar tetiklemek için reflow
    void row.offsetWidth;
    row.classList.add('is-focused-from-svg');
    global.setTimeout(function () {
      row.classList.remove('is-focused-from-svg');
    }, 900);

    var valInput = row.querySelector('[data-field="value"]');
    if (valInput) {
      valInput.focus();
      valInput.select();
    }
  }

  /**
   * Sürükle-Bırak (Drag & Drop) Yardımcıları
   */
  function clearDragVisuals() {
    var els = dom.treeRoot.querySelectorAll(
      '.is-dragging, .is-drop-target, .drop-before, .drop-after'
    );
    for (var i = 0; i < els.length; i++) {
      els[i].classList.remove('is-dragging', 'is-drop-target', 'drop-before', 'drop-after');
    }
  }

  function resolveDropTarget(ev) {
    var draggedId = state.draggedId;
    if (!draggedId) return null;

    var draggedNode = findNodeById(state.tree, draggedId);
    if (!draggedNode) return null;

    // İmleç bir kardeş öğenin (direnç veya alt grup) üzerindeyse konum belirle
    var itemEl = ev.target.closest('.tree-resistor[data-node-id], .tree-group[data-drag-id]');
    if (itemEl && itemEl.getAttribute('data-drag-id') !== draggedId) {
      var itemId = itemEl.getAttribute('data-drag-id');
      var parentGroupEl = itemEl.parentElement
        ? itemEl.parentElement.closest('.tree-group[data-group-id]')
        : null;

      // Eğer hedef bir alt grubun başlığı/iç bölgesi ise doğrudan o grubun içine bırak
      if (
        itemEl.classList.contains('tree-group') &&
        !Engine.isDescendant(draggedNode, itemId)
      ) {
        var gRect = itemEl.getBoundingClientRect();
        var relY = ev.clientY - gRect.top;
        // Üst/alt 8px kenar dışındaysa grubun içine bırak
        if (relY > 8 && relY < gRect.height - 8) {
          return {
            groupEl: itemEl,
            groupId: itemId,
            insertIndex: -1,
            indicatorEl: null,
            position: 'inside',
          };
        }
      }

      if (parentGroupEl) {
        var parentGroupId = parentGroupEl.getAttribute('data-group-id');
        if (!Engine.isDescendant(draggedNode, parentGroupId)) {
          var parentNode = findNodeById(state.tree, parentGroupId);
          if (parentNode && Array.isArray(parentNode.children)) {
            var childIdx = -1;
            for (var c = 0; c < parentNode.children.length; c++) {
              if (parentNode.children[c].id === itemId) {
                childIdx = c;
                break;
              }
            }
            if (childIdx !== -1) {
              var rect = itemEl.getBoundingClientRect();
              var isAfter = ev.clientY > rect.top + rect.height / 2;
              return {
                groupEl: parentGroupEl,
                groupId: parentGroupId,
                insertIndex: isAfter ? childIdx + 1 : childIdx,
                indicatorEl: itemEl,
                position: isAfter ? 'after' : 'before',
              };
            }
          }
        }
      }
    }

    // Aksi hâlde en yakın grubun sonuna bırak
    var groupEl = ev.target.closest('.tree-group[data-group-id]');
    if (!groupEl) return null;
    var groupId = groupEl.getAttribute('data-group-id');
    if (Engine.isDescendant(draggedNode, groupId)) return null;

    return {
      groupEl: groupEl,
      groupId: groupId,
      insertIndex: -1,
      indicatorEl: null,
      position: 'inside',
    };
  }

  /**
   * Akıllı Direnç Girişini Uygula (Enter veya blur)
   */
  function commitSmartResistorInput(inputEl) {
    var id = inputEl.getAttribute('data-id');
    var node = findNodeById(state.tree, id);
    if (!node || node.type !== 'resistor') return;

    var raw = inputEl.value;
    var parsed = Engine.parseSmartResistanceInput(raw, node.unit);

    if (!parsed) {
      inputEl.value = String(node.value);
      inputEl.classList.add('is-invalid');
      global.setTimeout(function () {
        inputEl.classList.remove('is-invalid');
      }, 700);
      recalculateAndRenderOutputs();
      return;
    }

    inputEl.classList.remove('is-invalid');
    node.value = parsed.value;
    node.unit = parsed.unit;
    inputEl.value = String(parsed.value);

    var row = inputEl.closest('.tree-resistor');
    if (row) {
      var unitSelect = row.querySelector('[data-field="unit"]');
      if (unitSelect) {
        unitSelect.value = parsed.unit;
      }
    }

    saveToStorage();
    pushHistory();
    recalculateAndRenderOutputs();
  }

  function loadPreset(presetKey, recordHistory) {
    var preset = PRESETS[presetKey];
    if (!preset) return;

    state.tree = cloneData(preset.tree);
    state.sourceVoltageText = preset.sourceVoltageText;
    state.zoom = 1;
    dom.inputVs.value = state.sourceVoltageText;

    saveToStorage();
    if (recordHistory !== false) {
      pushHistory();
    }
    recalculateAndRenderOutputs();
    renderTreeEditor();
    setDropdownOpen(false);
  }

  function resetToCleanStarter() {
    var clean = createCleanStarter();
    state.tree = clean.tree;
    state.sourceVoltageText = clean.sourceVoltageText;
    state.zoom = 1;
    dom.inputVs.value = '';

    saveToStorage();
    pushHistory();
    recalculateAndRenderOutputs();
    renderTreeEditor();
  }

  function fitOrResetZoom() {
    if (Math.abs(state.zoom - 1) > 0.01) {
      state.zoom = 1;
    } else {
      var svg = dom.schematicCanvas.querySelector('svg');
      if (svg) {
        var vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
        var naturalW = vb[2] || 0;
        var availW = dom.schematicViewport.clientWidth - 44;
        if (naturalW > availW && availW > 180) {
          state.zoom = Math.max(0.45, Math.floor((availW / naturalW) * 100) / 100);
        }
      }
    }
    recalculateAndRenderOutputs();
  }

  /**
   * Yerleşik Test Çekmecesi (Motor + Bağımsız SVG + tspan doğrulaması)
   */
  function runAndDisplaySelfTests() {
    var report = Engine.runSelfTests();

    var svgEl = dom.schematicCanvas.querySelector('svg');
    if (svgEl) {
      var builtSvg = Renderer.buildStandaloneSvgString(svgEl);
      var svgStandaloneOk =
        Boolean(builtSvg && builtSvg.svgString) &&
        builtSvg.svgString.indexOf('<svg') !== -1 &&
        builtSvg.svgString.indexOf('<style') !== -1 &&
        builtSvg.svgString.indexOf('<tspan') !== -1 &&
        builtSvg.svgString.indexOf('var(--') === -1;
      report.results.push({
        name: 'Bağımsız SVG çıktısı (<tspan> korunur, sıfır var(--...))',
        pass: svgStandaloneOk,
        detail: svgStandaloneOk ? 'OK' : 'SVG içinde çözülmemiş değişken veya eksik tspan',
      });
      report.total += 1;
      if (svgStandaloneOk) {
        report.passed += 1;
      } else {
        report.allPassed = false;
      }
    }

    setTestDrawerOpen(true);
    dom.testSummaryTitle.innerHTML = report.allPassed
      ? '<span class="tag tag-success">TÜM TESTLER GEÇTİ</span> ' +
        report.passed +
        ' / ' +
        report.total +
        ' doğrulama başarılı'
      : '<span class="tag tag-danger">HATA</span> ' +
        report.passed +
        ' / ' +
        report.total +
        ' doğrulama geçti';

    dom.testResultsList.innerHTML = report.results
      .map(function (r) {
        return (
          '<li><span>' +
          escapeHtml(r.name) +
          '</span><span class="tag ' +
          (r.pass ? 'tag-success' : 'tag-danger') +
          '">' +
          (r.pass ? '✓ Geçti' : '✕ ' + escapeHtml(r.detail)) +
          '</span></li>'
        );
      })
      .join('');
    return report;
  }

  /**
   * Olay Dinleyicileri
   */
  function bindEvents() {
    // Örnek Yükle açılır menüsü
    dom.btnPresetToggle.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setDropdownOpen(!state.presetMenuOpen);
    });

    dom.presetMenu.addEventListener('click', function (ev) {
      var item = ev.target.closest('[data-preset]');
      if (item) {
        loadPreset(item.getAttribute('data-preset'), true);
      }
    });

    document.addEventListener('click', function (ev) {
      if (state.presetMenuOpen && !dom.presetDropdown.contains(ev.target)) {
        setDropdownOpen(false);
      }
    });

    // Üst çubuk eylemleri
    dom.btnReset.addEventListener('click', resetToCleanStarter);
    dom.btnUndo.addEventListener('click', undo);
    dom.btnRedo.addEventListener('click', redo);

    dom.btnThemeToggle.addEventListener('click', function () {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    dom.btnRunTests.addEventListener('click', function () {
      if (!state.testDrawerOpen) {
        runAndDisplaySelfTests();
      } else {
        setTestDrawerOpen(false);
      }
    });

    dom.btnCloseTests.addEventListener('click', function () {
      setTestDrawerOpen(false);
    });

    // Klavye kısayolları
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        setDropdownOpen(false);
        return;
      }

      var isMod = ev.ctrlKey || ev.metaKey;
      if (!isMod || ev.altKey) return;

      var lower = ev.key.toLowerCase();
      if (lower === 'z' && !ev.shiftKey) {
        ev.preventDefault();
        undo();
      } else if (lower === 'y' || (lower === 'z' && ev.shiftKey)) {
        ev.preventDefault();
        redo();
      }
    });

    // Kompakt DC Kaynak Girişi (Vs)
    dom.inputVs.addEventListener('input', function () {
      var raw = dom.inputVs.value;
      var parsed = parseSourceVoltageText(raw);
      if (raw.trim() === '') {
        state.sourceVoltageText = '';
        dom.inputVs.classList.remove('is-invalid');
        saveToStorage();
        recalculateAndRenderOutputs();
      } else if (!Number.isNaN(parsed)) {
        state.sourceVoltageText = raw.trim().replace(',', '.');
        dom.inputVs.classList.remove('is-invalid');
        saveToStorage();
        recalculateAndRenderOutputs();
      } else {
        dom.inputVs.classList.add('is-invalid');
      }
    });

    function commitVsInput() {
      var raw = dom.inputVs.value.trim();
      if (raw === '') {
        state.sourceVoltageText = '';
        dom.inputVs.value = '';
        dom.inputVs.classList.remove('is-invalid');
      } else {
        var parsed = parseSourceVoltageText(raw);
        if (Number.isNaN(parsed)) {
          dom.inputVs.value = state.sourceVoltageText;
          dom.inputVs.classList.remove('is-invalid');
        } else {
          state.sourceVoltageText = String(parsed);
          dom.inputVs.value = state.sourceVoltageText;
          dom.inputVs.classList.remove('is-invalid');
        }
      }
      saveToStorage();
      pushHistory();
      recalculateAndRenderOutputs();
    }

    dom.inputVs.addEventListener('blur', commitVsInput);
    dom.inputVs.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitVsInput();
        dom.inputVs.blur();
      }
    });

    dom.btnClearVs.addEventListener('click', function () {
      state.sourceVoltageText = '';
      dom.inputVs.value = '';
      dom.inputVs.classList.remove('is-invalid');
      saveToStorage();
      pushHistory();
      recalculateAndRenderOutputs();
    });

    // Kılıf Sınırı Seçicisi (Kapalı / 1/8 W .. 2 W)
    dom.selectPowerLimit.addEventListener('change', function () {
      var rawVal = dom.selectPowerLimit.value;
      if (rawVal === 'none') {
        state.powerPackageWatts = null;
      } else {
        var val = parseFloat(rawVal);
        if (!Number.isFinite(val) || val <= 0) return;
        state.powerPackageWatts = val;
      }
      saveToStorage();
      pushHistory();
      recalculateAndRenderOutputs();
    });

    // Renk Bandı Toleransı (%5 4-bant / %1 5-bant)
    document.addEventListener('click', function (ev) {
      var tolBtn = ev.target.closest('[data-tolerance]');
      if (tolBtn) {
        applyBandTolerance(tolBtn.getAttribute('data-tolerance'));
        updateTreeLiveReadouts(state.lastAnalysis);
      }
    });

    // Ağaç içi yapısal eylemler
    dom.treeRoot.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var targetId = btn.getAttribute('data-id');

      if (action === 'toggle-type') {
        var grp = findNodeById(state.tree, targetId);
        if (grp && (grp.type === 'series' || grp.type === 'parallel')) {
          grp.type = grp.type === 'series' ? 'parallel' : 'series';
          saveToStorage();
          pushHistory();
          recalculateAndRenderOutputs();
          renderTreeEditor();
        }
      } else if (action === 'add-resistor') {
        var parentGrp = findNodeById(state.tree, targetId);
        if (parentGrp && Array.isArray(parentGrp.children)) {
          parentGrp.children.push({
            id: nextId('r'),
            type: 'resistor',
            name: getNextResistorName(state.tree),
            value: 1,
            unit: 'kΩ',
          });
          saveToStorage();
          pushHistory();
          recalculateAndRenderOutputs();
          renderTreeEditor();
        }
      } else if (action === 'add-series' || action === 'add-parallel') {
        var targetGrp = findNodeById(state.tree, targetId);
        if (targetGrp && Array.isArray(targetGrp.children)) {
          var isSeries = action === 'add-series';
          var gIndex = countGroups(state.tree);
          var rName1 = getNextResistorName(state.tree);
          var newGroup = {
            id: nextId('g'),
            type: isSeries ? 'series' : 'parallel',
            name: (isSeries ? 'Seri Grup ' : 'Paralel Kol ') + gIndex,
            children: [
              { id: nextId('r'), type: 'resistor', name: rName1, value: 1, unit: 'kΩ' },
            ],
          };
          targetGrp.children.push(newGroup);
          newGroup.children.push({
            id: nextId('r'),
            type: 'resistor',
            name: getNextResistorName(state.tree),
            value: 1,
            unit: 'kΩ',
          });
          saveToStorage();
          pushHistory();
          recalculateAndRenderOutputs();
          renderTreeEditor();
        }
      } else if (action === 'delete-node') {
        if (targetId !== state.tree.id) {
          deleteNodeById(state.tree, targetId);
          if (state.hoveredId === targetId) state.hoveredId = null;
          saveToStorage();
          pushHistory();
          recalculateAndRenderOutputs();
          renderTreeEditor();
        }
      }
    });

    // Ağaç içi metin ve akıllı değer girişleri
    dom.treeRoot.addEventListener('input', function (ev) {
      var field = ev.target.getAttribute('data-field');
      var id = ev.target.getAttribute('data-id');
      if (!field || !id) return;

      var node = findNodeById(state.tree, id);
      if (!node || node.type !== 'resistor') return;

      if (field === 'name') {
        node.name = ev.target.value.trim() || 'R';
        saveToStorage();
        recalculateAndRenderOutputs();
      } else if (field === 'value') {
        var trimmed = ev.target.value.trim();
        var plainNumMatch = /^(\d+(?:[.,]\d+)?|[.,]\d+)$/.exec(trimmed);
        if (plainNumMatch) {
          var v = parseFloat(trimmed.replace(',', '.'));
          if (Number.isFinite(v) && v >= 0) {
            node.value = v;
            ev.target.classList.remove('is-invalid');
            saveToStorage();
            recalculateAndRenderOutputs();
          }
        }
      }
    });

    dom.treeRoot.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      var field = ev.target.getAttribute('data-field');
      if (field === 'value') {
        ev.preventDefault();
        commitSmartResistorInput(ev.target);
        ev.target.blur();
      } else if (field === 'name') {
        ev.preventDefault();
        pushHistory();
        ev.target.blur();
      }
    });

    dom.treeRoot.addEventListener(
      'blur',
      function (ev) {
        var field = ev.target.getAttribute('data-field');
        if (field === 'value') {
          commitSmartResistorInput(ev.target);
        } else if (field === 'name') {
          saveToStorage();
          pushHistory();
        }
      },
      true
    );

    dom.treeRoot.addEventListener('change', function (ev) {
      var field = ev.target.getAttribute('data-field');
      var id = ev.target.getAttribute('data-id');
      if (field !== 'unit' || !id) return;

      var node = findNodeById(state.tree, id);
      if (!node || node.type !== 'resistor') return;
      node.unit = ev.target.value;
      saveToStorage();
      pushHistory();
      recalculateAndRenderOutputs();
    });

    // Direnç hover senkronizasyonu (Ağaç, SVG, Tablo)
    function attachHoverSync(container) {
      container.addEventListener('mouseover', function (ev) {
        var target = ev.target.closest('[data-node-id]');
        setHoveredResistor(target ? target.getAttribute('data-node-id') : null);
      });
      container.addEventListener('mouseleave', function () {
        setHoveredResistor(null);
      });
    }

    attachHoverSync(dom.treeRoot);
    attachHoverSync(dom.schematicCanvas);
    attachHoverSync(dom.tableBody);

    // Şemadan Doğrudan Düzenleme: SVG direncine tıklayınca sol ağaçtaki değer kutusuna odaklan
    dom.schematicCanvas.addEventListener('click', function (ev) {
      var resEl = ev.target.closest('.svg-resistor[data-node-id]');
      if (resEl) {
        focusResistorInTree(resEl.getAttribute('data-node-id'));
      }
    });

    // Sürükle-Bırak (Drag & Drop) olayları — input/select metin seçimine engel olmadan
    dom.treeRoot.addEventListener('mousedown', function (ev) {
      var interactive = ev.target.closest('input, select, button');
      var dragItem = ev.target.closest('[data-drag-id]');
      if (dragItem && interactive) {
        dragItem.setAttribute('draggable', 'false');
        var restore = function () {
          dragItem.setAttribute('draggable', 'true');
          document.removeEventListener('mouseup', restore);
        };
        document.addEventListener('mouseup', restore);
      }
    });

    dom.treeRoot.addEventListener('dragstart', function (ev) {
      if (ev.target.closest('input, select, button')) {
        ev.preventDefault();
        return;
      }
      var dragEl = ev.target.closest('[data-drag-id]');
      if (!dragEl) return;
      ev.stopPropagation();

      var dragId = dragEl.getAttribute('data-drag-id');
      state.draggedId = dragId;
      dragEl.classList.add('is-dragging');
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', dragId);
      }
    });

    dom.treeRoot.addEventListener('dragover', function (ev) {
      if (!state.draggedId) return;
      var target = resolveDropTarget(ev);
      clearDragVisuals();

      var draggedEl = dom.treeRoot.querySelector('[data-drag-id="' + state.draggedId + '"]');
      if (draggedEl) draggedEl.classList.add('is-dragging');

      if (!target) return;
      ev.preventDefault();
      if (ev.dataTransfer) {
        ev.dataTransfer.dropEffect = 'move';
      }

      target.groupEl.classList.add('is-drop-target');
      if (target.indicatorEl && target.position === 'before') {
        target.indicatorEl.classList.add('drop-before');
      } else if (target.indicatorEl && target.position === 'after') {
        target.indicatorEl.classList.add('drop-after');
      }
    });

    dom.treeRoot.addEventListener('drop', function (ev) {
      if (!state.draggedId) return;
      ev.preventDefault();
      ev.stopPropagation();

      var target = resolveDropTarget(ev);
      var draggedId = state.draggedId;
      state.draggedId = null;
      clearDragVisuals();

      if (!target) return;
      var moved = Engine.moveNodeInTree(
        state.tree,
        draggedId,
        target.groupId,
        target.insertIndex
      );
      if (moved) {
        saveToStorage();
        pushHistory();
        recalculateAndRenderOutputs();
        renderTreeEditor();
      }
    });

    dom.treeRoot.addEventListener('dragend', function () {
      state.draggedId = null;
      clearDragVisuals();
    });

    // Adım adım çözüm hover -> SVG grup vurgusu
    dom.stepsList.addEventListener('mouseover', function (ev) {
      var stepItem = ev.target.closest('[data-step-group-id]');
      setHoveredGroup(stepItem ? stepItem.getAttribute('data-step-group-id') : null);
    });
    dom.stepsList.addEventListener('mouseleave', function () {
      setHoveredGroup(null);
    });

    // Gömülü Yüzen SVG Kontrolleri
    dom.btnZoomIn.addEventListener('click', function () {
      state.zoom = Math.min(2, Math.round((state.zoom + 0.15) * 100) / 100);
      recalculateAndRenderOutputs();
    });

    dom.btnZoomOut.addEventListener('click', function () {
      state.zoom = Math.max(0.45, Math.round((state.zoom - 0.15) * 100) / 100);
      recalculateAndRenderOutputs();
    });

    dom.btnZoomFit.addEventListener('click', fitOrResetZoom);

    dom.btnToggleSymbol.addEventListener('click', function () {
      applySymbolStandard(state.symbolStandard === 'IEC' ? 'ANSI' : 'IEC');
      recalculateAndRenderOutputs();
    });

    dom.btnToggleSvgMetrics.addEventListener('click', function () {
      state.showSvgMetrics = !state.showSvgMetrics;
      recalculateAndRenderOutputs();
    });

    dom.btnExportSvg.addEventListener('click', function () {
      var svgEl = dom.schematicCanvas.querySelector('svg');
      if (svgEl) {
        Renderer.exportSvg(svgEl, 'devre-semasi.svg');
      }
    });

    dom.btnExportPng.addEventListener('click', function () {
      var svgEl = dom.schematicCanvas.querySelector('svg');
      if (svgEl) {
        Renderer.exportPng(svgEl, 'devre-semasi.png', 2);
      }
    });

    // Üç Sekmeli Alt Panel
    dom.tabBtnSteps.addEventListener('click', function () {
      setActiveTab('steps');
    });
    dom.tabBtnTable.addEventListener('click', function () {
      setActiveTab('table');
    });
    dom.tabBtnFinder.addEventListener('click', function () {
      setActiveTab('finder');
    });

    // E12 / E24 Hedef Direnç Bulucu olayları
    dom.inputTargetOhms.addEventListener('input', renderFinderResults);
    dom.selectESeries.addEventListener('change', renderFinderResults);
    dom.btnUseCurrentReq.addEventListener('click', function () {
      var analysis = state.lastAnalysis;
      if (
        !analysis ||
        analysis.isEmpty ||
        analysis.totalResistanceOhms === null ||
        analysis.totalResistanceOhms <= 0
      ) {
        return;
      }
      dom.inputTargetOhms.value = formatOhmsForSmartInput(analysis.totalResistanceOhms);
      renderFinderResults();
    });
    dom.finderResultsBody.addEventListener('click', function (ev) {
      var applyBtn = ev.target.closest('[data-apply-finder-idx]');
      if (applyBtn) {
        var idx = parseInt(applyBtn.getAttribute('data-apply-finder-idx'), 10);
        applyFinderCandidateToCircuit(idx);
      }
    });

    bindSplitterEvents();
  }

  function init() {
    cacheDom();
    loadInitialPreferences();
    bindEvents();

    var restored = loadFromStorage();
    if (restored) {
      state.tree = restored.tree;
      state.sourceVoltageText = restored.sourceVoltageText;
      state.powerPackageWatts = restored.powerPackageWatts;
    } else {
      state.tree = cloneData(PRESETS['voltage-divider'].tree);
      state.sourceVoltageText = PRESETS['voltage-divider'].sourceVoltageText;
      state.powerPackageWatts = 0.25;
    }

    dom.inputVs.value = state.sourceVoltageText;
    dom.selectPowerLimit.value =
      state.powerPackageWatts === null ? 'none' : String(state.powerPackageWatts);
    setActiveTab('steps');
    pushHistory();
    recalculateAndRenderOutputs();
    renderTreeEditor();
    renderFinderResults();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  CircuitApp.App = {
    getState: function () {
      return state;
    },
    getHistoryInfo: function () {
      return { length: history.stack.length, index: history.index };
    },
    undo: undo,
    redo: redo,
    loadPreset: function (key) {
      loadPreset(key, true);
    },
    reset: resetToCleanStarter,
    setActiveTab: setActiveTab,
    runSelfTests: runAndDisplaySelfTests,
    exportSvg: function (skipDownload) {
      var svgEl = dom.schematicCanvas.querySelector('svg');
      return Renderer.exportSvg(svgEl, 'devre-semasi.svg', skipDownload);
    },
    exportPng: function (skipDownload) {
      var svgEl = dom.schematicCanvas.querySelector('svg');
      return Renderer.exportPng(svgEl, 'devre-semasi.png', 2, skipDownload);
    },
  };
})(window);
