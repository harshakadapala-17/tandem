// Tandem server: zero npm dependencies (Node >= 22.13, built-in node:sqlite).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { QUESTIONS, INTENTS, INTENT_COMPAT, CITIES, PLANS, LIMITS } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'tandem.db');
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin-demo-key';
const DEMO_BOTS = process.env.DEMO_BOTS !== '0'; // fictional seeded profiles react (clearly labelled in UI)
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, name TEXT NOT NULL, dob TEXT NOT NULL,
 gender TEXT NOT NULL, interested TEXT NOT NULL, city TEXT NOT NULL, relocate INTEGER DEFAULT 0,
 intent TEXT NOT NULL, role TEXT DEFAULT '', cohort INTEGER, bio TEXT DEFAULT '', photo TEXT,
 age_min INTEGER DEFAULT 21, age_max INTEGER DEFAULT 35, ph_id TEXT, ph_verified INTEGER DEFAULT 0,
 plus_until INTEGER DEFAULT 0, is_demo INTEGER DEFAULT 0, status TEXT DEFAULT 'active',
 consent_at INTEGER, created INTEGER, onboarded INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS answers(user_id INTEGER, q TEXT, a TEXT, why TEXT DEFAULT '', PRIMARY KEY(user_id,q));
CREATE TABLE IF NOT EXISTS intros(id INTEGER PRIMARY KEY, user_id INTEGER, cand_id INTEGER, day TEXT, state TEXT DEFAULT 'new', created INTEGER, UNIQUE(user_id,cand_id));
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, from_id INTEGER, to_id INTEGER, q TEXT, text TEXT, day TEXT, created INTEGER, state TEXT DEFAULT 'pending', UNIQUE(from_id,to_id));
CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY, a_id INTEGER, b_id INTEGER, created INTEGER, expires_at INTEGER, first_msg_at INTEGER, status TEXT DEFAULT 'active', UNIQUE(a_id,b_id));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, match_id INTEGER, sender_id INTEGER, body TEXT, system INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS blocks(by_id INTEGER, target_id INTEGER, PRIMARY KEY(by_id,target_id));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, by_id INTEGER, target_id INTEGER, reason TEXT, created INTEGER, status TEXT DEFAULT 'open');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, user_id INTEGER, plan TEXT, inr INTEGER, provider TEXT, ref TEXT, created INTEGER);
`);

// ---------- helpers ----------
const now = () => Date.now();
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST day
const ageOf = (dob) => { const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); const m = n.getMonth() - d.getMonth(); if (m < 0 || (m === 0 && n.getDate() < d.getDate())) a--; return a; };
const isPlus = (u) => u.plus_until > now();
const send = (res, code, obj, headers = {}) => { const b = JSON.stringify(obj); res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); res.end(b); };
const fail = (res, code, msg) => send(res, code, { error: msg });
const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, stored) => { const [salt, h] = stored.split(':'); const t = crypto.scryptSync(pw, salt, 32).toString('hex'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(t, 'hex')); };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const hits = new Map(); // naive in-memory rate limiter
const limited = (key, max, windowMs) => { const t = now(); const a = (hits.get(key) || []).filter((x) => t - x < windowMs); a.push(t); hits.set(key, a); return a.length > max; };

async function readBody(req, max = 400_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw Object.assign(new Error('Too large'), { code: 413 }); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { throw Object.assign(new Error('Bad JSON'), { code: 400 }); }
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]).map(([k, ...v]) => [k, v.join('=')]));
function authUser(req) {
  const t = cookies(req).sid; if (!t) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token=? AND expires>?').get(t, now()); if (!s) return null;
  const u = db.prepare("SELECT * FROM users WHERE id=? AND status='active'").get(s.user_id); if (u) db.prepare('UPDATE users SET onboarded=onboarded WHERE id=?').run(u.id);
  return u || null;
}
function startSession(req, res, uid, extra = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token, uid, now() + 30 * 864e5);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return { 'set-cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${secure}` };
}
const blocked = (a, b) => !!db.prepare('SELECT 1 FROM blocks WHERE (by_id=? AND target_id=?) OR (by_id=? AND target_id=?)').get(a, b, b, a);

