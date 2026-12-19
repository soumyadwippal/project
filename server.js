import 'dotenv/config';
import express from 'express'; import cors from 'cors'; import mongoose from 'mongoose';
import jwt from 'jsonwebtoken'; import crypto from 'crypto'; import axios from 'axios';
import nodemailer from 'nodemailer'; import cron from 'node-cron'; import rateLimit from 'express-rate-limit';
import { User, Otp, Expense, Price } from './models.js'; import { scrapePrices } from './scraper.js';
const app = express(); app.use(cors({ origin: process.env.CLIENT_URL || true }), express.json());
const hash = s => crypto.createHash('sha256').update(s + process.env.JWT_SECRET).digest('hex');
const isEmail = t => /^\S+@\S+\.\S+$/.test(t);
const norm = t => isEmail(t) ? t.toLowerCase() : t.replace(/[^\d+]/g, '');
async function sendOtp(target, code) {
  if (isEmail(target) && process.env.SMTP_HOST) {
    const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: 587, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    return t.sendMail({ from: process.env.SMTP_USER, to: target, subject: 'Your Farmer Value code', text: `Your code is ${code}. It expires in 5 minutes.` });
  }
  if (!isEmail(target) && process.env.TWILIO_SID) {
    const tw = (await import('twilio')).default(process.env.TWILIO_SID, process.env.TWILIO_TOKEN);
    return tw.messages.create({ to: target, from: process.env.TWILIO_FROM, body: `Farmer Value code: ${code}` });
  }
  console.log(`[DEV OTP] ${target}: ${code}`);
}
const auth = (req, res, next) => { try { req.uid = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET).uid; next(); } catch { res.status(401).json({ error: 'Please log in again' }); } };
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 8 });

app.post('/api/auth/request-otp', limiter, async (req, res) => {
  const target = norm(req.body.target || ''); if (!target || (!isEmail(target) && target.length < 10)) return res.status(400).json({ error: 'Enter a valid email or phone with country code' });
  const code = String(crypto.randomInt(100000, 999999));
  await Otp.findOneAndUpdate({ target }, { hash: hash(code), attempts: 0, expiresAt: new Date(Date.now() + 5 * 60000) }, { upsert: true });
  await sendOtp(target, code); res.json({ ok: true });
});
app.post('/api/auth/verify', limiter, async (req, res) => {
  const target = norm(req.body.target || ''), o = await Otp.findOne({ target });
  if (!o || o.attempts >= 5) return res.status(400).json({ error: 'Code expired. Request a new one.' });
  if (o.hash !== hash(String(req.body.otp))) { o.attempts++; await o.save(); return res.status(400).json({ error: 'Wrong code' }); }
  await o.deleteOne();
  const key = isEmail(target) ? { email: target } : { phone: target };
  const user = await User.findOneAndUpdate(key, { $setOnInsert: { name: req.body.name || 'Farmer' } }, { upsert: true, new: true });
  res.json({ token: jwt.sign({ uid: user._id }, process.env.JWT_SECRET, { expiresIn: '30d' }), user });
});
app.get('/api/me', auth, async (req, res) => res.json(await User.findById(req.uid)));
app.put('/api/me', auth, async (req, res) => { const { name, lat, lon } = req.body; res.json(await User.findByIdAndUpdate(req.uid, { name, lat, lon }, { new: true })); });

app.get('/api/weather', auth, async (req, res) => {
  const u = await User.findById(req.uid);
  const { data } = await axios.get('https://api.open-meteo.com/v1/forecast', { params: { latitude: u.lat, longitude: u.lon, current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code', daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max', timezone: 'Asia/Kolkata', forecast_days: 5 } });
  res.json(data);
});

app.get('/api/expenses', auth, async (req, res) => res.json(await Expense.find({ user: req.uid }).sort({ date: -1 })));
app.post('/api/expenses', auth, async (req, res) => res.json(await Expense.create({ ...req.body, user: req.uid })));
app.delete('/api/expenses/:id', auth, async (req, res) => { await Expense.deleteOne({ _id: req.params.id, user: req.uid }); res.json({ ok: true }); });
app.get('/api/expenses/summary', auth, async (req, res) => {
  const m = { user: new mongoose.Types.ObjectId(req.uid) };
  const g = f => Expense.aggregate([{ $match: m }, { $group: { _id: '$' + f, total: { $sum: '$amount' } } }, { $sort: { total: -1 } }]);
  const [all, byCategory, byCrop] = await Promise.all([Expense.aggregate([{ $match: m }, { $group: { _id: null, total: { $sum: '$amount' } } }]), g('category'), g('crop')]);
  res.json({ total: all[0]?.total || 0, byCategory, byCrop });
});

app.get('/api/prices/today', async (_, res) => { const last = await Price.findOne().sort({ date: -1 }); res.json(last ? await Price.find({ date: last.date }).sort({ name: 1 }) : []); });
app.get('/api/prices/history', async (req, res) => res.json(await Price.find({ name: req.query.name }).sort({ date: 1 }).limit(90)));
app.post('/api/prices/refresh', async (_, res) => { try { res.json({ saved: await scrapePrices() }); } catch (e) { res.status(502).json({ error: 'Could not read market site: ' + e.message }); } });

app.post('/api/sellprice', auth, async (req, res) => {
  const { crop, quantityKg, marginPct = 20 } = req.body;
  const agg = await Expense.aggregate([{ $match: { user: new mongoose.Types.ObjectId(req.uid), crop } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const cost = agg[0]?.total || 0, perKg = quantityKg > 0 ? cost / quantityKg : 0, suggested = perKg * (1 + marginPct / 100);
  const last = await Price.findOne({ name: new RegExp(crop, 'i') }).sort({ date: -1 });
  const market = last ? { wholesale: last.wholesale, retail: last.retail, date: last.date } : null;
  res.json({ totalCost: cost, costPerKg: perKg, suggestedPerKg: suggested, market, verdict: !market ? 'No market price found' : suggested <= market.wholesale ? 'Profitable at wholesale' : suggested <= market.retail ? 'Sell retail to hit your margin' : 'Margin is above market price. Cut costs or accept less margin.' });
});

cron.schedule('0 9 * * *', () => scrapePrices().catch(console.error), { timezone: 'Asia/Kolkata' });
mongoose.connect(process.env.MONGO_URI).then(() => app.listen(process.env.PORT || 5000, () => console.log('API ready')));
