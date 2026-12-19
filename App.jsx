import { useState, useEffect } from 'react';
const api = async (path, opts = {}) => {
  const r = await fetch((import.meta.env.VITE_API_URL || '') + '/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.token || '') }, body: opts.body && JSON.stringify(opts.body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Request failed'); return d;
};
const inr = n => '₹' + (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function Login({ onDone }) {
  const [target, setTarget] = useState(''), [name, setName] = useState(''), [otp, setOtp] = useState(''), [sent, setSent] = useState(false), [err, setErr] = useState('');
  const go = f => async () => { setErr(''); try { await f(); } catch (e) { setErr(e.message); } };
  return <main><h1>Farmer Value</h1><p>Log in with your email or phone. We send a 6-digit code.</p>
    {!sent ? <><input placeholder="Email or phone (+91...)" value={target} onChange={e => setTarget(e.target.value)} />
      <button className="btn" onClick={go(async () => { await api('/auth/request-otp', { method: 'POST', body: { target } }); setSent(true); })}>Send code</button></>
      : <><input placeholder="Your name (first time)" value={name} onChange={e => setName(e.target.value)} />
        <input placeholder="6-digit code" inputMode="numeric" value={otp} onChange={e => setOtp(e.target.value)} />
        <button className="btn" onClick={go(async () => { const d = await api('/auth/verify', { method: 'POST', body: { target, otp, name } }); localStorage.token = d.token; onDone(); })}>Verify and log in</button></>}
    {err && <p className="err" role="alert">{err}</p>}</main>;
}

function Weather() {
  const [w, setW] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/weather').then(setW).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="err">{err}</p>; if (!w) return <p>Loading weather...</p>;
  const c = w.current, d = w.daily;
  return <><p className="big">{c.temperature_2m}°C</p><p>Humidity {c.relative_humidity_2m}% · Wind {c.wind_speed_10m} km/h · Rain now {c.precipitation} mm</p>
    <table><thead><tr><th>Day</th><th>Low/High</th><th>Rain</th><th>Chance</th></tr></thead><tbody>{d.time.map((t, i) => <tr key={t}><td>{t}</td><td>{d.temperature_2m_min[i]}° / {d.temperature_2m_max[i]}°</td><td>{d.precipitation_sum[i]} mm</td><td>{d.precipitation_probability_max[i]}%</td></tr>)}</tbody></table></>;
}

function Expenses() {
  const blank = { date: new Date().toISOString().slice(0, 10), category: 'Seeds', crop: '', amount: '', usedFor: '', note: '' };
  const [f, setF] = useState(blank), [list, setList] = useState([]), [sum, setSum] = useState({ total: 0, byCrop: [] });
  const load = async () => { setList(await api('/expenses')); setSum(await api('/expenses/summary')); };
  useEffect(() => { load(); }, []);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return <><h2>Total spent: {inr(sum.total)}</h2>
    <div><input type="date" value={f.date} onChange={set('date')} />
      <select value={f.category} onChange={set('category')}>{['Seeds', 'Fertilizer', 'Pesticide', 'Labour', 'Water', 'Transport', 'Equipment', 'Other'].map(c => <option key={c}>{c}</option>)}</select>
      <input placeholder="Crop" value={f.crop} onChange={set('crop')} /><input placeholder="Amount ₹" type="number" value={f.amount} onChange={set('amount')} />
      <input placeholder="Where it was used" value={f.usedFor} onChange={set('usedFor')} /><input placeholder="Note" value={f.note} onChange={set('note')} />
      <button className="btn" onClick={async () => { if (!f.amount) return; await api('/expenses', { method: 'POST', body: { ...f, amount: +f.amount } }); setF(blank); load(); }}>Save expense</button></div>
    <table><thead><tr><th>Date</th><th>Category</th><th>Crop</th><th>Used for</th><th>Amount</th><th></th></tr></thead><tbody>
      {list.map(x => <tr key={x._id}><td>{x.date?.slice(0, 10)}</td><td>{x.category}</td><td>{x.crop}</td><td>{x.usedFor}</td><td>{inr(x.amount)}</td><td><button onClick={async () => { await api('/expenses/' + x._id, { method: 'DELETE' }); load(); }}>Delete</button></td></tr>)}</tbody></table></>;
}

function Spark({ pts }) {
  if (pts.length < 2) return <p>Not enough history yet. Prices are saved each day.</p>;
  const v = pts.map(p => p.retail), lo = Math.min(...v), hi = Math.max(...v), W = 600, H = 120;
  const d = v.map((y, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1)) * W},${H - ((y - lo) / (hi - lo || 1)) * H}`).join('');
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Retail price history"><path d={d} fill="none" stroke="#2F6B3B" strokeWidth="2" /></svg>;
}

function Prices() {
  const [rows, setRows] = useState([]), [sel, setSel] = useState(''), [hist, setHist] = useState([]), [msg, setMsg] = useState('');
  const load = () => api('/prices/today').then(setRows);
  useEffect(() => { load(); }, []);
  useEffect(() => { if (sel) api('/prices/history?name=' + encodeURIComponent(sel)).then(setHist); }, [sel]);
  return <><button className="btn" onClick={async () => { try { const r = await api('/prices/refresh', { method: 'POST' }); setMsg(r.saved + ' prices updated'); load(); } catch (e) { setMsg(e.message); } }}>Refresh Kolkata prices</button> {msg}
    {sel && <><h2>{sel} history</h2><Spark pts={hist} /></>}
    <table><thead><tr><th>Vegetable</th><th>Wholesale/kg</th><th>Retail/kg</th></tr></thead><tbody>{rows.map(r => <tr key={r._id} onClick={() => setSel(r.name)} style={{ cursor: 'pointer' }}><td>{r.name}</td><td>{inr(r.wholesale)}</td><td>{inr(r.retail)}</td></tr>)}</tbody></table>
    {!rows.length && <p>No prices yet. Press refresh.</p>}</>;
}

function Sell() {
  const [f, setF] = useState({ crop: '', quantityKg: '', marginPct: 20 }), [r, setR] = useState(null), [err, setErr] = useState('');
  return <><p>Uses your saved expenses for the crop name you enter.</p>
    <input placeholder="Crop (same name as expenses)" value={f.crop} onChange={e => setF({ ...f, crop: e.target.value })} />
    <input type="number" placeholder="Harvest kg" value={f.quantityKg} onChange={e => setF({ ...f, quantityKg: e.target.value })} />
    <input type="number" placeholder="Margin %" value={f.marginPct} onChange={e => setF({ ...f, marginPct: e.target.value })} />
    <button className="btn" onClick={async () => { setErr(''); try { setR(await api('/sellprice', { method: 'POST', body: { ...f, quantityKg: +f.quantityKg, marginPct: +f.marginPct } })); } catch (e) { setErr(e.message); } }}>Calculate</button>
    {err && <p className="err">{err}</p>}
    {r && <div className="row"><div><p>Your cost per kg</p><p className="big">{inr(r.costPerKg)}</p></div><div><p>Suggested sell price</p><p className="big">{inr(r.suggestedPerKg)}</p></div>
      <div><p>Market today</p><p>{r.market ? `Wholesale ${inr(r.market.wholesale)} · Retail ${inr(r.market.retail)}` : 'No data'}</p><p><b>{r.verdict}</b></p></div></div>}</>;
}

export default function App() {
  const [user, setUser] = useState(null), [ready, setReady] = useState(false), [tab, setTab] = useState('Weather');
  const check = () => api('/me').then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
  useEffect(() => { check(); }, []);
  if (!ready) return null; if (!user) return <Login onDone={check} />;
  const T = { Weather, Expenses, 'Market prices': Prices, 'Sell price': Sell }, C = T[tab];
  return <main><h1>Namaste, {user.name}</h1>
    <nav>{Object.keys(T).map(t => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
      <button onClick={() => { localStorage.removeItem('token'); setUser(null); }}>Log out</button></nav><C /></main>;
}