// ---------- matching ----------
const getAnswers = (id) => db.prepare('SELECT q,a,why FROM answers WHERE user_id=?').all(id);
const qLabel = (qid, a) => { const q = QUESTIONS.find((x) => x.id === qid); const o = q?.options.find((x) => x[0] === a); return o ? o[1] : a; };

function eligible(me, c) {
  if (c.id === me.id || c.status !== 'active' || !c.onboarded) return false;
  if (c.email.endsWith('@demo.tandem') && !c.is_demo) return false; // reviewer logins are never shown to other signups
  const mine = me.interested, theirs = c.interested;
  const wants = (u, other) => u.interested === 'everyone' || (u.interested === 'men' && other.gender === 'man') || (u.interested === 'women' && other.gender === 'woman');
  if (!wants(me, c) || !wants(c, me)) return false;
  if (!INTENT_COMPAT[me.intent].includes(c.intent)) return false;
  const ca = ageOf(c.dob), ma = ageOf(me.dob);
  if (ca < me.age_min || ca > me.age_max || ma < c.age_min || ma > c.age_max) return false;
  if (blocked(me.id, c.id)) return false;
  return true;
}
function scorePair(me, c, myA, cA, notedMe) {
  const reasons = []; let s = 0;
  const cm = new Map(cA.map((x) => [x.q, x.a])); let agree = 0;
  for (const x of myA) if (cm.get(x.q) === x.a) { agree++; if (reasons.length < 3) reasons.push(`You both said "${qLabel(x.q, x.a)}" (${QUESTIONS.find((q) => q.id === x.q).text})`); }
  s += (agree / QUESTIONS.length) * 50;
  if (me.city === c.city) { s += 18; reasons.unshift(`Both in ${c.city}`); }
  else if (me.relocate || c.relocate) { s += 8; reasons.push('One of you is open to relocating'); }
  if (me.cohort && c.cohort && Math.abs(me.cohort - c.cohort) <= 1) { s += 8; reasons.push('Same early-career stage (batch of ' + c.cohort + ')'); }
  if (me.intent === c.intent) { s += 10; reasons.push('Same intent'); }
  const gap = Math.abs(ageOf(me.dob) - ageOf(c.dob)); s += gap <= 3 ? 8 : gap <= 6 ? 4 : 0;
  if (notedMe) s += 25;
  return { score: s, reasons: reasons.slice(0, 4) };
}
function publicProfile(me, c, extra = {}) {
  return { id: c.id, name: c.name.split(' ')[0], age: ageOf(c.dob), city: c.city, role: c.role, cohort: c.cohort, intent: c.intent,
    bio: c.bio, verified: !!c.ph_verified, demo: !!c.is_demo, answers: getAnswers(c.id).map((x) => ({ q: x.q, qText: QUESTIONS.find((q) => q.id === x.q)?.text, a: qLabel(x.q, x.a), why: x.why })), ...extra };
}
function generateIntros(me) {
  const lim = isPlus(me) ? LIMITS.plus.intros : LIMITS.free.intros;
  const have = db.prepare('SELECT COUNT(*) n FROM intros WHERE user_id=? AND day=?').get(me.id, today()).n;
  if (have >= lim) return;
  const seen = new Set(db.prepare('SELECT cand_id FROM intros WHERE user_id=?').all(me.id).map((r) => r.cand_id));
  const myA = getAnswers(me.id);
  const noted = new Set(db.prepare("SELECT from_id FROM notes WHERE to_id=? AND state='pending'").all(me.id).map((r) => r.from_id));
  const pool = db.prepare("SELECT * FROM users WHERE status='active' AND onboarded=1 AND id!=?").all(me.id)
    .filter((c) => !seen.has(c.id) && eligible(me, c))
    .map((c) => ({ c, ...scorePair(me, c, myA, getAnswers(c.id), noted.has(c.id)) }))
    .sort((x, y) => y.score - x.score).slice(0, lim - have);
  const ins = db.prepare('INSERT OR IGNORE INTO intros(user_id,cand_id,day,created) VALUES(?,?,?,?)');
  for (const p of pool) ins.run(me.id, p.c.id, today(), now());
}
function createMatch(x, y) {
  const [a, b] = x < y ? [x, y] : [y, x];
  const ex = db.prepare('SELECT * FROM matches WHERE a_id=? AND b_id=?').get(a, b); if (ex) return ex.id;
  const r = db.prepare('INSERT INTO matches(a_id,b_id,created,expires_at) VALUES(?,?,?,?)').run(a, b, now(), now() + LIMITS.matchHours * 3600e3);
  const id = Number(r.lastInsertRowid);
  db.prepare("UPDATE notes SET state='matched' WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)").run(a, b, b, a);
  db.prepare("UPDATE intros SET state='noted' WHERE (user_id=? AND cand_id=?) OR (user_id=? AND cand_id=?)").run(a, b, b, a);
  addMsg(id, 0, `It's a match. You have ${LIMITS.matchHours} hours for someone to say hello, otherwise this closes so nobody is left hanging.`, 1);
  // Demo community: a fictional profile opens the conversation so reviewers can experience chat.
  const other = db.prepare('SELECT * FROM users WHERE id IN (?,?) AND is_demo=1').all(a, b);
  if (DEMO_BOTS && other.length === 1) setTimeout(() => botSay(id, other[0], 'open'), 2500);
  return id;
}
function addMsg(matchId, sender, body, system = 0) { db.prepare('INSERT INTO messages(match_id,sender_id,body,system,created) VALUES(?,?,?,?,?)').run(matchId, sender, body, system, now()); }
const BOT = {
  open: (u, n) => [`Hi! Your note about "${n}" made me smile. How's your week going?`, `Hey! Glad we matched. What does a good Sunday look like for you?`, `Hello! I liked your answers. What are you working on these days?`],
  reply: ['Ha, that is fair. Tell me more?', 'Interesting. I would love to hear how you ended up there.', 'Same here, honestly. Coffee sometime, once we have chatted a bit more?', 'That made my day. What is the best thing that happened to you this week?', 'I like that. Is it something you want to keep doing long term?'],
};
function botSay(matchId, bot, kind) {
  const m = db.prepare('SELECT * FROM matches WHERE id=? AND status=?').get(matchId, 'active'); if (!m) return;
  const cnt = db.prepare('SELECT COUNT(*) n FROM messages WHERE match_id=? AND sender_id=?').get(matchId, bot.id).n;
  const body = kind === 'open' ? BOT.open(bot, 'life')[bot.id % 3] : BOT.reply[(cnt + bot.id) % BOT.reply.length];
  addMsg(matchId, bot.id, body);
  db.prepare('UPDATE matches SET first_msg_at=COALESCE(first_msg_at,?) WHERE id=?').run(now(), matchId);
}
function expireMatches() { db.prepare("UPDATE matches SET status='expired' WHERE status='active' AND first_msg_at IS NULL AND expires_at<?").run(now()); }

