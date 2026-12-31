/**
 * 重機貸款試算、資料正規化與個人化推薦評分引擎 (calc.js)
 * ------------------------------------------------------------
 * 純函式模組：同時支援瀏覽器 (window.MotoCalc) 與 Node.js 單元測試。
 */
(function (root) {
  'use strict';

  const VALID_STATUSES = new Set(['official', 'recall_verified', 'market_est', 'pending']);
  const VALID_RISKS = new Set(['low', 'medium', 'high']);
  const VALID_PRICE_MODES = new Set(['low', 'mid', 'high', 'custom']);
  const VALID_LISTING_STATUSES = new Set(['active', 'unknown', 'sold', 'archived']);
  const WEIGHT_KEYS = ['commute', 'valueBudget', 'powerThrill', 'sound', 'reliability', 'economy'];

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function safeNumber(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalizeStatus(val, fallback = 'pending') {
    return VALID_STATUSES.has(val) ? val : fallback;
  }

  function normalizeRisk(val, fallback = 'medium') {
    return VALID_RISKS.has(val) ? val : fallback;
  }

  function normalizeLines(arr, fallback) {
    if (Array.isArray(arr)) {
      const cleaned = arr.map((x) => String(x == null ? '' : x).trim()).filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
    return [fallback];
  }

  /**
   * 取得車款依目前價格模式對應的基準車價
   */
  function getBikePrice(bike, loanConfig) {
    if (!bike || !bike.priceRange) return Math.max(0, safeNumber(loanConfig && loanConfig.customPrice, 0));
    const mode = (loanConfig && loanConfig.priceMode) || 'mid';
    if (mode === 'low') return Math.max(0, safeNumber(bike.priceRange.low, 0));
    if (mode === 'high') return Math.max(0, safeNumber(bike.priceRange.high, 0));
    if (mode === 'custom' && loanConfig && Number.isFinite(Number(loanConfig.customPrice))) {
      return Math.max(0, Number(loanConfig.customPrice));
    }
    return Math.max(0, safeNumber(bike.priceRange.mid, safeNumber(bike.priceRange.low, 0)));
  }

  /**
   * 統一矯正目標月付區間（確保下限 <= 上限，避免出現倒反區間）
   */
  function normalizeTargetRange(targetMin, targetMax) {
    const minVal = Math.max(0, Math.round(safeNumber(targetMin, 3000)));
    const maxVal = Math.max(minVal, Math.round(safeNumber(targetMax, 5000)));
    return { targetMin: minVal, targetMax: maxVal };
  }

  /**
   * 本息平均攤還法 (PMT) 計算每月車貸、總利息、總還款與目標達成狀態
   */
  function calculateLoan({ price, downPayment, annualRate, termMonths, targetMin = 3000, targetMax = 5000 }) {
    const safePrice = Math.max(0, safeNumber(price, 0));
    const rawDown = Math.max(0, safeNumber(downPayment, 0));
    const effectiveDown = Math.min(safePrice, rawDown);
    const principal = Math.max(0, safePrice - effectiveDown);
    const safeTerms = Math.max(1, Math.round(safeNumber(termMonths, 1)));
    const safeRate = Math.max(0, safeNumber(annualRate, 0));
    const monthlyRate = safeRate / 100 / 12;
    const range = normalizeTargetRange(targetMin, targetMax);

    let monthlyPayment = 0;
    if (principal > 0) {
      if (monthlyRate === 0) {
        monthlyPayment = principal / safeTerms;
      } else {
        const factor = Math.pow(1 + monthlyRate, safeTerms);
        monthlyPayment = (principal * monthlyRate * factor) / (factor - 1);
      }
    }

    const roundedMonthly = Math.round(monthlyPayment);
    const totalLoanRepayment = monthlyPayment * safeTerms;
    const totalInterest = Math.max(0, totalLoanRepayment - principal);
    const totalCostWithDown = effectiveDown + totalLoanRepayment;
    const interestRatioPct = principal > 0 ? (totalInterest / principal) * 100 : 0;

    // 狀態判定一律採用與畫面一致的整數月付，避免出現「超支 +NT$ 0」矛盾
    let budgetStatus = 'within'; // 'below' | 'within' | 'over' | 'cash'
    if (principal === 0) {
      budgetStatus = 'cash';
    } else if (roundedMonthly > range.targetMax) {
      budgetStatus = 'over';
    } else if (roundedMonthly < range.targetMin) {
      budgetStatus = 'below';
    }

    // 反推：若想壓在 targetMax 以內，至少需要多少頭期款
    const maxPrincipalForTarget = solveMaxPrincipal(range.targetMax, safeRate, safeTerms);
    const minDownForTargetMax = Math.max(0, Math.ceil(safePrice - maxPrincipalForTarget));
    const extraDownNeeded = Math.max(0, Math.ceil(minDownForTargetMax - effectiveDown));

    // 反推：維持現有頭期款，最少需要幾期才能壓在 targetMax 以內（最多檢視到 120 期）
    let minTermForTargetMax = null;
    if (principal > 0) {
      if (monthlyRate > 0 && principal * monthlyRate >= range.targetMax) {
        minTermForTargetMax = null;
      } else if (monthlyRate === 0) {
        if (range.targetMax > 0) {
          const solved = Math.ceil(principal / range.targetMax);
          minTermForTargetMax = solved <= 120 ? solved : null;
        }
      } else {
        const ratio = 1 - (principal * monthlyRate) / range.targetMax;
        if (ratio > 0) {
          const solved = Math.ceil(-Math.log(ratio) / Math.log(1 + monthlyRate));
          minTermForTargetMax = solved <= 120 ? solved : null;
        }
      }
    } else {
      minTermForTargetMax = 0;
    }

    return {
      price: Math.round(safePrice),
      downPayment: Math.round(effectiveDown),
      principal: Math.round(principal),
      annualRate: safeRate,
      termMonths: safeTerms,
      monthlyPayment: roundedMonthly,
      totalInterest: Math.round(totalInterest),
      totalCostWithDown: Math.round(totalCostWithDown),
      interestRatioPct: Number(interestRatioPct.toFixed(1)),
      budgetStatus,
      targetMin: range.targetMin,
      targetMax: range.targetMax,
      minDownForTargetMax,
      extraDownNeeded,
      minTermForTargetMax
    };
  }

  /**
   * 給定目標月付額、年利率與期數，反推可承擔之最大貸款本金 (PV)
   */
  function solveMaxPrincipal(targetMonthly, annualRate, termMonths) {
    const pmt = Math.max(0, safeNumber(targetMonthly, 0));
    const n = Math.max(1, Math.round(safeNumber(termMonths, 1)));
    const r = Math.max(0, safeNumber(annualRate, 0)) / 100 / 12;
    if (pmt === 0) return 0;
    if (r === 0) return pmt * n;
    const factor = Math.pow(1 + r, n);
    return (pmt * (factor - 1)) / (r * factor);
  }

  /**
   * 估算單趟通勤情境下的月里程、單桶油通勤天數與參考油費（明確屬參考估計值）
   */
  function calculateCommuteMetrics(bike, userProfile) {
    const p = userProfile || {};
    const kmMin = Math.max(1, safeNumber(p.oneWayKmMin, 25));
    const kmMax = Math.max(kmMin, safeNumber(p.oneWayKmMax, 50));
    const dailyRoundTripKm = ((kmMin + kmMax) / 2) * 2;
    const monthlyKm = dailyRoundTripKm * Math.max(1, safeNumber(p.commuteDaysPerMonth, 22));
    const avgKmL = Math.max(1, safeNumber(bike && bike.fuelEconomy && bike.fuelEconomy.avgKmL, 17));
    const tankLiters = Math.max(1, safeNumber(bike && bike.tankLiters, 14));
    const fuelPrice = Math.max(1, safeNumber(p.fuelPricePerLiter, 31.5));

    // 保留約 18% 油箱安全餘量計算實際加油週期
    const safeRangeKm = tankLiters * 0.82 * avgKmL;
    const commuteDaysPerTank = dailyRoundTripKm > 0 ? safeRangeKm / dailyRoundTripKm : 0;
    const monthlyFuelCost = (monthlyKm / avgKmL) * fuelPrice;

    return {
      monthlyKm: Math.round(monthlyKm),
      commuteDaysPerTank: Number(commuteDaysPerTank.toFixed(1)),
      monthlyFuelCost: Math.round(monthlyFuelCost)
    };
  }

  function riskToScore(level) {
    if (level === 'low') return 9.0;
    if (level === 'medium') return 6.2;
    if (level === 'high') return 3.2;
    return 6.0;
  }

  /**
   * 計算老大的個人化加權推薦總分（0–100 分）與各項透明細分
   */
  function scoreBike(bike, loanConfig, userProfile) {
    const price = getBikePrice(bike, loanConfig);
    const loan = calculateLoan({
      price,
      downPayment: loanConfig.downPayment,
      annualRate: loanConfig.annualRate,
      termMonths: loanConfig.termMonths,
      targetMin: loanConfig.targetMonthlyMin,
      targetMax: loanConfig.targetMonthlyMax
    });
    const commuteMetrics = calculateCommuteMetrics(bike, userProfile);
    const scores = bike.scores || {};

    // 1. 通勤適合度（基礎通勤分 + 續航適配微調）
    const rangeBonus = commuteMetrics.commuteDaysPerTank >= 3.2 ? 0.5 : commuteMetrics.commuteDaysPerTank >= 2.5 ? 0.0 : -0.4;
    const commuteScore = clamp(safeNumber(scores.commute, 7) + rangeBonus, 1, 10);

    // 2. CP 值與月付目標達成度
    let budgetFit = 10;
    if (loan.budgetStatus === 'within' || loan.budgetStatus === 'cash') {
      budgetFit = 10;
    } else if (loan.budgetStatus === 'below') {
      budgetFit = 9.6;
    } else {
      const overAmount = loan.monthlyPayment - loan.targetMax;
      budgetFit = clamp(9.2 - (overAmount / 500) * 1.1, 2.5, 9.2);
    }
    const usedBonus = userProfile.preferUsed && bike.condition === 'used' ? 0.4 : 0;
    const valueBudgetScore = clamp(safeNumber(scores.valueCp, 7) * 0.55 + budgetFit * 0.45 + usedBonus, 1, 10);

    // 3. 動力與偶爾熱血
    const powerThrillScore = clamp(safeNumber(scores.power, 7), 1, 10);

    // 4. 聲浪與汽缸偏好
    const preferredCyls = Array.isArray(userProfile.preferredCylinders) ? userProfile.preferredCylinders : [3, 4];
    const cylMatchBonus = preferredCyls.includes(Number(bike.cylinders)) ? 0.5 : -1.2;
    const soundScore = clamp(safeNumber(scores.sound, 7) + cylMatchBonus, 1, 10);

    // 5. 妥善率、高里程與召回/ECU風險
    const hmScore = riskToScore(bike.risks && bike.risks.highMileageLevel);
    const ecuScore = riskToScore(bike.risks && bike.risks.recallEcuLevel);
    const reliabilityScore = clamp(hmScore * 0.52 + ecuScore * 0.48, 1, 10);

    // 6. 油耗與維修保養成本
    const avgKmL = safeNumber(bike.fuelEconomy && bike.fuelEconomy.avgKmL, 17);
    const fuelScore = clamp(((avgKmL - 12) / 10) * 10, 3, 10);
    const maintScore = clamp(safeNumber(scores.maintenance, 7), 1, 10);
    const economyScore = clamp(fuelScore * 0.45 + maintScore * 0.55, 1, 10);

    const rawWeights = (userProfile && userProfile.weights) || {};
    const metricScores = {
      commute: commuteScore,
      valueBudget: valueBudgetScore,
      powerThrill: powerThrillScore,
      sound: soundScore,
      reliability: reliabilityScore,
      economy: economyScore
    };

    const totalWeight = WEIGHT_KEYS.reduce((sum, k) => sum + Math.max(0, safeNumber(rawWeights[k], 0)), 0);
    let weightedTen;
    if (totalWeight > 0) {
      weightedTen =
        WEIGHT_KEYS.reduce((sum, k) => sum + metricScores[k] * Math.max(0, safeNumber(rawWeights[k], 0)), 0) /
        totalWeight;
    } else {
      // 全權重歸零時退回 6 項平權平均，避免整頁掉成 0.0 分
      weightedTen = WEIGHT_KEYS.reduce((sum, k) => sum + metricScores[k], 0) / WEIGHT_KEYS.length;
    }

    const totalScore = Number((weightedTen * 10).toFixed(1));
    const tankLabel = Number(bike.tankLiters) > 0 ? `${bike.tankLiters}L` : '目前';

    // 生成一句白話推薦理由
    const reasons = [];
    if (loan.budgetStatus === 'within' || loan.budgetStatus === 'below' || loan.budgetStatus === 'cash') {
      reasons.push(`月付約 $${loan.monthlyPayment.toLocaleString('zh-TW')} 符合預算目標`);
    } else {
      reasons.push(`目前月付超出目標 $${(loan.monthlyPayment - loan.targetMax).toLocaleString('zh-TW')}，加頭期約 $${loan.extraDownNeeded.toLocaleString('zh-TW')} 可達標`);
    }
    if (commuteMetrics.commuteDaysPerTank >= 3.0) {
      reasons.push(`單桶油可通勤約 ${commuteMetrics.commuteDaysPerTank} 天`);
    } else {
      reasons.push(`${tankLabel} 油箱約每 ${commuteMetrics.commuteDaysPerTank} 天需加油`);
    }
    if (bike.risks && bike.risks.recallEcuLevel !== 'low') {
      reasons.push('購車前務必查核 VIN 召回／ECU 紀錄');
    }

    return {
      totalScore,
      loan,
      commuteMetrics,
      breakdown: {
        commute: Number(commuteScore.toFixed(1)),
        valueBudget: Number(valueBudgetScore.toFixed(1)),
        powerThrill: Number(powerThrillScore.toFixed(1)),
        sound: Number(soundScore.toFixed(1)),
        reliability: Number(reliabilityScore.toFixed(1)),
        economy: Number(economyScore.toFixed(1))
      },
      summaryReason: reasons.join('；') + '。'
    };
  }

  /**
   * 單一車款正規化：防止手改 JSON 或舊本機資料缺漏巢狀欄位而導致畫面當掉
   */
  function normalizeBike(raw, index = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const brand = String(raw.brand || '').trim();
    const model = String(raw.model || '').trim();
    if (!brand && !model) return null;

    const cyl = clamp(Math.round(safeNumber(raw.cylinders, 4)), 1, 6);
    const defaultCylLabel = { 1: '單缸', 2: '並列雙缸', 3: '並列三缸', 4: '並列四缸' }[cyl] || `${cyl} 缸`;

    const pr = raw.priceRange && typeof raw.priceRange === 'object' ? raw.priceRange : {};
    const mid = Math.max(0, Math.round(safeNumber(pr.mid, safeNumber(pr.low, 220000))));
    const low = Math.min(mid, Math.max(0, Math.round(safeNumber(pr.low, mid))));
    const high = Math.max(mid, Math.round(safeNumber(pr.high, mid)));

    const fe = raw.fuelEconomy && typeof raw.fuelEconomy === 'object' ? raw.fuelEconomy : {};
    const avgKmL = clamp(safeNumber(fe.avgKmL, 18), 5, 50);
    const minKmL = Math.min(avgKmL, clamp(safeNumber(fe.minKmL, Math.max(5, avgKmL - 2)), 5, 50));
    const maxKmL = Math.max(avgKmL, clamp(safeNumber(fe.maxKmL, Math.min(50, avgKmL + 2)), 5, 50));

    const sc = raw.scores && typeof raw.scores === 'object' ? raw.scores : {};
    const rk = raw.risks && typeof raw.risks === 'object' ? raw.risks : {};

    return {
      id: String(raw.id || `bike-imported-${index + 1}`).trim(),
      brand: brand || '未填廠牌',
      model: model || '未填車款',
      generation: String(raw.generation || '年份待補').trim(),
      imageUrl: sanitizeImageUrl(raw.imageUrl),
      bodyStyle: String(raw.bodyStyle || '街車').trim(),
      condition: raw.condition === 'new' ? 'new' : 'used',
      displacementCc: Math.max(50, Math.round(safeNumber(raw.displacementCc, 650))),
      cylinders: cyl,
      cylinderLabel: String(raw.cylinderLabel || defaultCylLabel).trim(),
      horsepowerText: String(raw.horsepowerText || '待確認').trim(),
      torqueText: String(raw.torqueText || '待確認').trim(),
      wetWeightKg: Math.max(50, Math.round(safeNumber(raw.wetWeightKg, 200))),
      seatHeightMm: Math.max(500, Math.round(safeNumber(raw.seatHeightMm, 810))),
      tankLiters: clamp(safeNumber(raw.tankLiters, 15), 4, 35),
      priceRange: {
        low,
        mid,
        high,
        status: normalizeStatus(pr.status, 'pending'),
        note: String(pr.note || '尚未填寫行情備註，待實車核對。').trim()
      },
      specsStatus: normalizeStatus(raw.specsStatus, 'pending'),
      fuelEconomy: {
        minKmL: Number(minKmL.toFixed(1)),
        avgKmL: Number(avgKmL.toFixed(1)),
        maxKmL: Number(maxKmL.toFixed(1)),
        status: normalizeStatus(fe.status, 'pending'),
        note: String(fe.note || '待實車驗證油耗。').trim()
      },
      scores: {
        commute: Number(clamp(safeNumber(sc.commute, 7.5), 1, 10).toFixed(1)),
        power: Number(clamp(safeNumber(sc.power, 7.5), 1, 10).toFixed(1)),
        sound: Number(clamp(safeNumber(sc.sound, 7.5), 1, 10).toFixed(1)),
        maintenance: Number(clamp(safeNumber(sc.maintenance, 7.5), 1, 10).toFixed(1)),
        valueCp: Number(clamp(safeNumber(sc.valueCp, 7.5), 1, 10).toFixed(1))
      },
      risks: {
        highMileageLevel: normalizeRisk(rk.highMileageLevel, 'medium'),
        highMileageNote: String(rk.highMileageNote || '待補高里程檢查重點。').trim(),
        highMileageStatus: normalizeStatus(rk.highMileageStatus, 'pending'),
        recallEcuLevel: normalizeRisk(rk.recallEcuLevel, 'medium'),
        recallEcuNote: String(rk.recallEcuNote || '看車前請查核 VIN 原廠召回與 ECU 狀態。').trim(),
        recallEcuStatus: normalizeStatus(rk.recallEcuStatus, 'pending')
      },
      maintenanceNote: String(raw.maintenanceNote || '待補保養與耗材費用紀錄。').trim(),
      maintenanceStatus: normalizeStatus(raw.maintenanceStatus, 'pending'),
      commuteNote: String(raw.commuteNote || '待補騎姿與日常通勤感受。').trim(),
      soundNote: String(raw.soundNote || '待補排氣與進氣聲浪感受。').trim(),
      pros: normalizeLines(raw.pros, '待補充'),
      cons: normalizeLines(raw.cons, '待補充'),
      updatedAt: String(raw.updatedAt || '').trim(),
      sourceNote: String(raw.sourceNote || '匯入／待補充來源').trim()
    };
  }

  function normalizeLoanConfig(raw, fallbackLoan) {
    const base = fallbackLoan || {
      priceMode: 'mid',
      customPrice: 240000,
      downPayment: 80000,
      annualRate: 6.0,
      termMonths: 48,
      targetMonthlyMin: 3000,
      targetMonthlyMax: 5000
    };
    const r = raw && typeof raw === 'object' ? raw : {};
    const range = normalizeTargetRange(
      r.targetMonthlyMin !== undefined ? r.targetMonthlyMin : base.targetMonthlyMin,
      r.targetMonthlyMax !== undefined ? r.targetMonthlyMax : base.targetMonthlyMax
    );
    return {
      priceMode: VALID_PRICE_MODES.has(r.priceMode) ? r.priceMode : base.priceMode,
      customPrice: Math.max(0, Math.round(safeNumber(r.customPrice, base.customPrice))),
      downPayment: Math.max(0, Math.round(safeNumber(r.downPayment, base.downPayment))),
      annualRate: clamp(safeNumber(r.annualRate, base.annualRate), 0, 30),
      termMonths: clamp(Math.round(safeNumber(r.termMonths, base.termMonths)), 1, 120),
      targetMonthlyMin: range.targetMin,
      targetMonthlyMax: Math.max(500, range.targetMax)
    };
  }

  function normalizeScenario(raw, index, fallbackLoan) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim();
    if (!name) return null;
    return {
      id: String(raw.id || `scn-imported-${index + 1}`).trim(),
      name,
      note: String(raw.note || '').trim(),
      createdAt: String(raw.createdAt || '').trim(),
      config: normalizeLoanConfig(raw.config, fallbackLoan)
    };
  }

  function dedupeIds(items) {
    const seen = new Set();
    items.forEach((item) => {
      let uniqueId = item.id;
      let suffix = 2;
      while (seen.has(uniqueId)) {
        uniqueId = `${item.id}-${suffix++}`;
      }
      item.id = uniqueId;
      seen.add(uniqueId);
    });
    return items;
  }

  /**
   * 驗證並正規化整個匯入或本機還原的資料包（失敗直接拋錯，絕不先破壞既有狀態）
   */
  function normalizeImportPayload(parsed, defaults) {
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.bikes) || parsed.bikes.length === 0) {
      throw new Error('JSON 內缺少有效的 bikes 陣列');
    }

    const defaultImgMap = new Map(
      Array.isArray(defaults && defaults.bikes)
        ? defaults.bikes.map((b) => [b.id, b.imageUrl || ''])
        : []
    );

    const bikes = dedupeIds(
      parsed.bikes
        .map((raw, idx) => {
          if (raw && typeof raw === 'object' && defaultImgMap.has(raw.id)) {
            const defImg = defaultImgMap.get(raw.id);
            const shouldBackfill =
              raw.imageUrl === undefined ||
              (typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('./assets/bikes/') && defImg.startsWith('data:image/'));
            if (shouldBackfill) {
              return normalizeBike({ ...raw, imageUrl: defImg }, idx);
            }
          }
          return normalizeBike(raw, idx);
        })
        .filter(Boolean)
    );

    if (bikes.length === 0) {
      throw new Error('JSON 內沒有包含有效廠牌或車款名稱的資料');
    }

    const baseProfile = defaults.userProfile;
    const rawProfile = parsed.userProfile && typeof parsed.userProfile === 'object' ? parsed.userProfile : {};
    const rawWeights = rawProfile.weights && typeof rawProfile.weights === 'object' ? rawProfile.weights : {};
    const weights = {};
    WEIGHT_KEYS.forEach((k) => {
      weights[k] = clamp(Math.round(safeNumber(rawWeights[k], baseProfile.weights[k])), 0, 100);
    });

    const kmMin = Math.max(1, Math.round(safeNumber(rawProfile.oneWayKmMin, baseProfile.oneWayKmMin)));
    const kmMax = Math.max(kmMin, Math.round(safeNumber(rawProfile.oneWayKmMax, baseProfile.oneWayKmMax)));
    const cyls = Array.isArray(rawProfile.preferredCylinders)
      ? rawProfile.preferredCylinders.map(Number).filter((c) => c >= 1 && c <= 6)
      : baseProfile.preferredCylinders.slice();

    const userProfile = {
      purpose: String(rawProfile.purpose || baseProfile.purpose).trim(),
      oneWayKmMin: kmMin,
      oneWayKmMax: kmMax,
      commuteDaysPerMonth: clamp(Math.round(safeNumber(rawProfile.commuteDaysPerMonth, baseProfile.commuteDaysPerMonth)), 1, 31),
      fuelPricePerLiter: clamp(safeNumber(rawProfile.fuelPricePerLiter, baseProfile.fuelPricePerLiter), 10, 100),
      preferredBodyStyle: String(rawProfile.preferredBodyStyle || baseProfile.preferredBodyStyle).trim(),
      preferredCylinders: cyls.length > 0 ? cyls : [3, 4],
      preferUsed: rawProfile.preferUsed !== undefined ? Boolean(rawProfile.preferUsed) : baseProfile.preferUsed,
      weights
    };

    const loanConfig = normalizeLoanConfig(parsed.loanConfig, defaults.loanConfig);
    const scenarios = dedupeIds(
      Array.isArray(parsed.scenarios)
        ? parsed.scenarios.map((s, idx) => normalizeScenario(s, idx, defaults.loanConfig)).filter(Boolean)
        : defaults.scenarios.map((s) => ({ ...s, config: { ...s.config } }))
    );

    return { bikes, userProfile, loanConfig, scenarios };
  }

  function sanitizeHttpUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    try {
      const parsed = new URL(s);
      if (!parsed.username && !parsed.password && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
        return parsed.href;
      }
    } catch (_) {
      return '';
    }
    return '';
  }

  function sanitizeImageUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    if (/^\.\/assets\/bikes\/[a-zA-Z0-9._-]+\.(?:jpe?g|png|webp|gif)$/i.test(s)) {
      return s;
    }
    if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) {
      return s.replace(/\s+/g, '');
    }
    return sanitizeHttpUrl(s);
  }

  function fbListingId(url) {
    const found = String(url || '').match(/^https?:\/\/(?:(?:www|m|web)\.)?facebook\.com\/(?:marketplace\/item|commerce\/listing|groups\/\d+\/(?:permalink|posts))\/(\d{7,24})\/?(?:[?#]|$)/i);
    return found ? found[1] : '';
  }

  // Numeric listing IDs are strings. Preserve exact digits above 2^53.
  function listingKey(item) {
    const fb = fbListingId(item.url);
    if (fb) return 'fb:' + fb;
    return item.url ? 'url:' + item.url.toLowerCase() : 'id:' + item.id;
  }

  // Stricter than the personal editor. Feed photos never read private storage,
  // arbitrary hosts, inline data, or a bike catalogue image.
  function listingPhoto(raw, link) {
    const id = fbListingId(link);
    if (!id || typeof raw !== 'string' || raw.length > 8192) return '';
    const value = raw.trim();
    const asset = value.match(/^(?:(?:\.\/)?|https:\/\/raw\.githubusercontent\.com\/LuXiao-beep\/moto-picker-tw\/main\/|https:\/\/luxiao-beep\.github\.io\/moto-picker-tw\/)assets\/listings\/(\d{7,24})\.(jpe?g|png|webp)$/);
    if (asset && asset[1] === id) return './assets/listings/' + id + '.' + asset[2];
    try {
      const u = new URL(value);
      if (u.protocol !== 'https:' || u.port || u.username || u.password || u.hash ||
          !/^scontent[a-z0-9.-]*\.fbcdn\.net$/.test(u.hostname) || u.pathname === '/') return '';
      if ([...u.searchParams.keys()].some(key => /^(?:access_token|token|auth|password|cookie|session|authorization)$/i.test(key))) return '';
      return u.href;
    } catch (_) { return ''; }
  }

  /** 單筆 FB Marketplace（或其他實車車源）資料正規化 */
  function normalizeListing(raw, index = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim();
    const brand = String(raw.brand || '').trim();
    const model = String(raw.model || '').trim();
    if (!title && !model && !brand) return null;

    const hasPrice = raw.price !== undefined && raw.price !== null && raw.price !== '' && Number.isFinite(Number(raw.price)) && Number(raw.price) > 0;
    const price = hasPrice ? Math.round(Number(raw.price)) : null;
    const yearNum = Math.round(safeNumber(raw.year, 0));
    const year = yearNum >= 1990 && yearNum <= 2035 ? yearNum : null;
    const mileageRaw = raw.mileageKm !== undefined && raw.mileageKm !== null && raw.mileageKm !== ''
      ? Math.max(0, Math.round(safeNumber(raw.mileageKm, -1)))
      : null;
    const mileageKm = mileageRaw !== null && mileageRaw >= 0 ? mileageRaw : null;
    const mileageText = String(raw.mileageText || '').trim();
    const url = sanitizeHttpUrl(raw.url);

    return {
      id: String(raw.id || `listing-${index + 1}`).trim(),
      source: String(raw.source || 'FB Marketplace').trim(),
      matchedBikeId: String(raw.matchedBikeId || '').trim(),
      brand: brand || '待確認',
      model: model || title || '未命名實車',
      year,
      mileageKm,
      mileageText,
      price,
      location: String(raw.location || '地點待補').trim(),
      url,
      imageUrl: listingPhoto(raw.imageUrl, url),
      title: title || `${year ? year + ' ' : ''}${brand} ${model}`.trim(),
      highlights: String(raw.highlights || '').trim(),
      riskFlags: String(raw.riskFlags || '待實車查核里程、改裝驗車與 VIN 召回紀錄').trim(),
      listedAt: String(raw.listedAt || '').trim(),
      foundAt: String(raw.foundAt || '').trim(),
      lastSeenAt: String(raw.lastSeenAt || '').trim(),
      status: VALID_LISTING_STATUSES.has(raw.status) ? raw.status : 'active'
    };
  }

  /**
   * 接受 { listings: [...] }、[...] 或單筆 {...}，統一轉為去重後的實車陣列
   */
  function normalizeListingsPayload(parsed) {
    let rawList = [];
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.listings)) {
      rawList = parsed.listings;
    } else if (parsed && typeof parsed === 'object' && (parsed.title || parsed.model || parsed.brand)) {
      rawList = [parsed];
    } else {
      throw new Error('實車 JSON 格式無效，需提供 listings 陣列或單筆車源物件');
    }

    const normalized = rawList.map((item, idx) => normalizeListing(item, idx)).filter(Boolean);
    return mergeListings([], normalized);
  }

  /**
   * 按 FB 刊登編號、網址或編號合併。舊版匯入和空欄位不該蓋過有效照片。
   */
  function mergeListings(baseList, incomingList, { preferBasePhoto = false } = {}) {
    const byKey = new Map();
    const basePhotos = new Map();
    const put = (raw, idx) => {
      const item = normalizeListing(raw, idx);
      if (!item) return;
      const key = listingKey(item);
      item.imageUrl = basePhotos.get(key) || item.imageUrl || byKey.get(key)?.imageUrl || '';
      byKey.set(key, item);
    };
    (Array.isArray(baseList) ? baseList : []).forEach(put);
    if (preferBasePhoto) {
      for (const [key, item] of byKey) if (item.imageUrl) basePhotos.set(key, item.imageUrl);
    }
    (Array.isArray(incomingList) ? incomingList : []).forEach(put);
    return dedupeIds(Array.from(byKey.values()));
  }

  const api = {
    getBikePrice,
    normalizeTargetRange,
    calculateLoan,
    calculateCommuteMetrics,
    scoreBike,
    normalizeBike,
    normalizeLoanConfig,
    normalizeImportPayload,
    sanitizeHttpUrl,
    sanitizeImageUrl,
    listingKey,
    normalizeListing,
    normalizeListingsPayload,
    mergeListings
  };

  root.MotoCalc = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
