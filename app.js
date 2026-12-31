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

  const PRICE_MODE_SHORT = {
    low: '低標',
    mid: '中位數',
    high: '高標',
    custom: '自訂價'
  };

  // 資料驅動的車款表單欄位對應表：新增欄位只需在這裡加一列即可同時支援讀寫
  const BIKE_FORM_FIELDS = [
    { id: 'fBikeId', path: 'id', type: 'text', defaultVal: '' },
    { id: 'fBrand', path: 'brand', type: 'text', defaultVal: '' },
    { id: 'fModel', path: 'model', type: 'text', defaultVal: '' },
    { id: 'fGeneration', path: 'generation', type: 'text', defaultVal: '' },
    { id: 'fImageUrl', path: 'imageUrl', type: 'text', defaultVal: '' },
    { id: 'fBodyStyle', path: 'bodyStyle', type: 'text', defaultVal: '街車' },
    { id: 'fCondition', path: 'condition', type: 'text', defaultVal: 'used' },
    { id: 'fSpecsStatus', path: 'specsStatus', type: 'text', defaultVal: 'pending' },
    { id: 'fCylinders', path: 'cylinders', type: 'number', defaultVal: 4 },
    { id: 'fCylinderLabel', path: 'cylinderLabel', type: 'text', defaultVal: '並列四缸' },
    { id: 'fDisplacement', path: 'displacementCc', type: 'number', defaultVal: '' },
    { id: 'fWetWeight', path: 'wetWeightKg', type: 'number', defaultVal: '' },
    { id: 'fSeatHeight', path: 'seatHeightMm', type: 'number', defaultVal: '' },
    { id: 'fTankLiters', path: 'tankLiters', type: 'number', defaultVal: '' },
    { id: 'fHorsepower', path: 'horsepowerText', type: 'text', defaultVal: '' },
    { id: 'fTorque', path: 'torqueText', type: 'text', defaultVal: '' },
    { id: 'fPriceLow', path: 'priceRange.low', type: 'number', defaultVal: 180000 },
    { id: 'fPriceMid', path: 'priceRange.mid', type: 'number', defaultVal: 220000 },
    { id: 'fPriceHigh', path: 'priceRange.high', type: 'number', defaultVal: 260000 },
    { id: 'fPriceStatus', path: 'priceRange.status', type: 'text', defaultVal: 'pending' },
    { id: 'fPriceNote', path: 'priceRange.note', type: 'text', defaultVal: '' },
    { id: 'fFuelMin', path: 'fuelEconomy.minKmL', type: 'number', defaultVal: 15 },
    { id: 'fFuelAvg', path: 'fuelEconomy.avgKmL', type: 'number', defaultVal: 18 },
    { id: 'fFuelMax', path: 'fuelEconomy.maxKmL', type: 'number', defaultVal: 21 },
    { id: 'fFuelStatus', path: 'fuelEconomy.status', type: 'text', defaultVal: 'pending' },
    { id: 'fFuelNote', path: 'fuelEconomy.note', type: 'text', defaultVal: '' },
    { id: 'fScoreCommute', path: 'scores.commute', type: 'number', defaultVal: 7.5 },
    { id: 'fScorePower', path: 'scores.power', type: 'number', defaultVal: 8.0 },
    { id: 'fScoreSound', path: 'scores.sound', type: 'number', defaultVal: 8.0 },
    { id: 'fScoreMaint', path: 'scores.maintenance', type: 'number', defaultVal: 7.5 },
    { id: 'fScoreCp', path: 'scores.valueCp', type: 'number', defaultVal: 8.0 },
    { id: 'fCommuteNote', path: 'commuteNote', type: 'text', defaultVal: '' },
    { id: 'fSoundNote', path: 'soundNote', type: 'text', defaultVal: '' },
    { id: 'fMaintStatus', path: 'maintenanceStatus', type: 'text', defaultVal: 'pending' },
    { id: 'fMaintNote', path: 'maintenanceNote', type: 'text', defaultVal: '' },
    { id: 'fUpdatedAt', path: 'updatedAt', type: 'date', defaultVal: '' },
    { id: 'fHmLevel', path: 'risks.highMileageLevel', type: 'text', defaultVal: 'medium' },
    { id: 'fHmStatus', path: 'risks.highMileageStatus', type: 'text', defaultVal: 'pending' },
    { id: 'fHmNote', path: 'risks.highMileageNote', type: 'text', defaultVal: '' },
    { id: 'fEcuLevel', path: 'risks.recallEcuLevel', type: 'text', defaultVal: 'medium' },
    { id: 'fEcuStatus', path: 'risks.recallEcuStatus', type: 'text', defaultVal: 'pending' },
    { id: 'fEcuNote', path: 'risks.recallEcuNote', type: 'text', defaultVal: '' },
    { id: 'fPros', path: 'pros', type: 'lines', defaultVal: [] },
    { id: 'fCons', path: 'cons', type: 'lines', defaultVal: [] },
    { id: 'fSourceNote', path: 'sourceNote', type: 'text', defaultVal: '' }
  ];

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function localDateStr(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getByPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
  }

  function setByPath(obj, path, val) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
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
      rankingLayout: 'grid',
      highlightBest: true,
      localListings: [],
      dismissedListingKeys: [],
      showDismissedListings: false
    };
  }

  function loadState() {
    const fallback = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const normalized = CALC.normalizeImportPayload(parsed, fallback);

      const merged = {
        ...fallback,
        ...normalized,
        activeScenarioId: parsed.activeScenarioId || null,
        focusBikeId: parsed.focusBikeId || normalized.bikes[0].id,
        compareIds: Array.isArray(parsed.compareIds) ? parsed.compareIds : normalized.bikes.map((b) => b.id),
        filters: {
          ...fallback.filters,
          ...(parsed.filters && typeof parsed.filters === 'object' ? parsed.filters : {})
        },
        activeView: ['ranking', 'compare', 'scenarios', 'listings'].includes(parsed.activeView) ? parsed.activeView : 'ranking',
        rankingLayout: parsed.rankingLayout === 'list' ? 'list' : 'grid',
        highlightBest: parsed.highlightBest !== undefined ? Boolean(parsed.highlightBest) : true,
        localListings: Array.isArray(parsed.localListings) ? CALC.mergeListings([], parsed.localListings) : [],
        dismissedListingKeys: Array.isArray(parsed.dismissedListingKeys) ? parsed.dismissedListingKeys.map(String) : [],
        showDismissedListings: Boolean(parsed.showDismissedListings)
      };

      const bikeIds = new Set(merged.bikes.map((b) => b.id));
      if (!bikeIds.has(merged.focusBikeId)) merged.focusBikeId = merged.bikes[0].id;
      merged.compareIds = merged.compareIds.filter((id) => bikeIds.has(id));
      if (merged.compareIds.length === 0) merged.compareIds = merged.bikes.map((b) => b.id);
      if (merged.activeScenarioId && !merged.scenarios.some((s) => s.id === merged.activeScenarioId)) {
        merged.activeScenarioId = null;
      }
      return merged;
    } catch (err) {
      console.warn('讀取本機設定失敗，使用預設資料：', err);
      return fallback;
    }
  }

  let state = loadState();
  let saveTimer = null;
  let lastFocusSelectSignature = '';
  let remoteListings = [];
  let remoteListingsMeta = {
    updatedAt: '',
    updatedBy: '',
    statusText: '正在讀取 listings.json...'
  };

  const listingKey = CALC.listingKey;

  function dismissedKeys() {
    // Older versions stored the exact URL, including share parameters.
    return new Set(state.dismissedListingKeys.map(key =>
      key.startsWith('url:') ? listingKey({url: key.slice(4)}) : key
    ));
  }

  function getMergedListings() {
    return CALC.mergeListings(remoteListings, state.localListings, { preferBasePhoto: true });
  }

  function saveState() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('無法儲存至 localStorage：', err);
    }
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 250);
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
    return `<span class="status-tag tone-${meta.tone}" title="${esc(meta.description)}">${esc(customText || meta.shortLabel)}</span>`;
  }

  function riskTagHtml(level) {
    const meta = RISK_LABELS[level] || RISK_LABELS.medium;
    return `<span class="status-tag ${meta.tone}">${esc(meta.text)}</span>`;
  }

  function bikePhotoHtml(bike, opts = {}) {
    const safeUrl = CALC.sanitizeImageUrl(bike && bike.imageUrl);
    const altText = bike ? `${bike.brand || ''} ${bike.model || ''} 參考車圖`.trim() : '車款參考圖';
    const compact = Boolean(opts.compact);
    const svgWidth = compact ? 40 : 62;
    const svgHeight = compact ? 26 : 38;
    const fallbackHtml = `
      <div class="bike-img-fallback"${safeUrl ? ' hidden' : ''}>
        <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 64 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="14" cy="29" r="8"/>
          <circle cx="50" cy="29" r="8"/>
          <path d="M22 29h15l8-15h-14l-5.5 9.5"/>
          <path d="M39 11h8.5l4 6.5"/>
          <path d="M16 18h12.5"/>
          <path d="M28 18l-5 11"/>
        </svg>
        ${compact ? '' : '<span>尚無車款照片</span>'}
      </div>
    `;
    const imgHtml = safeUrl
      ? `<img class="bike-photo-img" src="${esc(safeUrl)}" alt="${esc(altText)}" loading="lazy" decoding="async" data-bike-img="1">`
      : '';
    return imgHtml + fallbackHtml;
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

  function setValueIfUnfocused(el, val) {
    if (el && document.activeElement !== el) {
      el.value = String(val);
    }
  }

  // ---------- 資料計算與篩選 ----------

  function getEnrichedBikes() {
    return state.bikes.map((bike) => ({
      bike,
      eval: CALC.scoreBike(bike, state.loanConfig, state.userProfile)
    }));
  }

  function getFilteredAndSorted(enrichedList) {
    const f = state.filters;
    const keyword = (f.search || '').trim().toLowerCase();
    const source = enrichedList || getEnrichedBikes();

    const list = source.filter(({ bike, eval: ev }) => {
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
    const range = CALC.normalizeTargetRange(state.loanConfig.targetMonthlyMin, state.loanConfig.targetMonthlyMax);
    const { monthlyKm } = CALC.calculateCommuteMetrics(null, p);
    const cylNames = (p.preferredCylinders || [])
      .map((c) => ({ 1: '單缸', 2: '雙缸', 3: '三缸', 4: '四缸' }[c] || `${c}缸`))
      .join('／') || '不限缸數';

    document.getElementById('profileStripContent').innerHTML = `
      <span>目前偏好條件：</span>
      <span class="profile-pill">用途 <strong>${esc(p.purpose)}</strong></span>
      <span class="profile-pill num">單趟 <strong>${esc(p.oneWayKmMin)}–${esc(p.oneWayKmMax)} km</strong>（月約 ${monthlyKm.toLocaleString('zh-TW')} km）</span>
      <span class="profile-pill">偏好 <strong>${esc(p.preferredBodyStyle)} · ${esc(cylNames)} · ${p.preferUsed ? '優先二手高 CP' : '新舊皆可'}</strong></span>
      <span class="profile-pill is-budget num">目標車貸 <strong>${fmtMoney(range.targetMin)} – ${fmtMoney(range.targetMax)}／月</strong></span>
    `;
  }

  function renderLoanControls(enrichedList) {
    const selectFocus = document.getElementById('selectFocusBike');
    const sig = state.bikes.map((b) => `${b.id}:${b.brand}:${b.model}`).join('|');
    if (sig !== lastFocusSelectSignature) {
      selectFocus.innerHTML = state.bikes
        .map((b) => `<option value="${esc(b.id)}">${esc(b.brand)} ${esc(b.model)}</option>`)
        .join('');
      lastFocusSelectSignature = sig;
    }
    selectFocus.value = state.focusBikeId;

    const focusEntry = (enrichedList || []).find((x) => x.bike.id === state.focusBikeId) || (enrichedList && enrichedList[0]);
    const focusBike = focusEntry ? focusEntry.bike : state.bikes[0];
    const l = state.loanConfig;

    document.getElementById('selectPriceMode').value = l.priceMode;
    const priceInput = document.getElementById('inputCustomPrice');
    const resolvedPrice = focusEntry ? focusEntry.eval.loan.price : CALC.getBikePrice(focusBike, l);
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

    renderLoanReadout(focusBike, focusEntry ? focusEntry.eval.loan : null);
    renderScenarioChips();
  }

  function renderLoanReadout(focusBike, precomputedLoan) {
    if (!focusBike) return;
    const loan =
      precomputedLoan ||
      CALC.calculateLoan({
        price: CALC.getBikePrice(focusBike, state.loanConfig),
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
      const over = loan.monthlyPayment - loan.targetMax;
      badgeHtml = `<span class="status-tag tone-danger">超出月付上限 +${fmtMoney(over)}</span>`;
    }

    let advisorHtml = '';
    if (loan.budgetStatus === 'over') {
      const termSuggestion = loan.minTermForTargetMax
        ? `，或將期數延長至 <strong>${loan.minTermForTargetMax} 期</strong>`
        : '';
      advisorHtml = `
        <span>若想將 <strong>${esc(focusBike.model)}</strong> 壓進每月 ${fmtMoney(loan.targetMax)} 內：建議頭期提高至 <strong>${fmtMoney(loan.minDownForTargetMax)}</strong>（多準備 ${fmtMoney(loan.extraDownNeeded)}）${termSuggestion}。</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btnApplyMinDown" data-down="${loan.minDownForTargetMax}">一鍵套用達標頭期</button>
      `;
    } else {
      advisorHtml = `
        <span>目前設定下，<strong>${esc(focusBike.model)}</strong> 每月車貸符合目標；提醒另外預留約 1.5–3 萬元給二手過戶、強制／任意險、輪胎與首波保養。</span>
      `;
    }

    const isOver = loan.budgetStatus === 'over';
    document.getElementById('loanReadout').innerHTML = `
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
        const modeLabel = PRICE_MODE_SHORT[c.priceMode] || '中位數';
        const meta = `${modeLabel} · 頭期 ${fmtWan(c.downPayment)} · ${c.annualRate}% · ${c.termMonths}期`;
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
    const totalW = Object.values(w).reduce((acc, v) => acc + (Number(v) || 0), 0);
    const getPct = (val) => (totalW > 0 ? Math.round((val / totalW) * 100) : Math.round(100 / WEIGHT_LABELS.length));

    if (!container.querySelector('input')) {
      container.innerHTML = WEIGHT_LABELS.map(({ key, label }) => {
        const val = Number(w[key]) || 0;
        return `
          <div class="weight-item">
            <div class="weight-item-top">
              <label for="w_${key}">${esc(label)}</label>
              <strong>${getPct(val)}%</strong>
            </div>
            <input type="range" id="w_${key}" data-weight-key="${key}" min="0" max="40" step="2" value="${val}">
          </div>
        `;
      }).join('');
    } else {
      container.querySelectorAll('.weight-item').forEach((item) => {
        const input = item.querySelector('input');
        const labelVal = item.querySelector('strong');
        const v = Number(w[input.dataset.weightKey]) || 0;
        setValueIfUnfocused(input, v);
        labelVal.textContent = getPct(v) + '%';
      });
    }
  }

  function renderRankingView(enrichedFiltered) {
    const listEl = document.getElementById('rankingList');
    const isGrid = state.rankingLayout !== 'list';
    listEl.className = isGrid ? 'ranking-grid' : 'ranking-list';
    document.getElementById('countVisibleBikes').textContent = String(enrichedFiltered.length);

    if (enrichedFiltered.length === 0) {
      listEl.className = 'ranking-list';
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>目前篩選條件下沒有符合的車款</h3>
          <p>可能是「僅看月付未超過上限」或風險篩選較嚴格。試著提高頭期款、調整期數，或重設篩選條件。</p>
          <button type="button" class="btn btn-primary" data-reset-filters="1">重設所有篩選</button>
        </div>
      `;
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
            ? `<span class="status-tag tone-danger">超預算 +${fmtMoney(loan.monthlyPayment - loan.targetMax)}</span>`
            : loan.budgetStatus === 'cash'
              ? '<span class="status-tag tone-verified">全額付清</span>'
              : '<span class="status-tag tone-verified">月付達標</span>';

        const priceRangeText = `${fmtWan(bike.priceRange.low)}–${fmtWan(bike.priceRange.high)}`;
        const scoreBarsHtml = breakdownItems
          .map(
            (item) => `
          <div class="score-bar-row">
            <span>${esc(item.label)}</span>
            <div class="score-track"><div class="score-fill" style="width:${Math.min(100, item.val * 10)}%"></div></div>
            <span class="score-val">${item.val.toFixed(1)}</span>
          </div>
        `
          )
          .join('');

        if (isGrid) {
          const isCatalogPhoto = DATA.DEFAULT_BIKES.some(
            (d) => d.id === bike.id && d.imageUrl && d.imageUrl === bike.imageUrl
          );
          return `
            <article class="bike-card ${isFocused ? 'is-focused' : ''}">
              <div class="bike-card-stage">
                <span class="bike-card-rank num ${isTop1 ? 'is-top1' : ''}" title="依目前權重計算之推薦總分">
                  #${idx + 1} · ${ev.totalScore.toFixed(1)} 分
                </span>
                <button type="button" class="bike-card-compare-btn ${isCompared ? 'is-active' : ''}" data-toggle-compare-btn="${esc(bike.id)}" aria-pressed="${isCompared}" title="加入或移出並排比較表">
                  ${isCompared ? '✓ 比較中' : '+ 比較'}
                </button>
                ${bikePhotoHtml(bike)}
                ${isCatalogPhoto ? '<span class="bike-card-photo-tag">原廠型錄示意圖</span>' : ''}
              </div>

              <div class="bike-card-body">
                <div>
                  <div class="bike-card-meta-top">
                    <span class="bike-card-brand">${esc(bike.brand)}</span>
                    <span class="num">${esc(bike.generation)}</span>
                  </div>
                  <h3 class="bike-card-title">${esc(bike.model)}</h3>
                </div>

                <div class="bike-card-specs num">
                  <span>${esc(bike.displacementCc)} cc</span>
                  <span>${esc(bike.cylinders)} 缸</span>
                  <span>${esc(bike.wetWeightKg || '—')} kg</span>
                  <span>座高 ${esc(bike.seatHeightMm || '—')} mm</span>
                  <span>${esc(bike.tankLiters || '—')} L</span>
                  <span>約 ${esc(bike.fuelEconomy.avgKmL)} km/L</span>
                </div>

                <div class="bike-card-finance num">
                  <div class="bike-card-fin-col">
                    <span class="bike-card-fin-label">試算車價（行情 ${esc(priceRangeText)}）</span>
                    <span class="bike-card-price">${fmtMoney(loan.price)}</span>
                    <div style="margin-top:2px">${statusTagHtml(bike.priceRange.status)}</div>
                  </div>
                  <div class="bike-card-fin-col is-right">
                    <span class="bike-card-fin-label">預估月付（總息 ${fmtMoney(loan.totalInterest)}）</span>
                    <span class="bike-card-monthly ${isOver ? 'is-over' : 'is-ok'}">${fmtMoney(loan.monthlyPayment)}</span>
                    <div style="margin-top:2px">${budgetPill}</div>
                  </div>
                </div>

                <div class="bike-card-tags num">
                  <span class="status-tag tone-info">單桶約 ${cm.commuteDaysPerTank} 天</span>
                  <span class="status-tag ${(RISK_LABELS[bike.risks.highMileageLevel] || RISK_LABELS.medium).tone}">高里程：${(RISK_LABELS[bike.risks.highMileageLevel] || RISK_LABELS.medium).text}</span>
                  <span class="status-tag ${(RISK_LABELS[bike.risks.recallEcuLevel] || RISK_LABELS.medium).tone}">召回/ECU：${(RISK_LABELS[bike.risks.recallEcuLevel] || RISK_LABELS.medium).text}</span>
                </div>

                <p class="bike-card-reason">${esc(ev.summaryReason)}</p>

                <div class="bike-card-actions">
                  <button type="button" class="btn ${isFocused ? 'btn-primary' : 'btn-secondary'} btn-sm" data-focus-bike="${esc(bike.id)}">
                    ${isFocused ? '試算焦點中' : '代入貸款試算'}
                  </button>
                  <button type="button" class="btn btn-subtle btn-sm" data-edit-bike="${esc(bike.id)}">編輯與更新行情</button>
                </div>

                <details class="bike-card-details">
                  <summary>六維評分、優缺點與召回風險</summary>
                  <div class="bike-card-details-body">
                    <div class="score-bars">${scoreBarsHtml}</div>
                    <div class="pros-cons-grid">
                      <ul class="bullet-list">
                        ${(bike.pros || []).map((p) => `<li><strong>優：</strong>${esc(p)}</li>`).join('')}
                      </ul>
                      <ul class="bullet-list is-cons">
                        ${(bike.cons || []).map((c) => `<li><strong>缺：</strong>${esc(c)}</li>`).join('')}
                      </ul>
                    </div>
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
                </details>
              </div>
            </article>
          `;
        }

        return `
          <article class="bike-row ${isFocused ? 'is-focused' : ''}">
            <div class="bike-row-top">
              <div class="rank-badge ${isTop1 ? 'is-top1' : ''}" title="依目前權重計算之推薦總分">
                <span class="rank-pos">#${idx + 1}</span>
                <span class="rank-score">${ev.totalScore.toFixed(1)}</span>
              </div>

              <div class="bike-row-thumb" title="原廠型錄參考圖（非特定中古實車照）">
                ${bikePhotoHtml(bike, { compact: true })}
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
                <div class="score-bars">${scoreBarsHtml}</div>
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

  function renderCompareView(enrichedList) {
    const table = document.getElementById('compareTable');
    const source = enrichedList || getEnrichedBikes();
    const selected = source.filter(({ bike }) => state.compareIds.includes(bike.id));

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
                <div class="compare-col-thumb">${bikePhotoHtml(bike, { compact: true })}</div>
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
              <span class="cell-sub">${isOver ? `壓至 ${fmtMoney(ev.loan.targetMax)} 需頭期 ${fmtMoney(ev.loan.minDownForTargetMax)}` : '符合每月目標預算'}</span>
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
          <th>車款（依各情境車價基準）</th>
          ${state.scenarios
            .map((s) => {
              const modeText = PRICE_MODE_SHORT[s.config.priceMode] || '中位數';
              return `
                <th>
                  <div>${esc(s.name)}</div>
                  <span class="field-hint num">車價${esc(modeText)} · 頭期 ${fmtWan(s.config.downPayment)} · ${s.config.annualRate}% · ${s.config.termMonths}期 · 目標 ≤ ${fmtMoney(s.config.targetMonthlyMax)}</span>
                  <div style="margin-top:6px">
                    <button type="button" class="btn btn-secondary btn-sm" data-scenario-id="${esc(s.id)}">套用此情境</button>
                  </div>
                </th>
              `;
            })
            .join('')}
        </tr>
      </thead>
    `;

    const tbodyRows = state.bikes
      .map((bike) => {
        const cells = state.scenarios
          .map((s) => {
            const loan = CALC.calculateLoan({
              price: CALC.getBikePrice(bike, s.config),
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
                <span class="cell-sub">試算價 ${fmtWan(loan.price)} · 總利息 ${fmtMoney(loan.totalInterest)}</span>
                <div class="cell-tags">
                  ${
                    isOver
                      ? `<span class="status-tag tone-danger">超支 +${fmtMoney(loan.monthlyPayment - loan.targetMax)}</span>`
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

  function listingPhotoHtml(item, bike) {
    const hasRef = Boolean(bike && bike.imageUrl);
    const fallback = `<div class="listing-ref-box"${item.imageUrl ? ' hidden' : ''}>
      <div class="listing-ref-thumb">${bikePhotoHtml(bike, {compact: true})}</div>
      <span class="listing-ref-caption">${hasRef ? '車型參考圖（非實車）' : '尚無實車照'}</span>
    </div>`;
    if (!item.imageUrl) return fallback;
    return `<a class="listing-ad-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"
      aria-label="開啟 ${esc(item.title)} 的 FB 原刊登（另開分頁）">
      <img class="listing-ad-photo" src="${esc(item.imageUrl)}" alt="${esc(item.title)} 刊登照片"
        loading="lazy" decoding="async" referrerpolicy="no-referrer">
      <span>實車刊登照 ↗</span>
    </a>${fallback}`;
  }

  function renderListingsView() {
    const grid = document.getElementById('listingsGrid');
    const statusEl = document.getElementById('listingsSyncStatus');
    const showDismissedBox = document.getElementById('chkShowDismissedListings');
    if (showDismissedBox) showDismissedBox.checked = Boolean(state.showDismissedListings);

    const allListings = getMergedListings();
    const dismissedSet = dismissedKeys();
    const isVisibleByDefault = (item) =>
      (item.status === 'active' || item.status === 'unknown') && !dismissedSet.has(listingKey(item));
    const activeCount = allListings.filter(isVisibleByDefault).length;
    document.getElementById('countListings').textContent = String(activeCount);

    if (statusEl) {
      const updatedText = remoteListingsMeta.updatedAt ? ` · 最近同步 ${remoteListingsMeta.updatedAt}` : '';
      statusEl.innerHTML = `${esc(remoteListingsMeta.statusText)}${esc(updatedText)}（共 ${allListings.length} 筆，待看 ${activeCount} 筆）`;
    }

    const visible = allListings.filter((item) => {
      if (state.showDismissedListings) return true;
      return isVisibleByDefault(item);
    });

    if (visible.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>目前還沒有待看的 FB 實車車源</h3>
          <p>繆繆（Muse）於 FB Marketplace 找到符合條件的實車並更新 <code>listings.json</code> 後，點「重新抓取實車」就會自動顯示並算出每月車貸；也可以點「貼上繆繆 JSON 匯入」立即試算。</p>
          <button type="button" class="btn btn-secondary" id="btnEmptyOpenPaste">貼上繆繆 JSON 匯入</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = visible
      .map((item) => {
        const key = listingKey(item);
        const isDismissed = dismissedSet.has(key);
        const isSold = item.status === 'sold' || item.status === 'archived';
        const isUnknownStatus = item.status === 'unknown';
        const matchedBike = item.matchedBikeId ? state.bikes.find((b) => b.id === item.matchedBikeId) : null;
        const hasPrice = item.price !== null && item.price > 0;
        const loan = hasPrice
          ? CALC.calculateLoan({
              price: item.price,
              downPayment: state.loanConfig.downPayment,
              annualRate: state.loanConfig.annualRate,
              termMonths: state.loanConfig.termMonths,
              targetMin: state.loanConfig.targetMonthlyMin,
              targetMax: state.loanConfig.targetMonthlyMax
            })
          : null;
        const isOver = Boolean(loan && loan.budgetStatus === 'over');
        const highMileageAlert =
          (item.mileageKm !== null && item.mileageKm >= 35000) ||
          /高里程/.test(item.riskFlags || '');
        const mileageDisplay =
          item.mileageKm !== null
            ? item.mileageKm.toLocaleString('zh-TW') + ' km'
            : item.mileageText || '待確認（見賣家重點）';

        const financeHtml = loan
          ? `
            <div class="finance-main-line">
              <span class="finance-monthly ${isOver ? 'is-over' : 'is-ok'}">${fmtMoney(loan.monthlyPayment)}<small style="font-size:0.72rem;font-weight:500">/月</small></span>
              ${
                isOver
                  ? `<span class="status-tag tone-danger">超預算 +${fmtMoney(loan.monthlyPayment - loan.targetMax)}</span>`
                  : loan.budgetStatus === 'cash'
                    ? '<span class="status-tag tone-verified">全額付清</span>'
                    : '<span class="status-tag tone-verified">月付達標</span>'
              }
            </div>
            <div class="finance-sub-line num">
              <span>刊登開價 <strong>${fmtMoney(item.price)}</strong></span>
              <span>總利息 ${fmtMoney(loan.totalInterest)}</span>
            </div>
            <div class="finance-sub-line num">
              <span>頭期 ${fmtMoney(loan.downPayment)} · ${loan.termMonths} 期 (${loan.annualRate}%)</span>
              <span>${isOver ? `達標需頭期 ${fmtMoney(loan.minDownForTargetMax)}` : '符合每月目標預算'}</span>
            </div>
          `
          : `
            <div class="finance-main-line">
              <span class="finance-monthly" style="color:var(--ink-secondary)">未開價</span>
              <span class="status-tag tone-pending">待私訊詢價</span>
            </div>
            <div class="finance-sub-line">
              <span>賣家未標明確售價，詢價後可點「轉入主比較表」自行填入開價試算。</span>
            </div>
          `;

        return `
          <article class="listing-row ${(isDismissed || isSold) ? 'is-muted' : ''}">
            <div class="listing-lead">
              ${listingPhotoHtml(item, matchedBike)}
              <div>
                <h3 class="listing-title">
                  <span>${esc(item.title)}</span>
                  <span class="status-tag tone-estimate">${esc(item.source)} · 待實車查核</span>
                  ${matchedBike ? `<span class="status-tag tone-info">對應 ${esc(matchedBike.model)}</span>` : ''}
                  ${isUnknownStatus ? '<span class="status-tag tone-pending">在售狀態待確認</span>' : ''}
                  ${highMileageAlert ? '<span class="status-tag tone-danger">高里程留意</span>' : ''}
                  ${isSold ? '<span class="status-tag tone-pending">已售出／下架</span>' : ''}
                  ${isDismissed ? '<span class="status-tag tone-pending">已排除</span>' : ''}
                </h3>
                <div class="listing-meta num">
                  <span>${esc(item.brand)} ${esc(item.model)}</span>
                  <span>年份 ${item.year ? esc(item.year) + ' 年' : '待確認'}</span>
                  <span>里程 ${esc(mileageDisplay)}</span>
                  <span>地點 ${esc(item.location)}</span>
                  ${item.listedAt ? `<span>刊登日 ${esc(item.listedAt)}</span>` : ''}
                  ${item.foundAt ? `<span>發現日 ${esc(item.foundAt)}</span>` : ''}
                  ${item.lastSeenAt ? `<span>最後確認 ${esc(item.lastSeenAt)}</span>` : ''}
                </div>
                <div class="listing-notes">
                  ${item.highlights ? `<p><strong>賣家重點：</strong>${esc(item.highlights)}</p>` : ''}
                  <p><strong>看車留意：</strong>${esc(item.riskFlags)}</p>
                  ${
                    item.url
                      ? `<p><a class="listing-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">開啟 FB 原貼文查核 ↗</a></p>`
                      : ''
                  }
                </div>
              </div>
            </div>

            <div class="bike-finance-box">${financeHtml}</div>

            <div class="bike-row-actions">
              <button type="button" class="btn btn-primary btn-sm" data-simulate-listing="${esc(item.id)}" ${hasPrice ? '' : 'disabled title="此筆未開價，無法直接代入試算"'}>${hasPrice ? '用實車價試算' : '尚未開價'}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-promote-listing="${esc(item.id)}">轉入主比較表</button>
              <button type="button" class="btn btn-subtle btn-sm" data-toggle-dismiss-listing="${esc(key)}">${isDismissed ? '取消排除' : '標記排除'}</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  let fetchingListings = false;
  let lastListingsRequest = 0;
  const refreshInterval = 5 * 60 * 1000;

  function refreshIfVisible() {
    if (state.activeView === 'listings' && !document.hidden && Date.now() - lastListingsRequest >= refreshInterval) {
      fetchRemoteListings();
    }
  }

  async function fetchRemoteListings(showFeedback = false) {
    if (fetchingListings) return;
    fetchingListings = true;
    lastListingsRequest = Date.now();
    try {
      const resp = await fetch(`./listings.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const previous = new Map(remoteListings.map(item => [listingKey(item), item.imageUrl]));
      const next = CALC.mergeListings([], CALC.normalizeListingsPayload(json));
      for (const item of next) {
        if (!item.imageUrl) item.imageUrl = previous.get(listingKey(item)) || '';
      }
      if (!showFeedback && remoteListingsMeta.updatedAt && JSON.stringify(next) === JSON.stringify(remoteListings)
          && String(json.updatedAt || '').replace('T', ' ').slice(0, 16) === remoteListingsMeta.updatedAt) return;
      remoteListings = next;
      remoteListingsMeta = {
        updatedAt: String((json && json.updatedAt) || '').replace('T', ' ').slice(0, 16),
        updatedBy: String((json && json.updatedBy) || 'Muse / Antigravity'),
        statusText: `已同步 listings.json（${String((json && json.updatedBy) || 'Muse 協作')}）`
      };
      renderActiveViewOnly();
      if (showFeedback) showToast(`已重新抓取實車清單（遠端 ${remoteListings.length} 筆）`);
    } catch (_) {
      remoteListingsMeta = {
        updatedAt: '',
        updatedBy: '',
        statusText: '本機離線模式或尚未載入 listings.json（仍可使用「貼上繆繆 JSON 匯入」）'
      };
      renderActiveViewOnly();
      if (showFeedback) showToast('無法讀取遠端 listings.json（離線開啟時請改用貼上匯入）', true);
    } finally {
      fetchingListings = false;
    }
  }

  function decodeAddParam(rawParam) {
    const trimmed = String(rawParam || '').trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return JSON.parse(trimmed);
    }
    // 支援 URL-safe Base64 UTF-8 JSON，方便繆繆產出短且不怕跳脫的 ?add= 連結
    const base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binStr = atob(base64 + pad);
    const bytes = Uint8Array.from(binStr, (ch) => ch.charCodeAt(0));
    const decoded = new TextDecoder('utf-8').decode(bytes);
    return JSON.parse(decoded);
  }

  function consumeUrlAddParam() {
    try {
      const url = new URL(window.location.href);
      const addRaw = url.searchParams.get('add');
      if (!addRaw) return;
      const parsed = decodeAddParam(addRaw);
      const incoming = CALC.normalizeListingsPayload(parsed);
      if (incoming.length > 0) {
        state.localListings = CALC.mergeListings(state.localListings, incoming);
        state.activeView = 'listings';
        saveState();
        showToast(`已透過連結自動匯入 ${incoming.length} 筆 FB 實車`);
      }
      url.searchParams.delete('add');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch (err) {
      showToast('連結內的實車參數格式無效：' + err.message, true);
    }
  }

  function renderActiveViewOnly(enrichedList) {
    const enriched = enrichedList || getEnrichedBikes();
    const filtered = getFilteredAndSorted(enriched);

    // 無論在哪個分頁，都維持分頁數字與勾選提示即時正確
    document.getElementById('countVisibleBikes').textContent = String(filtered.length);
    const compareCount = state.bikes.filter((b) => state.compareIds.includes(b.id)).length;
    document.getElementById('countCompareBikes').textContent = String(compareCount);
    document.getElementById('compareSelectionInfo').textContent = `已勾選 ${compareCount} 台納入比較`;
    document.getElementById('countScenarios').textContent = String(state.scenarios.length);
    const allListings = getMergedListings();
    const dismissedSet = dismissedKeys();
    const activeListingsCount = allListings.filter(
      (item) => (item.status === 'active' || item.status === 'unknown') && !dismissedSet.has(listingKey(item))
    ).length;
    document.getElementById('countListings').textContent = String(activeListingsCount);

    document.querySelectorAll('.view-tab').forEach((tab) => {
      const active = tab.dataset.view === state.activeView;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    document.getElementById('viewRanking').hidden = state.activeView !== 'ranking';
    document.getElementById('viewCompare').hidden = state.activeView !== 'compare';
    document.getElementById('viewScenarios').hidden = state.activeView !== 'scenarios';
    document.getElementById('viewListings').hidden = state.activeView !== 'listings';

    const layoutSwitch = document.getElementById('rankingLayoutSwitch');
    if (layoutSwitch) {
      layoutSwitch.hidden = state.activeView !== 'ranking';
      layoutSwitch.querySelectorAll('.layout-btn').forEach((btn) => {
        const active = btn.dataset.layout === state.rankingLayout;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    if (state.activeView === 'ranking') {
      renderRankingView(filtered);
    } else if (state.activeView === 'compare') {
      renderCompareView(enriched);
    } else if (state.activeView === 'scenarios') {
      renderScenarioMatrix();
    } else if (state.activeView === 'listings') {
      renderListingsView();
    }
  }

  function renderAll() {
    const enriched = getEnrichedBikes();
    renderProfileStrip();
    renderLoanControls(enriched);
    renderFiltersAndWeights();
    renderActiveViewOnly(enriched);
  }

  function updateDrawerImagePreview(rawUrl) {
    const preview = document.getElementById('bikeImagePreview');
    if (!preview) return;
    const brand = (document.getElementById('fBrand') && document.getElementById('fBrand').value) || '';
    const model = (document.getElementById('fModel') && document.getElementById('fModel').value) || '';
    preview.innerHTML = bikePhotoHtml({ brand, model, imageUrl: rawUrl });
  }

  function compressUploadedImage(file, onDone) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 760;
        const maxH = 475;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        onDone(null, canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => onDone(new Error('圖片格式無法解析，請改用 JPG、PNG 或 WebP'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => onDone(new Error('讀取圖片檔案失敗'));
    reader.readAsDataURL(file);
  }

  // ---------- 抽屜控制：新增／編輯車款（資料驅動對應） ----------

  function openBikeDrawer(bikeId = null, prefillBike = null) {
    const drawer = document.getElementById('bikeDrawer');
    const backdrop = document.getElementById('bikeDrawerBackdrop');
    const deleteBtn = document.getElementById('btnDeleteBike');
    const titleEl = document.getElementById('bikeDrawerTitle');
    const today = localDateStr();
    const existing = bikeId ? state.bikes.find((b) => b.id === bikeId) : null;
    const sourceRecord = existing || prefillBike;

    if (!sourceRecord) document.getElementById('bikeForm').reset();
    titleEl.textContent = existing
      ? `編輯車款：${existing.brand} ${existing.model}`
      : prefillBike
        ? `由 FB 實車轉入比較表：${prefillBike.brand} ${prefillBike.model}`
        : '新增自訂車款';
    deleteBtn.hidden = !existing;

    BIKE_FORM_FIELDS.forEach(({ id, path, type, defaultVal }) => {
      const el = document.getElementById(id);
      if (!el) return;
      const rawVal = sourceRecord ? getByPath(sourceRecord, path) : defaultVal;
      if (type === 'lines') {
        el.value = Array.isArray(rawVal) ? rawVal.join('\n') : '';
      } else if (type === 'date') {
        el.value = rawVal || today;
      } else {
        el.value = rawVal == null ? '' : String(rawVal);
      }
    });

    updateDrawerImagePreview(document.getElementById('fImageUrl').value);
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
    const raw = {};
    BIKE_FORM_FIELDS.forEach(({ id, path, type }) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (type === 'lines') {
        setByPath(
          raw,
          path,
          el.value
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      } else if (type === 'number') {
        const trimmed = el.value.trim();
        if (trimmed !== '') setByPath(raw, path, Number(trimmed));
      } else {
        setByPath(raw, path, el.value.trim());
      }
    });

    if (!raw.brand || !raw.model) {
      showToast('請填寫廠牌與車款名稱', true);
      return;
    }

    if (!raw.id) raw.id = 'bike-' + Date.now().toString(36);
    if (!raw.updatedAt) raw.updatedAt = localDateStr();
    if (!raw.sourceNote) raw.sourceNote = '個人手動新增／更新';

    const bikeRecord = CALC.normalizeBike(raw, state.bikes.length);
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

  // ---------- 抽屜控制：個人偏好 ----------

  function openProfileDrawer() {
    const p = state.userProfile;
    document.getElementById('pPurpose').value = p.purpose || '';
    document.getElementById('pKmMin').value = p.oneWayKmMin;
    document.getElementById('pKmMax').value = p.oneWayKmMax;
    document.getElementById('pDaysPerMonth').value = p.commuteDaysPerMonth;
    document.getElementById('pFuelPrice').value = p.fuelPricePerLiter;

    const cylSet = new Set(p.preferredCylinders || []);
    [3, 4, 2, 1].forEach((c) => {
      document.getElementById('pCyl' + c).checked = cylSet.has(c);
    });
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

  function commitTargetBounds() {
    const minEl = document.getElementById('inputTargetMin');
    const maxEl = document.getElementById('inputTargetMax');
    const rawMin = minEl.value.trim() === '' ? 0 : Number(minEl.value);
    const rawMax = maxEl.value.trim() === '' ? 5000 : Number(maxEl.value);
    const normalized = CALC.normalizeTargetRange(rawMin, Math.max(500, rawMax));
    state.loanConfig.targetMonthlyMin = normalized.targetMin;
    state.loanConfig.targetMonthlyMax = normalized.targetMax;
    minEl.value = String(normalized.targetMin);
    maxEl.value = String(normalized.targetMax);
    state.activeScenarioId = null;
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

    const bindLoanNumber = (el, key, minVal, maxVal, rawVal, immediate) => {
      const trimmed = String(rawVal).trim();
      if (trimmed === '') {
        if (!immediate) return;
        state.loanConfig[key] = minVal;
        if (el) el.value = String(minVal);
      } else {
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
          if (!immediate) return;
          if (el) el.value = String(state.loanConfig[key]);
        } else {
          const clamped = Math.max(minVal, Math.min(maxVal, parsed));
          state.loanConfig[key] = clamped;
          if (immediate && el) el.value = String(clamped);
        }
      }
      state.activeScenarioId = null;
      if (immediate) saveState();
      else scheduleSave();
      renderAll();
    };

    const customPriceEl = document.getElementById('inputCustomPrice');
    customPriceEl.addEventListener('input', (e) => bindLoanNumber(customPriceEl, 'customPrice', 0, 5000000, e.target.value, false));
    customPriceEl.addEventListener('change', (e) => bindLoanNumber(customPriceEl, 'customPrice', 0, 5000000, e.target.value, true));

    const downEl = document.getElementById('inputDownPayment');
    downEl.addEventListener('input', (e) => bindLoanNumber(downEl, 'downPayment', 0, 5000000, e.target.value, false));
    downEl.addEventListener('change', (e) => bindLoanNumber(downEl, 'downPayment', 0, 5000000, e.target.value, true));
    document.getElementById('rangeDownPayment').addEventListener('input', (e) => bindLoanNumber(null, 'downPayment', 0, 5000000, e.target.value, false));
    document.getElementById('rangeDownPayment').addEventListener('change', (e) => bindLoanNumber(null, 'downPayment', 0, 5000000, e.target.value, true));

    const rateEl = document.getElementById('inputAnnualRate');
    rateEl.addEventListener('input', (e) => bindLoanNumber(rateEl, 'annualRate', 0, 30, e.target.value, false));
    rateEl.addEventListener('change', (e) => bindLoanNumber(rateEl, 'annualRate', 0, 30, e.target.value, true));
    document.getElementById('rangeAnnualRate').addEventListener('input', (e) => bindLoanNumber(null, 'annualRate', 0, 30, e.target.value, false));
    document.getElementById('rangeAnnualRate').addEventListener('change', (e) => bindLoanNumber(null, 'annualRate', 0, 30, e.target.value, true));

    document.getElementById('selectTermMonths').addEventListener('change', (e) => {
      state.loanConfig.termMonths = Number(e.target.value) || 48;
      state.activeScenarioId = null;
      saveState();
      renderAll();
    });

    // 目標區間輸入：打字中不亂強制夾成 500；離開欄位或確認時自動保證 下限 <= 上限
    document.getElementById('inputTargetMin').addEventListener('input', (e) => {
      const n = Number(e.target.value);
      if (e.target.value.trim() === '' || !Number.isFinite(n) || n < 0) return;
      state.loanConfig.targetMonthlyMin = Math.round(n);
      state.activeScenarioId = null;
      scheduleSave();
      renderAll();
    });
    document.getElementById('inputTargetMin').addEventListener('change', commitTargetBounds);

    document.getElementById('inputTargetMax').addEventListener('input', (e) => {
      const n = Number(e.target.value);
      if (e.target.value.trim() === '' || !Number.isFinite(n) || n < 500) return;
      state.loanConfig.targetMonthlyMax = Math.round(n);
      state.activeScenarioId = null;
      scheduleSave();
      renderAll();
    });
    document.getElementById('inputTargetMax').addEventListener('change', commitTargetBounds);

    // 儲存新預算情境
    document.getElementById('btnSaveScenario').addEventListener('click', () => {
      const input = document.getElementById('inputScenarioName');
      const name = input.value.trim();
      if (!name) {
        showToast('請先輸入預算情境名稱', true);
        input.focus();
        return;
      }
      const today = localDateStr();
      const newScenario = {
        id: 'scn-' + Date.now().toString(36),
        name,
        note: `自訂儲存於 ${today}`,
        createdAt: today,
        config: CALC.normalizeLoanConfig(state.loanConfig, DATA.DEFAULT_LOAN_CONFIG)
      };
      state.scenarios.push(newScenario);
      state.activeScenarioId = newScenario.id;
      input.value = '';
      saveState();
      renderAll();
      showToast(`已儲存預算情境「${name}」`);
    });

    // 統一事件委派（涵蓋一鍵達標頭期、情境套用／刪除、焦點切換、編輯與移出比較）
    document.addEventListener('click', (e) => {
      const applyMinDownBtn = e.target.closest('#btnApplyMinDown');
      if (applyMinDownBtn) {
        const targetDown = Number(applyMinDownBtn.dataset.down) || 0;
        state.loanConfig.downPayment = Math.ceil(targetDown / 1000) * 1000;
        state.activeScenarioId = null;
        saveState();
        renderAll();
        showToast(`已將頭期款調整為 ${fmtMoney(state.loanConfig.downPayment)}`);
        return;
      }

      if (e.target.closest('[data-reset-filters]')) {
        resetFilters();
        return;
      }

      const applyScenarioBtn = e.target.closest('[data-scenario-id]');
      if (applyScenarioBtn) {
        const found = state.scenarios.find((s) => s.id === applyScenarioBtn.dataset.scenarioId);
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

      const toggleCmpBtn = e.target.closest('[data-toggle-compare-btn]');
      if (toggleCmpBtn) {
        const bid = toggleCmpBtn.dataset.toggleCompareBtn;
        if (state.compareIds.includes(bid)) {
          state.compareIds = state.compareIds.filter((id) => id !== bid);
        } else {
          state.compareIds.push(bid);
        }
        saveState();
        renderActiveViewOnly();
        return;
      }

      const removeCompareBtn = e.target.closest('[data-remove-compare]');
      if (removeCompareBtn) {
        const bid = removeCompareBtn.dataset.removeCompare;
        state.compareIds = state.compareIds.filter((id) => id !== bid);
        saveState();
        renderActiveViewOnly();
        return;
      }

      if (e.target.closest('#btnEmptyOpenPaste')) {
        document.getElementById('listingsPasteBox').hidden = false;
        document.getElementById('inputPasteListingsJson').focus();
        return;
      }

      const simListingBtn = e.target.closest('[data-simulate-listing]');
      if (simListingBtn) {
        const found = getMergedListings().find((item) => item.id === simListingBtn.dataset.simulateListing);
        if (found && found.price !== null && found.price > 0) {
          state.loanConfig.priceMode = 'custom';
          state.loanConfig.customPrice = found.price;
          if (found.matchedBikeId && state.bikes.some((b) => b.id === found.matchedBikeId)) {
            state.focusBikeId = found.matchedBikeId;
          }
          state.activeScenarioId = null;
          saveState();
          renderAll();
          const loanPanel = document.querySelector('.loan-panel');
          if (loanPanel) loanPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          showToast(`已套用實車開價 ${fmtMoney(found.price)} 試算`);
        } else if (found) {
          showToast('這筆車源尚未開價，詢價後可點「轉入主比較表」填入車價', true);
        }
        return;
      }

      const promoteBtn = e.target.closest('[data-promote-listing]');
      if (promoteBtn) {
        const found = getMergedListings().find((item) => item.id === promoteBtn.dataset.promoteListing);
        if (found) {
          const template = found.matchedBikeId ? state.bikes.find((b) => b.id === found.matchedBikeId) : null;
          const fallbackPrice = template ? template.priceRange.mid : 220000;
          const effectivePrice = found.price !== null && found.price > 0 ? found.price : fallbackPrice;
          const mileStr =
            found.mileageKm !== null
              ? `${found.mileageKm.toLocaleString('zh-TW')} km`
              : found.mileageText || '里程待補';
          const prefill = CALC.normalizeBike({
            ...(template ? deepClone(template) : {}),
            id: '',
            brand: found.brand,
            model: `${found.model}（FB 實車 ${found.year || ''}）`.trim(),
            generation: found.year ? `${found.year} 年式・${mileStr}` : mileStr,
            priceRange: {
              low: effectivePrice,
              mid: effectivePrice,
              high: effectivePrice,
              status: 'pending',
              note:
                found.price !== null && found.price > 0
                  ? `${found.source} 刊登開價（${found.location}），尚未實車議價與檢驗。`
                  : `${found.source} 未開價（${found.location}），暫帶入同型車參考價，請詢價後修改。`
            },
            pros: found.highlights ? [found.highlights, ...((template && template.pros) || []).slice(0, 2)] : (template && template.pros) || ['待補充'],
            cons: [found.riskFlags, ...((template && template.cons) || []).slice(0, 2)],
            updatedAt: found.foundAt || localDateStr(),
            sourceNote: `${found.source}（${found.location}）${found.url ? ' ' + found.url : ''}`
          });
          openBikeDrawer(null, prefill);
        }
        return;
      }

      const dismissBtn = e.target.closest('[data-toggle-dismiss-listing]');
      if (dismissBtn) {
        const key = dismissBtn.dataset.toggleDismissListing;
        const set = dismissedKeys();
        if (set.has(key)) {
          set.delete(key);
          showToast('已恢復顯示該筆實車');
        } else {
          set.add(key);
          showToast('已標記排除該筆實車');
        }
        state.dismissedListingKeys = Array.from(set);
        saveState();
        renderActiveViewOnly();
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
        renderActiveViewOnly();
      }
    });

    // 篩選器
    document.getElementById('inputSearch').addEventListener('input', (e) => {
      state.filters.search = e.target.value;
      scheduleSave();
      renderActiveViewOnly();
    });

    document.getElementById('selectSortBy').addEventListener('change', (e) => {
      state.filters.sortBy = e.target.value;
      saveState();
      renderActiveViewOnly();
    });

    document.getElementById('selectRiskFilter').addEventListener('change', (e) => {
      state.filters.riskFilter = e.target.value;
      saveState();
      renderActiveViewOnly();
    });

    document.getElementById('cylinderFilters').addEventListener('click', (e) => {
      const pill = e.target.closest('.toggle-pill');
      if (!pill) return;
      state.filters.cylinder = pill.dataset.cyl;
      saveState();
      renderFiltersAndWeights();
      renderActiveViewOnly();
    });

    document.getElementById('chkUsedOnly').addEventListener('change', (e) => {
      state.filters.usedOnly = e.target.checked;
      saveState();
      renderActiveViewOnly();
    });

    document.getElementById('chkBudgetFitOnly').addEventListener('change', (e) => {
      state.filters.budgetFitOnly = e.target.checked;
      saveState();
      renderActiveViewOnly();
    });

    document.getElementById('btnResetFilters').addEventListener('click', resetFilters);

    // 權重滑桿
    const updateWeights = (e, immediate = false) => {
      const key = e.target.dataset.weightKey;
      if (!key) return;
      state.userProfile.weights[key] = Number(e.target.value) || 0;
      if (immediate) saveState();
      else scheduleSave();
      renderFiltersAndWeights();
      renderActiveViewOnly();
    };
    document.getElementById('weightsSliders').addEventListener('input', (e) => updateWeights(e, false));
    document.getElementById('weightsSliders').addEventListener('change', (e) => updateWeights(e, true));

    document.getElementById('btnResetWeights').addEventListener('click', () => {
      state.userProfile.weights = deepClone(DATA.DEFAULT_USER_PROFILE.weights);
      saveState();
      renderAll();
      showToast('已恢復預設推薦權重');
    });

    // 檢視分頁切換（切到哪頁才渲染哪頁）
    document.querySelectorAll('.view-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.activeView = tab.dataset.view;
        if (state.activeView !== 'listings' && location.hash === '#viewListings') {
          history.replaceState(history.state, '', location.pathname + location.search);
        }
        refreshIfVisible();
        saveState();
        renderActiveViewOnly();
      });
    });

    // 卡片圖鑑 / 詳細列表切換
    document.getElementById('rankingLayoutSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.layout-btn');
      if (!btn || !btn.dataset.layout) return;
      state.rankingLayout = btn.dataset.layout === 'list' ? 'list' : 'grid';
      saveState();
      renderActiveViewOnly();
    });

    // 圖片載入失敗時無 inline-JS 自動切換為簡潔輪廓圖
    document.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        if (img?.classList?.contains('listing-ad-photo')) {
          const link = img.closest('.listing-ad-link');
          if (link) {
            link.nextElementSibling.hidden = false;
            link.remove();
          }
          return;
        }
        if (img && img.tagName === 'IMG' && img.dataset.bikeImg === '1') {
          img.hidden = true;
          if (img.nextElementSibling && img.nextElementSibling.classList.contains('bike-img-fallback')) {
            img.nextElementSibling.hidden = false;
          }
        }
      },
      true
    );

    document.getElementById('btnSelectAllCompare').addEventListener('click', () => {
      state.compareIds = state.bikes.map((b) => b.id);
      saveState();
      renderActiveViewOnly();
      showToast(`已將全部 ${state.bikes.length} 台車款納入比較`);
    });

    document.getElementById('chkHighlightBest').addEventListener('change', (e) => {
      state.highlightBest = e.target.checked;
      saveState();
      renderActiveViewOnly();
    });

    // FB 實車追蹤分頁事件
    document.getElementById('btnRefreshListings').addEventListener('click', () => {
      fetchRemoteListings(true);
    });

    document.getElementById('chkShowDismissedListings').addEventListener('change', (e) => {
      state.showDismissedListings = e.target.checked;
      saveState();
      renderActiveViewOnly();
    });

    document.getElementById('btnTogglePasteListings').addEventListener('click', () => {
      const box = document.getElementById('listingsPasteBox');
      box.hidden = !box.hidden;
      if (!box.hidden) document.getElementById('inputPasteListingsJson').focus();
    });

    document.getElementById('btnClosePasteListings').addEventListener('click', () => {
      document.getElementById('listingsPasteBox').hidden = true;
    });

    document.getElementById('btnSubmitPasteListings').addEventListener('click', () => {
      const textarea = document.getElementById('inputPasteListingsJson');
      const raw = textarea.value.trim();
      if (!raw) {
        showToast('請先貼上實車 JSON 內容', true);
        textarea.focus();
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        const incoming = CALC.normalizeListingsPayload(parsed);
        if (incoming.length === 0) throw new Error('沒有找到包含車名或標題的有效車源');
        state.localListings = CALC.mergeListings(state.localListings, incoming);
        textarea.value = '';
        document.getElementById('listingsPasteBox').hidden = true;
        saveState();
        renderActiveViewOnly();
        showToast(`已匯入並合併 ${incoming.length} 筆 FB 實車`);
      } catch (err) {
        showToast('實車 JSON 匯入失敗：' + err.message, true);
      }
    });

    // 車款抽屜事件
    document.getElementById('btnAddBike').addEventListener('click', () => openBikeDrawer(null));
    document.getElementById('btnCloseBikeDrawer').addEventListener('click', closeBikeDrawer);
    document.getElementById('btnCancelBikeDrawer').addEventListener('click', closeBikeDrawer);
    document.getElementById('bikeDrawerBackdrop').addEventListener('click', closeBikeDrawer);
    document.getElementById('bikeForm').addEventListener('submit', handleBikeFormSubmit);

    document.getElementById('fImageUrl').addEventListener('input', (e) => {
      updateDrawerImagePreview(e.target.value);
    });

    document.getElementById('btnUploadBikeImage').addEventListener('click', () => {
      document.getElementById('inputBikeImageFile').click();
    });

    document.getElementById('inputBikeImageFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressUploadedImage(file, (err, dataUrl) => {
        e.target.value = '';
        if (err) {
          showToast(err.message, true);
          return;
        }
        document.getElementById('fImageUrl').value = dataUrl;
        updateDrawerImagePreview(dataUrl);
        showToast('已載入並壓縮照片，點「儲存車款資料」即可套用');
      });
    });

    document.getElementById('btnClearBikeImage').addEventListener('click', () => {
      document.getElementById('fImageUrl').value = '';
      updateDrawerImagePreview('');
    });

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

    // JSON 匯出／匯入（按鈕觸發、先驗證正規化再寫入）／重設
    document.getElementById('btnExportJson').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        schemaVersion: state.schemaVersion,
        userProfile: state.userProfile,
        loanConfig: state.loanConfig,
        scenarios: state.scenarios,
        bikes: state.bikes,
        localListings: state.localListings,
        dismissedListingKeys: state.dismissedListingKeys
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `moto-picker-backup-${localDateStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('已匯出車款、偏好與預算情境 JSON');
    });

    document.getElementById('btnImportJson').addEventListener('click', () => {
      document.getElementById('inputImportJson').click();
    });

    document.getElementById('inputImportJson').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const previousSnapshot = deepClone(state);
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          const normalized = CALC.normalizeImportPayload(parsed, createDefaultState());
          state = {
            ...state,
            ...normalized,
            activeScenarioId: null,
            focusBikeId: normalized.bikes[0].id,
            compareIds: normalized.bikes.map((b) => b.id),
            localListings: Array.isArray(parsed.localListings) ? CALC.mergeListings([], parsed.localListings) : state.localListings,
            dismissedListingKeys: Array.isArray(parsed.dismissedListingKeys) ? parsed.dismissedListingKeys.map(String) : state.dismissedListingKeys
          };
          renderAll();
          saveState();
          showToast(`已成功匯入 ${state.bikes.length} 台車款與設定`);
        } catch (err) {
          state = previousSnapshot;
          showToast('匯入失敗：' + err.message, true);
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
  consumeUrlAddParam();
  if (location.hash === '#viewListings') state.activeView = 'listings';
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#viewListings') return;
    state.activeView = 'listings';
    renderActiveViewOnly();
    document.getElementById('viewListings').scrollIntoView();
    refreshIfVisible();
  });
  renderAll();
  fetchRemoteListings(false);
  if (location.protocol !== 'file:') {
    document.addEventListener('visibilitychange', refreshIfVisible);
    window.setInterval(refreshIfVisible, refreshInterval);
  }
})();