// ---------- API ----------
const routes = [];
const R = (method, re, fn, open = false) => routes.push({ method, re: new RegExp('^' + re + '$'), fn, open });

R('GET', '/api/config', (req, res) => send(res, 200, { questions: QUESTIONS, intents: INTENTS, cities: CITIES, plans: PLANS, limits: LIMITS }), true);

R('POST', '/api/signup', async (req, res) => {
  if (limited('su' + req.socket.remoteAddress, 10, 3600e3)) return fail(res, 429, 'Too many attempts. Try later.');
  const b = await readBody(req);
  const email = clean(b.email, 120).toLowerCase(), name = clean(b.name, 60), pw = String(b.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'Enter a valid email.');
  if (name.length < 2) return fail(res, 400, 'Enter your name.');
  if (pw.length < 8) return fail(res, 400, 'Password needs at least 8 characters.');
  if (!b.consent) return fail(res, 400, 'Please accept the Terms and Privacy Notice to continue.');
  const dob = clean(b.dob, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(Date.parse(dob))) return fail(res, 400, 'Enter your date of birth.');
  if (ageOf(dob) < 18) return fail(res, 403, 'Tandem is for adults aged 18 and over.');
  if (!['man', 'woman', 'nonbinary'].includes(b.gender)) return fail(res, 400, 'Choose a gender.');
  if (!['men', 'women', 'everyone'].includes(b.interested)) return fail(res, 400, 'Choose who you want to meet.');
  if (!INTENT_COMPAT[b.intent]) return fail(res, 400, 'Choose what you are looking for.');
  if (!CITIES.includes(b.city)) return fail(res, 400, 'Choose a city.');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 409, 'That email is already registered. Try signing in.');
  const r = db.prepare('INSERT INTO users(email,pw,name,dob,gender,interested,city,intent,relocate,consent_at,created,age_min,age_max) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(email, hashPw(pw), name, dob, b.gender, b.interested, b.city, b.intent, b.relocate ? 1 : 0, now(), now(), Math.max(18, ageOf(dob) - 5), ageOf(dob) + 7);
  send(res, 200, { ok: true }, startSession(req, res, Number(r.lastInsertRowid)));
}, true);

