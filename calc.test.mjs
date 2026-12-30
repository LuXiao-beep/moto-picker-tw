import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const DATA = require('./data.js');
const CALC = require('./calc.js');

// 1. 基本本息平均攤還法 (PMT) 驗證
{
  // 本金 180,000、年利率 6%、48 期
  // 標準公式：r = 0.005, PMT = 180000 * 0.005 * 1.005^48 / (1.005^48 - 1) ≈ 4227.31
  const res = CALC.calculateLoan({
    price: 260000,
    downPayment: 80000,
    annualRate: 6.0,
    termMonths: 48,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(res.principal, 180000);
  assert.equal(res.monthlyPayment, 4227);
  assert.equal(res.budgetStatus, 'within');
  assert.ok(res.totalInterest > 22800 && res.totalInterest < 23000, `Expected ~22911, got ${res.totalInterest}`);
  assert.equal(res.extraDownNeeded, 0);
}

// 2. 零利率邊界情境
{
  const res = CALC.calculateLoan({
    price: 240000,
    downPayment: 60000,
    annualRate: 0,
    termMonths: 36,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(res.principal, 180000);
  assert.equal(res.monthlyPayment, 5000);
  assert.equal(res.totalInterest, 0);
  assert.equal(res.budgetStatus, 'within');
}

// 3. 頭期超過或等於車價（全額現金）
{
  const res = CALC.calculateLoan({
    price: 210000,
    downPayment: 250000,
    annualRate: 6.5,
    termMonths: 48
  });
  assert.equal(res.downPayment, 210000);
  assert.equal(res.principal, 0);
  assert.equal(res.monthlyPayment, 0);
  assert.equal(res.totalInterest, 0);
  assert.equal(res.budgetStatus, 'cash');
}

// 4. 超出 5,000 月付上限時，反推所需最低頭期與最少期數
{
  const res = CALC.calculateLoan({
    price: 380000,
    downPayment: 80000,
    annualRate: 6.0,
    termMonths: 48,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(res.budgetStatus, 'over');
  assert.ok(res.monthlyPayment > 5000);
  assert.ok(res.extraDownNeeded > 0);
  // 用反推出的最低頭期驗算，月付必須 <= 5000
  const check = CALC.calculateLoan({
    price: 380000,
    downPayment: res.minDownForTargetMax,
    annualRate: 6.0,
    termMonths: 48,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.ok(check.exactMonthlyPayment <= 5000.01, `Reverse down payment check failed: ${check.exactMonthlyPayment}`);

  // 用反推出的最少期數驗算
  assert.ok(res.minTermForTargetMax > 48);
  const checkTerm = CALC.calculateLoan({
    price: 380000,
    downPayment: 80000,
    annualRate: 6.0,
    termMonths: res.minTermForTargetMax,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.ok(checkTerm.exactMonthlyPayment <= 5000.01, `Reverse term check failed: ${checkTerm.exactMonthlyPayment}`);
}

// 5. 首批 5 台預設車款完整性與推薦計分驗證
{
  assert.equal(DATA.DEFAULT_BIKES.length, 5);
  const ids = DATA.DEFAULT_BIKES.map((b) => b.id);
  for (const requiredId of ['mt09-gen4', 'mt09-gen3', 'mt09-gen2', 'kawasaki-z900', 'suzuki-gsxs750']) {
    assert.ok(ids.includes(requiredId), `Missing default bike: ${requiredId}`);
  }

  for (const bike of DATA.DEFAULT_BIKES) {
    // 確認二手行情皆明確標註為市場參考估計而非官方確定事實
    assert.equal(bike.priceRange.status, 'market_est');
    const scored = CALC.scoreBike(bike, DATA.DEFAULT_LOAN_CONFIG, DATA.DEFAULT_USER_PROFILE);
    assert.ok(scored.totalScore >= 0 && scored.totalScore <= 100);
    assert.ok(scored.commuteMetrics.commuteDaysPerTank > 1);
    assert.ok(scored.summaryReason.length > 10);
  }
}

console.log('ALL TESTS PASSED: 貸款試算、反推頭期/期數、5 款預設重機資料與加權評分全數通過！');
