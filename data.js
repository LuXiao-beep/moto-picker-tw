/**
 * 台灣紅牌街車選購與貸款比較資料庫 (data.js)
 * ------------------------------------------------------------
 * 資料設計原則：
 * 1. 所有欄位結構扁平、語意清楚，方便日後手動編輯或透過網頁匯出／匯入 JSON。
 * 2. 明確區分「資料確認狀態 (verification)」：
 *    - "official"        : 官方公開規格（排氣量、缸數、座高、油箱等）
 *    - "recall_verified" : 已查證之公開召回／原廠公告資訊（購買二手仍須核對車身號碼）
 *    - "market_est"      : 市場參考區間／車主實測估計（受年份、里程、改裝與車況影響，非保證價）
 *    - "pending"         : 待實車確認／尚未核實，請依實際看車結果更新
 */
(function (root) {
  'use strict';

  const SCHEMA_VERSION = 1;

  const VERIFICATION_META = {
    official: {
      shortLabel: '已確認規格',
      tone: 'verified',
      description: '依據原廠或台灣總代理公開規格表整理（各年式細微差異仍建議核對行照／規格書）。'
    },
    recall_verified: {
      shortLabel: '查證公告',
      tone: 'info',
      description: '依據原廠／台灣交通部車安網公開召回資訊整理，實車是否已完成回廠仍需以 VIN 查詢。'
    },
    market_est: {
      shortLabel: '市場估計',
      tone: 'estimate',
      description: '依台灣中古車源與車友實測整理的參考範圍，非確定行情或保固數據，請依實車議價更新。'
    },
    pending: {
      shortLabel: '待確認',
      tone: 'pending',
      description: '尚未驗證或個人自訂暫填資料，看車或詢價後請直接點選編輯更新。'
    }
  };

  /**
   * 老大的預設個人騎乘條件與偏好（可於介面調整並儲存）
   */
  const DEFAULT_USER_PROFILE = {
    purpose: '通勤／上學／上班（偶爾熱血）',
    oneWayKmMin: 25,
    oneWayKmMax: 50,
    commuteDaysPerMonth: 22,
    fuelPricePerLiter: 31.5, // 95/98 無鉛參考油價，使用者可調整
    preferredBodyStyle: '街車',
    preferredCylinders: [3, 4],
    preferUsed: true,
    weights: {
      commute: 24,      // 日常通勤適合度（單趟 25–50km）
      valueBudget: 24,  // CP 值與每月 3,000–5,000 負擔達成度
      powerThrill: 18,  // 動力強悍與偶爾熱血爽度
      sound: 12,        // 三缸／四缸聲浪魅力
      reliability: 14,  // 妥善率、高里程與召回/ECU風險控管
      economy: 8        // 油耗與維修保養成本
    }
  };

  /**
   * 預設貸款試算參數
   */
  const DEFAULT_LOAN_CONFIG = {
    priceMode: 'mid',         // 'low' | 'mid' | 'high' | 'custom'
    customPrice: 240000,
    downPayment: 80000,
    annualRate: 6.0,          // % 年利率（台灣二手重機分期／信貸常見落在約 3%~12%，視方案而異）
    termMonths: 48,           // 期數（月）
    targetMonthlyMin: 3000,
    targetMonthlyMax: 5000
  };

  /**
   * 內建預算情境範本（使用者可新增、覆蓋、刪除、匯出）
   */
  const DEFAULT_SCENARIOS = [
    {
      id: 'scn-balanced-48',
      name: '均衡主力（頭期 8 萬 / 48 期）',
      note: '鎖定 20–28 萬二手紅牌，多數熱門車款可貼近或落在 3,000–5,000 元／月。',
      createdAt: '2026-12-30',
      config: {
        priceMode: 'mid',
        customPrice: 240000,
        downPayment: 80000,
        annualRate: 6.0,
        termMonths: 48,
        targetMonthlyMin: 3000,
        targetMonthlyMax: 5000
      }
    },
    {
      id: 'scn-conservative-60',
      name: '保守月付 3,500（頭期 6 萬 / 60 期）',
      note: '降低頭期門檻、拉長至 60 期，保留更多現金給護具、輪胎、過戶與首波大保養。',
      createdAt: '2026-12-30',
      config: {
        priceMode: 'low',
        customPrice: 200000,
        downPayment: 60000,
        annualRate: 6.5,
        termMonths: 60,
        targetMonthlyMin: 3000,
        targetMonthlyMax: 4200
      }
    },
    {
      id: 'scn-stretch-gen4',
      name: '高頭期拚新世代（頭期 16 萬 / 60 期）',
      note: '評估直上 MT-09 三代頂規或四代新古車時，需要多少頭期才能守住月付 5,000 上限。',
      createdAt: '2026-12-30',
      config: {
        priceMode: 'mid',
        customPrice: 360000,
        downPayment: 160000,
        annualRate: 5.5,
        termMonths: 60,
        targetMonthlyMin: 3000,
        targetMonthlyMax: 5000
      }
    }
  ];

  /**
   * 首批預設車款資料
   * 注意：所有二手行情、實際油耗與維修費用皆標註為 market_est（市場參考估計），
   * 並附上明確來源備註與最後更新日期，避免把浮動市場資訊誤當成確定事實。
   */
  const DEFAULT_BIKES = [
    {
      id: 'mt09-gen4',
      brand: 'Yamaha',
      model: 'MT-09 四代 (Gen 4)',
      generation: '2024–現今',
      imageUrl: './assets/bikes/mt09-gen4.jpg',
      bodyStyle: '街車',
      condition: 'used', // 優先以新古／二手視角評估，可切換為 new
      displacementCc: 890,
      cylinders: 3,
      cylinderLabel: '並列三缸 (CP3)',
      horsepowerText: '約 119 ps / 10,000 rpm（依各市場法規略有差異）',
      torqueText: '約 9.5 kg-m / 7,000 rpm',
      wetWeightKg: 193,
      seatHeightMm: 825,
      tankLiters: 14,
      priceRange: {
        low: 340000,
        mid: 380000,
        high: 430000,
        status: 'market_est',
        note: '台灣 2024+ 新古／二手車源尚少，價格受標準版／Y-AMT／SP 與改裝件影響大，請依實際車行報價更新。'
      },
      specsStatus: 'official',
      fuelEconomy: {
        minKmL: 16.5,
        avgKmL: 19.0,
        maxKmL: 20.4,
        status: 'market_est',
        note: '官方測試參考約 20.4 km/L（Y-AMT 約 17.5 km/L）；實際通勤依塞車與右手開度浮動。'
      },
      scores: {
        commute: 8.4,      // 1–10：騎姿更貼近運動前傾微調、有定速與新世代電控、14L油箱略小
        power: 9.5,        // CP3 低中轉扭力爆發強悍
        sound: 9.2,        // 三缸進氣聲浪與四代油箱聲學導孔加成
        maintenance: 7.2,  // 分數越高代表維修保養越親民（10=極省，1=昂貴）
        valueCp: 6.8       // 新古車價高，對 3,000–5,000 月付目標較吃力
      },
      risks: {
        highMileageLevel: 'low', // low | medium | high
        highMileageNote: '年份最新、市場車源里程普遍偏低，引擎本體承襲成熟 CP3 架構；但長期高里程表現仍待時間驗證。',
        highMileageStatus: 'market_est',
        recallEcuLevel: 'medium',
        recallEcuNote: '2025 年前後 Yamaha 針對 MT-09 (MTN890) 發布 TPS 節流閥位置感知器與 ECU 軟體更新召回（避免怠速不穩／異常熄火）。購買二手務必上台灣山葉官網以車身號碼 (VIN) 查核是否已回廠處理，且若前車主曾外刷 ECU 需確認回廠順序。',
        recallEcuStatus: 'recall_verified'
      },
      maintenanceNote: '日系公司車料件供應穩定，但四代電控、5 吋 TFT、Brembo 直推總泵等專屬件單價高於二代；3 缸火星塞與機油保養屬中量級紅牌常態。',
      maintenanceStatus: 'market_est',
      commuteNote: '六軸 IMU、定速巡航、進退快排與輕量化車重對單趟 25–50 km 快速道路通勤很加分；缺點是 14L 油箱續航偏短（約每 2–3 天加油）且騎姿較三代略微戰鬥。',
      soundNote: '三缸獨特低沉嘶吼＋四代油箱上方聲學格柵放大進氣聲浪，中轉域辨識度極高。',
      pros: [
        '最新電控最完整（六軸 IMU、定速巡航、三代進退快排、5 吋 TFT 支援導航）',
        '升級 Brembo 直推總泵與更細緻騎乘三角，操控與制動回饋出色',
        'CP3 890cc 扭力飽滿，快速道路超車與偶爾跑山爽度滿分'
      ],
      cons: [
        '二手／新古車價偏高，若要守住月付 3,000–5,000 元需要準備較高頭期款',
        '14L 油箱搭配單趟 25–50 km 通勤，加油頻率明顯高於 Z900／GSX-S750',
        '需核對 TPS／ECU 召回紀錄，若為水貨車後續召回處理成本較高'
      ],
      updatedAt: '2026-12-30',
      sourceNote: '規格參考台灣山葉與公開媒體資料；召回參考 2025 Yamaha TPS/ECU 召回公告；二手價為市場估算，待實車核對。'
    },
    {
      id: 'mt09-gen3',
      brand: 'Yamaha',
      model: 'MT-09 三代 (Gen 3)',
      generation: '2021–2023',
      imageUrl: './assets/bikes/mt09-gen3.jpg',
      bodyStyle: '街車',
      condition: 'used',
      displacementCc: 889,
      cylinders: 3,
      cylinderLabel: '並列三缸 (CP3)',
      horsepowerText: '約 119 ps / 10,000 rpm',
      torqueText: '約 9.5 kg-m / 7,000 rpm',
      wetWeightKg: 189,
      seatHeightMm: 825,
      tankLiters: 14,
      priceRange: {
        low: 250000,
        mid: 285000,
        high: 325000,
        status: 'market_est',
        note: '台灣 2021–2023 年式流通穩定，車況佳、低里程或 SP 版價格常上探 30 萬以上；請依實際車源更新。'
      },
      specsStatus: 'official',
      fuelEconomy: {
        minKmL: 17.0,
        avgKmL: 19.2,
        maxKmL: 20.4,
        status: 'market_est',
        note: '台灣能源局官方測試參考約 20.4 km/L；實車通勤約 17–20 km/L，視路段順暢度而定。'
      },
      scores: {
        commute: 8.6,
        power: 9.4,
        sound: 8.8,
        maintenance: 7.7,
        valueCp: 8.4
      },
      risks: {
        highMileageLevel: 'low',
        highMileageNote: '目前多數車源年份約 3–5 年，高里程風險低至中；選購時仍應檢視鏈條齒盤、前叉油封、節流閥清潔與定期大保養單據。',
        highMileageStatus: 'market_est',
        recallEcuLevel: 'medium',
        recallEcuNote: '三代 (MTN890) 同樣屬於 Yamaha TPS 感知器與 ECU 軟體更新召回影響範圍（早期 2021 亦有軟體調整案例）。看車務必查核 VIN 召回履歷，並確認是否有未復原的外刷 ECU 或改裝排氣管驗車問題。',
        recallEcuStatus: 'recall_verified'
      },
      maintenanceNote: '台灣保有量大、副廠與原廠零件容易取得；保養成本屬日系中量級街車合理範圍，189 kg 輕車重對輪胎與煞車皮消耗相對友善。',
      maintenanceStatus: 'market_est',
      commuteNote: '189 kg 超輕車重加上直立偏輕鬆的街車三角、標配進退快排與六軸 IMU 防護，單趟 25–50 km 兼顧安全與靈活度；唯獨 14L 油箱續航偏短且頭燈外型評價兩極。',
      soundNote: '889cc CP3 三缸排氣與進氣聲浪俐落帶勁，拉轉反應比二代更線性綿密。',
      pros: [
        '世代升級幅度最大：889cc 新引擎、輕量化車架、旋壓輪框與六軸 IMU 電控',
        '189 kg 裝備重在紅牌街車中極為輕盈，市區牽車與通勤零壓力',
        '相較四代省下近 8–10 萬車價，同時享有核心引擎與電控架構，CP 值平衡'
      ],
      cons: [
        '二手價仍偏中高，若低頭期貸款，月付容易跨過 5,000 元門檻',
        '必須核實 TPS／ECU 召回是否完成，且改管車源多須確認原廠管或合格認證',
        '14L 油箱對每天 50–100 km 通勤族而言加油次數較頻繁'
      ],
      updatedAt: '2026-12-30',
      sourceNote: '規格參考原廠公開資料；召回參考 Yamaha TPS/ECU 召回資訊；二手行情與實測油耗為參考區間。'
    },
    {
      id: 'mt09-gen2',
      brand: 'Yamaha',
      model: 'MT-09 二代 (Gen 2)',
      generation: '2017–2020',
      imageUrl: './assets/bikes/mt09-gen2.jpg',
      bodyStyle: '街車',
      condition: 'used',
      displacementCc: 847,
      cylinders: 3,
      cylinderLabel: '並列三缸 (CP3)',
      horsepowerText: '約 115 ps / 10,000 rpm',
      torqueText: '約 8.9 kg-m / 8,500 rpm',
      wetWeightKg: 193,
      seatHeightMm: 820,
      tankLiters: 14,
      priceRange: {
        low: 175000,
        mid: 215000,
        high: 265000,
        status: 'market_est',
        note: '2017–2020 年式價差大，視里程、年份、公司車／水貨與改裝懸吊排氣而定，建議實車檢視耗材再出價。'
      },
      specsStatus: 'official',
      fuelEconomy: {
        minKmL: 15.5,
        avgKmL: 18.0,
        maxKmL: 19.5,
        status: 'market_est',
        note: '官方參考約 18–19 km/L；實車通勤依油門習慣約 15.5–19 km/L。'
      },
      scores: {
        commute: 7.8,
        power: 9.1,
        sound: 8.9,
        maintenance: 7.9,
        valueCp: 9.0
      },
      risks: {
        highMileageLevel: 'medium',
        highMileageNote: '車齡已達 6–9 年，市場上 3–6 萬公里以上車源漸多。CP3 本體耐用度佳，但高里程須特別留意內鏈張力器異音、離合器片、前叉漏油、車台軸承與電系老化，以及原車主是否激烈操駕。',
        highMileageStatus: 'market_est',
        recallEcuLevel: 'low',
        recallEcuNote: '二代為 847cc 世代，非 2025 MTN890 TPS 召回主力批號，但仍應查核各年份個別召回（如早期把手冠座等歷史案件）與前車主是否刷過 ECU／拔除含氧感知器，避免驗車與怠速異常。',
        recallEcuStatus: 'market_est'
      },
      maintenanceNote: '零件流通極廣、外廠技師熟悉度高，維修保養門檻低；但購車時應預留 1.5–3 萬元整備預算（輪胎、大保、油封、煞車油與電瓶）。',
      maintenanceStatus: 'market_est',
      commuteNote: '雙眼 LED 外型經典、820mm 座高與輕車重好上手，滑動離合器＋升檔快排（原配僅升檔）讓通勤輕鬆；但無六軸 IMU、懸吊偏軟且油門反應較衝，雨天長途通勤需靠右手細膩控制。',
      soundNote: '847cc CP3 低轉扭力湧現直接，聲浪原始狂野，非常有「扭力大師」個性。',
      pros: [
        '入手門檻比三代、四代低一截，搭配適度頭期就能輕鬆壓在月付 3,000–5,000 元',
        '847cc 三缸爆發力依然猛烈，雙眼頭燈外型在車圈人氣極高',
        '外廠維修資源最豐富，耗材與改裝品選擇多'
      ],
      cons: [
        '車齡 6–9 年，高里程與耗材翻新成本需列入總購車預算評估',
        '缺乏六軸 IMU 與彎道電控，原廠懸吊支撐性較三／四代弱、熱血操駕常需升級',
        '二手改裝車比例高，須小心不明外刷 ECU、調表或無認證排氣管'
      ],
      updatedAt: '2026-12-30',
      sourceNote: '規格參考公開年式資料；二手行情、高里程與整備成本為市場經驗估計，看車後請更新。'
    },
    {
      id: 'kawasaki-z900',
      brand: 'Kawasaki',
      model: 'Z900 (2020–2024 年式為主)',
      generation: '2017–2024（建議優先看 2020+ 改款）',
      imageUrl: './assets/bikes/kawasaki-z900.jpg',
      bodyStyle: '街車',
      condition: 'used',
      displacementCc: 948,
      cylinders: 4,
      cylinderLabel: '並列四缸',
      horsepowerText: '約 125 ps / 9,500 rpm（依年式／地區微調）',
      torqueText: '約 9.9 kg-m / 7,700 rpm',
      wetWeightKg: 212,
      seatHeightMm: 795,
      tankLiters: 17,
      priceRange: {
        low: 165000,
        mid: 215000,
        high: 265000,
        status: 'market_est',
        note: '2017–2019 早期款常落於 13–17 萬；2020+ 具 TFT 儀表與 KTRC 循跡版本多落在 18–26 萬區間，為市場估算請依實車更新。'
      },
      specsStatus: 'official',
      fuelEconomy: {
        minKmL: 14.0,
        avgKmL: 16.5,
        maxKmL: 19.0,
        status: 'market_est',
        note: '市區擁擠路段約 13–15 km/L，快速道路巡航約 17–19 km/L；準公升排氣量油耗略高於三缸。'
      },
      scores: {
        commute: 8.3,
        power: 9.4,
        sound: 9.3,
        maintenance: 7.8,
        valueCp: 9.2
      },
      risks: {
        highMileageLevel: 'low',
        highMileageNote: 'Kawasaki 948cc 直四引擎成熟度與耐用口碑佳，5–8 萬公里以上案例普遍；高里程主要注意電盤內仁、水箱散熱與前叉油封老化。',
        highMileageStatus: 'market_est',
        recallEcuLevel: 'low',
        recallEcuNote: '台灣曾於 2018 年針對早期 2016–2017 生產批號發布「後懸吊托架鎖點強化」召回，海外 2019 年式亦有 ABS 液壓單體召回紀錄。2020+ 世代重大召回較少，但市場上外刷 ECU 解封印比例高，購車時應確認是否已刷寫、故障燈與驗車排放正常。',
        recallEcuStatus: 'recall_verified'
      },
      maintenanceNote: '四缸火星塞與機油量略高於三缸，但結構單純耐操、日系耗材易取得；若選公司車，總代理保修與召回紀錄較透明。',
      maintenanceStatus: 'market_est',
      commuteNote: '795mm 親民座高＋17L 大油箱對單趟 25–50 km 通勤超友善（續航遠勝 MT-09），中低轉扭力飽滿超車不費力；缺點是 212 kg 牽車略沉，且夏天市區塞車引擎散熱較有感、高轉手把略有麻震。',
      soundNote: '準公升四缸聲浪渾厚綿密，高轉延伸飽滿度極佳，是四缸街車控的經典甜味。',
      pros: [
        '948cc 四缸動力飽滿＋2020+ 改款有 KTRC 循跡與 TFT 儀表，二手 CP 值極高',
        '17L 大油箱＋795mm 低座高，單趟 25–50 km 通勤續航與雙腳著地性都很安心',
        '價格帶容易切進每月 3,000–5,000 元貸款區間，且直四引擎耐操口碑穩定'
      ],
      cons: [
        '212 kg 車重比 MT-09 重約 20 kg，狹窄停車格移車較吃力',
        '948cc 油耗較高，若單趟 50 km 且常塞車，每月油錢會比三缸與 750cc 多出一截',
        '夏天市區停等紅燈引擎熱度較明顯，且原廠未配進退快排（視改裝與最新年式）'
      ],
      updatedAt: '2026-12-30',
      sourceNote: '規格與召回參考公開資料與車安網紀錄；二手價與實際油耗為市場參考區間，非確定成交價。'
    },
    {
      id: 'suzuki-gsxs750',
      brand: 'Suzuki',
      model: 'GSX-S750',
      generation: '2017–2021（已停產）',
      imageUrl: './assets/bikes/suzuki-gsxs750.jpg',
      bodyStyle: '街車',
      condition: 'used',
      displacementCc: 749,
      cylinders: 4,
      cylinderLabel: '並列四缸',
      horsepowerText: '約 114 ps / 10,500 rpm',
      torqueText: '約 8.3 kg-m / 9,000 rpm',
      wetWeightKg: 213,
      seatHeightMm: 820,
      tankLiters: 16,
      priceRange: {
        low: 155000,
        mid: 205000,
        high: 255000,
        status: 'market_est',
        note: '台灣市場開價落差大（高里程／急售可低於 18 萬，低里程美品開價可達 24–27 萬），請以實車議價結果更新。'
      },
      specsStatus: 'official',
      fuelEconomy: {
        minKmL: 15.5,
        avgKmL: 18.0,
        maxKmL: 22.0,
        status: 'market_est',
        note: '市區約 15–16 km/L，快速道路定速順騎不少車主實測可達 20–23 km/L，長途通勤油耗亮眼。'
      },
      scores: {
        commute: 8.2,
        power: 8.5,
        sound: 9.0,
        maintenance: 8.3,
        valueCp: 9.1
      },
      risks: {
        highMileageLevel: 'low',
        highMileageNote: '承襲 GSX-R750 跑車名機血統，機械耐用度在車友間口碑極佳（高里程 5–10 萬公里案例多）。但因已停產且車齡漸增，看車需檢查整流器、汽油泵浦、離合器片與外觀件庫存狀況。',
        highMileageStatus: 'market_est',
        recallEcuLevel: 'low',
        recallEcuNote: '台灣台鈴曾針對 2017–2018 年式發布「汽油泵浦 O 型環密封瑕疵」召回，購買早期年份務必核對是否已回廠處理。電控結構相對單純，ECU 原廠穩定度高，僅須留意前車主是否自行刷寫 Woolich 等外廠程式。',
        recallEcuStatus: 'recall_verified'
      },
      maintenanceNote: '機械架構單純穩定、原廠零件與耗材價格在四缸紅牌中相對親民；唯一小提醒是車款已停產，未來特殊車殼外觀件待料時間可能拉長。',
      maintenanceStatus: 'market_est',
      commuteNote: '具備「低轉輔助 (Low RPM Assist)」起步防熄火＋三段 TCS＋16L 油箱，快速道路長途巡航平順且省油；5,000 轉前溫馴好騎、高轉拉開又有仿賽延伸感，唯獨車重 213 kg 且無滑動離合器／快排。',
      soundNote: '承襲阿魯 750 引擎基因，原廠排氣聲浪就相當渾厚扎實，高轉四缸高亢綿密很迷人。',
      pros: [
        '高耐操四缸名機＋16L 油箱＋快速道路油耗表現亮眼，適合長距離每日通勤',
        '二手入手門檻親民，搭配小額頭期就能穩穩落在月付 3,000–5,000 元甜蜜帶',
        '低轉滑順好操控、高轉有仿賽聲浪延伸性，維護結構單純、電子故障風險低'
      ],
      cons: [
        '低轉扭力爆發感不如 MT-09 與 Z900，需要拉轉才會有強烈推背感',
        '已停產且配備偏傳統（無 TFT 螢幕、無滑動離合器與快排、213 kg 車重偏沉）',
        '2017–2018 年份須確認汽油泵浦 O 型環召回是否已完成'
      ],
      updatedAt: '2026-12-30',
      sourceNote: '規格與召回參考台鈴／公開資料；二手行情、油耗與高里程經驗為市場參考估算。'
    }
  ];

  root.MOTO_DATA = {
    SCHEMA_VERSION,
    VERIFICATION_META,
    DEFAULT_USER_PROFILE,
    DEFAULT_LOAN_CONFIG,
    DEFAULT_SCENARIOS,
    DEFAULT_BIKES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.MOTO_DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);