R('POST', '/api/login', async (req, res) => {
  if (limited('li' + req.socket.remoteAddress, 15, 60e3)) return fail(res, 429, 'Too many attempts. Wait a minute.');
  const b = await readBody(req);
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(clean(b.email, 120).toLowerCase());
  if (!u || !checkPw(String(b.password || ''), u.pw)) return fail(res, 401, 'Wrong email or password.');
  if (u.status !== 'active') return fail(res, 403, 'This account is not active.');
  send(res, 200, { ok: true }, startSession(req, res, u.id));
}, true);

R('POST', '/api/logout', (req, res) => { const t = cookies(req).sid; if (t) db.prepare('DELETE FROM sessions WHERE token=?').run(t); send(res, 200, { ok: true }, { 'set-cookie': 'sid=; Path=/; Max-Age=0' }); }, true);

const meView = (u) => ({ id: u.id, email: u.email, name: u.name, dob: u.dob, age: ageOf(u.dob), gender: u.gender, interested: u.interested, city: u.city, relocate: !!u.relocate, intent: u.intent,
  role: u.role, cohort: u.cohort, bio: u.bio, hasPhoto: !!u.photo, ageMin: u.age_min, ageMax: u.age_max, phId: u.ph_id, verified: !!u.ph_verified, plus: isPlus(u), plusUntil: u.plus_until, onboarded: !!u.onboarded, answers: getAnswers(u.id) });
R('GET', '/api/me', (req, res, u) => send(res, 200, meView(u)));

R('PUT', '/api/profile', async (req, res, u) => {
  const b = await readBody(req, 700_000);
  const role = clean(b.role, 80), bio = clean(b.bio, 280);
  const cohort = b.cohort ? Number(b.cohort) : null;
  const ageMin = Math.max(18, Number(b.ageMin) || 21), ageMax = Math.min(70, Number(b.ageMax) || 35);
  let photo = u.photo;
  if (b.photo === null) photo = null;
  else if (typeof b.photo === 'string' && b.photo.startsWith('data:image/jpeg;base64,')) { if (b.photo.length > 300_000) return fail(res, 413, 'Photo too large.'); photo = b.photo; }
  const ans = Array.isArray(b.answers) ? b.answers : [];
  const valid = ans.filter((x) => QUESTIONS.find((q) => q.id === x.q)?.options.some((o) => o[0] === x.a));
  if (b.finish && valid.length < QUESTIONS.length) return fail(res, 400, 'Please answer all six questions. They are the heart of your profile.');
  if (b.finish && bio.length < 10) return fail(res, 400, 'Write a short intro (10+ characters).');
  const intent = INTENT_COMPAT[b.intent] ? b.intent : u.intent;
  db.prepare('UPDATE users SET role=?,bio=?,cohort=?,photo=?,age_min=?,age_max=?,intent=?,relocate=?,city=?,onboarded=CASE WHEN ? THEN 1 ELSE onboarded END WHERE id=?')
    .run(role, bio, cohort, photo, ageMin, ageMax, intent, b.relocate ? 1 : 0, CITIES.includes(b.city) ? b.city : u.city, b.finish ? 1 : 0, u.id);
  const up = db.prepare('INSERT INTO answers(user_id,q,a,why) VALUES(?,?,?,?) ON CONFLICT(user_id,q) DO UPDATE SET a=excluded.a, why=excluded.why');
  for (const x of valid) up.run(u.id, x.q, x.a, clean(x.why, 140));
  send(res, 200, meView(db.prepare('SELECT * FROM users WHERE id=?').get(u.id)));
});

