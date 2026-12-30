/**
 * 紅牌街車選購與貸款決策台 — 互動控制器 (app.js)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'moto_picker_tw_state_v1';
  const DATA = window.MOTO_DATA;
  const CALC = window.MotoCalc;

  if (!DATA || !CALC) {
    console.error('缺少必要模組 data.js 或 calc.js');
    return;
  }

  const WEIGHT_LABELS = [
    { key: 'commute', label: '日常通勤適合度' },
    { key: 'valueBudget', label: 'CP 值與月付負擔' },
    { key: 'powerThrill', label: '動力與熱血度' },
    { key: 'sound', label: '三／四缸聲浪' },
    { key: 'reliability', label: '高里程與召回風險' },
    { key: 'economy', label: '油耗與維養成本' }
  ];

  const RISK_LABELS = {
    low: { text: '低風險', tone: 'tone-verified' },
    medium: { text: '中風險', tone: 'tone-estimate' },
    high: { text: '高風險', tone: 'tone-danger' }
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultState() {
    const bikes = deepClone(DATA.DEFAULT_BIKES);
    return {
      schemaVersion: DATA.SCHEMA_VERSION,
      bikes,
      userProfile: deepClone(DATA.DEFAULT_USER_PROFILE),
      loanConfig: deepClone(DATA.DEFAULT_LOAN_CONFIG),
      scenarios: deepClone(DATA.DEFAULT_SCENARIOS),
      activeScenarioId: DATA.DEFAULT_SCENARIOS[0] ? DATA.DEFAULT_SCENARIOS[0].id : null,
      focusBikeId: bikes[1] ? bikes[1].id : (bikes[0] ? bikes[0].id : null),
      compareIds: bikes.map((b) => b.id),
      filters: {
        search: '',
        cylinder: 'all',
        usedOnly: false,
        budgetFitOnly: false,
        riskFilter: 'all',
        sortBy: 'score_desc'
      },
      activeView: 'ranking',
      highlightBest: true
    };
  }

  function loadState() {
    const fallback = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.bikes) || parsed.bikes.length === 0) return fallback;

      const merged = {
        ...fallback,
        ...parsed,
        userProfile: {
          ...fallback.userProfile,
          ...(parsed.userProfile || {}),
          weights: {
            ...fallback.userProfile.weights,
            ...((parsed.userProfile && parsed.userProfile.weights) || {})
          }
        },
        loanConfig: {
          ...fallback.loanConfig,
          ...(parsed.loanConfig || {})
        },
        filters: {
          ...fallback.filters,
          ...(parsed.filters || {})
        }
      };

      // 確保焦點車款與比較清單有效
      const bikeIds = new Set(merged.bikes.map((b) => b.id));
      if (!bikeIds.has(merged.focusBikeId)) {
        merged.focusBikeId = merged.bikes[0].id;
      }
      merged.compareIds = (merged.compareIds || []).filter((id) => bikeIds.has(id));
      if (merged.compareIds.length === 0) {
        merged.compareIds = merged.bikes.map((b) => b.id);
      }
      return merged;
    } catch (err) {
      console.warn('讀取本機設定失敗，使用預設資料：', err);
      return fallback;
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('無法儲存至 localStorage：', err);
    }
  }

  // ---------- 格式化與安全跳脫 ----------

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(n) {
    return 'NT$ ' + Math.round(Number(n) || 0).toLocaleString('zh-TW');
  }

  function fmtWan(n) {
    const val = Number(n) || 0;
    return (val / 10000).toFixed(val % 10000 === 0 ? 0 : 1) + ' 萬';
  }

  function statusTagHtml(statusKey, customText) {
    const meta = DATA.VERIFICATION_META[statusKey] || DATA.VERIFICATION_META.pending;
    const toneClass = 'tone-' + meta.tone;
    return `<span class="status-tag ${toneClass}" title="${esc(meta.description)}">${esc(customText || meta.shortLabel)}</span>`;
  }

  function riskTagHtml(level) {
    const meta = RISK_LABELS[level] || RISK_LABELS.medium;
    return `<span class="status-tag ${meta.tone}">${esc(meta.text)}</span>`;
  }

  function showToast(message, isError = false) {
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' is-error' : '');
    el.textContent = message;
    region.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  // ---------- 資料計算與篩選 ----------

  function getEnrichedBikes() {
    return state.bikes.map((bike) => {
      const evaluation = CALC.scoreBike(bike, state.loanConfig, state.userProfile);
      return {
        bike,
        eval: evaluation
      };
    });
  }

  function getFilteredAndSorted() {
    const f = state.filters;
    const keyword = (f.search || '').trim().toLowerCase();

    let list = getEnrichedBikes().filter(({ bike, eval: ev }) => {
      if (f.usedOnly && bike.condition !== 'used') return false;
      if (f.budgetFitOnly && ev.loan.budgetStatus === 'over') return false;

      if (f.cylinder === '3' && Number(bike.cylinders) !== 3) return false;
      if (f.cylinder === '4' && Number(bike.cylinders) !== 4) return false;
      if (f.cylinder === 'other' && (Number(bike.cylinders) === 3 || Number(bike.cylinders) === 4)) return false;

      const hm = (bike.risks && bike.risks.highMileageLevel) || 'medium';
      const ecu = (bike.risks && bike.risks.recallEcuLevel) || 'medium';
      if (f.riskFilter === 'low_only' && (hm !== 'low' || ecu !== 'low')) return false;
      if (f.riskFilter === 'no_high' && (hm === 'high' || ecu === 'high')) return false;

      if (keyword) {
        const haystack = [
          bike.brand,
          bike.model,
          bike.generation,
          bike.bodyStyle,
          bike.cylinderLabel,
          bike.commuteNote,
          bike.soundNote,
          bike.maintenanceNote,
          bike.risks && bike.risks.highMileageNote,
          bike.risks && bike.risks.recallEcuNote,
          ...(bike.pros || []),
          ...(bike.cons || [])
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      switch (f.sortBy) {
        case 'monthly_asc':
          return a.eval.loan.monthlyPayment - b.eval.loan.monthlyPayment;
        case 'price_asc':
          return (a.bike.priceRange.mid || 0) - (b.bike.priceRange.mid || 0);
        case 'commute_desc':
          return b.eval.breakdown.commute - a.eval.breakdown.commute;
        case 'power_desc':
          return b.eval.breakdown.powerThrill - a.eval.breakdown.powerThrill;
        case 'fuel_desc':
          return (b.bike.fuelEconomy.avgKmL || 0) - (a.bike.fuelEconomy.avgKmL || 0);
        case 'score_desc':
        default:
          return b.eval.totalScore - a.eval.totalScore;
      }
    });

    return list;
  }

  // ---------- 各區塊渲染 ----------

  function renderProfileStrip() {
    const p = state.userProfile;
    const l = state.loanConfig;
    const cylNames = (p.preferredCylinders || [])
      .map((c) => ({ 1: '單缸', 2: '雙缸', 3: '三缸', 4: '四缸' }[c] || `${c}缸`))
      .join('／') || '不限缸數';

    const html = `
      <span>目前偏好條件：</span>
      <span class="profile-pill">用途 <strong>${esc(p.purpose)}</strong></span>
      <span class="profile-pill num">單趟 <strong>${esc(p.oneWayKmMin)}–${esc(p.oneWayKmMax)} km</strong>（月約 ${Math.round(((p.oneWayKmMin + p.oneWayKmMax) / 2) * 2 * p.commuteDaysPerMonth).toLocaleString('zh-TW')} km）</span>
      <span class="profile-pill">偏好 <strong>${esc(p.preferredBodyStyle)} · ${esc(cylNames)} · ${p.preferUsed ? '優先二手高 CP' : '新舊皆可'}</strong></span>
      <span class="profile-pill is-budget num">目標車貸 <strong>${fmtMoney(l.targetMonthlyMin)} – ${fmtMoney(l.targetMonthlyMax)}／月</strong></span>
    `;
    document.getElementById('profileStripContent').innerHTML = html;
  }

  function setValueIfUnfocused(el, val) {
    if (el && document.activeElement !== el) {
      el.value = String(val);
    }
  }

  function renderLoanControls() {
    const selectFocus = document.getElementById('selectFocusBike');
    selectFocus.innerHTML = state.bikes
      .map(
        (b) =>
          `<option value="${esc(b.id)}" ${b.id === state.focusBikeId ? 'selected' : ''}>${esc(b.brand)} ${esc(b.model)}</option>`
      )
      .join('');

    const focusBike = state.bikes.find((b) => b.id === state.focusBikeId) || state.bikes[0];
    const l = state.loanConfig;

    document.getElementById('selectPriceMode').value = l.priceMode;
    const priceInput = document.getElementById('inputCustomPrice');
    const resolvedPrice = CALC.getBikePrice(focusBike, l);
    setValueIfUnfocused(priceInput, l.priceMode === 'custom' ? l.customPrice : resolvedPrice);
    priceInput.disabled = l.priceMode !== 'custom';

    const modeHintMap = {
      low: `依各車款二手低標自動帶入（目前焦點：${fmtMoney(resolvedPrice)}）`,
      mid: `依各車款二手行情中位數自動帶入（目前焦點：${fmtMoney(resolvedPrice)}）`,
      high: `依各車款二手高標自動帶入（目前焦點：${fmtMoney(resolvedPrice)}）`,
      custom: '全車款統一以此自訂車價試算，方便模擬同一張報價單'
    };
    document.getElementById('priceModeHint').textContent = modeHintMap[l.priceMode] || '';

    setValueIfUnfocused(document.getElementById('inputDownPayment'), l.downPayment);
    const rangeDown = document.getElementById('rangeDownPayment');
    rangeDown.max = String(Math.max(300000, resolvedPrice));
    setValueIfUnfocused(rangeDown, Math.min(Number(rangeDown.max), l.downPayment));

    setValueIfUnfocused(document.getElementById('inputAnnualRate'), l.annualRate);
    setValueIfUnfocused(document.getElementById('rangeAnnualRate'), Math.min(15, l.annualRate));
    document.getElementById('selectTermMonths').value = String(l.termMonths);
    setValueIfUnfocused(document.getElementById('inputTargetMin'), l.targetMonthlyMin);
    setValueIfUnfocused(document.getElementById('inputTargetMax'), l.targetMonthlyMax);

    renderLoanReadout(focusBike);
    renderScenarioChips();
  }

  function renderLoanReadout(focusBike) {
    if (!focusBike) return;
    const price = CALC.getBikePrice(focusBike, state.loanConfig);
    const loan = CALC.calculateLoan({
      price,
      downPayment: state.loanConfig.downPayment,
      annualRate: state.loanConfig.annualRate,
      termMonths: state.loanConfig.termMonths,
      targetMin: state.loanConfig.targetMonthlyMin,
      targetMax: state.loanConfig.targetMonthlyMax
    });

    const totalDenom = Math.max(1, loan.totalCostWithDown);
    const downPct = (loan.downPayment / totalDenom) * 100;
    const principalPct = (loan.principal / totalDenom) * 100;
    const interestPct = (loan.totalInterest / totalDenom) * 100;

    let badgeHtml = '';
    if (loan.budgetStatus === 'cash') {
      badgeHtml = '<span class="status-tag tone-verified">全額現金／無須貸款</span>';
    } else if (loan.budgetStatus === 'within') {
      badgeHtml = '<span class="status-tag tone-verified">精準落在目標月付區間</span>';
    } else if (loan.budgetStatus === 'below') {
      badgeHtml = '<span class="status-tag tone-verified">低於目標下限・負擔極輕鬆</span>';
    } else {
      const over = loan.monthlyPayment - state.loanConfig.targetMonthlyMax;
      badgeHtml = `<span class="status-tag tone-danger">超出月付上限 +${fmtMoney(over)}</span>`;
    }

    let advisorHtml = '';
    if (loan.budgetStatus === 'over') {
      const termSuggestion = loan.minTermForTargetMax
        ? `，或將期數延長至 <strong>${loan.minTermForTargetMax} 期</strong>`
        : '';
      advisorHtml = `
        <span>若想將 <strong>${esc(focusBike.model)}</strong> 壓進每月 ${fmtMoney(state.loanConfig.targetMonthlyMax)} 內：建議頭期提高至 <strong>${fmtMoney(loan.minDownForTargetMax)}</strong>（多準備 ${fmtMoney(loan.extraDownNeeded)}）${termSuggestion}。</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btnApplyMinDown" data-down="${loan.minDownForTargetMax}">一鍵套用達標頭期</button>
      `;
    } else {
      advisorHtml = `
        <span>目前設定下，<strong>${esc(focusBike.model)}</strong> 每月車貸符合目標；提醒另外預留約 1.5–3 萬元給二手過戶、強制／任意險、輪胎與首波保養。</span>
      `;
    }

    const isOver = loan.budgetStatus === 'over';
    const readoutEl = document.getElementById('loanReadout');
    readoutEl.innerHTML = `
      <div class="loan-readout-top">
        <div>
          <span class="readout-cell-label">${esc(focusBike.brand)} ${esc(focusBike.model)} 試算月付</span>
          <div class="readout-primary-val num ${isOver ? 'is-over' : 'is-ok'}">${fmtMoney(loan.monthlyPayment)}</div>
          <div style="margin-top:4px">${badgeHtml}</div>
        </div>
        <div>
          <span class="readout-cell-label">貸款本金</span>
          <div class="readout-val num">${fmtMoney(loan.principal)}</div>
          <span class="field-hint num">車價 ${fmtMoney(loan.price)}</span>
        </div>
        <div>
          <span class="readout-cell-label">總利息成本</span>
          <div class="readout-val num">${fmtMoney(loan.totalInterest)}</div>
          <span class="field-hint num">佔本金 ${loan.interestRatioPct}%</span>
        </div>
        <div>
          <span class="readout-cell-label">含頭期總支出</span>
          <div class="readout-val num">${fmtMoney(loan.totalCostWithDown)}</div>
          <span class="field-hint num">${loan.termMonths} 期 · 年利率 ${loan.annualRate}%</span>
        </div>
      </div>

      <div class="ratio-bar-wrap">
        <div class="ratio-bar-track" aria-label="總支出結構比例">
          <div class="ratio-seg-down" style="width:${downPct.toFixed(1)}%"></div>
          <div class="ratio-seg-principal" style="width:${principalPct.toFixed(1)}%"></div>
          <div class="ratio-seg-interest" style="width:${interestPct.toFixed(1)}%"></div>
        </div>
        <div class="ratio-legend num">
          <span class="dot-label"><span class="dot dot-down"></span>頭期 ${fmtMoney(loan.downPayment)} (${downPct.toFixed(0)}%)</span>
          <span class="dot-label"><span class="dot dot-principal"></span>貸款本金 ${fmtMoney(loan.principal)} (${principalPct.toFixed(0)}%)</span>
          <span class="dot-label"><span class="dot dot-interest"></span>總利息 ${fmtMoney(loan.totalInterest)} (${interestPct.toFixed(0)}%)</span>
        </div>
      </div>

      <div class="loan-advisor-line">${advisorHtml}</div>
    `;

    const applyBtn = document.getElementById('btnApplyMinDown');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const targetDown = Number(applyBtn.dataset.down) || 0;
        // 取整到 1,000 元方便實務規劃
        state.loanConfig.downPayment = Math.ceil(targetDown / 1000) * 1000;
        state.activeScenarioId = null;
        saveState();
        renderAll();
        showToast(`已將頭期款調整為 ${fmtMoney(state.loanConfig.downPayment)}`);
      });
    }
  }

  function renderScenarioChips() {
    const container = document.getElementById('scenarioChips');
    document.getElementById('countScenarios').textContent = String(state.scenarios.length);

    if (state.scenarios.length === 0) {
      container.innerHTML = '<span class="field-hint">尚未儲存預算情境，輸入名稱後點「儲存目前情境」即可保留多組方案。</span>';
      return;
    }

    container.innerHTML = state.scenarios
      .map((s) => {
        const isActive = s.id === state.activeScenarioId;
        const c = s.config;
        const meta = `頭期 ${fmtWan(c.downPayment)} · ${c.annualRate}% · ${c.termMonths}期`;
        return `
          <div class="scenario-chip ${isActive ? 'active' : ''}" role="listitem" title="${esc(s.note || meta)}">
            <button type="button" class="scenario-chip-apply" data-scenario-id="${esc(s.id)}">
              <div>${esc(s.name)}</div>
              <div class="scenario-chip-meta num">${esc(meta)}</div>
            </button>
            <button type="button" class="scenario-chip-del" data-delete-scenario="${esc(s.id)}" aria-label="刪除情境 ${esc(s.name)}" title="刪除此情境">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        `;
      })
      .join('');
  }

  function renderFiltersAndWeights() {
    const f = state.filters;
    setValueIfUnfocused(document.getElementById('inputSearch'), f.search);
    document.getElementById('selectSortBy').value = f.sortBy;
    document.getElementById('selectRiskFilter').value = f.riskFilter;
    document.getElementById('chkUsedOnly').checked = f.usedOnly;
    document.getElementById('chkBudgetFitOnly').checked = f.budgetFitOnly;

    document.querySelectorAll('#cylinderFilters .toggle-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cyl === f.cylinder);
    });

    const container = document.getElementById('weightsSliders');
    const w = state.userProfile.weights;
    const totalW = Object.values(w).reduce((acc, v) => acc + (Number(v) || 0), 0) || 1;
    if (!container.querySelector('input')) {
      const weightsHtml = WEIGHT_LABELS.map(({ key, label }) => {
        const val = Number(w[key]) || 0;
        const pct = Math.round((val / totalW) * 100);
        return `
          <div class="weight-item">
            <div class="weight-item-top">
              <label for="w_${key}">${esc(label)}</label>
              <strong>${pct}%</strong>
            </div>
            <input type="range" id="w_${key}" data-weight-key="${key}" min="0" max="40" step="2" value="${val}">
          </div>
        `;
      }).join('');
      container.innerHTML = weightsHtml;
    } else {
      container.querySelectorAll('.weight-item').forEach((item) => {
        const input = item.querySelector('input');
        const labelVal = item.querySelector('strong');
        const v = Number(w[input.dataset.weightKey]) || 0;
        setValueIfUnfocused(input, v);
        labelVal.textContent = Math.round((v / totalW) * 100) + '%';
      });
    }
  }

  function renderRankingView(enrichedFiltered) {
    const listEl = document.getElementById('rankingList');
    document.getElementById('countVisibleBikes').textContent = String(enrichedFiltered.length);

    if (enrichedFiltered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>目前篩選條件下沒有符合的車款</h3>
          <p>可能是「僅看月付未超過上限」或風險篩選較嚴格。試著提高頭期款、調整期數，或重設篩選條件。</p>
          <button type="button" class="btn btn-primary" id="btnEmptyReset">重設所有篩選</button>
        </div>
      `;
      const btn = document.getElementById('btnEmptyReset');
      if (btn) btn.addEventListener('click', resetFilters);
      return;
    }

    listEl.innerHTML = enrichedFiltered
      .map(({ bike, eval: ev }, idx) => {
        const isTop1 = idx === 0;
        const isFocused = bike.id === state.focusBikeId;
        const isCompared = state.compareIds.includes(bike.id);
        const loan = ev.loan;
        const cm = ev.commuteMetrics;
        const isOver = loan.budgetStatus === 'over';

        const breakdownItems = [
          { label: '通勤適合度', val: ev.breakdown.commute },
          { label: 'CP與月付', val: ev.breakdown.valueBudget },
          { label: '動力熱血', val: ev.breakdown.powerThrill },
          { label: '聲浪魅力', val: ev.breakdown.sound },
          { label: '妥善與風險', val: ev.breakdown.reliability },
          { label: '油耗與維養', val: ev.breakdown.economy }
        ];

        const budgetPill =
          loan.budgetStatus === 'over'
            ? `<span class="status-tag tone-danger">超預算 +${fmtMoney(loan.monthlyPayment - state.loanConfig.targetMonthlyMax)}</span>`
            : loan.budgetStatus === 'cash'
              ? '<span class="status-tag tone-verified">全額付清</span>'
              : '<span class="status-tag tone-verified">月付達標</span>';

        const priceRangeText = `${fmtWan(bike.priceRange.low)}–${fmtWan(bike.priceRange.high)}`;

        return `
          <article class="bike-row ${isFocused ? 'is-focused' : ''}">
            <div class="bike-row-top">
              <div class="rank-badge ${isTop1 ? 'is-top1' : ''}" title="依目前權重計算之推薦總分">
                <span class="rank-pos">#${idx + 1}</span>
                <span class="rank-score">${ev.totalScore.toFixed(1)}</span>
              </div>

              <div class="bike-identity">
                <h3>
                  <span>${esc(bike.brand)} ${esc(bike.model)}</span>
                  <span class="bike-gen">${esc(bike.generation)}</span>
                  ${statusTagHtml(bike.specsStatus, bike.condition === 'used' ? '二手優先' : '新車')}
                </h3>
                <div class="bike-specs-line num">
                  <span>${esc(bike.displacementCc)} cc · ${esc(bike.cylinderLabel)}</span>
                  <span>車重 ${esc(bike.wetWeightKg || '—')} kg</span>
                  <span>座高 ${esc(bike.seatHeightMm || '—')} mm</span>
                  <span>油箱 ${esc(bike.tankLiters || '—')} L（約 ${cm.commuteDaysPerTank} 天加油）</span>
                  <span>估計油耗 ${esc(bike.fuelEconomy.avgKmL)} km/L</span>
                </div>
                <p class="bike-reason">${esc(ev.summaryReason)}</p>
              </div>

              <div class="bike-finance-box">
                <div class="finance-main-line">
                  <span class="finance-monthly ${isOver ? 'is-over' : 'is-ok'}">${fmtMoney(loan.monthlyPayment)}<small style="font-size:0.72rem;font-weight:500">/月</small></span>
                  ${budgetPill}
                </div>
                <div class="finance-sub-line num">
                  <span>行情參考 ${esc(priceRangeText)} ${statusTagHtml(bike.priceRange.status)}</span>
                  <span>總利息 ${fmtMoney(loan.totalInterest)}</span>
                </div>
                <div class="finance-sub-line num">
                  <span>月估油錢約 ${fmtMoney(cm.monthlyFuelCost)}</span>
                  <span>${isOver ? `達標需頭期 ${fmtMoney(loan.minDownForTargetMax)}` : `試算價 ${fmtMoney(loan.price)}`}</span>
                </div>
              </div>

              <div class="bike-row-actions">
                <button type="button" class="btn ${isFocused ? 'btn-primary' : 'btn-secondary'} btn-sm" data-focus-bike="${esc(bike.id)}">
                  ${isFocused ? '試算中' : '代入貸款試算'}
                </button>
                <button type="button" class="btn btn-subtle btn-sm" data-edit-bike="${esc(bike.id)}">編輯資料</button>
                <label class="check-item" style="font-size:0.78rem;padding:2px 2px">
                  <input type="checkbox" data-toggle-compare="${esc(bike.id)}" ${isCompared ? 'checked' : ''}>
                  <span>納入比較表</span>
                </label>
              </div>
            </div>

            <div class="bike-row-details">
              <div class="detail-col">
                <h4>
                  <span>六維評估拆解</span>
                  <span class="field-hint">滿分 10</span>
                </h4>
                <div class="score-bars">
                  ${breakdownItems
                    .map(
                      (item) => `
                    <div class="score-bar-row">
                      <span>${esc(item.label)}</span>
                      <div class="score-track"><div class="score-fill" style="width:${Math.min(100, item.val * 10)}%"></div></div>
                      <span class="score-val">${item.val.toFixed(1)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <div class="detail-col">
                <h4>優缺點重點</h4>
                <div class="pros-cons-grid">
                  <ul class="bullet-list">
                    ${(bike.pros || []).map((p) => `<li><strong>優：</strong>${esc(p)}</li>`).join('')}
                  </ul>
                  <ul class="bullet-list is-cons">
                    ${(bike.cons || []).map((c) => `<li><strong>缺：</strong>${esc(c)}</li>`).join('')}
                  </ul>
                </div>
              </div>

              <div class="detail-col">
                <h4>高里程與召回／ECU 風險</h4>
                <div class="risk-note-block">
                  <div>
                    <div class="risk-item-head">
                      <span>高里程風險</span>
                      ${riskTagHtml(bike.risks.highMileageLevel)}
                      ${statusTagHtml(bike.risks.highMileageStatus)}
                    </div>
                    <p>${esc(bike.risks.highMileageNote)}</p>
                  </div>
                  <div>
                    <div class="risk-item-head">
                      <span>召回／ECU 風險</span>
                      ${riskTagHtml(bike.risks.recallEcuLevel)}
                      ${statusTagHtml(bike.risks.recallEcuStatus)}
                    </div>
                    <p>${esc(bike.risks.recallEcuNote)}</p>
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderCompareView() {
    const table = document.getElementById('compareTable');
    const selected = getEnrichedBikes().filter(({ bike }) => state.compareIds.includes(bike.id));

    document.getElementById('countCompareBikes').textContent = String(selected.length);
    document.getElementById('compareSelectionInfo').textContent = `已勾選 ${selected.length} 台納入比較`;
    document.getElementById('chkHighlightBest').checked = state.highlightBest;

    if (selected.length === 0) {
      table.innerHTML = '<tbody><tr><td style="padding:28px;text-align:center">尚未勾選比較車款，請點右上角「全選比較」或至推薦排序勾選車款。</td></tr></tbody>';
      return;
    }

    const bestScore = Math.max(...selected.map((x) => x.eval.totalScore));
    const bestMonthly = Math.min(...selected.map((x) => x.eval.loan.monthlyPayment));
    const bestInterest = Math.min(...selected.map((x) => x.eval.loan.totalInterest));
    const bestCommute = Math.max(...selected.map((x) => x.eval.breakdown.commute));
    const bestPower = Math.max(...selected.map((x) => x.eval.breakdown.powerThrill));
    const bestSound = Math.max(...selected.map((x) => x.eval.breakdown.sound));
    const bestFuel = Math.max(...selected.map((x) => Number(x.bike.fuelEconomy.avgKmL) || 0));
    const bestMaint = Math.max(...selected.map((x) => Number(x.bike.scores.maintenance) || 0));
    const hl = (cond) => (state.highlightBest && cond ? 'cell-best' : '');

    const colSpan = selected.length + 1;

    const thead = `
      <thead>
        <tr>
          <th rowspan="2">比較項目</th>
          ${selected
            .map(
              ({ bike, eval: ev }) => `
            <th>
              <div class="compare-col-head">
                <div>${esc(bike.brand)} ${esc(bike.model)}</div>
                <span class="field-hint">${esc(bike.generation)} · 推薦分 <strong class="num">${ev.totalScore.toFixed(1)}</strong></span>
              </div>
            </th>
          `
            )
            .join('')}
        </tr>
        <tr class="compare-actions-row">
          ${selected
            .map(
              ({ bike }) => `
            <th>
              <div class="compare-col-actions">
                <button type="button" class="btn btn-subtle btn-sm" data-edit-bike="${esc(bike.id)}">編輯</button>
                <button type="button" class="btn btn-secondary btn-sm" data-focus-bike="${esc(bike.id)}">試算</button>
                <button type="button" class="btn btn-link" data-remove-compare="${esc(bike.id)}">移出</button>
              </div>
            </th>
          `
            )
            .join('')}
        </tr>
      </thead>
    `;

    const rows = [
      `<tr class="section-divider-row"><th colspan="${colSpan}">財務、二手行情與貸款試算（依目前試算參數）</th></tr>`,
      `<tr>
        <th>個人化推薦總分</th>
        ${selected
          .map(
            (x) => `<td class="${hl(x.eval.totalScore === bestScore)} num"><span class="cell-main">${x.eval.totalScore.toFixed(1)} / 100</span><span class="cell-sub">${esc(x.eval.summaryReason)}</span></td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>二手行情參考區間</th>
        ${selected
          .map(
            ({ bike }) => `
          <td class="num">
            <span class="cell-main">${fmtWan(bike.priceRange.low)} ～ ${fmtWan(bike.priceRange.high)}（中位 ${fmtWan(bike.priceRange.mid)}）</span>
            <div class="cell-tags">${statusTagHtml(bike.priceRange.status)}</div>
            <span class="cell-sub">${esc(bike.priceRange.note)}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>試算每月車貸</th>
        ${selected
          .map(({ eval: ev }) => {
            const isOver = ev.loan.budgetStatus === 'over';
            return `
            <td class="${hl(ev.loan.monthlyPayment === bestMonthly)} num">
              <span class="cell-main" style="color:${isOver ? 'var(--accent-redline)' : 'var(--tone-ok)'}">${fmtMoney(ev.loan.monthlyPayment)}／月</span>
              <span class="cell-sub">試算車價 ${fmtMoney(ev.loan.price)} · 頭期 ${fmtMoney(ev.loan.downPayment)} · ${ev.loan.termMonths} 期 (${ev.loan.annualRate}%)</span>
              <span class="cell-sub">${isOver ? `壓至 ${fmtMoney(state.loanConfig.targetMonthlyMax)} 需頭期 ${fmtMoney(ev.loan.minDownForTargetMax)}` : '符合每月目標預算'}</span>
            </td>`;
          })
          .join('')}
      </tr>`,
      `<tr>
        <th>貸款總利息與總支出</th>
        ${selected
          .map(
            ({ eval: ev }) => `
          <td class="${hl(ev.loan.totalInterest === bestInterest)} num">
            <span class="cell-main">利息 ${fmtMoney(ev.loan.totalInterest)}（佔本金 ${ev.loan.interestRatioPct}%）</span>
            <span class="cell-sub">貸款本金 ${fmtMoney(ev.loan.principal)} · 含頭期總付 ${fmtMoney(ev.loan.totalCostWithDown)}</span>
          </td>`
          )
          .join('')}
      </tr>`,

      `<tr class="section-divider-row"><th colspan="${colSpan}">通勤適合度、動力、聲浪與油耗</th></tr>`,
      `<tr>
        <th>日常通勤適合度<br><small style="font-weight:400">單趟 ${state.userProfile.oneWayKmMin}–${state.userProfile.oneWayKmMax} km</small></th>
        ${selected
          .map(
            ({ bike, eval: ev }) => `
          <td class="${hl(ev.breakdown.commute === bestCommute)}">
            <span class="cell-main num">${ev.breakdown.commute.toFixed(1)} / 10 · 單桶油約通勤 ${ev.commuteMetrics.commuteDaysPerTank} 天</span>
            <span class="cell-sub">座高 ${esc(bike.seatHeightMm || '—')} mm · 車重 ${esc(bike.wetWeightKg || '—')} kg · 油箱 ${esc(bike.tankLiters || '—')} L</span>
            <span class="cell-sub">${esc(bike.commuteNote)}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>動力與基本規格</th>
        ${selected
          .map(
            ({ bike, eval: ev }) => `
          <td class="${hl(ev.breakdown.powerThrill === bestPower)}">
            <span class="cell-main num">${ev.breakdown.powerThrill.toFixed(1)} / 10 · ${esc(bike.displacementCc)} cc ${esc(bike.cylinderLabel)}</span>
            <div class="cell-tags">${statusTagHtml(bike.specsStatus)}</div>
            <span class="cell-sub">馬力：${esc(bike.horsepowerText || '待補')}</span>
            <span class="cell-sub">扭力：${esc(bike.torqueText || '待補')}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>聲浪表現</th>
        ${selected
          .map(
            ({ bike, eval: ev }) => `
          <td class="${hl(ev.breakdown.sound === bestSound)}">
            <span class="cell-main num">${ev.breakdown.sound.toFixed(1)} / 10</span>
            <span class="cell-sub">${esc(bike.soundNote)}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>油耗與月估油費</th>
        ${selected
          .map(
            ({ bike, eval: ev }) => `
          <td class="${hl(Number(bike.fuelEconomy.avgKmL) === bestFuel)} num">
            <span class="cell-main">平均約 ${esc(bike.fuelEconomy.avgKmL)} km/L（範圍 ${esc(bike.fuelEconomy.minKmL)}–${esc(bike.fuelEconomy.maxKmL)}）</span>
            <div class="cell-tags">${statusTagHtml(bike.fuelEconomy.status)}</div>
            <span class="cell-sub">通勤月油費參考：約 ${fmtMoney(ev.commuteMetrics.monthlyFuelCost)}</span>
            <span class="cell-sub">${esc(bike.fuelEconomy.note)}</span>
          </td>`
          )
          .join('')}
      </tr>`,

      `<tr class="section-divider-row"><th colspan="${colSpan}">維修成本、高里程與召回／ECU 風險</th></tr>`,
      `<tr>
        <th>維修與保養成本</th>
        ${selected
          .map(
            ({ bike }) => `
          <td class="${hl(Number(bike.scores.maintenance) === bestMaint)}">
            <span class="cell-main num">親民度 ${Number(bike.scores.maintenance).toFixed(1)} / 10</span>
            <div class="cell-tags">${statusTagHtml(bike.maintenanceStatus)}</div>
            <span class="cell-sub">${esc(bike.maintenanceNote)}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>高里程風險</th>
        ${selected
          .map(
            ({ bike }) => `
          <td>
            <div class="cell-tags">${riskTagHtml(bike.risks.highMileageLevel)} ${statusTagHtml(bike.risks.highMileageStatus)}</div>
            <span class="cell-sub">${esc(bike.risks.highMileageNote)}</span>
          </td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>召回或 ECU 風險</th>
        ${selected
          .map(
            ({ bike }) => `
          <td>
            <div class="cell-tags">${riskTagHtml(bike.risks.recallEcuLevel)} ${statusTagHtml(bike.risks.recallEcuStatus)}</div>
            <span class="cell-sub">${esc(bike.risks.recallEcuNote)}</span>
          </td>`
          )
          .join('')}
      </tr>`,

      `<tr class="section-divider-row"><th colspan="${colSpan}">優缺點與資料更新紀錄</th></tr>`,
      `<tr>
        <th>主要優點</th>
        ${selected
          .map(
            ({ bike }) => `<td><ul class="bullet-list">${(bike.pros || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>主要缺點與留意點</th>
        ${selected
          .map(
            ({ bike }) => `<td><ul class="bullet-list is-cons">${(bike.cons || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul></td>`
          )
          .join('')}
      </tr>`,
      `<tr>
        <th>來源與更新日期</th>
        ${selected
          .map(
            ({ bike }) => `<td><span class="cell-main num">${esc(bike.updatedAt || '未填寫')}</span><span class="cell-sub">${esc(bike.sourceNote || '無備註')}</span></td>`
          )
          .join('')}
      </tr>`
    ];

    table.innerHTML = `${thead}<tbody>${rows.join('')}</tbody>`;
  }

  function renderScenarioMatrix() {
    const table = document.getElementById('scenarioMatrixTable');
    if (state.scenarios.length === 0) {
      table.innerHTML = '<tbody><tr><td style="padding:28px;text-align:center">請先於上方貸款試算區儲存至少一組預算情境，即可在此交叉比較所有車款的月付與總利息。</td></tr></tbody>';
      return;
    }

    const thead = `
      <thead>
        <tr>
          <th>車款（基準行情中位數）</th>
          ${state.scenarios
            .map(
              (s) => `
            <th>
              <div>${esc(s.name)}</div>
              <span class="field-hint num">頭期 ${fmtWan(s.config.downPayment)} · ${s.config.annualRate}% · ${s.config.termMonths}期 · 目標 ≤ ${fmtMoney(s.config.targetMonthlyMax)}</span>
              <div style="margin-top:6px">
                <button type="button" class="btn btn-secondary btn-sm" data-scenario-id="${esc(s.id)}">套用此情境</button>
              </div>
            </th>
          `
            )
            .join('')}
        </tr>
      </thead>
    `;

    const tbodyRows = state.bikes
      .map((bike) => {
        const cells = state.scenarios
          .map((s) => {
            const price = CALC.getBikePrice(bike, s.config);
            const loan = CALC.calculateLoan({
              price,
              downPayment: s.config.downPayment,
              annualRate: s.config.annualRate,
              termMonths: s.config.termMonths,
              targetMin: s.config.targetMonthlyMin,
              targetMax: s.config.targetMonthlyMax
            });
            const isOver = loan.budgetStatus === 'over';
            return `
              <td class="${!isOver ? 'cell-best' : ''} num">
                <span class="cell-main" style="color:${isOver ? 'var(--accent-redline)' : 'var(--tone-ok)'}">${fmtMoney(loan.monthlyPayment)}／月</span>
                <span class="cell-sub">車價 ${fmtWan(loan.price)} · 總利息 ${fmtMoney(loan.totalInterest)}</span>
                <div class="cell-tags">
                  ${
                    isOver
                      ? `<span class="status-tag tone-danger">超支 +${fmtMoney(loan.monthlyPayment - s.config.targetMonthlyMax)}</span>`
                      : '<span class="status-tag tone-verified">符合預算</span>'
                  }
                </div>
              </td>
            `;
          })
          .join('');

        return `
          <tr>
            <th>
              <div>${esc(bike.brand)} ${esc(bike.model)}</div>
              <span class="field-hint num">${fmtWan(bike.priceRange.low)}–${fmtWan(bike.priceRange.high)}</span>
            </th>
            ${cells}
          </tr>
        `;
      })
      .join('');

    table.innerHTML = `${thead}<tbody>${tbodyRows}</tbody>`;
  }

  function renderViewTabs() {
    document.querySelectorAll('.view-tab').forEach((tab) => {
      const active = tab.dataset.view === state.activeView;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    document.getElementById('viewRanking').hidden = state.activeView !== 'ranking';
    document.getElementById('viewCompare').hidden = state.activeView !== 'compare';
    document.getElementById('viewScenarios').hidden = state.activeView !== 'scenarios';
  }

  function renderAll() {
    renderProfileStrip();
    renderLoanControls();
    renderFiltersAndWeights();
    const filtered = getFilteredAndSorted();
    renderRankingView(filtered);
    renderCompareView();
    renderScenarioMatrix();
    renderViewTabs();
  }

  // ---------- 抽屜控制：新增／編輯車款 ----------

  function openBikeDrawer(bikeId = null) {
    const drawer = document.getElementById('bikeDrawer');
    const backdrop = document.getElementById('bikeDrawerBackdrop');
    const deleteBtn = document.getElementById('btnDeleteBike');
    const titleEl = document.getElementById('bikeDrawerTitle');
    const today = new Date().toISOString().slice(0, 10);

    const existing = bikeId ? state.bikes.find((b) => b.id === bikeId) : null;

    if (existing) {
      titleEl.textContent = `編輯車款：${existing.brand} ${existing.model}`;
      deleteBtn.hidden = false;
      document.getElementById('fBikeId').value = existing.id;
      document.getElementById('fBrand').value = existing.brand || '';
      document.getElementById('fModel').value = existing.model || '';
      document.getElementById('fGeneration').value = existing.generation || '';
      document.getElementById('fBodyStyle').value = existing.bodyStyle || '街車';
      document.getElementById('fCondition').value = existing.condition || 'used';
      document.getElementById('fSpecsStatus').value = existing.specsStatus || 'pending';
      document.getElementById('fCylinders').value = String(existing.cylinders || 4);
      document.getElementById('fCylinderLabel').value = existing.cylinderLabel || '';
      document.getElementById('fDisplacement').value = existing.displacementCc || '';
      document.getElementById('fWetWeight').value = existing.wetWeightKg || '';
      document.getElementById('fSeatHeight').value = existing.seatHeightMm || '';
      document.getElementById('fTankLiters').value = existing.tankLiters || '';
      document.getElementById('fHorsepower').value = existing.horsepowerText || '';
      document.getElementById('fTorque').value = existing.torqueText || '';

      document.getElementById('fPriceLow').value = existing.priceRange.low;
      document.getElementById('fPriceMid').value = existing.priceRange.mid;
      document.getElementById('fPriceHigh').value = existing.priceRange.high;
      document.getElementById('fPriceStatus').value = existing.priceRange.status || 'market_est';
      document.getElementById('fPriceNote').value = existing.priceRange.note || '';

      document.getElementById('fFuelMin').value = existing.fuelEconomy.minKmL || '';
      document.getElementById('fFuelAvg').value = existing.fuelEconomy.avgKmL || '';
      document.getElementById('fFuelMax').value = existing.fuelEconomy.maxKmL || '';
      document.getElementById('fFuelStatus').value = existing.fuelEconomy.status || 'market_est';
      document.getElementById('fFuelNote').value = existing.fuelEconomy.note || '';

      document.getElementById('fScoreCommute').value = existing.scores.commute;
      document.getElementById('fScorePower').value = existing.scores.power;
      document.getElementById('fScoreSound').value = existing.scores.sound;
      document.getElementById('fScoreMaint').value = existing.scores.maintenance;
      document.getElementById('fScoreCp').value = existing.scores.valueCp;

      document.getElementById('fCommuteNote').value = existing.commuteNote || '';
      document.getElementById('fSoundNote').value = existing.soundNote || '';
      document.getElementById('fMaintStatus').value = existing.maintenanceStatus || 'market_est';
      document.getElementById('fMaintNote').value = existing.maintenanceNote || '';
      document.getElementById('fUpdatedAt').value = existing.updatedAt || today;

      document.getElementById('fHmLevel').value = existing.risks.highMileageLevel || 'medium';
      document.getElementById('fHmStatus').value = existing.risks.highMileageStatus || 'market_est';
      document.getElementById('fHmNote').value = existing.risks.highMileageNote || '';

      document.getElementById('fEcuLevel').value = existing.risks.recallEcuLevel || 'medium';
      document.getElementById('fEcuStatus').value = existing.risks.recallEcuStatus || 'pending';
      document.getElementById('fEcuNote').value = existing.risks.recallEcuNote || '';

      document.getElementById('fPros').value = (existing.pros || []).join('\n');
      document.getElementById('fCons').value = (existing.cons || []).join('\n');
      document.getElementById('fSourceNote').value = existing.sourceNote || '';
    } else {
      titleEl.textContent = '新增自訂車款';
      deleteBtn.hidden = true;
      document.getElementById('bikeForm').reset();
      document.getElementById('fBikeId').value = '';
      document.getElementById('fBodyStyle').value = '街車';
      document.getElementById('fCondition').value = 'used';
      document.getElementById('fSpecsStatus').value = 'pending';
      document.getElementById('fPriceStatus').value = 'pending';
      document.getElementById('fFuelStatus').value = 'pending';
      document.getElementById('fMaintStatus').value = 'pending';
      document.getElementById('fHmStatus').value = 'pending';
      document.getElementById('fEcuStatus').value = 'pending';
      document.getElementById('fCylinders').value = '4';
      document.getElementById('fCylinderLabel').value = '並列四缸';
      document.getElementById('fPriceLow').value = '180000';
      document.getElementById('fPriceMid').value = '220000';
      document.getElementById('fPriceHigh').value = '260000';
      document.getElementById('fFuelMin').value = '15';
      document.getElementById('fFuelAvg').value = '18';
      document.getElementById('fFuelMax').value = '21';
      document.getElementById('fScoreCommute').value = '7.5';
      document.getElementById('fScorePower').value = '8.0';
      document.getElementById('fScoreSound').value = '8.0';
      document.getElementById('fScoreMaint').value = '7.5';
      document.getElementById('fScoreCp').value = '8.0';
      document.getElementById('fUpdatedAt').value = today;
    }

    backdrop.hidden = false;
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    document.getElementById('fBrand').focus();
  }

  function closeBikeDrawer() {
    document.getElementById('bikeDrawer').classList.remove('is-open');
    document.getElementById('bikeDrawer').setAttribute('aria-hidden', 'true');
    document.getElementById('bikeDrawerBackdrop').hidden = true;
  }

  function handleBikeFormSubmit(e) {
    e.preventDefault();
    const idVal = document.getElementById('fBikeId').value.trim();
    const brand = document.getElementById('fBrand').value.trim();
    const model = document.getElementById('fModel').value.trim();
    if (!brand || !model) {
      showToast('請填寫廠牌與車款名稱', true);
      return;
    }

    const priceLow = Math.max(0, Number(document.getElementById('fPriceLow').value) || 0);
    const priceMid = Math.max(0, Number(document.getElementById('fPriceMid').value) || 0);
    const priceHigh = Math.max(priceMid, Number(document.getElementById('fPriceHigh').value) || 0);

    const cyl = Number(document.getElementById('fCylinders').value) || 4;
    const defaultCylLabel = { 1: '單缸', 2: '並列雙缸', 3: '並列三缸', 4: '並列四缸' }[cyl] || `${cyl} 缸`;

    const bikeRecord = {
      id: idVal || 'bike-' + Date.now().toString(36),
      brand,
      model,
      generation: document.getElementById('fGeneration').value.trim() || '年份待補',
      bodyStyle: document.getElementById('fBodyStyle').value.trim() || '街車',
      condition: document.getElementById('fCondition').value,
      displacementCc: Number(document.getElementById('fDisplacement').value) || 650,
      cylinders: cyl,
      cylinderLabel: document.getElementById('fCylinderLabel').value.trim() || defaultCylLabel,
      horsepowerText: document.getElementById('fHorsepower').value.trim() || '待確認',
      torqueText: document.getElementById('fTorque').value.trim() || '待確認',
      wetWeightKg: Number(document.getElementById('fWetWeight').value) || 200,
      seatHeightMm: Number(document.getElementById('fSeatHeight').value) || 810,
      tankLiters: Number(document.getElementById('fTankLiters').value) || 15,
      priceRange: {
        low: Math.min(priceLow, priceMid),
        mid: priceMid,
        high: priceHigh,
        status: document.getElementById('fPriceStatus').value,
        note: document.getElementById('fPriceNote').value.trim() || '尚未填寫行情備註，待實車核對。'
      },
      specsStatus: document.getElementById('fSpecsStatus').value,
      fuelEconomy: {
        minKmL: Number(document.getElementById('fFuelMin').value) || 15,
        avgKmL: Number(document.getElementById('fFuelAvg').value) || 18,
        maxKmL: Number(document.getElementById('fFuelMax').value) || 20,
        status: document.getElementById('fFuelStatus').value,
        note: document.getElementById('fFuelNote').value.trim() || '待實車驗證油耗。'
      },
      scores: {
        commute: clampScore(document.getElementById('fScoreCommute').value),
        power: clampScore(document.getElementById('fScorePower').value),
        sound: clampScore(document.getElementById('fScoreSound').value),
        maintenance: clampScore(document.getElementById('fScoreMaint').value),
        valueCp: clampScore(document.getElementById('fScoreCp').value)
      },
      risks: {
        highMileageLevel: document.getElementById('fHmLevel').value,
        highMileageNote: document.getElementById('fHmNote').value.trim() || '待補高里程檢查重點。',
        highMileageStatus: document.getElementById('fHmStatus').value,
        recallEcuLevel: document.getElementById('fEcuLevel').value,
        recallEcuNote: document.getElementById('fEcuNote').value.trim() || '看車前請查核 VIN 原廠召回與 ECU 狀態。',
        recallEcuStatus: document.getElementById('fEcuStatus').value
      },
      maintenanceNote: document.getElementById('fMaintNote').value.trim() || '待補保養與耗材費用紀錄。',
      maintenanceStatus: document.getElementById('fMaintStatus').value,
      commuteNote: document.getElementById('fCommuteNote').value.trim() || '待補騎姿與日常通勤感受。',
      soundNote: document.getElementById('fSoundNote').value.trim() || '待補排氣與進氣聲浪感受。',
      pros: splitLines(document.getElementById('fPros').value),
      cons: splitLines(document.getElementById('fCons').value),
      updatedAt: document.getElementById('fUpdatedAt').value || new Date().toISOString().slice(0, 10),
      sourceNote: document.getElementById('fSourceNote').value.trim() || '個人手動新增／更新'
    };

    const existingIdx = state.bikes.findIndex((b) => b.id === bikeRecord.id);
    if (existingIdx >= 0) {
      state.bikes[existingIdx] = bikeRecord;
      showToast(`已更新「${bikeRecord.brand} ${bikeRecord.model}」`);
    } else {
      state.bikes.push(bikeRecord);
      state.compareIds.push(bikeRecord.id);
      state.focusBikeId = bikeRecord.id;
      showToast(`已新增「${bikeRecord.brand} ${bikeRecord.model}」並納入比較`);
    }

    saveState();
    closeBikeDrawer();
    renderAll();
  }

  function clampScore(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 7;
    return Math.min(10, Math.max(1, Number(n.toFixed(1))));
  }

  function splitLines(text) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return lines.length > 0 ? lines : ['待補充'];
  }

  // ---------- 抽屜控制：個人偏好 ----------

  function openProfileDrawer() {
    const p = state.userProfile;
    document.getElementById('pPurpose').value = p.purpose || '';
    document.getElementById('pKmMin').value = p.oneWayKmMin;
    document.getElementById('pKmMax').value = p.oneWayKmMax;
    document.getElementById('pDaysPerMonth').value = p.commuteDaysPerMonth;
    document.getElementById('pFuelPrice').value = p.fuelPricePerLiter;

    const cylSet = new Set(p.preferredCylinders || []);
    document.getElementById('pCyl3').checked = cylSet.has(3);
    document.getElementById('pCyl4').checked = cylSet.has(4);
    document.getElementById('pCyl2').checked = cylSet.has(2);
    document.getElementById('pCyl1').checked = cylSet.has(1);
    document.getElementById('pPreferUsed').checked = Boolean(p.preferUsed);

    document.getElementById('profileDrawerBackdrop').hidden = false;
    const drawer = document.getElementById('profileDrawer');
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    document.getElementById('pPurpose').focus();
  }

  function closeProfileDrawer() {
    const drawer = document.getElementById('profileDrawer');
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    document.getElementById('profileDrawerBackdrop').hidden = true;
  }

  function resetFilters() {
    state.filters = {
      search: '',
      cylinder: 'all',
      usedOnly: false,
      budgetFitOnly: false,
      riskFilter: 'all',
      sortBy: 'score_desc'
    };
    saveState();
    renderAll();
  }

  // ---------- 事件綁定 ----------

  function bindEvents() {
    // 貸款試算輸入
    document.getElementById('selectFocusBike').addEventListener('change', (e) => {
      state.focusBikeId = e.target.value;
      saveState();
      renderAll();
    });

    document.getElementById('selectPriceMode').addEventListener('change', (e) => {
      state.loanConfig.priceMode = e.target.value;
      if (e.target.value === 'custom') {
        const focusBike = state.bikes.find((b) => b.id === state.focusBikeId);
        if (focusBike && !state.loanConfig.customPrice) {
          state.loanConfig.customPrice = focusBike.priceRange.mid;
        }
      }
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    document.getElementById('inputCustomPrice').addEventListener('input', (e) => {
      state.loanConfig.customPrice = Math.max(0, Number(e.target.value) || 0);
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    const syncDown = (val) => {
      state.loanConfig.downPayment = Math.max(0, Number(val) || 0);
      state.activeScenarioId = null;
      saveState();
      renderAll();
    };
    document.getElementById('inputDownPayment').addEventListener('input', (e) => syncDown(e.target.value));
    document.getElementById('rangeDownPayment').addEventListener('input', (e) => syncDown(e.target.value));

    const syncRate = (val) => {
      state.loanConfig.annualRate = Math.max(0, Math.min(30, Number(val) || 0));
      state.activeScenarioId = null;
      saveState();
      renderAll();
    };
    document.getElementById('inputAnnualRate').addEventListener('input', (e) => syncRate(e.target.value));
    document.getElementById('rangeAnnualRate').addEventListener('input', (e) => syncRate(e.target.value));

    document.getElementById('selectTermMonths').addEventListener('change', (e) => {
      state.loanConfig.termMonths = Number(e.target.value) || 48;
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    document.getElementById('inputTargetMin').addEventListener('input', (e) => {
      state.loanConfig.targetMonthlyMin = Math.max(0, Number(e.target.value) || 0);
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    document.getElementById('inputTargetMax').addEventListener('input', (e) => {
      state.loanConfig.targetMonthlyMax = Math.max(500, Number(e.target.value) || 5000);
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    // 儲存新預算情境
    document.getElementById('btnSaveScenario').addEventListener('click', () => {
      const input = document.getElementById('inputScenarioName');
      const name = input.value.trim();
      if (!name) {
        showToast('請先輸入預算情境名稱', true);
        input.focus();
        return;
      }
      const newScenario = {
        id: 'scn-' + Date.now().toString(36),
        name,
        note: `自訂儲存於 ${new Date().toISOString().slice(0, 10)}`,
        createdAt: new Date().toISOString().slice(0, 10),
        config: deepClone(state.loanConfig)
      };
      state.scenarios.push(newScenario);
      state.activeScenarioId = newScenario.id;
      input.value = '';
      saveState();
      renderAll();
      showToast(`已儲存預算情境「${name}」`);
    });

    // 情境點擊（事件委派，同時涵蓋情境列與交叉試算表）
    document.addEventListener('click', (e) => {
      const applyScenarioBtn = e.target.closest('[data-scenario-id]');
      if (applyScenarioBtn) {
        const sid = applyScenarioBtn.dataset.scenarioId;
        const found = state.scenarios.find((s) => s.id === sid);
        if (found) {
          state.loanConfig = deepClone(found.config);
          state.activeScenarioId = found.id;
          saveState();
          renderAll();
          showToast(`已套用情境「${found.name}」`);
        }
        return;
      }

      const delScenarioBtn = e.target.closest('[data-delete-scenario]');
      if (delScenarioBtn) {
        const sid = delScenarioBtn.dataset.deleteScenario;
        const found = state.scenarios.find((s) => s.id === sid);
        state.scenarios = state.scenarios.filter((s) => s.id !== sid);
        if (state.activeScenarioId === sid) state.activeScenarioId = null;
        saveState();
        renderAll();
        if (found) showToast(`已刪除情境「${found.name}」`);
        return;
      }

      const focusBtn = e.target.closest('[data-focus-bike]');
      if (focusBtn) {
        state.focusBikeId = focusBtn.dataset.focusBike;
        saveState();
        renderAll();
        const focusBike = state.bikes.find((b) => b.id === state.focusBikeId);
        if (focusBike) showToast(`貸款試算已切換為「${focusBike.model}」`);
        return;
      }

      const editBtn = e.target.closest('[data-edit-bike]');
      if (editBtn) {
        openBikeDrawer(editBtn.dataset.editBike);
        return;
      }

      const removeCompareBtn = e.target.closest('[data-remove-compare]');
      if (removeCompareBtn) {
        const bid = removeCompareBtn.dataset.removeCompare;
        state.compareIds = state.compareIds.filter((id) => id !== bid);
        saveState();
        renderAll();
      }
    });

    // 勾選比較表
    document.addEventListener('change', (e) => {
      const cmpBox = e.target.closest('[data-toggle-compare]');
      if (cmpBox) {
        const bid = cmpBox.dataset.toggleCompare;
        if (cmpBox.checked) {
          if (!state.compareIds.includes(bid)) state.compareIds.push(bid);
        } else {
          state.compareIds = state.compareIds.filter((id) => id !== bid);
        }
        saveState();
        renderCompareView();
      }
    });

    // 篩選器
    document.getElementById('inputSearch').addEventListener('input', (e) => {
      state.filters.search = e.target.value;
      saveState();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('selectSortBy').addEventListener('change', (e) => {
      state.filters.sortBy = e.target.value;
      saveState();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('selectRiskFilter').addEventListener('change', (e) => {
      state.filters.riskFilter = e.target.value;
      saveState();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('cylinderFilters').addEventListener('click', (e) => {
      const pill = e.target.closest('.toggle-pill');
      if (!pill) return;
      state.filters.cylinder = pill.dataset.cyl;
      saveState();
      renderFiltersAndWeights();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('chkUsedOnly').addEventListener('change', (e) => {
      state.filters.usedOnly = e.target.checked;
      saveState();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('chkBudgetFitOnly').addEventListener('change', (e) => {
      state.filters.budgetFitOnly = e.target.checked;
      saveState();
      renderRankingView(getFilteredAndSorted());
    });

    document.getElementById('btnResetFilters').addEventListener('click', resetFilters);

    // 權重滑桿（事件委派）
    document.getElementById('weightsSliders').addEventListener('input', (e) => {
      const key = e.target.dataset.weightKey;
      if (!key) return;
      state.userProfile.weights[key] = Number(e.target.value) || 0;
      saveState();
      // 更新百分比顯示不重建 slider DOM 以保持拖曳流暢
      const totalW = Object.values(state.userProfile.weights).reduce((a, b) => a + (Number(b) || 0), 0) || 1;
      document.querySelectorAll('#weightsSliders .weight-item').forEach((item) => {
        const input = item.querySelector('input');
        const labelVal = item.querySelector('strong');
        const v = Number(state.userProfile.weights[input.dataset.weightKey]) || 0;
        labelVal.textContent = Math.round((v / totalW) * 100) + '%';
      });
      renderRankingView(getFilteredAndSorted());
      renderCompareView();
    });

    document.getElementById('btnResetWeights').addEventListener('click', () => {
      state.userProfile.weights = deepClone(DATA.DEFAULT_USER_PROFILE.weights);
      saveState();
      renderAll();
      showToast('已恢復預設推薦權重');
    });

    // 檢視分頁切換
    document.querySelectorAll('.view-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.activeView = tab.dataset.view;
        saveState();
        renderViewTabs();
      });
    });

    document.getElementById('btnSelectAllCompare').addEventListener('click', () => {
      state.compareIds = state.bikes.map((b) => b.id);
      saveState();
      renderAll();
      showToast(`已將全部 ${state.bikes.length} 台車款納入比較`);
    });

    document.getElementById('chkHighlightBest').addEventListener('change', (e) => {
      state.highlightBest = e.target.checked;
      saveState();
      renderCompareView();
    });

    // 車款抽屜事件
    document.getElementById('btnAddBike').addEventListener('click', () => openBikeDrawer(null));
    document.getElementById('btnCloseBikeDrawer').addEventListener('click', closeBikeDrawer);
    document.getElementById('btnCancelBikeDrawer').addEventListener('click', closeBikeDrawer);
    document.getElementById('bikeDrawerBackdrop').addEventListener('click', closeBikeDrawer);
    document.getElementById('bikeForm').addEventListener('submit', handleBikeFormSubmit);

    document.getElementById('btnDeleteBike').addEventListener('click', () => {
      const id = document.getElementById('fBikeId').value;
      if (state.bikes.length <= 1) {
        showToast('至少需保留一台車款', true);
        return;
      }
      const target = state.bikes.find((b) => b.id === id);
      if (!target) return;
      if (!window.confirm(`確定要刪除「${target.brand} ${target.model}」嗎？`)) return;

      state.bikes = state.bikes.filter((b) => b.id !== id);
      state.compareIds = state.compareIds.filter((cid) => cid !== id);
      if (state.focusBikeId === id) state.focusBikeId = state.bikes[0].id;
      saveState();
      closeBikeDrawer();
      renderAll();
      showToast(`已刪除「${target.brand} ${target.model}」`);
    });

    // 個人條件抽屜事件
    document.getElementById('btnOpenProfile').addEventListener('click', openProfileDrawer);
    document.getElementById('btnCloseProfileDrawer').addEventListener('click', closeProfileDrawer);
    document.getElementById('btnCancelProfileDrawer').addEventListener('click', closeProfileDrawer);
    document.getElementById('profileDrawerBackdrop').addEventListener('click', closeProfileDrawer);

    document.getElementById('profileForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const kmMin = Math.max(1, Number(document.getElementById('pKmMin').value) || 25);
      const kmMax = Math.max(kmMin, Number(document.getElementById('pKmMax').value) || 50);
      const cyls = [3, 4, 2, 1].filter((c) => document.getElementById('pCyl' + c).checked);

      state.userProfile.purpose = document.getElementById('pPurpose').value.trim() || '日常通勤';
      state.userProfile.oneWayKmMin = kmMin;
      state.userProfile.oneWayKmMax = kmMax;
      state.userProfile.commuteDaysPerMonth = Math.max(1, Number(document.getElementById('pDaysPerMonth').value) || 22);
      state.userProfile.fuelPricePerLiter = Math.max(10, Number(document.getElementById('pFuelPrice').value) || 31.5);
      state.userProfile.preferredCylinders = cyls.length > 0 ? cyls : [3, 4];
      state.userProfile.preferUsed = document.getElementById('pPreferUsed').checked;

      saveState();
      closeProfileDrawer();
      renderAll();
      showToast('已更新個人通勤條件與偏好');
    });

    document.getElementById('btnResetProfile').addEventListener('click', () => {
      state.userProfile = deepClone(DATA.DEFAULT_USER_PROFILE);
      saveState();
      closeProfileDrawer();
      renderAll();
      showToast('已恢復預設通勤條件與偏好');
    });

    // JSON 匯出／匯入／重設
    document.getElementById('btnExportJson').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        schemaVersion: state.schemaVersion,
        userProfile: state.userProfile,
        loanConfig: state.loanConfig,
        scenarios: state.scenarios,
        bikes: state.bikes
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `moto-picker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('已匯出車款、偏好與預算情境 JSON');
    });

    document.getElementById('inputImportJson').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (!parsed || !Array.isArray(parsed.bikes) || parsed.bikes.length === 0) {
            throw new Error('JSON 內缺少有效的 bikes 陣列');
          }
          state.bikes = parsed.bikes;
          if (parsed.userProfile) state.userProfile = { ...state.userProfile, ...parsed.userProfile };
          if (parsed.loanConfig) state.loanConfig = { ...state.loanConfig, ...parsed.loanConfig };
          if (Array.isArray(parsed.scenarios)) state.scenarios = parsed.scenarios;
          state.focusBikeId = state.bikes[0].id;
          state.compareIds = state.bikes.map((b) => b.id);
          saveState();
          renderAll();
          showToast(`已成功匯入 ${state.bikes.length} 台車款與設定`);
        } catch (err) {
          showToast('匯入失敗：JSON 格式無效（' + err.message + '）', true);
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    document.getElementById('btnResetAllData').addEventListener('click', () => {
      if (!window.confirm('確定要清除所有自訂車款與預算情境，還原成初始資料嗎？')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = createDefaultState();
      saveState();
      renderAll();
      showToast('已還原為初始預設資料庫');
    });

    // Esc 鍵關閉抽屜
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeBikeDrawer();
        closeProfileDrawer();
      }
    });
  }

  bindEvents();
  renderAll();
})();
