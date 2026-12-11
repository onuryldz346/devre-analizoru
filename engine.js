(function (global) {
  'use strict';

  var CircuitApp = (global.CircuitApp = global.CircuitApp || {});

  var UNIT_MULTIPLIERS = {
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
    { factor: 1e-9, prefix: 'n' },
    { factor: 1e-12, prefix: 'p' },
  ];

  var POWER_PACKAGES = [
    { watts: 0.125, label: '1/8 W' },
    { watts: 0.25, label: '1/4 W' },
    { watts: 0.5, label: '1/2 W' },
    { watts: 1, label: '1 W' },
    { watts: 2, label: '2 W' },
    { watts: 5, label: '5 W' },
  ];

  var DIGIT_COLORS = [
    { digit: 0, name: 'Siyah', hex: '#1e293b', border: '#0f172a' },
    { digit: 1, name: 'Kahverengi', hex: '#7c2d12', border: '#5c1f0c' },
    { digit: 2, name: 'Kırmızı', hex: '#dc2626', border: '#991b1b' },
    { digit: 3, name: 'Turuncu', hex: '#f97316', border: '#c2410c' },
    { digit: 4, name: 'Sarı', hex: '#eab308', border: '#a16207' },
    { digit: 5, name: 'Yeşil', hex: '#16a34a', border: '#15803d' },
    { digit: 6, name: 'Mavi', hex: '#2563eb', border: '#1d4ed8' },
    { digit: 7, name: 'Mor', hex: '#7c3aed', border: '#5b21b6' },
    { digit: 8, name: 'Gri', hex: '#64748b', border: '#475569' },
    { digit: 9, name: 'Beyaz', hex: '#f8fafc', border: '#94a3b8' },
  ];

  var MULTIPLIER_COLORS = {
    '-2': { name: 'Gümüş', hex: '#94a3b8', border: '#64748b' },
    '-1': { name: 'Altın', hex: '#d4a017', border: '#a16207' },
    '0': DIGIT_COLORS[0],
    '1': DIGIT_COLORS[1],
    '2': DIGIT_COLORS[2],
    '3': DIGIT_COLORS[3],
    '4': DIGIT_COLORS[4],
    '5': DIGIT_COLORS[5],
    '6': DIGIT_COLORS[6],
    '7': DIGIT_COLORS[7],
    '8': DIGIT_COLORS[8],
    '9': DIGIT_COLORS[9],
  };

  var TOLERANCE_COLORS = {
    1: { name: 'Kahverengi', hex: '#7c2d12', border: '#5c1f0c', label: '%1' },
    2: { name: 'Kırmızı', hex: '#dc2626', border: '#991b1b', label: '%2' },
    5: { name: 'Altın', hex: '#d4a017', border: '#a16207', label: '%5' },
    10: { name: 'Gümüş', hex: '#94a3b8', border: '#64748b', label: '%10' },
  };

  var E_SERIES = {
    E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
    E24: [
      1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
      3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
    ],
  };

  var UNICODE_SUB_MAP = {
    '0': '₀',
    '1': '₁',
    '2': '₂',
    '3': '₃',
    '4': '₄',
    '5': '₅',
    '6': '₆',
    '7': '₇',
    '8': '₈',
    '9': '₉',
  };

  function toUnicodeSub(str) {
    return String(str)
      .split('')
      .map(function (ch) {
        return UNICODE_SUB_MAP[ch] || ch;
      })
      .join('');
  }

  /**
   * Direnç adını (ör. "R1", "R12", "R_yuk") { base, sub, indexNum } yapısına ayırır.
   */
  function parseSymbolParts(rawName) {
    var clean = String(rawName || 'R').trim().replace(/_/g, '');
    var numMatch = /^([A-Za-zÇĞİÖŞÜçğıöşü]+)(\d+)$/.exec(clean);
    if (numMatch) {
      return {
        base: numMatch[1],
        sub: numMatch[2],
        indexNum: numMatch[2],
      };
    }
    var rSuffix = /^(R)([A-Za-zÇĞİÖŞÜçğıöşü0-9]+)$/.exec(clean);
    if (rSuffix && clean.length > 1) {
      return {
        base: rSuffix[1],
        sub: rSuffix[2],
        indexNum: null,
      };
    }
    return {
      base: clean || 'R',
      sub: '',
      indexNum: null,
    };
  }

  function symbolToPlainText(sym) {
    if (!sym) return 'R';
    if (!sym.sub) return sym.base;
    if (/^\d+$/.test(sym.sub)) {
      return sym.base + toUnicodeSub(sym.sub);
    }
    return sym.base + sym.sub;
  }

  /**
   * Negatif veya geçersiz sayısal değerleri 0'a sabitler.
   */
  function sanitizeNonNegative(value) {
    var num = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(num) || num < 0) {
      return 0;
    }
    return num;
  }

  /**
   * Değer ve birimi Ohm (Ω) cinsine dönüştürür.
   */
  function toOhms(value, unit) {
    var cleanVal = sanitizeNonNegative(value);
    var mult = Object.prototype.hasOwnProperty.call(UNIT_MULTIPLIERS, unit)
      ? UNIT_MULTIPLIERS[unit]
      : 1;
    return cleanVal * mult;
  }

  /**
   * Ohm cinsindeki değeri ağaç düğümüne uygun { value, unit } çiftine dönüştürür.
   */
  function ohmsToNodeValueUnit(ohms) {
    var clean = sanitizeNonNegative(ohms);
    if (clean >= 1e6) {
      return { value: Number((clean / 1e6).toPrecision(4)), unit: 'MΩ' };
    }
    if (clean >= 1e3) {
      return { value: Number((clean / 1e3).toPrecision(4)), unit: 'kΩ' };
    }
    return { value: Number(clean.toPrecision(4)), unit: 'Ω' };
  }

  /**
   * Akıllı direnç girişini ayrıştırır (ör. "4,7k" -> { value: 4.7, unit: "kΩ" },
   * "2.2M" -> { value: 2.2, unit: "MΩ" }, "470r" -> { value: 470, unit: "Ω" }).
   * Negatif veya geçersiz girişlerde null döndürür.
   */
  function parseSmartResistanceInput(rawText, fallbackUnit) {
    var defaultUnit = Object.prototype.hasOwnProperty.call(UNIT_MULTIPLIERS, fallbackUnit)
      ? fallbackUnit
      : 'Ω';

    if (rawText === null || rawText === undefined) {
      return null;
    }

    var str = String(rawText).trim();
    if (!str) {
      return null;
    }

    if (str.charAt(0) === '-') {
      return null;
    }

    var normalized = str.replace(/\s+/g, '').replace(/,/g, '.');

    // Avrupa şematik notasyonu (ör. 4k7 -> 4.7 kΩ, 2M2 -> 2.2 MΩ, 4r7 -> 4.7 Ω)
    var euroMatch = /^(\d+)([kKmMrR])(\d+)$/.exec(normalized);
    if (euroMatch) {
      var euroVal = parseFloat(euroMatch[1] + '.' + euroMatch[3]);
      if (!Number.isFinite(euroVal) || euroVal < 0) return null;
      var euroCode = euroMatch[2].toLowerCase();
      var euroUnit = euroCode === 'k' ? 'kΩ' : euroCode === 'm' ? 'MΩ' : 'Ω';
      return { value: euroVal, unit: euroUnit };
    }

    var stdMatch = /^(\d+(?:\.\d+)?|\.\d+)(kΩ|kohm|k|MΩ|Mohm|M|mΩ|m|r|R|Ω|ohm)?$/i.exec(normalized);
    if (!stdMatch) {
      return null;
    }

    var parsedVal = parseFloat(stdMatch[1]);
    if (!Number.isFinite(parsedVal) || parsedVal < 0) {
      return null;
    }

    var suffixRaw = stdMatch[2] || '';
    var suffix = suffixRaw.toLowerCase();
    var unit = defaultUnit;

    if (suffix === 'k' || suffix === 'kω' || suffix === 'kohm') {
      unit = 'kΩ';
    } else if (suffix === 'm' || suffix === 'mω' || suffix === 'mohm') {
      unit = 'MΩ';
    } else if (suffix === 'r' || suffix === 'ω' || suffix === 'ohm') {
      unit = 'Ω';
    }

    return { value: parsedVal, unit: unit };
  }

  /**
   * Sayıları otomatik mühendislik notasyonuyla biçimlendirir (ör. 1500 Ω -> 1.50 kΩ).
   */
  function formatEngineering(value, baseUnit) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '—';
    }
    if (Math.abs(value) < 1e-15) {
      return '0 ' + baseUnit;
    }

    var sign = value < 0 ? '−' : '';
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
    if (scaled >= 100) {
      if (Math.abs(scaled - Math.round(scaled)) < 1e-6) {
        formatted = String(Math.round(scaled));
      } else {
        formatted = scaled.toFixed(1);
      }
    } else {
      formatted = scaled.toFixed(2);
    }

    return sign + formatted + ' ' + chosen.prefix + baseUnit;
  }

  function formatResistance(ohms) {
    return formatEngineering(ohms, 'Ω');
  }

  /**
   * Hedef Direnç Bulucu tablosu için yüksek hassasiyetli direnç gösterimi
   * (3 ondalık / en az 4 anlamlı rakam: ör. 3.351 kΩ, 249.58 Ω).
   */
  function formatResistancePrecise(ohms) {
    if (ohms === null || ohms === undefined || !Number.isFinite(ohms)) {
      return '—';
    }
    if (Math.abs(ohms) < 1e-15) {
      return '0 Ω';
    }

    var sign = ohms < 0 ? '−' : '';
    var abs = Math.abs(ohms);

    var chosen = SI_PREFIXES[SI_PREFIXES.length - 1];
    for (var i = 0; i < SI_PREFIXES.length; i++) {
      if (abs >= SI_PREFIXES[i].factor * 0.999999999) {
        chosen = SI_PREFIXES[i];
        break;
      }
    }

    var scaled = abs / chosen.factor;
    var decimals = scaled < 10 ? 3 : 2;
    return sign + scaled.toFixed(decimals) + ' ' + chosen.prefix + 'Ω';
  }

  function formatVoltage(volts) {
    return formatEngineering(volts, 'V');
  }

  function formatCurrent(amps) {
    return formatEngineering(amps, 'A');
  }

  function formatPower(watts) {
    return formatEngineering(watts, 'W');
  }

  /**
   * 4 Bant (%5/%10) ve 5 Bant (%1/%2) Direnç Renk Kodu Hesaplayıcısı.
   */
  function computeColorBands(ohms, tolerancePercent) {
    var tol = Number(tolerancePercent);
    if (!Object.prototype.hasOwnProperty.call(TOLERANCE_COLORS, tol)) {
      tol = 5;
    }
    var tolColor = TOLERANCE_COLORS[tol];
    var isFiveBand = tol === 1 || tol === 2;
    var bandCount = isFiveBand ? 5 : 4;

    if (ohms === null || ohms === undefined || !Number.isFinite(ohms) || ohms < 0) {
      return {
        kind: 'non-standard',
        bandCount: bandCount,
        tolerance: tol,
        bands: [],
        label: 'Standart dışı',
        tooltip: 'Geçersiz direnç değeri',
      };
    }

    // 0 Ω Köprü (Jumper) kenar durumu
    if (ohms === 0) {
      return {
        kind: 'jumper',
        bandCount: 1,
        tolerance: tol,
        bands: [
          {
            role: 'köprü',
            name: DIGIT_COLORS[0].name,
            hex: DIGIT_COLORS[0].hex,
            border: DIGIT_COLORS[0].border,
          },
        ],
        label: '0 Ω Köprü (Jumper)',
        tooltip: '0 Ω Köprü (Jumper) · Tek Siyah Bant',
      };
    }

    var minVal = isFiveBand ? 1 : 0.1;
    var maxVal = isFiveBand ? 999e9 : 99e9;
    if (ohms < minVal * 0.999 || ohms > maxVal * 1.001) {
      return {
        kind: 'non-standard',
        bandCount: bandCount,
        tolerance: tol,
        bands: [],
        label: 'Standart dışı',
        tooltip: 'Standart renk bandı aralığının dışında (' + formatResistance(ohms) + ')',
      };
    }

    var sigDigits = isFiveBand ? 3 : 2;
    var minInt = isFiveBand ? 100 : 10;
    var maxInt = isFiveBand ? 999 : 99;

    var expBase = Math.floor(Math.log10(ohms)) - (sigDigits - 1);
    var mantissa = Math.round(ohms / Math.pow(10, expBase));

    if (mantissa > maxInt) {
      mantissa = Math.round(mantissa / 10);
      expBase += 1;
    } else if (mantissa < minInt) {
      mantissa = Math.round(ohms / Math.pow(10, expBase - 1));
      expBase -= 1;
    }

    var reconstructed = mantissa * Math.pow(10, expBase);
    var relError = Math.abs(reconstructed - ohms) / ohms;

    if (
      mantissa < minInt ||
      mantissa > maxInt ||
      expBase < -2 ||
      expBase > 9 ||
      relError > 0.0025 ||
      !Object.prototype.hasOwnProperty.call(MULTIPLIER_COLORS, String(expBase))
    ) {
      return {
        kind: 'non-standard',
        bandCount: bandCount,
        tolerance: tol,
        bands: [],
        label: 'Standart dışı',
        tooltip:
          bandCount +
          ' bant (' +
          tolColor.label +
          ') ile tam temsil edilemiyor',
      };
    }

    var digitStr = String(mantissa);
    var bands = [];
    for (var i = 0; i < digitStr.length; i++) {
      var d = parseInt(digitStr.charAt(i), 10);
      var dc = DIGIT_COLORS[d];
      bands.push({
        role: 'basamak',
        name: dc.name,
        hex: dc.hex,
        border: dc.border,
      });
    }

    var mc = MULTIPLIER_COLORS[String(expBase)];
    bands.push({
      role: 'çarpan',
      name: mc.name,
      hex: mc.hex,
      border: mc.border,
    });

    bands.push({
      role: 'tolerans',
      name: tolColor.name,
      hex: tolColor.hex,
      border: tolColor.border,
    });

    var colorNames = bands.map(function (b) {
      return b.name;
    });

    return {
      kind: 'standard',
      bandCount: bandCount,
      tolerance: tol,
      bands: bands,
      colorNames: colorNames,
      label: colorNames.join(' · '),
      tooltip:
        bandCount +
        ' Bant (' +
        tolColor.label +
        '): ' +
        colorNames.join(' – '),
    };
  }

  /**
   * %50 güvenlik payı (derating: P_kılıf >= 2 · P_i) ile standart kılıf önerisi ve aşım durumu.
   */
  function evaluatePowerRating(powerWatts, selectedPackageWatts) {
    var limitW =
      typeof selectedPackageWatts === 'number' && selectedPackageWatts > 0
        ? selectedPackageWatts
        : 0.25;

    if (powerWatts === null || powerWatts === undefined || !Number.isFinite(powerWatts)) {
      return {
        recommendedLabel: '—',
        recommendedWatts: null,
        selectedWatts: limitW,
        status: 'none',
        deratingLimitWatts: limitW * 0.5,
      };
    }

    var p = Math.max(0, powerWatts);
    var requiredW = p * 2; // %50 derating
    var recommendedLabel = '> 5 W';
    var recommendedWatts = Infinity;

    for (var i = 0; i < POWER_PACKAGES.length; i++) {
      if (POWER_PACKAGES[i].watts + 1e-12 >= requiredW) {
        recommendedLabel = POWER_PACKAGES[i].label;
        recommendedWatts = POWER_PACKAGES[i].watts;
        break;
      }
    }

    var status = 'safe';
    if (p > limitW * (1 + 1e-9)) {
      status = 'overload';
    } else if (p > limitW * 0.5 * (1 + 1e-9)) {
      status = 'derating';
    }

    return {
      recommendedLabel: recommendedLabel,
      recommendedWatts: Number.isFinite(recommendedWatts) ? recommendedWatts : null,
      selectedWatts: limitW,
      deratingLimitWatts: limitW * 0.5,
      status: status,
    };
  }

  /**
   * E12 / E24 Hedef Direnç Bulucu: Tek, 2'li Seri ve 2'li Paralel en yakın standart kombinasyonlar.
   */
  function findStandardCombinations(targetOhms, seriesName) {
    var seriesKey = seriesName === 'E12' ? 'E12' : 'E24';
    var baseValues = E_SERIES[seriesKey];
    var tolerance = seriesKey === 'E12' ? 5 : 1;

    if (
      targetOhms === null ||
      targetOhms === undefined ||
      !Number.isFinite(targetOhms) ||
      targetOhms <= 0
    ) {
      return {
        series: seriesKey,
        targetOhms: targetOhms,
        top5: [],
        bestSingle: null,
        bestSeries: null,
        bestParallel: null,
      };
    }

    var targetDecade = Math.floor(Math.log10(targetOhms));
    var minDec = Math.max(0, targetDecade - 2);
    var maxDec = Math.min(7, targetDecade + 2);

    var pool = [];
    for (var dec = minDec; dec <= maxDec; dec++) {
      var mult = Math.pow(10, dec);
      for (var i = 0; i < baseValues.length; i++) {
        var val = Number((baseValues[i] * mult).toPrecision(4));
        if (val <= 10e6) {
          pool.push(val);
        }
      }
    }

    function makeCandidate(type, values, achievedOhms) {
      var errPct = ((achievedOhms - targetOhms) / targetOhms) * 100;
      return {
        type: type,
        values: values,
        achievedOhms: achievedOhms,
        formattedAchieved: formatResistancePrecise(achievedOhms),
        errorPercent: errPct,
        absErrorPercent: Math.abs(errPct),
        tolerance: tolerance,
        colorBands: values.map(function (v) {
          return computeColorBands(v, tolerance);
        }),
      };
    }

    var candidates = [];
    var bestSingle = null;
    var bestSeries = null;
    var bestParallel = null;

    // 1. Tek direnç adayları
    for (var s = 0; s < pool.length; s++) {
      var cSingle = makeCandidate('single', [pool[s]], pool[s]);
      candidates.push(cSingle);
      if (!bestSingle || cSingle.absErrorPercent < bestSingle.absErrorPercent) {
        bestSingle = cSingle;
      }
    }

    // 2. Seri (Ra + Rb) ve 3. Paralel (Ra ∥ Rb) adayları
    var typeRank = { single: 0, series: 1, parallel: 2 };
    var topSeries = [];
    var topParallel = [];

    function insertBounded(list, item, limit) {
      if (list.length < limit || item.absErrorPercent < list[list.length - 1].absErrorPercent) {
        list.push(item);
        list.sort(function (a, b) {
          return a.absErrorPercent - b.absErrorPercent;
        });
        if (list.length > limit) {
          list.length = limit;
        }
      }
    }

    for (var a = 0; a < pool.length; a++) {
      var ra = pool[a];
      for (var b = a; b < pool.length; b++) {
        var rb = pool[b];

        // Seri: Ra + Rb
        var sum = ra + rb;
        if (sum >= targetOhms * 0.8 && sum <= targetOhms * 1.2) {
          var cSer = makeCandidate('series', [ra, rb], sum);
          insertBounded(topSeries, cSer, 8);
        }

        // Paralel: (Ra * Rb) / (Ra + Rb)
        var par = (ra * rb) / (ra + rb);
        if (par >= targetOhms * 0.8 && par <= targetOhms * 1.2) {
          var cPar = makeCandidate('parallel', [ra, rb], par);
          insertBounded(topParallel, cPar, 8);
        }
      }
    }

    bestSeries = topSeries.length > 0 ? topSeries[0] : null;
    bestParallel = topParallel.length > 0 ? topParallel[0] : null;

    var combined = [bestSingle]
      .concat(topSeries)
      .concat(topParallel)
      .concat(candidates.slice().sort(function (x, y) {
        return x.absErrorPercent - y.absErrorPercent;
      }).slice(0, 3))
      .filter(Boolean);

    // Tekrarlı kombinasyonları ayıkla ve mutlak % hataya göre sırala
    var seen = {};
    var unique = [];
    for (var u = 0; u < combined.length; u++) {
      var item = combined[u];
      var key = item.type + ':' + item.values.join(',');
      if (!seen[key]) {
        seen[key] = true;
        unique.push(item);
      }
    }

    unique.sort(function (x, y) {
      var diff = x.absErrorPercent - y.absErrorPercent;
      if (Math.abs(diff) > 1e-6) return diff;
      return typeRank[x.type] - typeRank[y.type];
    });

    // En yakın tek standart direnci ("Tek") her zaman sonuç listesine dahil et
    var top5 = unique.slice(0, 5);
    if (bestSingle) {
      var hasSingle = top5.some(function (item) {
        return item.type === 'single';
      });
      if (!hasSingle) {
        top5 = unique.slice(0, 4).concat([bestSingle]);
      }
    }

    return {
      series: seriesKey,
      targetOhms: targetOhms,
      top5: top5,
      bestSingle: bestSingle,
      bestSeries: bestSeries,
      bestParallel: bestParallel,
    };
  }

  /**
   * Devre ağacının maksimum derinliğini hesaplar (kök = 1).
   */
  function getTreeDepth(node, currentDepth) {
    var depth = typeof currentDepth === 'number' ? currentDepth : 1;
    if (
      !node ||
      node.type === 'resistor' ||
      !Array.isArray(node.children) ||
      node.children.length === 0
    ) {
      return depth;
    }
    var maxChild = depth;
    for (var i = 0; i < node.children.length; i++) {
      var d = getTreeDepth(node.children[i], depth + 1);
      if (d > maxChild) {
        maxChild = d;
      }
    }
    return maxChild;
  }

  /**
   * Devre ağacındaki toplam direnç sayısını döndürür.
   */
  function countResistors(node) {
    if (!node) return 0;
    if (node.type === 'resistor') return 1;
    if (!Array.isArray(node.children)) return 0;
    var total = 0;
    for (var i = 0; i < node.children.length; i++) {
      total += countResistors(node.children[i]);
    }
    return total;
  }

  /**
   * targetId düğümünün ancestorNode altında (veya kendisine eşit) olup olmadığını kontrol eder.
   */
  function isDescendant(ancestorNode, targetId) {
    if (!ancestorNode || !targetId) return false;
    if (ancestorNode.id === targetId) return true;
    if (!Array.isArray(ancestorNode.children)) return false;
    for (var i = 0; i < ancestorNode.children.length; i++) {
      if (isDescendant(ancestorNode.children[i], targetId)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Bir direnci veya alt grubu güvenle başka bir gruba/sıraya taşır (döngü korumalı).
   */
  function moveNodeInTree(root, draggedId, targetGroupId, insertIndex) {
    if (!root || !draggedId || !targetGroupId) return false;
    if (draggedId === root.id || draggedId === targetGroupId) return false;

    var sourceParent = null;
    var sourceIndex = -1;
    var draggedNode = null;
    var targetGroup = null;

    function locate(node, parent, idx) {
      if (!node) return;
      if (node.id === draggedId) {
        draggedNode = node;
        sourceParent = parent;
        sourceIndex = idx;
      }
      if (node.id === targetGroupId) {
        targetGroup = node;
      }
      if (Array.isArray(node.children)) {
        for (var i = 0; i < node.children.length; i++) {
          locate(node.children[i], node, i);
        }
      }
    }

    locate(root, null, -1);

    if (!draggedNode || !sourceParent || !targetGroup || targetGroup.type === 'resistor') {
      return false;
    }

    // Bir grubu kendi alt grubunun içine taşımayı (döngü) engelle
    if (isDescendant(draggedNode, targetGroupId)) {
      return false;
    }

    if (!Array.isArray(targetGroup.children)) {
      targetGroup.children = [];
    }

    var idx =
      typeof insertIndex === 'number' && insertIndex >= 0
        ? insertIndex
        : targetGroup.children.length;

    // Aynı grup içinde değişmeyen pozisyona bırakmayı atla
    if (sourceParent.id === targetGroup.id && (idx === sourceIndex || idx === sourceIndex + 1)) {
      return false;
    }

    sourceParent.children.splice(sourceIndex, 1);
    if (sourceParent.id === targetGroup.id && sourceIndex < idx) {
      idx -= 1;
    }
    if (idx < 0) idx = 0;
    if (idx > targetGroup.children.length) idx = targetGroup.children.length;

    targetGroup.children.splice(idx, 0, draggedNode);
    return true;
  }

  /**
   * Özyinelemeli seri-paralel devre analizi, akıllı sembol adlandırma,
   * adım adım indirgeme ve opsiyonel DC kaynak + kılıf derating analizi.
   */
  function analyzeCircuit(root, sourceVoltage, options) {
    var opts = options || {};
    var powerPackageWatts =
      opts.powerPackageWatts === null
        ? null
        : typeof opts.powerPackageWatts === 'number' && opts.powerPackageWatts > 0
        ? opts.powerPackageWatts
        : 0.25;

    var steps = [];
    var nodeAnalysis = {};
    var resistorOrder = [];
    var shortCircuitMessages = [];
    var hasShortCircuit = false;
    var stepCounter = 0;
    var letterIdx = 0;
    var usedSubs = {};

    function addShortMessage(msg) {
      if (shortCircuitMessages.indexOf(msg) === -1) {
        shortCircuitMessages.push(msg);
      }
    }

    function nextLetterSub() {
      var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      var sub;
      do {
        if (letterIdx < alphabet.length) {
          sub = alphabet.charAt(letterIdx);
        } else {
          sub = 'G' + (letterIdx - alphabet.length + 1);
        }
        letterIdx += 1;
      } while (usedSubs[sub]);
      usedSubs[sub] = true;
      return sub;
    }

    /**
     * Akıllı grup eşdeğer sembolü seçer:
     * - Kök: { base: 'R', sub: 'eş' }
     * - 2-3 doğrudan numaralı direnç birleşimi: R1 + R2 -> { base: 'R', sub: '12' }
     * - İç içe / 4+ elemanlı bloklar: { base: 'R', sub: 'A' }, 'B', 'C'...
     */
    function allocateGroupSymbol(activeResults, isRoot) {
      if (isRoot) {
        return { base: 'R', sub: 'eş', isSimpleResistor: false };
      }

      var allSimpleNumbered =
        activeResults.length >= 2 &&
        activeResults.length <= 3 &&
        activeResults.every(function (c) {
          return (
            c.isSimpleResistor &&
            c.sym &&
            c.sym.indexNum &&
            c.sym.indexNum.length <= 2
          );
        });

      if (allSimpleNumbered) {
        var joined = activeResults
          .map(function (c) {
            return c.sym.indexNum;
          })
          .join('');
        if (!usedSubs[joined]) {
          usedSubs[joined] = true;
          return { base: 'R', sub: joined, isSimpleResistor: false };
        }
      }

      return { base: 'R', sub: nextLetterSub(), isSimpleResistor: false };
    }

    // 1. AŞAMA: Aşağıdan yukarıya (Bottom-Up) eşdeğer direnç indirgemesi
    function evaluateNode(node, isRoot) {
      if (!node) {
        return { eqOhms: null, isShort: false, sym: null, isSimpleResistor: false, node: null };
      }

      if (node.type === 'resistor') {
        var r = toOhms(node.value, node.unit);
        var isShort = r === 0;
        var rSym = parseSymbolParts(node.name);
        if (rSym.sub) {
          usedSubs[rSym.sub] = true;
        }
        if (isShort) {
          hasShortCircuit = true;
          addShortMessage(symbolToPlainText(rSym) + ' direnci 0 Ω (kısa devre) değerinde.');
        }

        nodeAnalysis[node.id] = {
          id: node.id,
          type: 'resistor',
          name: node.name,
          sym: rSym,
          equivalentOhms: r,
          voltage: null,
          current: null,
          power: null,
          powerRating: null,
          isShortCircuit: isShort,
          isShortedOut: false,
          isEmpty: false,
          symbol: symbolToPlainText(rSym),
        };
        resistorOrder.push(node);

        return {
          eqOhms: r,
          isShort: isShort,
          sym: rSym,
          isSimpleResistor: true,
          node: node,
        };
      }

      var children = Array.isArray(node.children) ? node.children : [];
      var activeResults = [];
      for (var i = 0; i < children.length; i++) {
        var res = evaluateNode(children[i], false);
        if (res.eqOhms !== null) {
          activeResults.push(res);
        }
      }

      if (activeResults.length === 0) {
        nodeAnalysis[node.id] = {
          id: node.id,
          type: node.type,
          name: node.name,
          sym: { base: 'R', sub: '' },
          equivalentOhms: null,
          voltage: null,
          current: null,
          power: null,
          powerRating: null,
          isShortCircuit: false,
          isShortedOut: false,
          isEmpty: true,
          symbol: node.name,
        };
        return { eqOhms: null, isShort: false, sym: null, isSimpleResistor: false, node: node };
      }

      // Tek elemanlı grup kenar durumu
      if (activeResults.length === 1) {
        var only = activeResults[0];
        var singleSym = isRoot ? { base: 'R', sub: 'eş' } : only.sym;

        nodeAnalysis[node.id] = {
          id: node.id,
          type: node.type,
          name: node.name,
          sym: singleSym,
          equivalentOhms: only.eqOhms,
          voltage: null,
          current: null,
          power: null,
          powerRating: null,
          isShortCircuit: only.isShort,
          isShortedOut: false,
          isEmpty: false,
          symbol: symbolToPlainText(singleSym),
        };

        stepCounter += 1;
        var singleMembers = [
          {
            sym: only.sym,
            ohms: only.eqOhms,
            formatted: formatResistance(only.eqOhms),
          },
        ];

        steps.push({
          id: 'step-' + stepCounter,
          stepNumber: stepCounter,
          type: only.isShort ? 'short' : 'single',
          groupId: node.id,
          groupName: node.name,
          resultSym: singleSym,
          resultSymbol: symbolToPlainText(singleSym),
          members: singleMembers,
          memberNames: [symbolToPlainText(only.sym)],
          formula: symbolToPlainText(singleSym) + ' = ' + symbolToPlainText(only.sym),
          substitution: formatResistance(only.eqOhms),
          resultOhms: only.eqOhms,
          formattedResult: formatResistance(only.eqOhms),
          isShortCircuit: only.isShort,
          note: 'Tek elemanlı grup doğrudan kendi elemanına eşdeğerdir.',
        });

        return {
          eqOhms: only.eqOhms,
          isShort: only.isShort,
          sym: singleSym,
          isSimpleResistor: only.isSimpleResistor,
          node: node,
        };
      }

      // İki veya daha fazla aktif alt eleman
      stepCounter += 1;
      var resultSym = allocateGroupSymbol(activeResults, isRoot);
      var resultText = symbolToPlainText(resultSym);
      var members = activeResults.map(function (c) {
        return {
          sym: c.sym,
          ohms: c.eqOhms,
          formatted: formatResistance(c.eqOhms),
        };
      });
      var memberNames = activeResults.map(function (c) {
        return symbolToPlainText(c.sym);
      });

      var eqOhms = 0;
      var groupIsShort = false;
      var formula = '';
      var substitution = '';
      var stepType = node.type;
      var note = '';

      if (node.type === 'series') {
        for (var s = 0; s < activeResults.length; s++) {
          eqOhms += activeResults[s].eqOhms;
        }
        groupIsShort = activeResults.every(function (c) {
          return c.eqOhms === 0;
        });

        formula = resultText + ' = ' + memberNames.join(' + ');
        substitution = members
          .map(function (m) {
            return m.formatted;
          })
          .join(' + ');

        if (groupIsShort) {
          stepType = 'short';
          hasShortCircuit = true;
          note = 'Seri koldaki tüm elemanlar 0 Ω olduğu için grup kısa devredir.';
          addShortMessage('"' + node.name + '" seri grubunun tüm elemanları 0 Ω (kısa devre).');
        }
      } else {
        var zeroBranches = activeResults.filter(function (c) {
          return c.eqOhms === 0;
        });

        if (zeroBranches.length > 0) {
          eqOhms = 0;
          groupIsShort = true;
          stepType = 'short';
          hasShortCircuit = true;

          var zeroNames = zeroBranches.map(function (z) {
            return symbolToPlainText(z.sym);
          });
          formula = resultText + ' = ' + memberNames.join(' ∥ ') + ' = 0 Ω';
          substitution = '0 Ω kısa devre kolu: ' + zeroNames.join(', ');
          note =
            'Paralel bağlı kollar arasında 0 Ω kısa devre bulunduğu için eşdeğer direnç 0 Ω olur ve diğer kollar şöntlenir.';
          addShortMessage(
            '"' +
              node.name +
              '" paralel grubunda 0 Ω kısa devre (' +
              zeroNames.join(', ') +
              ') bulunduğundan grup eşdeğeri 0 Ω.'
          );
        } else {
          var invSum = 0;
          for (var p = 0; p < activeResults.length; p++) {
            invSum += 1 / activeResults[p].eqOhms;
          }
          eqOhms = 1 / invSum;

          formula = resultText + ' = ' + memberNames.join(' ∥ ');
          substitution = members
            .map(function (m) {
              return m.formatted;
            })
            .join(' ∥ ');
        }
      }

      nodeAnalysis[node.id] = {
        id: node.id,
        type: node.type,
        name: node.name,
        sym: resultSym,
        equivalentOhms: eqOhms,
        voltage: null,
        current: null,
        power: null,
        powerRating: null,
        isShortCircuit: groupIsShort,
        isShortedOut: false,
        isEmpty: false,
        symbol: resultText,
      };

      steps.push({
        id: 'step-' + stepCounter,
        stepNumber: stepCounter,
        type: stepType,
        groupId: node.id,
        groupName: node.name,
        resultSym: resultSym,
        resultSymbol: resultText,
        members: members,
        memberNames: memberNames,
        formula: formula,
        substitution: substitution,
        resultOhms: eqOhms,
        formattedResult: formatResistance(eqOhms),
        isShortCircuit: groupIsShort,
        note: note,
      });

      return {
        eqOhms: eqOhms,
        isShort: groupIsShort,
        sym: resultSym,
        isSimpleResistor: false,
        node: node,
      };
    }

    var rootEval = evaluateNode(root, true);
    var totalResistanceOhms = rootEval.eqOhms;
    var isEmpty = totalResistanceOhms === null;

    var hasSource =
      sourceVoltage !== null &&
      sourceVoltage !== undefined &&
      sourceVoltage !== '' &&
      Number.isFinite(Number(sourceVoltage));

    var cleanSourceVoltage = hasSource ? sanitizeNonNegative(sourceVoltage) : null;
    var totalCurrentAmps = null;
    var totalPowerWatts = null;
    var isSourceShorted = false;

    // 2. AŞAMA: Yukarıdan aşağıya (Top-Down) DC Gerilim / Akım / Güç Dağılımı
    function distributeDC(node, voltage, current, isShortedOut) {
      if (!node) return;
      var info = nodeAnalysis[node.id];
      if (!info || info.isEmpty || info.equivalentOhms === null) return;

      var v = isShortedOut ? 0 : voltage;
      var i = isShortedOut ? 0 : current;
      var p = v !== null && i !== null ? i * i * info.equivalentOhms : null;

      info.voltage = v;
      info.current = i;
      info.power = p;
      info.powerRating =
        node.type === 'resistor' && powerPackageWatts !== null
          ? evaluatePowerRating(p, powerPackageWatts)
          : null;
      info.isShortedOut = Boolean(isShortedOut);

      if (node.type === 'resistor') {
        return;
      }

      var activeChildren = (node.children || []).filter(function (ch) {
        var chInfo = nodeAnalysis[ch.id];
        return chInfo && !chInfo.isEmpty && chInfo.equivalentOhms !== null;
      });

      if (activeChildren.length === 0) return;

      if (node.type === 'series') {
        for (var s = 0; s < activeChildren.length; s++) {
          var sChild = activeChildren[s];
          var sInfo = nodeAnalysis[sChild.id];
          var childI = isShortedOut ? 0 : i;
          var childV = childI !== null ? childI * sInfo.equivalentOhms : null;
          distributeDC(sChild, childV, childI, isShortedOut);
        }
      } else {
        var zeroChildren = activeChildren.filter(function (ch) {
          return nodeAnalysis[ch.id].equivalentOhms === 0;
        });

        if (zeroChildren.length > 0) {
          var shareI = isShortedOut ? 0 : i !== null ? i / zeroChildren.length : null;
          for (var z = 0; z < activeChildren.length; z++) {
            var pChild = activeChildren[z];
            var pInfo = nodeAnalysis[pChild.id];
            if (pInfo.equivalentOhms === 0) {
              distributeDC(pChild, 0, shareI, isShortedOut);
            } else {
              distributeDC(pChild, 0, 0, true);
            }
          }
        } else {
          for (var k = 0; k < activeChildren.length; k++) {
            var nChild = activeChildren[k];
            var nInfo = nodeAnalysis[nChild.id];
            var cV = isShortedOut ? 0 : v;
            var cI = isShortedOut ? 0 : cV !== null ? cV / nInfo.equivalentOhms : null;
            distributeDC(nChild, cV, cI, isShortedOut);
          }
        }
      }
    }

    if (hasSource && !isEmpty) {
      if (totalResistanceOhms === 0) {
        if (cleanSourceVoltage > 0) {
          isSourceShorted = true;
          hasShortCircuit = true;
          totalCurrentAmps = null;
          totalPowerWatts = null;
          addShortMessage(
            'Kaynak Kısa Devre! Toplam eşdeğer direnç 0 Ω iken ' +
              formatVoltage(cleanSourceVoltage) +
              ' gerilim kaynağı doğrudan kısa devre olur (akım sınırsızdır).'
          );
          distributeDC(root, 0, null, false);
        } else {
          totalCurrentAmps = 0;
          totalPowerWatts = 0;
          distributeDC(root, 0, 0, false);
        }
      } else {
        totalCurrentAmps = cleanSourceVoltage / totalResistanceOhms;
        totalPowerWatts = cleanSourceVoltage * totalCurrentAmps;
        distributeDC(root, cleanSourceVoltage, totalCurrentAmps, false);
      }
    }

    var overloadCount = 0;
    var deratingCount = 0;

    var resistorMetrics = resistorOrder.map(function (rNode) {
      var info = nodeAnalysis[rNode.id];
      var sharePercent = null;
      if (
        totalPowerWatts !== null &&
        totalPowerWatts > 0 &&
        info.power !== null &&
        Number.isFinite(info.power)
      ) {
        sharePercent = (info.power / totalPowerWatts) * 100;
      } else if (totalPowerWatts === 0 && info.power === 0) {
        sharePercent = 0;
      }

      if (info.powerRating) {
        if (info.powerRating.status === 'overload') overloadCount += 1;
        else if (info.powerRating.status === 'derating') deratingCount += 1;
      }

      return {
        id: rNode.id,
        name: rNode.name,
        sym: info.sym,
        resistanceOhms: info.equivalentOhms,
        voltage: info.voltage,
        current: info.current,
        power: info.power,
        powerRating: info.powerRating,
        isShortCircuit: info.isShortCircuit,
        isShortedOut: info.isShortedOut,
        sharePercent: sharePercent,
      };
    });

    return {
      totalResistanceOhms: totalResistanceOhms,
      sourceVoltage: cleanSourceVoltage,
      hasSource: hasSource,
      powerPackageWatts: powerPackageWatts,
      totalCurrentAmps: totalCurrentAmps,
      totalPowerWatts: totalPowerWatts,
      hasShortCircuit: hasShortCircuit,
      isSourceShorted: isSourceShorted,
      overloadCount: overloadCount,
      deratingCount: deratingCount,
      isEmpty: isEmpty,
      shortCircuitMessages: shortCircuitMessages,
      steps: steps,
      resistorMetrics: resistorMetrics,
      nodeAnalysis: nodeAnalysis,
      maxDepth: getTreeDepth(root, 1),
      resistorCount: resistorOrder.length,
    };
  }

  /**
   * Yerleşik doğrulama testleri
   */
  function runSelfTests() {
    var results = [];

    function assertClose(actual, expected, tol, label) {
      var pass =
        typeof actual === 'number' &&
        Number.isFinite(actual) &&
        Math.abs(actual - expected) <= tol;
      results.push({
        name: label,
        pass: pass,
        detail: pass ? 'OK' : 'Beklenen: ' + expected + ', Gelen: ' + actual,
      });
    }

    function assertTrue(condition, label, detail) {
      results.push({
        name: label,
        pass: Boolean(condition),
        detail: condition ? 'OK' : detail || 'Koşul sağlanmadı',
      });
    }

    // Test 1: İki adet 10 kΩ paralel -> 5 kΩ
    var t1 = analyzeCircuit({
      id: 'root',
      type: 'parallel',
      name: 'Paralel Test',
      children: [
        { id: 'r1', type: 'resistor', name: 'R1', value: 10, unit: 'kΩ' },
        { id: 'r2', type: 'resistor', name: 'R2', value: 10, unit: 'kΩ' },
      ],
    });
    assertClose(t1.totalResistanceOhms, 5000, 1e-6, 'İki 10 kΩ paralel = 5 kΩ');
    assertTrue(
      formatResistance(1500) === '1.50 kΩ',
      'Mühendislik notasyonu (1500 Ω → 1.50 kΩ)',
      'Gelen: ' + formatResistance(1500)
    );

    // Test 2: 100 Ω seri + (200 Ω ∥ 200 Ω) -> 200 Ω
    var t2 = analyzeCircuit({
      id: 'root',
      type: 'series',
      name: 'Seri-Paralel Test',
      children: [
        { id: 'r1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' },
        {
          id: 'p1',
          type: 'parallel',
          name: 'Paralel Kol',
          children: [
            { id: 'r2', type: 'resistor', name: 'R2', value: 200, unit: 'Ω' },
            { id: 'r3', type: 'resistor', name: 'R3', value: 200, unit: 'Ω' },
          ],
        },
      ],
    });
    assertClose(t2.totalResistanceOhms, 200, 1e-6, '100 Ω + (200 Ω ∥ 200 Ω) = 200 Ω');

    // Test 3a: R = 0 paralel kısa devre + seri direnç
    var t3a = analyzeCircuit(
      {
        id: 'root',
        type: 'series',
        name: 'Kısa Devre Test',
        children: [
          { id: 'r1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' },
          {
            id: 'p1',
            type: 'parallel',
            name: 'Paralel Kısa Devre',
            children: [
              { id: 'r2', type: 'resistor', name: 'R2', value: 0, unit: 'Ω' },
              { id: 'r3', type: 'resistor', name: 'R3', value: 470, unit: 'Ω' },
            ],
          },
        ],
      },
      10
    );
    assertClose(t3a.totalResistanceOhms, 100, 1e-6, 'Seri 100 Ω + (0 Ω ∥ 470 Ω) = 100 Ω');
    assertTrue(t3a.hasShortCircuit && !t3a.isSourceShorted, 'Paralel kısa devre tespiti');
    assertClose(t3a.nodeAnalysis.r2.current, 0.1, 1e-9, 'Tüm akım 0 Ω koldan geçer (0.1 A)');
    assertClose(t3a.nodeAnalysis.r3.current, 0, 1e-9, 'Şöntlenen 470 Ω koldan 0 A geçer');

    // Test 3b: Doğrudan kaynak kısa devresi
    var t3b = analyzeCircuit(
      {
        id: 'root',
        type: 'parallel',
        name: 'Kaynak Kısa Devre',
        children: [
          { id: 'r1', type: 'resistor', name: 'R1', value: 0, unit: 'Ω' },
          { id: 'r2', type: 'resistor', name: 'R2', value: 1, unit: 'kΩ' },
        ],
      },
      12
    );
    assertClose(t3b.totalResistanceOhms, 0, 1e-9, 'Paralelde 0 Ω → grup eşdeğeri 0 Ω');
    assertTrue(
      t3b.isSourceShorted && t3b.totalCurrentAmps === null,
      'Kaynak kısa devresinde Infinity/NaN üretilmez'
    );

    // Test 3c: Tek elemanlı grup ve negatif değer koruması
    var t3c = analyzeCircuit({
      id: 'root',
      type: 'parallel',
      name: 'Tek Elemanlı Grup',
      children: [
        {
          id: 'g1',
          type: 'series',
          name: 'İç Grup',
          children: [{ id: 'r1', type: 'resistor', name: 'R1', value: 330, unit: 'Ω' }],
        },
      ],
    });
    assertClose(t3c.totalResistanceOhms, 330, 1e-6, 'Tek elemanlı iç içe grup = 330 Ω');
    assertClose(sanitizeNonNegative(-50), 0, 1e-9, 'Negatif değer 0 olarak sınırlandırılır');

    // Test 4: 12 V kaynak altında gerilim bölme ve güç korunumu
    var t4 = analyzeCircuit(
      {
        id: 'root',
        type: 'series',
        name: 'Gerilim Bölücü',
        children: [
          { id: 'r1', type: 'resistor', name: 'R1', value: 1, unit: 'kΩ' },
          { id: 'r2', type: 'resistor', name: 'R2', value: 2, unit: 'kΩ' },
        ],
      },
      12
    );
    assertClose(t4.totalResistanceOhms, 3000, 1e-6, '12 V bölücü eşdeğer direnç = 3 kΩ');
    assertClose(t4.totalCurrentAmps, 0.004, 1e-9, '12 V bölücü toplam akım = 4 mA');
    assertClose(t4.nodeAnalysis.r1.voltage, 4, 1e-9, 'R1 gerilim düşümü = 4 V');
    assertClose(t4.nodeAnalysis.r2.voltage, 8, 1e-9, 'R2 gerilim düşümü = 8 V');
    var sumP = t4.resistorMetrics.reduce(function (acc, m) {
      return acc + (m.power || 0);
    }, 0);
    assertClose(sumP, t4.totalPowerWatts, 1e-12, 'Toplam güç korunumu (ΣPi = Ptop = 48 mW)');

    // Test 5: 4 seviye iç içe karma devre + akıllı sembol adlandırma
    var t5 = analyzeCircuit(
      {
        id: 'l1',
        type: 'series',
        name: 'Seviye 1 (Seri)',
        children: [
          { id: 'r1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' },
          {
            id: 'l2',
            type: 'parallel',
            name: 'Seviye 2 (Paralel)',
            children: [
              { id: 'r2', type: 'resistor', name: 'R2', value: 300, unit: 'Ω' },
              {
                id: 'l3',
                type: 'series',
                name: 'Seviye 3 (Seri)',
                children: [
                  { id: 'r3', type: 'resistor', name: 'R3', value: 200, unit: 'Ω' },
                  {
                    id: 'l4',
                    type: 'parallel',
                    name: 'Seviye 4 (Paralel)',
                    children: [
                      { id: 'r4', type: 'resistor', name: 'R4', value: 200, unit: 'Ω' },
                      { id: 'r5', type: 'resistor', name: 'R5', value: 200, unit: 'Ω' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      24
    );
    assertClose(t5.totalResistanceOhms, 250, 1e-6, '4 seviyeli karma devre eşdeğeri = 250 Ω');
    var sumP5 = t5.resistorMetrics.reduce(function (acc, m) {
      return acc + (m.power || 0);
    }, 0);
    assertClose(sumP5, t5.totalPowerWatts, 1e-9, '4 seviyeli devrede toplam güç korunumu');

    // Test 6: Akıllı sembol adlandırma (R1+R2 -> R12 alt indis, R_eq1 hiç üretilmiyor)
    var tSym = analyzeCircuit({
      id: 'root',
      type: 'series',
      name: 'Ana Hat',
      children: [
        {
          id: 'g1',
          type: 'parallel',
          name: 'Alt Grup',
          children: [
            { id: 'r1', type: 'resistor', name: 'R1', value: 1, unit: 'kΩ' },
            { id: 'r2', type: 'resistor', name: 'R2', value: 1, unit: 'kΩ' },
          ],
        },
        { id: 'r3', type: 'resistor', name: 'R3', value: 500, unit: 'Ω' },
      ],
    });
    var noRawReq = tSym.steps.every(function (st) {
      return (
        st.resultSymbol.indexOf('R_eq') === -1 &&
        st.formula.indexOf('_') === -1 &&
        st.formula.indexOf('*') === -1
      );
    });
    assertTrue(
      tSym.steps[0].resultSym.base === 'R' &&
        tSym.steps[0].resultSym.sub === '12' &&
        tSym.steps[1].resultSym.sub === 'eş' &&
        noRawReq,
      'Akıllı sembol adlandırma (R1+R2 → R₁₂, R_eq1 yok)'
    );

    // Test 7: Akıllı birim girişi
    var p1 = parseSmartResistanceInput('4,7k', 'Ω');
    assertTrue(p1 && p1.value === 4.7 && p1.unit === 'kΩ', 'Akıllı giriş: 4,7k → 4.7 kΩ');
    var p2 = parseSmartResistanceInput('2.2M', 'Ω');
    assertTrue(p2 && p2.value === 2.2 && p2.unit === 'MΩ', 'Akıllı giriş: 2.2M → 2.2 MΩ');
    var p3 = parseSmartResistanceInput('470r', 'kΩ');
    assertTrue(p3 && p3.value === 470 && p3.unit === 'Ω', 'Akıllı giriş: 470r → 470 Ω');
    var p4 = parseSmartResistanceInput('-10k', 'Ω');
    assertTrue(p4 === null, 'Akıllı giriş: negatif değer (-10k) reddedilir');

    // Test 8: Direnç renk kodu hesaplama
    var cb4 = computeColorBands(4700, 5);
    assertTrue(
      cb4.kind === 'standard' &&
        cb4.bands.length === 4 &&
        cb4.colorNames.join('-') === 'Sarı-Mor-Kırmızı-Altın',
      'Renk kodu: 4.7 kΩ %5 → Sarı-Mor-Kırmızı-Altın',
      'Gelen: ' + (cb4.colorNames ? cb4.colorNames.join('-') : cb4.label)
    );
    var cb5 = computeColorBands(10000, 1);
    assertTrue(
      cb5.kind === 'standard' &&
        cb5.bands.length === 5 &&
        cb5.colorNames.join('-') === 'Kahverengi-Siyah-Siyah-Kırmızı-Kahverengi',
      'Renk kodu: 10 kΩ %1 → Kahverengi-Siyah-Siyah-Kırmızı-Kahverengi',
      'Gelen: ' + (cb5.colorNames ? cb5.colorNames.join('-') : cb5.label)
    );
    var cb0 = computeColorBands(0, 5);
    assertTrue(
      cb0.kind === 'jumper' && cb0.bands.length === 1 && cb0.bands[0].name === 'Siyah',
      'Renk kodu: 0 Ω → Tek Siyah Bant (Köprü)'
    );

    // Test 9: Güç kılıfı önerisi (%50 derating) ve kılıf kapalı seçeneği
    var pr = evaluatePowerRating(0.15, 0.25);
    assertTrue(
      pr.recommendedLabel === '1/2 W' && pr.status === 'derating',
      'Güç derating: 0.15 W için %50 güvenlik payı → 1/2 W önerisi',
      'Gelen: ' + pr.recommendedLabel + ' (' + pr.status + ')'
    );
    var tNoPkg = analyzeCircuit(
      {
        id: 'root',
        type: 'series',
        name: 'Kılıf Kapalı Test',
        children: [{ id: 'r1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' }],
      },
      24,
      { powerPackageWatts: null }
    );
    assertTrue(
      tNoPkg.overloadCount === 0 && tNoPkg.deratingCount === 0 && tNoPkg.nodeAnalysis.r1.powerRating === null,
      'Kılıf sınırı kapalıyken (null) güç uyarısı üretilmez'
    );

    // Test 10: E24 Hedef Direnç Bulucu + 3 ondalık hassasiyet + Tek seçeneği
    var e24A = findStandardCombinations(2500, 'E24');
    var e24B = findStandardCombinations(3350, 'E24');
    var hasSingleIn250 = findStandardCombinations(250, 'E24').top5.some(function (c) {
      return c.type === 'single';
    });
    assertTrue(
      e24A.top5.length > 0 &&
        e24A.top5[0].absErrorPercent < 1 &&
        e24B.top5.length > 0 &&
        e24B.top5[0].absErrorPercent < 1 &&
        formatResistancePrecise(3351) === '3.351 kΩ' &&
        hasSingleIn250,
      'E24 Hedef Bulucu: <%1 hata, 3.351 kΩ hassasiyet ve Tek satırı mevcut',
      'Hatalar: ' +
        (e24A.top5[0] ? e24A.top5[0].absErrorPercent.toFixed(3) : 'yok') +
        '%, ' +
        (e24B.top5[0] ? e24B.top5[0].absErrorPercent.toFixed(3) : 'yok') +
        '%'
    );

    // Test 11: Ağaç sürükle-bırak taşıma ve döngü koruması
    var dragTree = {
      id: 'root',
      type: 'series',
      name: 'Ana',
      children: [
        { id: 'r1', type: 'resistor', name: 'R1', value: 100, unit: 'Ω' },
        {
          id: 'p1',
          type: 'parallel',
          name: 'Paralel',
          children: [
            { id: 'r2', type: 'resistor', name: 'R2', value: 100, unit: 'Ω' },
            { id: 'gSub', type: 'series', name: 'Alt', children: [] },
          ],
        },
      ],
    };
    var movedOk = moveNodeInTree(dragTree, 'r1', 'p1', 0);
    var cycleBlocked = moveNodeInTree(dragTree, 'p1', 'gSub', 0);
    assertTrue(
      movedOk &&
        !cycleBlocked &&
        dragTree.children.length === 1 &&
        dragTree.children[0].children[0].id === 'r1' &&
        Math.abs(analyzeCircuit(dragTree).totalResistanceOhms - 50) < 1e-6,
      'Sürükle-bırak taşıma (seri → paralel) ve döngü engelleme'
    );

    var passed = results.filter(function (r) {
      return r.pass;
    }).length;

    return {
      passed: passed,
      total: results.length,
      allPassed: passed === results.length,
      results: results,
    };
  }

  CircuitApp.Engine = {
    UNIT_MULTIPLIERS: UNIT_MULTIPLIERS,
    POWER_PACKAGES: POWER_PACKAGES,
    E_SERIES: E_SERIES,
    parseSymbolParts: parseSymbolParts,
    symbolToPlainText: symbolToPlainText,
    sanitizeNonNegative: sanitizeNonNegative,
    toOhms: toOhms,
    ohmsToNodeValueUnit: ohmsToNodeValueUnit,
    parseSmartResistanceInput: parseSmartResistanceInput,
    formatEngineering: formatEngineering,
    formatResistance: formatResistance,
    formatResistancePrecise: formatResistancePrecise,
    formatVoltage: formatVoltage,
    formatCurrent: formatCurrent,
    formatPower: formatPower,
    computeColorBands: computeColorBands,
    evaluatePowerRating: evaluatePowerRating,
    findStandardCombinations: findStandardCombinations,
    getTreeDepth: getTreeDepth,
    countResistors: countResistors,
    isDescendant: isDescendant,
    moveNodeInTree: moveNodeInTree,
    analyzeCircuit: analyzeCircuit,
    runSelfTests: runSelfTests,
  };
})(window);