// eLitmus pH verification. INTEGRATION STUB: in production this calls eLitmus's own verification
// endpoint (candidate id + email OTP). Here we only validate the 7-digit format and mark the badge.
R('POST', '/api/verify-ph', async (req, res, u) => {
  const b = await readBody(req); const id = clean(b.phId, 7);
  if (!/^\d{7}$/.test(id)) return fail(res, 400, 'eLitmus candidate id is 7 digits.');
  db.prepare('UPDATE users SET ph_id=?, ph_verified=1 WHERE id=?').run(id, u.id);
  send(res, 200, { ok: true, verified: true, stub: true });
});

R('GET', '/api/intros', (req, res, u) => {
  if (!u.onboarded) return fail(res, 409, 'Finish your profile first.');
  generateIntros(u);
  const lim = isPlus(u) ? LIMITS.plus.intros : LIMITS.free.intros;
  const myA = getAnswers(u.id);
  const rows = db.prepare("SELECT i.id iid, i.state, c.* FROM intros i JOIN users c ON c.id=i.cand_id WHERE i.user_id=? AND i.day=? ORDER BY i.id").all(u.id, today());
  const notedMe = new Set(db.prepare("SELECT from_id FROM notes WHERE to_id=? AND state='pending'").all(u.id).map((r) => r.from_id));
  const usedNotes = db.prepare('SELECT COUNT(*) n FROM notes WHERE from_id=? AND day=?').get(u.id, today()).n;
  const intros = rows.filter((c) => !blocked(u.id, c.id)).map((c) => publicProfile(u, c, { state: c.state, ...scorePair(u, c, myA, getAnswers(c.id), false), notedYou: notedMe.has(c.id) }));
  intros.forEach((p) => delete p.score);
  send(res, 200, { intros, quota: { intros: lim, notesLeft: isPlus(u) ? null : Math.max(0, LIMITS.free.notes - usedNotes) }, plus: isPlus(u), day: today() });
});

R('POST', '/api/pass', async (req, res, u) => {
  const b = await readBody(req); db.prepare("UPDATE intros SET state='passed' WHERE user_id=? AND cand_id=? AND state='new'").run(u.id, Number(b.to)); send(res, 200, { ok: true });
});

R('POST', '/api/notes', async (req, res, u) => {
  const b = await readBody(req); const to = Number(b.to), q = clean(b.q, 20), text = clean(b.text, 280);
  if (!QUESTIONS.find((x) => x.id === q)) return fail(res, 400, 'Pick one of their answers to respond to.');
  if (text.length < 5) return fail(res, 400, 'Write a real note (5+ characters). It is what makes this different from a like.');
  const c = db.prepare("SELECT * FROM users WHERE id=? AND status='active'").get(to); if (!c || blocked(u.id, to)) return fail(res, 404, 'Not found.');
  const inIntros = db.prepare('SELECT 1 FROM intros WHERE user_id=? AND cand_id=?').get(u.id, to);
  const inInbox = db.prepare("SELECT 1 FROM notes WHERE from_id=? AND to_id=? AND state='pending'").get(to, u.id);
  if (!inIntros && !(inInbox && isPlus(u))) return fail(res, 403, 'You can only respond to your daily introductions.');
  if (db.prepare('SELECT 1 FROM notes WHERE from_id=? AND to_id=?').get(u.id, to)) return fail(res, 409, 'You already sent a note.');
  if (!isPlus(u)) { const used = db.prepare('SELECT COUNT(*) n FROM notes WHERE from_id=? AND day=?').get(u.id, today()).n; if (used >= LIMITS.free.notes) return fail(res, 402, `You have used today's ${LIMITS.free.notes} notes. Fewer, better notes is the point. Plus lifts the limit.`); }
  db.prepare('INSERT INTO notes(from_id,to_id,q,text,day,created) VALUES(?,?,?,?,?,?)').run(u.id, to, q, text, today(), now());
  db.prepare("UPDATE intros SET state='noted' WHERE user_id=? AND cand_id=?").run(u.id, to);
  const reverse = db.prepare("SELECT * FROM notes WHERE from_id=? AND to_id=? AND state='pending'").get(to, u.id);
  if (reverse) { const id = createMatch(u.id, to); return send(res, 200, { matched: true, matchId: id, name: c.name.split(' ')[0] }); }
  // Demo community: most fictional profiles note back after a moment.
  if (DEMO_BOTS && c.is_demo && c.id % 4 !== 0) setTimeout(() => {
    if (!db.prepare('SELECT 1 FROM notes WHERE from_id=? AND to_id=?').get(c.id, u.id)) {
      const theirQ = getAnswers(u.id)[0]?.q || 'weekend';
      db.prepare('INSERT OR IGNORE INTO notes(from_id,to_id,q,text,day,created) VALUES(?,?,?,?,?,?)').run(c.id, u.id, theirQ, 'I read your answers and they felt genuine. Would like to know you better.', today(), now());
      createMatch(c.id, u.id);
    }
  }, 2000);
  send(res, 200, { matched: false });
});

