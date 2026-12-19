import axios from 'axios';
import * as cheerio from 'cheerio';
import { Price } from './models.js';
const URL_ = 'https://vegetablemarketprice.com/market/kolkata/today';
const num = s => { const m = String(s || '').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? +m[0] : null; };
export async function scrapePrices() {
  const { data } = await axios.get(URL_, { headers: { 'User-Agent': 'FarmerValueBot/1.0' }, timeout: 20000 });
  const $ = cheerio.load(data), date = new Date().toISOString().slice(0, 10), rows = [];
  $('table tr').each((_, tr) => {
    const c = $(tr).find('td').map((_, td) => $(td).text().trim()).get();
    if (c.length < 3) return;
    const name = c[0].replace(/\s+/g, ' ');
    const nums = c.slice(1).map(num).filter(n => n !== null);
    if (name && nums.length >= 1) rows.push({ name, wholesale: nums[0], retail: nums[1] ?? nums[0] });
  });
  for (const r of rows) await Price.updateOne({ date, name: r.name, market: 'kolkata' }, { $set: r }, { upsert: true });
  return rows.length;
}
