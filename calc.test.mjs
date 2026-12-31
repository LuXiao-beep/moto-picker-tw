import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = require('./data.js');
const CALC = require('./calc.js');

// Listings retain their own photos even across shared URLs and older imports.
{
  const post = { id: 'ad-1', model: 'Z900', url: 'https://www.facebook.com/marketplace/item/1234567890123456', price: 180000 };
  const alt = { ...post, id: 'local', url: 'https://m.facebook.com/marketplace/item/1234567890123456/?ref=share#top' };
  const imageUrl = 'https://scontent.xx.fbcdn.net/image.jpg?oh=a&oe=b';
  const next = './assets/listings/1234567890123456.jpg';
  const clean = CALC.normalizeListingsPayload([{...post,imageUrl}, {...alt,price:175000,imageUrl:''}]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].price, 175000);
  assert.equal(clean[0].imageUrl, imageUrl);
  assert.equal(CALC.mergeListings(clean, [{...post, imageUrl:next}])[0].imageUrl, next);
  assert.equal(CALC.mergeListings(clean, [{...post, imageUrl:next}], {preferBasePhoto:true})[0].imageUrl, imageUrl);
  assert.equal(CALC.listingKey(alt), CALC.listingKey(post));
  const group = 'https://www.facebook.com/groups/99999/';
  assert.equal(CALC.listingKey({url:group+'permalink/123456789/'}), CALC.listingKey({url:group+'posts/123456789?ref=123'}));
  const other = {...post,url:post.url+'9'};
  assert.equal(CALC.mergeListings(clean,[other]).length, 2);
  assert.equal(CALC.normalizeListing({...other,imageUrl:next}).imageUrl,'');
  for(const invalid of ['javascript:alert(1)','//scontent.xx.fbcdn.net/file','https://scontent.facebook.net.example.org/a.jpg',
    'https://scontent.xx.fbcdn.net/a?access_token=test','https://u:p@scontent.xx.fbcdn.net/abc',
    'https://scontent.xx.fbcdn.net:8081/a','https://example.com/image.jpg','./assets/bikes/z900.jpg',
    './assets/listings/../1234567890123456.jpg','./assets/listings/1234567890123456.svg']){
    assert.equal(CALC.normalizeListing({...post,imageUrl:invalid}).imageUrl,'',invalid);
    assert.equal(CALC.mergeListings(clean,[{...alt,imageUrl:invalid}])[0].imageUrl,imageUrl);
  }
}