R('GET', '/api/inbox', (req, res, u) => {
  const rows = db.prepare("SELECT n.*, c.* , n.id nid FROM notes n JOIN users c ON c.id=n.from_id WHERE n.to_id=? AND n.state='pending' ORDER BY n.created DESC").all(u.id).filter((r) => !blocked(u.id, r.from_id));
  const plus = isPlus(u);
  const items = rows.map((r) => plus
    ? { noteId: r.nid, plus: true, note: r.text, q: QUESTIONS.find((x) => x.id === r.q)?.text, profile: publicProfile(u, r, {}) }
    : { noteId: r.nid, plus: false, note: r.text, q: QUESTIONS.find((x) => x.id === r.q)?.text, city: r.city, age: ageOf(r.dob) });
  send(res, 200, { plus, items });
});

R('GET', '/api/matches', (req, res, u) => {
  expireMatches();
  const rows = db.prepare('SELECT * FROM matches WHERE a_id=? OR b_id=? ORDER BY created DESC').all(u.id, u.id);
  const out = rows.map((m) => {
    const oid = m.a_id === u.id ? m.b_id : m.a_id; const o = db.prepare('SELECT * FROM users WHERE id=?').get(oid);
    if (!o || o.status !== 'active' || blocked(u.id, oid)) return null;
    const last = db.prepare('SELECT body,sender_id,system FROM messages WHERE match_id=? AND system=0 ORDER BY id DESC LIMIT 1').get(m.id);
    return { id: m.id, status: m.status, expiresAt: m.expires_at, waiting: !m.first_msg_at, partner: { id: o.id, name: o.name.split(' ')[0], age: ageOf(o.dob), city: o.city, hasPhoto: !!o.photo, demo: !!o.is_demo, verified: !!o.ph_verified }, last: last?.body || null };
  }).filter(Boolean);
  send(res, 200, { matches: out });
});

