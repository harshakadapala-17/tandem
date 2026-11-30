// Seeds a FICTIONAL demo community + two reviewer accounts so evaluators can experience the product immediately.
// Demo profiles are flagged is_demo=1 and labelled as such in the UI. Real signups are never mixed up with them.
import { QUESTIONS, CITIES } from './config.js';

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const WHY = {
  weekend: ['Weekdays are loud, so weekends are for recharging.', 'I like having one plan and one free hour.', 'Leaving the city for a day fixes everything.'],
  money: ['Honesty about money matters more than the method.', 'We should both be able to buy a surprise gift.', 'Clear rules early save fights later.'],
  move: ['I have moved twice for work already.', 'My family is a big part of where I live.', 'I would want a plan, not a surprise.'],
  family: ['I grew up close to my parents.', 'I value their view but the call is mine.', 'We talk a lot, we decide separately.'],
  conflict: ['Silence makes it worse for me.', 'I need an hour, then I am all ears.', 'Writing helps me say what I really mean.'],
  future: ['I want a place with a balcony and good filter coffee.', 'Open to anywhere with good people.', 'Hometown food is hard to beat.'],
};
const W = [['Ananya', 'Rao'], ['Priya', 'Nair'], ['Kavya', 'Reddy'], ['Sneha', 'Kulkarni'], ['Divya', 'Iyer'], ['Ishita', 'Sharma'], ['Neha', 'Patil'], ['Pooja', 'Menon'], ['Riya', 'Gupta'], ['Sanjana', 'Das'], ['Tanvi', 'Joshi'], ['Lakshmi', 'Prasad']];
const M = [['Rohan', 'Mehta'], ['Karthik', 'Subramanian'], ['Vikram', 'Singh'], ['Arjun', 'Bhat'], ['Siddharth', 'Verma'], ['Nikhil', 'Chandra'], ['Aditya', 'Naidu'], ['Rahul', 'Pillai'], ['Manish', 'Yadav'], ['Varun', 'Kapoor'], ['Harsh', 'Trivedi'], ['Sai', 'Teja']];
const ROLES = ['Software Engineer', 'QA Engineer', 'Data Analyst', 'Associate Consultant', 'Business Analyst', 'Support Engineer', 'Systems Engineer', 'Product Analyst'];
const BIOS = ['Weekday coder, weekend trekker. Looking for someone who laughs easily.', 'Filter coffee loyalist. First job taught me patience; looking for someone steady.', 'Moved cities for work, still figuring out the best biryani. Here for something real.', 'Quietly funny. Reads more than I admit. Prefer long chats over long profiles.', 'Cook on Sundays, cricket on Saturdays. Serious about the right person, not about everything else.', 'Trying to save, travel and call my mother more. Would like a partner for all three.'];
const CITY_POOL = ['Bengaluru', 'Bengaluru', 'Bengaluru', 'Pune', 'Pune', 'Hyderabad', 'Hyderabad', 'Chennai', 'Gurugram', 'Mumbai'];

export function seedIfEmpty(db, hashPw) {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n > 0) return;
  const pw = hashPw('Demo@1234'); const t = Date.now();
  const ins = db.prepare('INSERT INTO users(email,pw,name,dob,gender,interested,city,relocate,intent,role,cohort,bio,age_min,age_max,is_demo,consent_at,created,onboarded,ph_verified,ph_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)');
  const ans = db.prepare('INSERT INTO answers VALUES(?,?,?,?)');
  const addAnswers = (id, r, force = {}) => { for (const q of QUESTIONS) { const a = force[q.id] || q.options[Math.floor(r() * q.options.length)][0]; const whys = WHY[q.id]; ans.run(id, q.id, a, whys[Math.floor(r() * whys.length)]); } };
  // Reviewer accounts (real accounts, not flagged demo)
  const aarav = ins.run('aarav@demo.tandem', pw, 'Aarav Menon', '2000-04-12', 'man', 'women', 'Bengaluru', 1, 'serious', 'Software Engineer', 2022, 'Backend dev, weekend cyclist. Wants a calm, curious conversation partner.', 21, 30, 0, t, t, 1, '1234567').lastInsertRowid;
  const meera = ins.run('meera@demo.tandem', pw, 'Meera Iyer', '2000-09-03', 'woman', 'men', 'Bengaluru', 0, 'serious', 'Data Analyst', 2022, 'Numbers by day, books by night. Looking for someone kind and direct.', 22, 32, 0, t, t, 1, '7654321').lastInsertRowid;
  addAnswers(Number(aarav), rng(11), { weekend: 'explore', money: 'hybrid', move: 'together', conflict: 'talk' });
  addAnswers(Number(meera), rng(12), { weekend: 'home', money: 'hybrid', move: 'together', conflict: 'cool' });
  const bots = [];
  const mk = (list, gender, interested, base) => list.forEach(([f, l], i) => {
    const r = rng(base + i); const yr = 1997 + Math.floor(r() * 6); const city = CITY_POOL[Math.floor(r() * CITY_POOL.length)];
    const intent = ['serious', 'serious', 'marriage', 'open'][Math.floor(r() * 4)];
    const id = ins.run(`${f.toLowerCase()}.${l.toLowerCase()}@demo.tandem`, pw, `${f} ${l}`, `${yr}-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}`, gender, interested, city, r() > 0.6 ? 1 : 0, intent, ROLES[Math.floor(r() * ROLES.length)], 2020 + Math.floor(r() * 4), BIOS[Math.floor(r() * BIOS.length)], 21, 33, 1, t, t, r() > 0.4 ? 1 : 0, r() > 0.4 ? '2' + String(100000 + Math.floor(r() * 899999)) : null).lastInsertRowid;
    addAnswers(Number(id), r); bots.push(Number(id));
  });
  mk(W, 'woman', 'men', 100); mk(M, 'man', 'women', 200);
  // Pre-seed a few inbound notes so the inbox is alive on first login.
  const note = db.prepare('INSERT OR IGNORE INTO notes(from_id,to_id,q,text,day,created) VALUES(?,?,?,?,?,?)');
  const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const fem = bots.slice(0, 12), male = bots.slice(12);
  note.run(fem[0], Number(aarav), 'weekend', 'Your Saturday sounds like mine. Which trail is your favourite near the city?', day, t);
  note.run(fem[3], Number(aarav), 'money', 'Appreciate how clearly you put the money one. That is rare.', day, t);
  note.run(male[1], Number(meera), 'conflict', 'Needing a cool-off hour is underrated. Respect.', day, t);
  note.run(male[4], Number(meera), 'move', 'Deciding together is exactly how I think about it too.', day, t);
  console.log('Seeded demo community.');
}
if (process.argv[1]?.endsWith('seed.js')) { const { db } = await import('./server.js'); const crypto = await import('node:crypto'); const hp = (pw) => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex'); }; seedIfEmpty(db, hp); }