// 1. 基本本息平均攤還法 (PMT) 驗證
{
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

// 2. 零利率邊界與全額現金情境
{
  const zeroRate = CALC.calculateLoan({
    price: 240000,
    downPayment: 60000,
    annualRate: 0,
    termMonths: 36,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(zeroRate.monthlyPayment, 5000);
  assert.equal(zeroRate.totalInterest, 0);
  assert.equal(zeroRate.budgetStatus, 'within');

  const fullCash = CALC.calculateLoan({
    price: 210000,
    downPayment: 250000,
    annualRate: 6.5,
    termMonths: 48
  });
  assert.equal(fullCash.downPayment, 210000);
  assert.equal(fullCash.principal, 0);
  assert.equal(fullCash.monthlyPayment, 0);
  assert.equal(fullCash.budgetStatus, 'cash');
}

// 3. 進位邊界（精算 5000.3 不應判成超支 +NT$ 0）與倒反目標區間矯正
{
  // 0% 利率、36 期、本金 180,011 -> 精算月付 5000.305... -> 四捨五入 5000
  const edge = CALC.calculateLoan({
    price: 180011,
    downPayment: 0,
    annualRate: 0,
    termMonths: 36,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(edge.monthlyPayment, 5000);
  assert.equal(edge.budgetStatus, 'within');

  // 倒反目標區間（min 6000 > max 5000）自動矯正為 [6000, 6000]
  const inverted = CALC.calculateLoan({
    price: 200000,
    downPayment: 20000,
    annualRate: 0,
    termMonths: 36,
    targetMin: 6000,
    targetMax: 5000
  });
  assert.equal(inverted.targetMin, 6000);
  assert.equal(inverted.targetMax, 6000);
  assert.equal(inverted.budgetStatus, 'below');
}

// 4. 超出月付上限時，反推所需最低頭期與最少期數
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

  const checkDown = CALC.calculateLoan({
    price: 380000,
    downPayment: res.minDownForTargetMax,
    annualRate: 6.0,
    termMonths: 48,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.ok(checkDown.monthlyPayment <= 5000);

  const checkTerm = CALC.calculateLoan({
    price: 380000,
    downPayment: 80000,
    annualRate: 6.0,
    termMonths: res.minTermForTargetMax,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.ok(checkTerm.monthlyPayment <= 5000);

  // 0% 利率若需超過 120 期才能達標，也必須回傳 null（與非零利率規則一致）
  const zeroRateTooLong = CALC.calculateLoan({
    price: 800000,
    downPayment: 0,
    annualRate: 0,
    termMonths: 48,
    targetMin: 3000,
    targetMax: 5000
  });
  assert.equal(zeroRateTooLong.minTermForTargetMax, null);
}

// 5. 車價模式（low / mid / high / custom）與油箱文字（不可對 17L Z900 寫死 14L）
{
  const z900 = DATA.DEFAULT_BIKES.find((b) => b.id === 'kawasaki-z900');
  assert.equal(CALC.getBikePrice(z900, { priceMode: 'low' }), z900.priceRange.low);
  assert.equal(CALC.getBikePrice(z900, { priceMode: 'mid' }), z900.priceRange.mid);
  assert.equal(CALC.getBikePrice(z900, { priceMode: 'high' }), z900.priceRange.high);
  assert.equal(CALC.getBikePrice(z900, { priceMode: 'custom', customPrice: 199000 }), 199000);

  // 拉長通勤距離讓 Z900 單桶低於 3 天，確認文字帶入實際 17L 油箱
  const longCommuteProfile = { ...DATA.DEFAULT_USER_PROFILE, oneWayKmMin: 35, oneWayKmMax: 50 };
  const scoredZ900 = CALC.scoreBike(z900, DATA.DEFAULT_LOAN_CONFIG, longCommuteProfile);
  assert.ok(scoredZ900.commuteMetrics.commuteDaysPerTank < 3.0);
  assert.ok(scoredZ900.summaryReason.includes('17L 油箱'), `Unexpected summary: ${scoredZ900.summaryReason}`);
  assert.ok(!scoredZ900.summaryReason.includes('14L'));
}

// 6. 全權重歸零時退回平權，不應整頁掉成 0 分
{
  const zeroWeightProfile = {
    ...DATA.DEFAULT_USER_PROFILE,
    weights: { commute: 0, valueBudget: 0, powerThrill: 0, sound: 0, reliability: 0, economy: 0 }
  };
  const scored = CALC.scoreBike(DATA.DEFAULT_BIKES[0], DATA.DEFAULT_LOAN_CONFIG, zeroWeightProfile);
  assert.ok(scored.totalScore > 50 && scored.totalScore <= 100, `Expected equal-weight score, got ${scored.totalScore}`);
}

// 7. JSON 匯入正規化防護（殘缺車款、缺 weights、與無效檔案拒絕）
{
  const defaults = {
    userProfile: DATA.DEFAULT_USER_PROFILE,
    loanConfig: DATA.DEFAULT_LOAN_CONFIG,
    scenarios: DATA.DEFAULT_SCENARIOS
  };

  // 只給 brand + model 的殘缺車款與缺 weights 的 userProfile，仍應安全補齊且可評分
  const partial = CALC.normalizeImportPayload(
    {
      bikes: [{ brand: 'Honda', model: 'CB650R' }],
      userProfile: { purpose: '假日跑山' },
      scenarios: [{ name: '殘缺情境' }, { bad: true }]
    },
    defaults
  );
  assert.equal(partial.bikes.length, 1);
  assert.equal(partial.bikes[0].priceRange.status, 'pending');
  assert.equal(partial.userProfile.weights.commute, DATA.DEFAULT_USER_PROFILE.weights.commute);
  assert.equal(partial.scenarios.length, 1);
  const scoredImported = CALC.scoreBike(partial.bikes[0], partial.loanConfig, partial.userProfile);
  assert.ok(scoredImported.totalScore > 0);

  // 重複 ID 撞尾碼時（車款與情境）皆不可無窮迴圈，且必須產出全不重複的 ID
  const duped = CALC.normalizeImportPayload(
    {
      bikes: [
        { id: 'mt09', brand: 'Yamaha', model: 'A' },
        { id: 'mt09-3', brand: 'Yamaha', model: 'B' },
        { id: 'mt09', brand: 'Yamaha', model: 'C' },
        { id: 'mt09-2', brand: 'Yamaha', model: 'D' },
        { id: 'mt09', brand: 'Yamaha', model: 'E' }
      ],
      scenarios: [
        { id: 'scn-a', name: '情境一' },
        { id: 'scn-a-2', name: '情境二' },
        { id: 'scn-a', name: '情境三' }
      ]
    },
    defaults
  );
  assert.equal(new Set(duped.bikes.map((b) => b.id)).size, 5);
  assert.equal(new Set(duped.scenarios.map((s) => s.id)).size, 3);

  // 空或格式錯的匯入必須拋出錯誤
  assert.throws(() => CALC.normalizeImportPayload({ bikes: [] }, defaults));
  assert.throws(() => CALC.normalizeImportPayload({ bikes: [{ foo: 'bar' }] }, defaults));
}

// 8. 預設 5 款車（含實體參考圖）、圖片網址過濾與單檔打包同步驗證
{
  assert.equal(DATA.DEFAULT_BIKES.length, 5);
  for (const bike of DATA.DEFAULT_BIKES) {
    assert.equal(bike.priceRange.status, 'market_est');
    assert.ok(bike.imageUrl && bike.imageUrl.startsWith('./assets/bikes/'), `Missing local photo for ${bike.id}`);
    const assetPath = path.join(__dirname, bike.imageUrl.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(assetPath), `Missing image asset on disk: ${assetPath}`);
    const scored = CALC.scoreBike(bike, DATA.DEFAULT_LOAN_CONFIG, DATA.DEFAULT_USER_PROFILE);
    assert.ok(scored.totalScore >= 0 && scored.totalScore <= 100);
  }

  // 圖片網址消毒：允許 ./assets/bikes/*、https/http、安全點陣 data:image/*；擋掉 XSS 與路徑穿越
  assert.equal(CALC.sanitizeImageUrl('./assets/bikes/mt09-gen4.jpg'), './assets/bikes/mt09-gen4.jpg');
  assert.equal(CALC.sanitizeImageUrl('https://example.com/bike.jpg'), 'https://example.com/bike.jpg');
  assert.equal(CALC.sanitizeImageUrl('data:image/jpeg;base64,/9j/4AAQ'), 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(CALC.sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(CALC.sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(CALC.sanitizeImageUrl('./assets/bikes/../../secret.jpg'), '');

  // 舊版 localStorage（無 imageUrl 欄位）自動補回預設車圖；使用者主動清空 ("") 則維持空白
  const migrated = CALC.normalizeImportPayload(
    {
      bikes: [
        { id: 'mt09-gen4', brand: 'Yamaha', model: 'MT-09 四代' },
        { id: 'kawasaki-z900', brand: 'Kawasaki', model: 'Z900', imageUrl: '' }
      ]
    },
    {
      bikes: DATA.DEFAULT_BIKES,
      userProfile: DATA.DEFAULT_USER_PROFILE,
      loanConfig: DATA.DEFAULT_LOAN_CONFIG,
      scenarios: DATA.DEFAULT_SCENARIOS
    }
  );
  assert.equal(migrated.bikes[0].imageUrl, './assets/bikes/mt09-gen4.jpg');
  assert.equal(migrated.bikes[1].imageUrl, '');

  const readUtf8 = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
  const inlinedDataJs = readUtf8('data.js').replace(
    /'(\.\/assets\/bikes\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)))'/g,
    (_, _relPath, fileName) => {
      const imgPath = path.join(__dirname, 'assets', 'bikes', fileName);
      assert.ok(fs.existsSync(imgPath), `Missing bike asset: ${imgPath}`);
      const ext = path.extname(fileName).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const b64 = fs.readFileSync(imgPath).toString('base64');
      return `'data:${mime};base64,${b64}'`;
    }
  );
  const expectedStandalone = readUtf8('index.html')
    .replace(/<link rel="stylesheet" href="styles\.css(?:\?[^"]*)?">/, () => `<style>\n${readUtf8('styles.css')}\n</style>`)
    .replace(
      /  <script defer src="data\.js(?:\?[^"]*)?"><\/script>\r?\n  <script defer src="calc\.js(?:\?[^"]*)?"><\/script>\r?\n  <script defer src="app\.js(?:\?[^"]*)?"><\/script>/,
      () => `  <script>\n${`${inlinedDataJs}\n\n${readUtf8('calc.js')}\n\n${readUtf8('app.js')}`.replace(/<\/script>/g, '<\\/script>')}\n  </script>`
    );
  const actualStandalone = readUtf8('moto-picker-standalone.html');
  assert.equal(
    actualStandalone.replace(/\r\n/g, '\n'),
    expectedStandalone.replace(/\r\n/g, '\n'),
    'moto-picker-standalone.html 與原始檔不同步，請先執行 build-standalone.ps1'
  );
}

  // 9. FB 實車追蹤資料正規化、XSS 連結過濾與 URL 去重合併
  {
    const clean = CALC.normalizeListingsPayload({
      listings: [
        {
          id: 'fb-1',
          brand: 'Yamaha',
          model: 'MT-09 三代',
          year: 2022,
          mileageKm: 18500,
          price: 275000,
          location: '新北市',
          url: 'https://www.facebook.com/marketplace/item/123456',
          highlights: '公司車無倒摔'
        },
        {
          id: 'fb-bad-url',
          brand: 'Kawasaki',
          model: 'Z900',
          price: 210000,
          url: 'javascript:alert(1)'
        }
      ]
    });
    assert.equal(clean.length, 2);
    assert.equal(clean[0].url, 'https://www.facebook.com/marketplace/item/123456');
    assert.equal(clean[1].url, ''); // 惡意 javascript: 協議必須被濾除

    // 同 URL 合併應覆蓋價格而不產生重複項，且支援 price: null、status: 'unknown' 與 mileageText/listedAt/lastSeenAt
    const unpriced = CALC.normalizeListing({
      id: 'fb-unpriced',
      brand: 'Yamaha',
      model: 'MT-09 二代',
      price: null,
      mileageKm: null,
      mileageText: '28,xxx km',
      listedAt: '2026-10-15',
      lastSeenAt: '2026-12-30',
      status: 'unknown'
    });
    assert.equal(unpriced.price, null);
    assert.equal(unpriced.status, 'unknown');
    assert.equal(unpriced.mileageText, '28,xxx km');
    assert.equal(unpriced.listedAt, '2026-10-15');
    assert.equal(unpriced.lastSeenAt, '2026-12-30');

    const merged = CALC.mergeListings(clean, [
      {
        id: 'fb-1-new',
        brand: 'Yamaha',
        model: 'MT-09 三代',
        price: 265000,
        url: 'https://www.facebook.com/marketplace/item/123456'
      }
    ]);
    assert.equal(merged.length, 2);
    assert.equal(merged.find((x) => x.url.includes('123456')).price, 265000);

    // 確認 repo 內的 listings.json 可正常解析與正規化
    const liveListingsDoc = JSON.parse(fs.readFileSync(path.join(__dirname, 'listings.json'), 'utf8'));
    const liveListings = CALC.normalizeListingsPayload(liveListingsDoc);
    assert.ok(Array.isArray(liveListings));
  }

console.log('ALL TESTS PASSED: 貸款試算、邊界條件、油箱文字、零權重、JSON 匯入防護、FB 實車正規化與單檔打包同步全數通過！');
