/**
 * 合併繆繆（Muse）或本機整理的 FB Marketplace 實車 JSON 至 listings.json
 * 用法：node sync-listings.mjs <new-listings.json>
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CALC = require('./calc.js');

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('用法：node sync-listings.mjs <要合併的實車 JSON 路徑>');
  process.exit(1);
}

const targetPath = path.join(__dirname, 'listings.json');
const currentDoc = fs.existsSync(targetPath)
  ? JSON.parse(fs.readFileSync(targetPath, 'utf8'))
  : { schemaVersion: 1, listings: [] };

const incomingRaw = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'));
const incomingList = CALC.normalizeListingsPayload(incomingRaw);
const merged = CALC.mergeListings(currentDoc.listings || [], incomingList);

const now = new Date();
const tzOffset = '+08:00';
const pad = (n) => String(n).padStart(2, '0');
const updatedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${tzOffset}`;

const nextDoc = {
  schemaVersion: 1,
  updatedAt,
  updatedBy: incomingRaw.updatedBy || 'Muse / Antigravity 協作同步',
  sourceNote:
    currentDoc.sourceNote ||
    '由繆繆（Muse）於 Facebook Marketplace 追蹤整理；刊登價格、里程與車況皆為賣家刊登參考，購車前請務必實車查核與查詢 VIN 原廠召回紀錄。',
  listings: merged
};

fs.writeFileSync(targetPath, JSON.stringify(nextDoc, null, 2) + '\n', 'utf8');
console.log(`已同步 ${incomingList.length} 筆輸入，合併去重後共 ${merged.length} 筆實車寫入 listings.json`);