function myMatch(u, id) { const m = db.prepare('SELECT * FROM matches WHERE id=? AND (a_id=? OR b_id=?)').get(id, u.id, u.id); return m; }
R('GET', '/api/matches/(\\d+)', (req, res, u, [id]) => {
  expireMatches(); const m = myMatch(u, Number(id)); if (!m) return fail(res, 404, 'Not found.');
  const oid = m.a_id === u.id ? m.b_id : m.a_id; const o = db.prepare('SELECT * FROM users WHERE id=?').get(oid);
  if (blocked(u.id, oid)) return fail(res, 404, 'Not found.');
  const msgs = db.prepare('SELECT id,sender_id,body,system,created FROM messages WHERE match_id=? ORDER BY id').all(m.id).map((x) => ({ id: x.id, mine: x.sender_id === u.id, body: x.body, system: !!x.system, at: x.created }));
  send(res, 200, { id: m.id, status: m.status, expiresAt: m.expires_at, waiting: !m.first_msg_at, profile: publicProfile(u, o, { hasPhoto: !!o.photo }), messages: msgs });
});
const LINKISH = /(https?:\/\/|www\.|\b\d[\d\s-]{8,}\d\b|@\w{3,}|\b(whatsapp|telegram|insta(gram)?)\b)/i;
R('POST', '/api/matches/(\\d+)/messages', async (req, res, u, [id]) => {
  if (limited('msg' + u.id, 40, 60e3)) return fail(res, 429, 'Slow down a little.');
  expireMatches(); const m = myMatch(u, Number(id)); if (!m) return fail(res, 404, 'Not found.');
  if (m.status !== 'active') return fail(res, 410, m.status === 'expired' ? 'This match expired because nobody said hello in time.' : 'This conversation was closed.');
  const b = await readBody(req); const body = clean(b.body, 1000); if (!body) return fail(res, 400, 'Write something.');
  const sent = db.prepare('SELECT COUNT(*) n FROM messages WHERE match_id=? AND system=0').get(m.id).n;
  if (sent < LIMITS.linkGuardMessages && LINKISH.test(body)) return fail(res, 422, 'For your safety, phone numbers, links and social handles are blocked for the first few messages. Get to know each other here first.');
  addMsg(m.id, u.id, body); db.prepare('UPDATE matches SET first_msg_at=COALESCE(first_msg_at,?) WHERE id=?').run(now(), m.id);
  const oid = m.a_id === u.id ? m.b_id : m.a_id; const o = db.prepare('SELECT * FROM users WHERE id=?').get(oid);
  if (DEMO_BOTS && o?.is_demo) setTimeout(() => botSay(m.id, o, 'reply'), 1800 + (o.id % 3) * 700);
  send(res, 200, { ok: true });
});
R('POST', '/api/matches/(\\d+)/close', async (req, res, u, [id]) => {
  const m = myMatch(u, Number(id)); if (!m) return fail(res, 404, 'Not found.');
  db.prepare("UPDATE matches SET status='closed' WHERE id=?").run(m.id);
  addMsg(m.id, 0, `${u.name.split(' ')[0]} has closed this conversation kindly. Thank you both for being honest rather than going silent.`, 1);
  send(res, 200, { ok: true });
});
R('POST', '/api/block', async (req, res, u) => {
  const b = await readBody(req); const t = Number(b.target); if (!t || t === u.id) return fail(res, 400, 'Invalid.');
  db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(u.id, t);
  if (b.reason) db.prepare('INSERT INTO reports(by_id,target_id,reason,created) VALUES(?,?,?,?)').run(u.id, t, clean(b.reason, 300), now());
  send(res, 200, { ok: true });
});
R('POST', '/api/report', async (req, res, u) => {
  const b = await readBody(req); const t = Number(b.target); if (!t || t === u.id) return fail(res, 400, 'Invalid.');
  db.prepare('INSERT INTO reports(by_id,target_id,reason,created) VALUES(?,?,?,?)').run(u.id, t, clean(b.reason, 300) || 'unspecified', now());
  db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(u.id, t);
  send(res, 200, { ok: true });
});
R('GET', '/api/photo/(\\d+)', (req, res, u, [id]) => {
  const t = Number(id); const o = db.prepare('SELECT photo FROM users WHERE id=?').get(t);
  const ok = t === u.id || (!blocked(u.id, t) && db.prepare("SELECT 1 FROM matches WHERE a_id=? AND b_id=? AND status IN ('active','closed')").get(Math.min(u.id, t), Math.max(u.id, t)));
  if (!o?.photo || !ok) { res.writeHead(404); return res.end(); }
  const buf = Buffer.from(o.photo.split(',')[1], 'base64'); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=300' }); res.end(buf);
});

// Payments. PAYMENT_MODE=demo simulates a successful checkout. For production, replace `simulate` with
// Razorpay: create an order server-side, verify the payment signature (HMAC-SHA256) on callback, then grant.
R('POST', '/api/checkout', async (req, res, u) => {
  const b = await readBody(req); const p = PLANS[b.plan]; if (!p) return fail(res, 400, 'Unknown plan.');
  if ((process.env.PAYMENT_MODE || 'demo') !== 'demo') return fail(res, 501, 'Configure Razorpay keys to enable live payments.');
  const start = Math.max(now(), u.plus_until);
  db.prepare('UPDATE users SET plus_until=? WHERE id=?').run(start + p.days * 864e5, u.id);
  db.prepare('INSERT INTO payments(user_id,plan,inr,provider,ref,created) VALUES(?,?,?,?,?,?)').run(u.id, b.plan, p.inr, 'demo', 'demo_' + crypto.randomBytes(5).toString('hex'), now());
  send(res, 200, { ok: true, demo: true, plusUntil: start + p.days * 864e5 });
});

