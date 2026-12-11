(function (global) {
  'use strict';

  var CircuitApp = (global.CircuitApp = global.CircuitApp || {});
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, textContent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (textContent !== undefined && textContent !== null) {
      node.textContent = String(textContent);
    }
    return node;
  }

  /**
   * SVG içinde gerçek alt indisli matematik metni (<tspan dy="3" font-size="0.72em">) oluşturur.
   * segments: [{ base, sub, italic?, text? }]
   */
  function createSubscriptText(attrs, segments) {
    var textEl = el('text', attrs);
    var dyShifted = false;

    for (var i = 0; i < segments.length; i++) {
      var seg = segments[i];
      if (seg.base !== undefined) {
        var baseAttrs = { class: seg.italic === false ? '' : 'svg-math-var' };
        if (dyShifted) {
          baseAttrs.dy = '-3';
          dyShifted = false;
        }
        textEl.appendChild(el('tspan', baseAttrs, seg.base));
        if (seg.sub) {
          textEl.appendChild(
            el(
              'tspan',
              {
                dy: '3',
                'font-size': '0.72em',
                class: 'svg-math-sub',
              },
              seg.sub
            )
          );
          dyShifted = true;
        }
      } else if (seg.text !== undefined) {
        var tAttrs = {};
        if (dyShifted) {
          tAttrs.dy = '-3';
          dyShifted = false;
        }
        textEl.appendChild(el('tspan', tAttrs, seg.text));
      }
    }

    return textEl;
  }

  /**
   * Özyinelemeli kutu ölçümü: her düğüm için { width, height, anchorY, ... } hesaplar.
   */
  function measureNode(node, options, isRoot) {
    var showMetrics = Boolean(options.showMetrics && options.hasSource);

    if (!node) {
      return { node: null, width: 120, height: 56, anchorY: 28, isEmpty: true };
    }

    if (node.type === 'resistor') {
      var rHeight = showMetrics ? 90 : 72;
      return {
        node: node,
        width: 140,
        height: rHeight,
        anchorY: 36,
      };
    }

    var children = Array.isArray(node.children) ? node.children : [];
    if (children.length === 0) {
      return {
        node: node,
        width: 126,
        height: 58,
        anchorY: 29,
        isEmpty: true,
      };
    }

    var childLayouts = children.map(function (ch) {
      return measureNode(ch, options, false);
    });

    if (node.type === 'series') {
      var gap = 20;
      var padX = 6;
      var padTop = 6;
      var padBottom = 6;

      var maxAbove = 0;
      var maxBelow = 0;
      var totalInnerW = 0;

      for (var i = 0; i < childLayouts.length; i++) {
        var cl = childLayouts[i];
        if (cl.anchorY > maxAbove) maxAbove = cl.anchorY;
        var below = cl.height - cl.anchorY;
        if (below > maxBelow) maxBelow = below;
        totalInnerW += cl.width;
        if (i > 0) totalInnerW += gap;
      }

      return {
        node: node,
        children: childLayouts,
        width: totalInnerW + padX * 2,
        height: padTop + maxAbove + maxBelow + padBottom,
        anchorY: padTop + maxAbove,
        padX: padX,
        padTop: padTop,
        padBottom: padBottom,
        gap: gap,
      };
    }

    // Paralel grup yerleşimi (varsayılan arka plan kutusu olmadan temiz teknik çizim)
    var branchGap = 14;
    var busLead = 24;
    var innerLead = 16;
    var pPadTop = 6;
    var pPadBottom = 6;

    var maxChildW = 0;
    var stackH = 0;
    for (var j = 0; j < childLayouts.length; j++) {
      if (childLayouts[j].width > maxChildW) {
        maxChildW = childLayouts[j].width;
      }
      stackH += childLayouts[j].height;
      if (j > 0) stackH += branchGap;
    }

    var firstAnchor = pPadTop + childLayouts[0].anchorY;
    var lastTop = pPadTop + stackH - childLayouts[childLayouts.length - 1].height;
    var lastAnchor = lastTop + childLayouts[childLayouts.length - 1].anchorY;
    var midAnchor = (firstAnchor + lastAnchor) / 2;

    return {
      node: node,
      children: childLayouts,
      width: busLead * 2 + innerLead * 2 + maxChildW,
      height: pPadTop + stackH + pPadBottom,
      anchorY: midAnchor,
      busLead: busLead,
      innerLead: innerLead,
      maxChildW: maxChildW,
      pPadTop: pPadTop,
      pPadBottom: pPadBottom,
      branchGap: branchGap,
      firstAnchor: firstAnchor,
      lastAnchor: lastAnchor,
    };
  }

  /**
   * Ölçülmüş düğümü belirtilen (x, y) koordinatına SVG elemanları olarak çizer.
   */
  function drawNode(parentGroup, layout, x, y, analysis, options) {
    var Engine = CircuitApp.Engine;
    var node = layout.node;
    var symbolStandard = options.symbolStandard === 'IEC' ? 'IEC' : 'ANSI';

    if (!node || layout.isEmpty) {
      var emptyG = el('g', { class: 'svg-empty-group' });
      var ay = y + layout.anchorY;
      emptyG.appendChild(el('line', { x1: x, y1: ay, x2: x + 22, y2: ay, class: 'svg-wire' }));
      emptyG.appendChild(
        el('line', {
          x1: x + layout.width - 22,
          y1: ay,
          x2: x + layout.width,
          y2: ay,
          class: 'svg-wire',
        })
      );
      emptyG.appendChild(
        el('rect', {
          x: x + 22,
          y: y + 8,
          width: layout.width - 44,
          height: layout.height - 16,
          rx: 6,
          class: 'svg-empty-box',
        })
      );
      emptyG.appendChild(
        el(
          'text',
          {
            x: x + layout.width / 2,
            y: ay + 4,
            'text-anchor': 'middle',
            class: 'svg-empty-label',
          },
          'Boş Grup'
        )
      );
      parentGroup.appendChild(emptyG);
      return;
    }

    if (node.type === 'resistor') {
      var info = analysis.nodeAnalysis[node.id] || {};
      var isShort = Boolean(info.isShortCircuit);
      var isShortedOut = Boolean(info.isShortedOut);
      var isHovered = options.hoveredId === node.id;
      var ratingStatus =
        options.hasSource && info.powerRating ? info.powerRating.status : 'none';
      var isOverload = ratingStatus === 'overload';
      var isDerating = ratingStatus === 'derating';

      var rClasses = ['svg-resistor'];
      if (isShort) rClasses.push('is-short');
      if (isShortedOut) rClasses.push('is-shorted-out');
      if (isHovered) rClasses.push('is-hovered');
      if (isOverload) rClasses.push('is-overload');
      else if (isDerating) rClasses.push('is-derating');

      var g = el('g', {
        class: rClasses.join(' '),
        'data-node-id': node.id,
      });

      g.appendChild(
        el(
          'title',
          {},
          node.name +
            ' (' +
            Engine.formatResistance(info.equivalentOhms) +
            ') — Düzenlemek için tıklayın'
        )
      );

      var cy = y + layout.anchorY;
      var bodyStart = x + 32;
      var bodyEnd = x + layout.width - 32; // 76px direnç gövdesi genişliği
      var midX = x + layout.width / 2;

      // Etkileşim için görünmez tıklama/hover alanı
      g.appendChild(
        el('rect', {
          x: x + 4,
          y: y + 2,
          width: layout.width - 8,
          height: layout.height - 4,
          rx: 8,
          class: 'svg-resistor-hitbox',
        })
      );

      // Sol ve sağ bağlantı telleri
      g.appendChild(el('line', { x1: x, y1: cy, x2: bodyStart, y2: cy, class: 'svg-wire' }));
      g.appendChild(
        el('line', { x1: bodyEnd, y1: cy, x2: x + layout.width, y2: cy, class: 'svg-wire' })
      );

      if (isShort) {
        // 0 Ω kısa devre: kalın köprü teli + kesikli çerçeve
        g.appendChild(
          el('rect', {
            x: bodyStart,
            y: cy - 10,
            width: bodyEnd - bodyStart,
            height: 20,
            rx: 4,
            class: 'svg-short-outline',
          })
        );
        g.appendChild(
          el('line', {
            x1: bodyStart,
            y1: cy,
            x2: bodyEnd,
            y2: cy,
            class: 'svg-short-wire',
          })
        );
        g.appendChild(el('circle', { cx: bodyStart, cy: cy, r: 3, class: 'svg-short-dot' }));
        g.appendChild(el('circle', { cx: bodyEnd, cy: cy, r: 3, class: 'svg-short-dot' }));
      } else if (symbolStandard === 'IEC') {
        // IEC (Avrupa) standart dikdörtgen direnç sembolü
        g.appendChild(
          el('rect', {
            x: bodyStart,
            y: cy - 9,
            width: bodyEnd - bodyStart,
            height: 18,
            rx: 1.5,
            class: 'svg-resistor-iec',
          })
        );
      } else {
        // ANSI (Amerikan) zikzak direnç sembolü (6 tepe)
        var seg = (bodyEnd - bodyStart) / 12;
        var amp = 10;
        var pts = [
          bodyStart + ',' + cy,
          bodyStart + seg + ',' + (cy - amp),
          bodyStart + seg * 3 + ',' + (cy + amp),
          bodyStart + seg * 5 + ',' + (cy - amp),
          bodyStart + seg * 7 + ',' + (cy + amp),
          bodyStart + seg * 9 + ',' + (cy - amp),
          bodyStart + seg * 11 + ',' + (cy + amp),
          bodyEnd + ',' + cy,
        ];
        g.appendChild(
          el('polyline', {
            points: pts.join(' '),
            class: 'svg-resistor-zigzag',
          })
        );
      }

      // Nominal güç aşımı uyarısı (kırmızı rozet + ünlem)
      if (isOverload) {
        var warnX = bodyEnd + 7;
        var warnY = cy - 15;
        var warnG = el('g', { class: 'svg-overload-badge' });
        warnG.appendChild(
          el(
            'title',
            {},
            'Aşırı güç! Harcanan: ' +
              Engine.formatPower(info.power) +
              ' · Öneri: ' +
              info.powerRating.recommendedLabel
          )
        );
        warnG.appendChild(el('circle', { cx: warnX, cy: warnY, r: 7.5, class: 'svg-overload-circle' }));
        warnG.appendChild(
          el(
            'text',
            {
              x: warnX,
              y: warnY + 3.5,
              'text-anchor': 'middle',
              class: 'svg-overload-icon',
            },
            '!'
          )
        );
        g.appendChild(warnG);
      }

      // Üst etiket: Gerçek <tspan> alt indisli direnç adı (R₁, R₂...)
      var sym = info.sym || Engine.parseSymbolParts(node.name);
      g.appendChild(
        createSubscriptText(
          {
            x: midX,
            y: cy - 16,
            'text-anchor': 'middle',
            class: 'svg-resistor-name',
          },
          [{ base: sym.base, sub: sym.sub, italic: true }]
        )
      );

      // Alt etiket: Mühendislik notasyonuyla değer (1.50 kΩ)
      var valText = isShort
        ? '0 Ω (Köprü)'
        : Engine.formatResistance(info.equivalentOhms);
      g.appendChild(
        el(
          'text',
          {
            x: midX,
            y: cy + 25,
            'text-anchor': 'middle',
            class: isShort ? 'svg-resistor-value is-short' : 'svg-resistor-value',
          },
          valText
        )
      );

      // DC kaynak aktifse ve etiket gösterimi açıksa V ve I bilgisi
      if (options.showMetrics && options.hasSource) {
        var metricText;
        if (isShortedOut) {
          metricText = '0 V · 0 A (Şönt)';
        } else if (analysis.isSourceShorted && isShort) {
          metricText = '0 V · ∞ A';
        } else {
          metricText =
            Engine.formatVoltage(info.voltage) + ' · ' + Engine.formatCurrent(info.current);
        }
        g.appendChild(
          el(
            'text',
            {
              x: midX,
              y: cy + 41,
              'text-anchor': 'middle',
              class: isOverload ? 'svg-resistor-metrics is-overload' : 'svg-resistor-metrics',
            },
            metricText
          )
        );
      }

      parentGroup.appendChild(g);
      return;
    }

    // Seri grup çizimi
    if (node.type === 'series') {
      var isStepHovered = options.hoveredGroupId === node.id;
      var sg = el('g', {
        class: 'svg-group-series' + (isStepHovered ? ' is-step-hovered' : ''),
        'data-group-id': node.id,
      });
      var sAnchorY = y + layout.anchorY;

      // Adım hover vurgulama çerçevesi (varsayılan gizli, yalnızca adım hover'ında kesikli kehribar)
      sg.appendChild(
        el('rect', {
          x: x + 2,
          y: y + 2,
          width: layout.width - 4,
          height: layout.height - 4,
          rx: 3,
          class: 'svg-step-highlight-rect',
        })
      );

      var curX = x + layout.padX;
      sg.appendChild(
        el('line', { x1: x, y1: sAnchorY, x2: curX, y2: sAnchorY, class: 'svg-wire' })
      );

      for (var i = 0; i < layout.children.length; i++) {
        var cLayout = layout.children[i];
        var childY = sAnchorY - cLayout.anchorY;
        drawNode(sg, cLayout, curX, childY, analysis, options);
        curX += cLayout.width;

        if (i < layout.children.length - 1) {
          sg.appendChild(
            el('line', {
              x1: curX,
              y1: sAnchorY,
              x2: curX + layout.gap,
              y2: sAnchorY,
              class: 'svg-wire',
            })
          );
          curX += layout.gap;
        }
      }

      sg.appendChild(
        el('line', {
          x1: curX,
          y1: sAnchorY,
          x2: x + layout.width,
          y2: sAnchorY,
          class: 'svg-wire',
        })
      );

      parentGroup.appendChild(sg);
      return;
    }

    // Paralel grup çizimi
    var isParStepHovered = options.hoveredGroupId === node.id;
    var pg = el('g', {
      class: 'svg-group-parallel' + (isParStepHovered ? ' is-step-hovered' : ''),
      'data-group-id': node.id,
    });
    var pAnchorY = y + layout.anchorY;
    var leftBusX = x + layout.busLead;
    var rightBusX = x + layout.width - layout.busLead;

    // Adım hover vurgulama çerçevesi (varsayılan gizli, yalnızca adım hover'ında kesikli kehribar)
    pg.appendChild(
      el('rect', {
        x: leftBusX - 10,
        y: y + 2,
        width: rightBusX - leftBusX + 20,
        height: layout.height - 4,
        rx: 3,
        class: 'svg-step-highlight-rect',
      })
    );

    pg.appendChild(
      el('line', { x1: x, y1: pAnchorY, x2: leftBusX, y2: pAnchorY, class: 'svg-wire' })
    );
    pg.appendChild(
      el('line', {
        x1: rightBusX,
        y1: pAnchorY,
        x2: x + layout.width,
        y2: pAnchorY,
        class: 'svg-wire',
      })
    );

    var busTopY = y + layout.firstAnchor;
    var busBotY = y + layout.lastAnchor;
    if (layout.children.length > 1) {
      pg.appendChild(
        el('line', {
          x1: leftBusX,
          y1: busTopY,
          x2: leftBusX,
          y2: busBotY,
          class: 'svg-wire',
        })
      );
      pg.appendChild(
        el('line', {
          x1: rightBusX,
          y1: busTopY,
          x2: rightBusX,
          y2: busBotY,
          class: 'svg-wire',
        })
      );
      pg.appendChild(el('circle', { cx: leftBusX, cy: pAnchorY, r: 3.5, class: 'svg-junction' }));
      pg.appendChild(el('circle', { cx: rightBusX, cy: pAnchorY, r: 3.5, class: 'svg-junction' }));
    }

    var curY = y + layout.pPadTop;
    var innerSpan = layout.maxChildW + layout.innerLead * 2;

    for (var b = 0; b < layout.children.length; b++) {
      var bLayout = layout.children[b];
      var bX = leftBusX + (innerSpan - bLayout.width) / 2;
      var bAnchorY = curY + bLayout.anchorY;

      pg.appendChild(
        el('line', {
          x1: leftBusX,
          y1: bAnchorY,
          x2: bX,
          y2: bAnchorY,
          class: 'svg-wire',
        })
      );
      pg.appendChild(
        el('line', {
          x1: bX + bLayout.width,
          y1: bAnchorY,
          x2: rightBusX,
          y2: bAnchorY,
          class: 'svg-wire',
        })
      );

      if (layout.children.length > 2 && b > 0 && b < layout.children.length - 1) {
        pg.appendChild(el('circle', { cx: leftBusX, cy: bAnchorY, r: 3, class: 'svg-junction' }));
        pg.appendChild(el('circle', { cx: rightBusX, cy: bAnchorY, r: 3, class: 'svg-junction' }));
      }

      drawNode(pg, bLayout, bX, curY, analysis, options);
      curY += bLayout.height + layout.branchGap;
    }

    parentGroup.appendChild(pg);
  }

  /**
   * Tüm devre şemasını saf SVG olarak hedef kapsayıcıya çizer.
   */
  function renderSchematic(container, root, analysis, options) {
    if (!container) return;
    var Engine = CircuitApp.Engine;
    var opts = {
      showMetrics: options && options.showMetrics !== undefined ? options.showMetrics : true,
      hasSource: Boolean(analysis && analysis.hasSource),
      hoveredId: options ? options.hoveredId : null,
      hoveredGroupId: options ? options.hoveredGroupId : null,
      symbolStandard: options && options.symbolStandard === 'IEC' ? 'IEC' : 'ANSI',
      zoom: options && options.zoom ? options.zoom : 1,
    };

    var rootLayout = measureNode(root, opts, true);

    var padTop = 34;
    var padRight = 46;
    var padBottom = 40;
    var leftMargin = opts.hasSource ? 174 : 54;

    var rootX = leftMargin;
    var rootY = padTop;
    var topWireY = rootY + rootLayout.anchorY;

    var totalW = rootX + rootLayout.width + padRight;
    var bottomRailY = opts.hasSource
      ? Math.max(rootY + rootLayout.height + 34, topWireY + 92)
      : rootY + rootLayout.height + 16;
    var totalH = bottomRailY + padBottom;

    var svg = el('svg', {
      xmlns: SVG_NS,
      viewBox: '0 0 ' + Math.ceil(totalW) + ' ' + Math.ceil(totalH),
      width: Math.ceil(totalW * opts.zoom),
      height: Math.ceil(totalH * opts.zoom),
      class: 'circuit-svg',
      role: 'img',
      'aria-label': 'Seri-Paralel Devre Şeması',
    });

    drawNode(svg, rootLayout, rootX, rootY, analysis, opts);

    if (opts.hasSource) {
      var srcX = 102;
      var rightRailX = rootX + rootLayout.width + 24;
      var srcCenterY = (topWireY + bottomRailY) / 2;
      var srcR = 22;

      var loopG = el('g', { class: 'svg-source-loop' });

      loopG.appendChild(
        el('polyline', {
          points:
            srcX +
            ',' +
            (srcCenterY - srcR) +
            ' ' +
            srcX +
            ',' +
            topWireY +
            ' ' +
            rootX +
            ',' +
            topWireY,
          class: analysis.isSourceShorted ? 'svg-wire svg-wire-alert' : 'svg-wire',
        })
      );

      loopG.appendChild(
        el('polyline', {
          points:
            rootX +
            rootLayout.width +
            ',' +
            topWireY +
            ' ' +
            rightRailX +
            ',' +
            topWireY +
            ' ' +
            rightRailX +
            ',' +
            bottomRailY +
            ' ' +
            srcX +
            ',' +
            bottomRailY +
            ' ' +
            srcX +
            ',' +
            (srcCenterY + srcR),
          class: analysis.isSourceShorted ? 'svg-wire svg-wire-alert' : 'svg-wire',
        })
      );

      loopG.appendChild(
        el('circle', {
          cx: srcX,
          cy: srcCenterY,
          r: srcR,
          class: analysis.isSourceShorted ? 'svg-source-circle is-short' : 'svg-source-circle',
        })
      );

      loopG.appendChild(
        el(
          'text',
          {
            x: srcX,
            y: srcCenterY - 5,
            'text-anchor': 'middle',
            class: 'svg-source-sign',
          },
          '+'
        )
      );
      loopG.appendChild(
        el(
          'text',
          {
            x: srcX,
            y: srcCenterY + 14,
            'text-anchor': 'middle',
            class: 'svg-source-sign',
          },
          '−'
        )
      );

      // Kaynak etiketi: Gerçek alt indisli Vₛ (dairenin solunda, telle çakışmaz)
      loopG.appendChild(
        createSubscriptText(
          {
            x: srcX - srcR - 10,
            y: srcCenterY - 2,
            'text-anchor': 'end',
            class: 'svg-source-label',
          },
          [{ base: 'V', sub: 's', italic: true }]
        )
      );
      loopG.appendChild(
        el(
          'text',
          {
            x: srcX - srcR - 10,
            y: srcCenterY + 14,
            'text-anchor': 'end',
            class: 'svg-source-value',
          },
          Engine.formatVoltage(analysis.sourceVoltage)
        )
      );

      // Akım yönü oku ve alt indisli Iₜₒₚ etiketi
      var arrowX = (srcX + rootX) / 2;
      if (analysis.isSourceShorted) {
        loopG.appendChild(
          createSubscriptText(
            {
              x: arrowX,
              y: topWireY - 11,
              'text-anchor': 'middle',
              class: 'svg-current-label is-short',
            },
            [
              { base: 'I', sub: 'top', italic: true },
              { text: ' = ∞ (Kısa!)' },
            ]
          )
        );
      } else if (analysis.totalCurrentAmps !== null && analysis.totalCurrentAmps > 0) {
        loopG.appendChild(
          el('polygon', {
            points:
              arrowX -
              6 +
              ',' +
              (topWireY - 5) +
              ' ' +
              (arrowX + 6) +
              ',' +
              topWireY +
              ' ' +
              (arrowX - 6) +
              ',' +
              (topWireY + 5),
            class: 'svg-current-arrow',
          })
        );
        loopG.appendChild(
          createSubscriptText(
            {
              x: arrowX,
              y: topWireY - 11,
              'text-anchor': 'middle',
              class: 'svg-current-label',
            },
            [
              { base: 'I', sub: 'top', italic: true },
              { text: ' = ' + Engine.formatCurrent(analysis.totalCurrentAmps) },
            ]
          )
        );
      }

      // Alt özet etiketi: Rₑş ve Pₜₒₚ (gerçek alt indislerle, sıfır alt çizgi)
      var footerSegs = [
        { base: 'R', sub: 'eş', italic: true },
        {
          text:
            ' = ' +
            (analysis.isEmpty ? '—' : Engine.formatResistance(analysis.totalResistanceOhms)),
        },
      ];
      if (analysis.totalPowerWatts !== null) {
        footerSegs.push({ text: '   ·   ' });
        footerSegs.push({ base: 'P', sub: 'top', italic: true });
        footerSegs.push({ text: ' = ' + Engine.formatPower(analysis.totalPowerWatts) });
      }

      loopG.appendChild(
        createSubscriptText(
          {
            x: (srcX + rightRailX) / 2,
            y: bottomRailY + 21,
            'text-anchor': 'middle',
            class: 'svg-req-footer',
          },
          footerSegs
        )
      );

      svg.appendChild(loopG);
    } else {
      var termG = el('g', { class: 'svg-terminals' });
      var leftTermX = rootX - 24;
      var rightTermX = rootX + rootLayout.width + 24;

      termG.appendChild(
        el('line', { x1: leftTermX + 5, y1: topWireY, x2: rootX, y2: topWireY, class: 'svg-wire' })
      );
      termG.appendChild(
        el('line', {
          x1: rootX + rootLayout.width,
          y1: topWireY,
          x2: rightTermX - 5,
          y2: topWireY,
          class: 'svg-wire',
        })
      );

      termG.appendChild(
        el('circle', { cx: leftTermX, cy: topWireY, r: 5, class: 'svg-terminal-dot' })
      );
      termG.appendChild(
        el('circle', { cx: rightTermX, cy: topWireY, r: 5, class: 'svg-terminal-dot' })
      );

      termG.appendChild(
        el(
          'text',
          { x: leftTermX, y: topWireY - 13, 'text-anchor': 'middle', class: 'svg-terminal-label' },
          'A'
        )
      );
      termG.appendChild(
        el(
          'text',
          { x: rightTermX, y: topWireY - 13, 'text-anchor': 'middle', class: 'svg-terminal-label' },
          'B'
        )
      );

      termG.appendChild(
        createSubscriptText(
          {
            x: totalW / 2,
            y: bottomRailY + 15,
            'text-anchor': 'middle',
            class: 'svg-req-footer',
          },
          [
            { base: 'R', sub: 'eş', italic: true },
            {
              text:
                ' = ' +
                (analysis.isEmpty ? '—' : Engine.formatResistance(analysis.totalResistanceOhms)),
            },
          ]
        )
      );

      svg.appendChild(termG);
    }

    container.innerHTML = '';
    container.appendChild(svg);
  }

  /**
   * Mini yatay direnç renk bandı SVG metni üretir (sol ağaç ve hedef bulucu için).
   */
  function createColorBandSvg(colorInfo) {
    if (!colorInfo || colorInfo.kind === 'non-standard') {
      return '<span class="band-nonstandard" title="' +
        (colorInfo ? colorInfo.tooltip.replace(/"/g, '&quot;') : 'Standart dışı') +
        '">Standart dışı</span>';
    }

    var isFive = colorInfo.bandCount === 5;
    var bodyFill = isFive ? '#d8dde3' : '#e7ddc8';
    var bodyStroke = isFive ? '#9aa3ad' : '#b2a283';
    var bandsHtml = '';

    if (colorInfo.kind === 'jumper') {
      // Ortada tek siyah bant
      bandsHtml =
        '<rect x="26" y="2.5" width="4" height="11" rx="0.5" fill="#1e293b" stroke="#0f172a" stroke-width="0.4" />';
    } else {
      var positions = isFive ? [13, 19, 25, 31, 40] : [14, 21, 28, 39];
      for (var i = 0; i < colorInfo.bands.length && i < positions.length; i++) {
        var b = colorInfo.bands[i];
        bandsHtml +=
          '<rect x="' +
          positions[i] +
          '" y="2.5" width="3.8" height="11" rx="0.5" fill="' +
          b.hex +
          '" stroke="' +
          b.border +
          '" stroke-width="0.45" />';
      }
    }

    var titleAttr = String(colorInfo.tooltip || colorInfo.label || '').replace(/"/g, '&quot;');
    return (
      '<span class="color-band-chip" title="' +
      titleAttr +
      '" aria-label="' +
      titleAttr +
      '">' +
      '<svg viewBox="0 0 56 16" width="54" height="15" xmlns="' +
      SVG_NS +
      '" aria-hidden="true">' +
      '<line x1="1" y1="8" x2="9" y2="8" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" />' +
      '<line x1="47" y1="8" x2="55" y2="8" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" />' +
      '<rect x="9" y="2" width="38" height="12" rx="4" fill="' +
      bodyFill +
      '" stroke="' +
      bodyStroke +
      '" stroke-width="1" />' +
      bandsHtml +
      '</svg>' +
      '</span>'
    );
  }

  /**
   * Aktif temanın gerçek CSS renk değerlerini okuyup CSS değişkeni içermeyen,
   * kendi içinde bağımsız (standalone) bir SVG metni üretir.
   */
  function buildStandaloneSvgString(svgEl) {
    if (!svgEl) return null;

    var styles = global.getComputedStyle(document.documentElement);
    function getVar(name, fallback) {
      var val = styles.getPropertyValue(name);
      return val && val.trim() ? val.trim() : fallback;
    }

    var palette = {
      svgBg: getVar('--svg-bg', '#111112'),
      bgSurface: getVar('--bg-surface', '#18181A'),
      borderColor: getVar('--border', '#2B2B2E'),
      textMuted: getVar('--text-muted', '#5C5C62'),
      accent: getVar('--accent', '#EAB308'),
      accentSoft: getVar('--accent-soft', 'rgba(234, 179, 8, 0.11)'),
      danger: getVar('--danger', '#EF4444'),
      dangerBg: getVar('--danger-bg', 'rgba(239, 68, 68, 0.10)'),
      svgWire: getVar('--svg-wire', '#E4E4E7'),
      svgResistor: getVar('--svg-resistor', '#E4E4E7'),
      svgResistorFill: getVar('--svg-resistor-fill', '#18181A'),
      svgTextPrimary: getVar('--svg-text-primary', '#EDEDEF'),
      svgTextSecondary: getVar('--svg-text-secondary', '#8A8A90'),
      svgMetric: getVar('--svg-metric', '#EAB308'),
      svgSourceFill: getVar('--svg-source-fill', '#18181A'),
      fontSans: 'Segoe UI, system-ui, -apple-system, sans-serif',
      fontMono: 'Consolas, Cascadia Mono, ui-monospace, monospace',
      fontSerif: 'Cambria Math, Georgia, Times New Roman, serif',
    };

    var vbAttr = svgEl.getAttribute('viewBox') || '0 0 600 300';
    var vbParts = vbAttr.trim().split(/\s+/).map(Number);
    var vbW = vbParts[2] > 0 ? vbParts[2] : 600;
    var vbH = vbParts[3] > 0 ? vbParts[3] : 300;

    var clone = svgEl.cloneNode(true);
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('width', String(Math.ceil(vbW)));
    clone.setAttribute('height', String(Math.ceil(vbH)));
    clone.setAttribute('viewBox', '0 0 ' + Math.ceil(vbW) + ' ' + Math.ceil(vbH));

    // Geçici hover vurgularını temizle
    var hovered = clone.querySelectorAll('.is-hovered, .is-step-hovered');
    for (var h = 0; h < hovered.length; h++) {
      hovered[h].classList.remove('is-hovered');
      hovered[h].classList.remove('is-step-hovered');
    }

    var bgRect = el('rect', {
      x: 0,
      y: 0,
      width: Math.ceil(vbW),
      height: Math.ceil(vbH),
      fill: palette.svgBg,
    });

    var embeddedCss = [
      '.svg-wire { fill: none; stroke: ' + palette.svgWire + '; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }',
      '.svg-wire-alert { stroke: ' + palette.danger + '; stroke-dasharray: 5 3; }',
      '.svg-junction { fill: ' + palette.svgWire + '; }',
      '.svg-terminal-dot { fill: ' + palette.svgBg + '; stroke: ' + palette.accent + '; stroke-width: 2; }',
      '.svg-terminal-label { fill: ' + palette.accent + '; font-family: ' + palette.fontMono + '; font-size: 11.5px; font-weight: 700; }',
      '.svg-resistor-hitbox { fill: transparent; }',
      '.svg-step-highlight-rect { fill: none; stroke: none; }',
      '.svg-resistor-zigzag { fill: none; stroke: ' + palette.svgResistor + '; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }',
      '.svg-resistor-iec { fill: ' + palette.svgResistorFill + '; stroke: ' + palette.svgResistor + '; stroke-width: 2; }',
      '.svg-resistor.is-derating .svg-resistor-zigzag, .svg-resistor.is-derating .svg-resistor-iec { stroke: ' + palette.accent + '; }',
      '.svg-resistor.is-overload .svg-resistor-zigzag, .svg-resistor.is-overload .svg-resistor-iec { stroke: ' + palette.danger + '; }',
      '.svg-resistor.is-overload .svg-resistor-iec { fill: ' + palette.dangerBg + '; }',
      '.svg-resistor.is-shorted-out { opacity: 0.4; }',
      '.svg-overload-circle { fill: ' + palette.danger + '; }',
      '.svg-overload-icon { fill: #ffffff; font-family: ' + palette.fontMono + '; font-size: 9.5px; font-weight: 700; }',
      '.svg-short-outline { fill: ' + palette.accentSoft + '; stroke: ' + palette.accent + '; stroke-width: 1.1; stroke-dasharray: 3 3; }',
      '.svg-short-wire { stroke: ' + palette.accent + '; stroke-width: 3; stroke-linecap: round; }',
      '.svg-short-dot { fill: ' + palette.accent + '; }',
      '.svg-math-var { font-family: ' + palette.fontSerif + '; font-style: italic; font-weight: 600; }',
      '.svg-math-sub { font-family: ' + palette.fontSans + '; font-style: normal; font-weight: 600; }',
      '.svg-resistor-name { fill: ' + palette.svgTextPrimary + '; font-family: ' + palette.fontSans + '; font-size: 13px; font-weight: 600; }',
      '.svg-resistor-value { fill: ' + palette.svgTextSecondary + '; font-family: ' + palette.fontMono + '; font-size: 11px; font-weight: 600; }',
      '.svg-resistor-value.is-short { fill: ' + palette.accent + '; }',
      '.svg-resistor-metrics { fill: ' + palette.svgMetric + '; font-family: ' + palette.fontMono + '; font-size: 10px; font-weight: 600; }',
      '.svg-resistor-metrics.is-overload { fill: ' + palette.danger + '; }',
      '.svg-empty-box { fill: ' + palette.bgSurface + '; stroke: ' + palette.borderColor + '; stroke-width: 1.2; stroke-dasharray: 4 3; }',
      '.svg-empty-label { fill: ' + palette.textMuted + '; font-family: ' + palette.fontSans + '; font-size: 11px; }',
      '.svg-source-circle { fill: ' + palette.svgSourceFill + '; stroke: ' + palette.svgWire + '; stroke-width: 2; }',
      '.svg-source-circle.is-short { stroke: ' + palette.danger + '; }',
      '.svg-source-sign { fill: ' + palette.svgTextPrimary + '; font-family: ' + palette.fontMono + '; font-size: 13px; font-weight: 700; }',
      '.svg-source-label { fill: ' + palette.svgTextPrimary + '; font-family: ' + palette.fontSans + '; font-size: 13px; font-weight: 600; }',
      '.svg-source-value { fill: ' + palette.svgTextSecondary + '; font-family: ' + palette.fontMono + '; font-size: 11px; font-weight: 600; }',
      '.svg-current-arrow { fill: ' + palette.accent + '; }',
      '.svg-current-label { fill: ' + palette.accent + '; font-family: ' + palette.fontMono + '; font-size: 11px; font-weight: 600; }',
      '.svg-current-label.is-short { fill: ' + palette.danger + '; }',
      '.svg-req-footer { fill: ' + palette.svgTextSecondary + '; font-family: ' + palette.fontMono + '; font-size: 11px; font-weight: 600; }',
    ].join('\n');

    var styleEl = el('style', {}, embeddedCss);

    clone.insertBefore(bgRect, clone.firstChild);
    clone.insertBefore(styleEl, clone.firstChild);

    var serializer = new XMLSerializer();
    var serialized = serializer.serializeToString(clone);
    return {
      svgString: '<?xml version="1.0" encoding="UTF-8"?>\n' + serialized,
      width: Math.ceil(vbW),
      height: Math.ceil(vbH),
    };
  }

  function triggerDownload(href, filename) {
    var link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function toBase64Utf8(str) {
    var bytes = new TextEncoder().encode(str);
    var binary = '';
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return global.btoa(binary);
  }

  function exportSvg(svgEl, filename, skipDownload) {
    var built = buildStandaloneSvgString(svgEl);
    if (!built) return null;
    var dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(built.svgString);
    if (!skipDownload) {
      triggerDownload(dataUrl, filename || 'devre-semasi.svg');
    }
    return {
      dataUrl: dataUrl,
      svgString: built.svgString,
      width: built.width,
      height: built.height,
    };
  }

  function exportPng(svgEl, filename, scale, skipDownload) {
    var pixelScale = typeof scale === 'number' && scale > 0 ? scale : 2;
    var built = buildStandaloneSvgString(svgEl);
    if (!built) {
      return Promise.reject(new Error('SVG öğesi bulunamadı.'));
    }

    var svgDataUrl = 'data:image/svg+xml;base64,' + toBase64Utf8(built.svgString);

    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = Math.ceil(built.width * pixelScale);
          canvas.height = Math.ceil(built.height * pixelScale);
          var ctx = canvas.getContext('2d');
          ctx.scale(pixelScale, pixelScale);
          ctx.drawImage(img, 0, 0, built.width, built.height);

          var pngDataUrl = canvas.toDataURL('image/png');
          if (!skipDownload) {
            triggerDownload(pngDataUrl, filename || 'devre-semasi.png');
          }
          resolve({
            dataUrl: pngDataUrl,
            width: canvas.width,
            height: canvas.height,
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = function () {
        reject(new Error('SVG görüntüsü PNG dönüştürme için yüklenemedi.'));
      };
      img.src = svgDataUrl;
    });
  }

  CircuitApp.Renderer = {
    renderSchematic: renderSchematic,
    createColorBandSvg: createColorBandSvg,
    buildStandaloneSvgString: buildStandaloneSvgString,
    exportSvg: exportSvg,
    exportPng: exportPng,
  };
})(window);
