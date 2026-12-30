/**
 * 重機貸款試算與個人化推薦評分引擎 (calc.js)
 * ------------------------------------------------------------
 * 純函式模組：同時支援瀏覽器 (window.MotoCalc) 與 Node.js 單元測試。
 */
(function (root) {
  'use strict';

  /**
   * 取得車款依目前價格模式對應的基準車價
   */
  function getBikePrice(bike, loanConfig) {
    if (!bike || !bike.priceRange) return Math.max(0, Number(loanConfig && loanConfig.customPrice) || 0);
    const mode = (loanConfig && loanConfig.priceMode) || 'mid';
    if (mode === 'low') return Number(bike.priceRange.low) || 0;
    if (mode === 'high') return Number(bike.priceRange.high) || 0;
    if (mode === 'custom' && loanConfig && Number.isFinite(Number(loanConfig.customPrice))) {
      return Math.max(0, Number(loanConfig.customPrice));
    }
    return Number(bike.priceRange.mid) || Number(bike.priceRange.low) || 0;
  }

  /**
   * 本息平均攤還法 (PMT) 計算每月車貸、總利息、總還款與目標達成狀態
   */
  function calculateLoan({ price, downPayment, annualRate, termMonths, targetMin = 3000, targetMax = 5000 }) {
    const safePrice = Math.max(0, Number(price) || 0);
    const rawDown = Math.max(0, Number(downPayment) || 0);
    const effectiveDown = Math.min(safePrice, rawDown);
    const principal = Math.max(0, safePrice - effectiveDown);
    const safeTerms = Math.max(1, Math.round(Number(termMonths) || 1));
    const safeRate = Math.max(0, Number(annualRate) || 0);
    const monthlyRate = safeRate / 100 / 12;

    let monthlyPayment = 0;
    if (principal > 0) {
      if (monthlyRate === 0) {
        monthlyPayment = principal / safeTerms;
      } else {
        const factor = Math.pow(1 + monthlyRate, safeTerms);
        monthlyPayment = (principal * monthlyRate * factor) / (factor - 1);
      }
    }

    const totalLoanRepayment = monthlyPayment * safeTerms;
    const totalInterest = Math.max(0, totalLoanRepayment - principal);
    const totalCostWithDown = effectiveDown + totalLoanRepayment;
    const interestRatioPct = principal > 0 ? (totalInterest / principal) * 100 : 0;

    // 判斷是否落在目標區間
    let budgetStatus = 'within'; // 'below' | 'within' | 'over' | 'cash'
    if (principal === 0) {
      budgetStatus = 'cash';
    } else if (monthlyPayment > targetMax) {
      budgetStatus = 'over';
    } else if (monthlyPayment < targetMin) {
      budgetStatus = 'below';
    }

    // 反推：若想壓在 targetMax 以內，至少需要多少頭期款
    const maxPrincipalForTarget = solveMaxPrincipal(targetMax, safeRate, safeTerms);
    const minDownForTargetMax = Math.max(0, Math.ceil(safePrice - maxPrincipalForTarget));
    const extraDownNeeded = Math.max(0, Math.ceil(minDownForTargetMax - effectiveDown));

    // 反推：維持現有頭期款，最少需要幾期才能壓在 targetMax 以內（最多檢視到 120 期）
    let minTermForTargetMax = null;
    if (principal > 0) {
      if (monthlyRate > 0 && principal * monthlyRate >= targetMax) {
        minTermForTargetMax = null; // 月息本身已大於等於目標月付，拉長期數也無法達成
      } else if (monthlyRate === 0) {
        minTermForTargetMax = targetMax > 0 ? Math.ceil(principal / targetMax) : null;
      } else {
        const ratio = 1 - (principal * monthlyRate) / targetMax;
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
      monthlyPayment: Math.round(monthlyPayment),
      exactMonthlyPayment: monthlyPayment,
      totalInterest: Math.round(totalInterest),
      totalLoanRepayment: Math.round(totalLoanRepayment),
      totalCostWithDown: Math.round(totalCostWithDown),
      interestRatioPct: Number(interestRatioPct.toFixed(1)),
      budgetStatus,
      minDownForTargetMax,
      extraDownNeeded,
      minTermForTargetMax
    };
  }

  /**
   * 給定目標月付額、年利率與期數，反推可承擔之最大貸款本金 (PV)
   */
  function solveMaxPrincipal(targetMonthly, annualRate, termMonths) {
    const pmt = Math.max(0, Number(targetMonthly) || 0);
    const n = Math.max(1, Math.round(Number(termMonths) || 1));
    const r = Math.max(0, Number(annualRate) || 0) / 100 / 12;
    if (pmt === 0) return 0;
    if (r === 0) return pmt * n;
    const factor = Math.pow(1 + r, n);
    return (pmt * (factor - 1)) / (r * factor);
  }

  /**
   * 估算單趟 25–50km 通勤情境下的續航與參考油費（明確屬參考估計值）
   */
  function calculateCommuteMetrics(bike, userProfile) {
    const oneWayAvg = ((Number(userProfile.oneWayKmMin) || 25) + (Number(userProfile.oneWayKmMax) || 50)) / 2;
    const dailyRoundTripKm = oneWayAvg * 2;
    const monthlyKm = dailyRoundTripKm * (Number(userProfile.commuteDaysPerMonth) || 22);
    const avgKmL = Number(bike && bike.fuelEconomy && bike.fuelEconomy.avgKmL) || 17;
    const tankLiters = Number(bike && bike.tankLiters) || 14;
    const fuelPrice = Number(userProfile.fuelPricePerLiter) || 31.5;

    // 保留約 18% 油箱安全餘量計算實際加油週期
    const usableLiters = tankLiters * 0.82;
    const safeRangeKm = usableLiters * avgKmL;
    const commuteDaysPerTank = dailyRoundTripKm > 0 ? safeRangeKm / dailyRoundTripKm : 0;
    const monthlyFuelLiters = avgKmL > 0 ? monthlyKm / avgKmL : 0;
    const monthlyFuelCost = monthlyFuelLiters * fuelPrice;

    return {
      dailyRoundTripKm: Math.round(dailyRoundTripKm),
      monthlyKm: Math.round(monthlyKm),
      safeRangeKm: Math.round(safeRangeKm),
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
    const commuteScore = clamp((Number(scores.commute) || 7) + rangeBonus, 1, 10);

    // 2. CP 值與月付目標達成度
    let budgetFit = 10;
    if (loan.budgetStatus === 'within' || loan.budgetStatus === 'cash') {
      budgetFit = 10;
    } else if (loan.budgetStatus === 'below') {
      budgetFit = 9.6; // 更輕鬆低於 3,000 也很好
    } else {
      const overAmount = loan.monthlyPayment - loanConfig.targetMonthlyMax;
      // 每超出 500 元扣約 1.1 分，最低 2.5 分
      budgetFit = clamp(9.2 - (overAmount / 500) * 1.1, 2.5, 9.2);
    }
    const usedBonus = userProfile.preferUsed && bike.condition === 'used' ? 0.4 : 0;
    const valueBudgetScore = clamp((Number(scores.valueCp) || 7) * 0.55 + budgetFit * 0.45 + usedBonus, 1, 10);

    // 3. 動力與偶爾熱血
    const powerThrillScore = clamp(Number(scores.power) || 7, 1, 10);

    // 4. 聲浪與汽缸偏好
    const preferredCyls = Array.isArray(userProfile.preferredCylinders) ? userProfile.preferredCylinders : [3, 4];
    const cylMatchBonus = preferredCyls.includes(Number(bike.cylinders)) ? 0.5 : -1.2;
    const soundScore = clamp((Number(scores.sound) || 7) + cylMatchBonus, 1, 10);

    // 5. 妥善率、高里程與召回/ECU風險
    const hmScore = riskToScore(bike.risks && bike.risks.highMileageLevel);
    const ecuScore = riskToScore(bike.risks && bike.risks.recallEcuLevel);
    const reliabilityScore = clamp(hmScore * 0.52 + ecuScore * 0.48, 1, 10);

    // 6. 油耗與維修保養成本
    const avgKmL = Number(bike.fuelEconomy && bike.fuelEconomy.avgKmL) || 17;
    const fuelScore = clamp(((avgKmL - 12) / 10) * 10, 3, 10);
    const maintScore = clamp(Number(scores.maintenance) || 7, 1, 10);
    const economyScore = clamp(fuelScore * 0.45 + maintScore * 0.55, 1, 10);

    const w = (userProfile && userProfile.weights) || {
      commute: 24,
      valueBudget: 24,
      powerThrill: 18,
      sound: 12,
      reliability: 14,
      economy: 8
    };
    const totalWeight =
      (Number(w.commute) || 0) +
      (Number(w.valueBudget) || 0) +
      (Number(w.powerThrill) || 0) +
      (Number(w.sound) || 0) +
      (Number(w.reliability) || 0) +
      (Number(w.economy) || 0);

    const safeWeight = totalWeight > 0 ? totalWeight : 1;
    const weightedTen =
      (commuteScore * (Number(w.commute) || 0) +
        valueBudgetScore * (Number(w.valueBudget) || 0) +
        powerThrillScore * (Number(w.powerThrill) || 0) +
        soundScore * (Number(w.sound) || 0) +
        reliabilityScore * (Number(w.reliability) || 0) +
        economyScore * (Number(w.economy) || 0)) /
      safeWeight;

    const totalScore = Number((weightedTen * 10).toFixed(1));

    // 生成一句白話推薦理由
    const reasons = [];
    if (loan.budgetStatus === 'within' || loan.budgetStatus === 'below' || loan.budgetStatus === 'cash') {
      reasons.push(`月付約 $${loan.monthlyPayment.toLocaleString('zh-TW')} 符合預算目標`);
    } else {
      reasons.push(`目前月付超出目標 $${(loan.monthlyPayment - loanConfig.targetMonthlyMax).toLocaleString('zh-TW')}，加頭期約 $${loan.extraDownNeeded.toLocaleString('zh-TW')} 可達標`);
    }
    if (commuteMetrics.commuteDaysPerTank >= 3.0) {
      reasons.push(`單桶油可通勤約 ${commuteMetrics.commuteDaysPerTank} 天`);
    } else {
      reasons.push(`14L 級距油箱約每 ${commuteMetrics.commuteDaysPerTank} 天需加油`);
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

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  const api = {
    getBikePrice,
    calculateLoan,
    solveMaxPrincipal,
    calculateCommuteMetrics,
    scoreBike
  };

  root.MotoCalc = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