// DPDP Act: right to access/portability and erasure.
R('GET', '/api/export', (req, res, u) => send(res, 200, { profile: meView(u), notesSent: db.prepare('SELECT to_id,q,text,created FROM notes WHERE from_id=?').all(u.id), messages: db.prepare('SELECT match_id,body,created FROM messages WHERE sender_id=?').all(u.id) }));
R('DELETE', '/api/account', (req, res, u) => {
  for (const t of ['answers:user_id', 'intros:user_id', 'sessions:user_id', 'payments:user_id']) { const [tb, col] = t.split(':'); db.prepare(`DELETE FROM ${tb} WHERE ${col}=?`).run(u.id); }
  db.prepare('DELETE FROM intros WHERE cand_id=?').run(u.id);
  db.prepare('DELETE FROM notes WHERE from_id=? OR to_id=?').run(u.id, u.id);
  db.prepare('DELETE FROM messages WHERE sender_id=?').run(u.id);
  db.prepare("UPDATE matches SET status='closed' WHERE a_id=? OR b_id=?").run(u.id, u.id);
  db.prepare("UPDATE users SET status='deleted', email='deleted_'||id||'@deleted', name='Deleted', bio='', photo=NULL, pw='' WHERE id=?").run(u.id);
  send(res, 200, { ok: true }, { 'set-cookie': 'sid=; Path=/; Max-Age=0' });
});

// Founder dashboard: the funnel I am accountable for.
function metrics() {
  const c = (sql) => db.prepare(sql).get().n;
  const users = c("SELECT COUNT(*) n FROM users WHERE is_demo=0 AND status='active'");
  const onboarded = c("SELECT COUNT(*) n FROM users WHERE is_demo=0 AND onboarded=1");
  const notes = c('SELECT COUNT(*) n FROM notes'), matches = c('SELECT COUNT(*) n FROM matches');
  const talked = c("SELECT COUNT(*) n FROM matches WHERE first_msg_at IS NOT NULL");
  const deep = c('SELECT COUNT(*) n FROM (SELECT match_id FROM messages WHERE system=0 GROUP BY match_id HAVING COUNT(*)>=10)');
  const plus = c('SELECT COUNT(*) n FROM users WHERE plus_until>' + now() + ' AND is_demo=0');
  const rev = c('SELECT COALESCE(SUM(inr),0) n FROM payments');
  return { signups: users, onboarded, activationRate: users ? onboarded / users : 0, notes, matches, matchesWithFirstMessage: talked, conversationsOf10PlusMessages: deep,
    northStar_deepConversationsPerMatch: matches ? deep / matches : 0, plusSubscribers: plus, revenueInr: rev, openReports: c("SELECT COUNT(*) n FROM reports WHERE status='open'") };
}

// ---------- server ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); const p = url.pathname;
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; frame-ancestors 'none'");
  try {
    if (p === '/admin' || p === '/api/admin/metrics') {
      if (url.searchParams.get('key') !== ADMIN_KEY) return fail(res, 401, 'Admin key required (?key=...).');
      const m = metrics();
      if (p === '/api/admin/metrics') return send(res, 200, m);
      const reports = db.prepare("SELECT id,by_id,target_id,reason,created FROM reports WHERE status='open' ORDER BY id DESC LIMIT 50").all();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html><meta charset=utf-8><title>Tandem admin</title><body style="font:15px system-ui;max-width:640px;margin:2rem auto;padding:0 1rem"><h1>Tandem: founder dashboard</h1><table border=1 cellpadding=6 style="border-collapse:collapse">${Object.entries(m).map(([k, v]) => `<tr><td>${k}</td><td>${typeof v === 'number' && !Number.isInteger(v) ? (v * 100).toFixed(1) + '%' : v}</td></tr>`).join('')}</table><h2>Open safety reports</h2><pre>${JSON.stringify(reports, null, 1).replace(/</g, '&lt;')}</pre></body>`);
    }
    if (p.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue; const m = p.match(r.re); if (!m) continue;
        if (r.open) return await r.fn(req, res, null, m.slice(1));
        const u = authUser(req); if (!u) return fail(res, 401, 'Please sign in.');
        return await r.fn(req, res, u, m.slice(1));
      }
      return fail(res, 404, 'Not found.');
    }
    let f = path.join(__dirname, 'public', p === '/' ? 'index.html' : p);
    if (!f.startsWith(path.join(__dirname, 'public'))) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(__dirname, 'public', 'index.html'); // SPA fallback
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { if (e.code === 413 || e.code === 400) return fail(res, e.code, e.message); console.error(e); fail(res, 500, 'Something went wrong.'); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { seedIfEmpty } = await import('./seed.js'); seedIfEmpty(db, hashPw);
  server.listen(PORT, () => console.log(`Tandem running on :${PORT}`));
}
export { server };
