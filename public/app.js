// Tandem front-end. Vanilla JS, no build step. All dynamic text goes through textContent (XSS-safe by construction).
const $app = document.getElementById('app');
let me = null, cfg = null, poll = null;

const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) { if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
};
const toast = (m) => { const t = document.getElementById('toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), 3200); };
async function api(method, path, body) {
  try {
    const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data: data || {} };
  } catch { return { ok: false, status: 0, data: { error: 'No connection. Check your internet and try again.' } }; }
}
const hue = (id) => (id * 47) % 360;
const avatar = (p, big) => {
  const st = `background-color:hsl(${hue(p.id)} 45% 48%);` + (big ? 'width:72px;height:72px;font-size:1.7rem;' : '');
  const a = h('div', { class: 'avatar', style: st }, p.name[0]);
  if (p.hasPhoto) a.style.backgroundImage = `url(/api/photo/${p.id})`, a.textContent = '';
  return a;
};
const timeLeft = (t) => { const ms = t - Date.now(); if (ms <= 0) return 'expired'; const hrs = Math.floor(ms / 36e5); return hrs >= 1 ? `${hrs}h left` : `${Math.max(1, Math.floor(ms / 6e4))}m left`; };
const intentLabel = (k) => cfg.intents.find((i) => i[0] === k)?.[1] || k;
const go = (hash) => { location.hash = hash; };

// ---------- layout ----------
function shell(active, ...content) {
  const nav = h('div', { class: 'nav' }, h('div', {},
    ...[['today', '◎', 'Today'], ['inbox', '✉', 'Notes'], ['matches', '❖', 'Matches'], ['me', '☺', 'Me']].map(([k, ic, lb]) =>
      h('a', { href: '#' + k, class: active === k ? 'on' : '' }, h('b', {}, ic), lb, k === 'inbox' && shell.inboxN ? h('span', { class: 'badge' }, shell.inboxN) : null))));
  return [h('div', { class: 'top' }, h('a', { class: 'brand', href: '#today' }, h('img', { src: '/icon.svg', alt: '' }), 'Tandem'),
    me?.plus ? h('span', { class: 'chip acc' }, 'Plus') : h('a', { href: '#plus', class: 'chip acc', style: 'text-decoration:none' }, 'Get Plus')),
    h('div', { class: 'wrap' }, ...content), nav];
}
const mount = (nodes) => { $app.replaceChildren(...[].concat(nodes)); window.scrollTo(0, 0); };

// ---------- auth / landing ----------
function landing(mode = 'signup') {
  const err = h('div', { class: 'err' });
  const f = (id, label, type = 'text', extra = {}) => [h('label', { for: id }, label), h('input', { id, type, ...extra })];
  const sel = (id, label, opts) => [h('label', { for: id }, label), h('select', { id }, opts.map(([v, l]) => h('option', { value: v }, l)))];
  const form = mode === 'login'
    ? h('div', {}, f('email', 'Email', 'email', { autocomplete: 'email' }), f('password', 'Password', 'password', { autocomplete: 'current-password' }), err,
        h('p', {}, h('button', { class: 'block', onclick: async () => { const r = await api('POST', '/api/login', { email: val('email'), password: val('password') }); if (!r.ok) return (err.textContent = r.data.error); boot(); } }, 'Sign in')),
        h('p', { class: 'mute small' }, 'Reviewer demo: aarav@demo.tandem or meera@demo.tandem, password Demo@1234'))
    : h('div', {}, f('name', 'Full name', 'text', { autocomplete: 'name' }), f('email', 'Email', 'email'), f('password', 'Password (8+ characters)', 'password', { autocomplete: 'new-password' }),
        f('dob', 'Date of birth (18+ only)', 'date'),
        ...sel('gender', 'I am a', [['woman', 'Woman'], ['man', 'Man'], ['nonbinary', 'Non-binary']]),
        ...sel('interested', 'I want to meet', [['men', 'Men'], ['women', 'Women'], ['everyone', 'Everyone']]),
        ...sel('city', 'City', cfg.cities.map((c) => [c, c])),
        h('label', { class: 'check' }, h('input', { id: 'relocate', type: 'checkbox' }), 'I am open to relocating for the right person'),
        ...sel('intent', 'What are you looking for?', cfg.intents),
        h('label', { class: 'check', style: 'margin-top:14px' }, h('input', { id: 'consent', type: 'checkbox' }), h('span', {}, 'I am 18 or older and agree to the ', h('a', { href: '#legal' }, 'Terms, Privacy Notice and Safety rules'), '. I consent to Tandem using my profile data only to run this service.')),
        err, h('p', {}, h('button', { class: 'block', onclick: async () => {
          const r = await api('POST', '/api/signup', { name: val('name'), email: val('email'), password: val('password'), dob: val('dob'), gender: val('gender'), interested: val('interested'), city: val('city'), intent: val('intent'), relocate: $('relocate').checked, consent: $('consent').checked });
          if (!r.ok) return (err.textContent = r.data.error); boot(); } }, 'Create my account')));
  mount(h('div', { class: 'wrap' }, h('div', { class: 'hero' }, h('div', { class: 'brand', style: 'margin-bottom:14px' }, h('img', { src: '/icon.svg', alt: '' }), 'Tandem'),
    h('h1', {}, 'Dating for people who have a plan.'),
    h('p', { class: 'mute' }, 'You just started your career. You are moving cities, saving, supporting family, and figuring out what comes next. Tandem is built for exactly that stage: three thoughtful introductions a day, answers before photos, and no endless swiping.')),
    h('div', { class: 'pillars' },
      [['3 a day, not 300', 'A short, curated list. When it is done, it is done. Less scrolling, more actually talking.'],
       ['Answers first, photos after', 'You respond to what someone thinks about money, family and moving. Photos unlock only when you both say yes.'],
       ['Intent is a hard filter', 'Marriage-minded people are only introduced to people who want the same. No more guessing.'],
       ['Matches that close kindly', 'No reply in 72 hours, the match closes. Not interested? Close it with a kind note instead of ghosting.']]
        .map(([t, d]) => h('div', { class: 'card' }, h('h3', {}, t), h('p', { class: 'mute' }, d)))),
    h('div', { class: 'card' }, h('div', { class: 'row', style: 'margin-bottom:6px' },
      h('button', { class: mode === 'signup' ? '' : 'ghost', onclick: () => landing('signup') }, 'Join'), h('button', { class: mode === 'login' ? '' : 'ghost', onclick: () => landing('login') }, 'Sign in')), form),
    h('p', { class: 'mute small' }, 'Tandem is for adults 18+. ', h('a', { href: '#legal' }, 'Terms, privacy and safety'), '.')));
}
const $ = (id) => document.getElementById(id); const val = (id) => $(id).value;

// ---------- profile / onboarding ----------
async function profile(first) {
  const answers = Object.fromEntries((me.answers || []).map((a) => [a.q, a]));
  let photo;
  const err = h('div', { class: 'err' });
  const qBlocks = cfg.questions.map((q) => h('div', { class: 'card' }, h('h3', {}, q.text),
    h('div', { class: 'opt' }, q.options.map(([v, l]) => h('label', {}, h('input', { type: 'radio', name: 'q_' + q.id, value: v, ...(answers[q.id]?.a === v ? { checked: true } : {}) }), h('span', {}, l)))),
    h('input', { id: 'why_' + q.id, maxlength: 140, placeholder: 'One line on why (optional, but people reply to this)', value: answers[q.id]?.why || '' })));
  const photoPrev = h('div', { class: 'row' }, avatar({ id: me.id, name: me.name, hasPhoto: me.hasPhoto }, true));
  const phMsg = h('span', { class: 'mute small' }, me.verified ? 'Verified' : '');
  mount(shell(first ? null : 'me', h('h2', {}, first ? 'Build your profile' : 'Edit profile'),
    first ? h('p', { class: 'mute' }, 'Your answers are your profile. People will respond to them, so be honest. Six questions, about two minutes.') : null,
    h('div', { class: 'card' },
      h('label', { for: 'role' }, 'What do you do?'), h('input', { id: 'role', maxlength: 80, placeholder: 'e.g. Software Engineer at a product company', value: me.role || '' }),
      h('label', { for: 'cohort' }, 'Graduation batch'), h('select', { id: 'cohort' }, [['', '-'], ...[2018, 2019, 2020, 2021, 2022, 2023, 2024].map((y) => [y, y])].map(([v, l]) => h('option', { value: v, ...(String(me.cohort || '') === String(v) ? { selected: true } : {}) }, l))),
      h('label', { for: 'bio' }, 'A short intro (280 characters)'), h('textarea', { id: 'bio', maxlength: 280, placeholder: 'What is a normal week like? What are you looking for?' }, me.bio || ''),
      h('label', {}, 'Age range you would like to meet'), h('div', { class: 'row' }, h('input', { id: 'ageMin', type: 'number', min: 18, max: 70, value: me.ageMin, style: 'width:90px' }), 'to', h('input', { id: 'ageMax', type: 'number', min: 18, max: 70, value: me.ageMax, style: 'width:90px' }))),
    ...qBlocks,
    h('div', { class: 'card' }, h('h3', {}, 'Photo (optional)'), h('p', { class: 'mute small' }, 'Only people you match with can ever see it. It is never shown in introductions.'), photoPrev,
      h('input', { type: 'file', accept: 'image/*', style: 'margin-top:10px', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; photo = await shrink(f); photoPrev.replaceChildren(h('img', { src: photo, style: 'width:72px;height:72px;border-radius:50%;object-fit:cover', alt: 'preview' })); } })),
    h('div', { class: 'card' }, h('h3', {}, 'eLitmus verification'), h('p', { class: 'mute small' }, 'Add your 7-digit eLitmus candidate ID for a Verified badge. Verified profiles get more replies. (Demo: format check only; production calls eLitmus to confirm.)'),
      h('div', { class: 'row' }, h('input', { id: 'phId', maxlength: 7, inputmode: 'numeric', placeholder: '1234567', value: me.phId || '', style: 'width:140px' }), h('button', { class: 'ghost', onclick: async () => { const r = await api('POST', '/api/verify-ph', { phId: val('phId') }); if (r.ok) { phMsg.textContent = 'Verified'; toast('Verified badge added'); } else toast(r.data.error); } }, 'Verify'), phMsg)),
    err, h('button', { class: 'block', onclick: async () => {
      const ans = cfg.questions.map((q) => ({ q: q.id, a: document.querySelector(`input[name=q_${q.id}]:checked`)?.value, why: val('why_' + q.id) })).filter((x) => x.a);
      const r = await api('PUT', '/api/profile', { finish: true, role: val('role'), cohort: val('cohort'), bio: val('bio'), ageMin: val('ageMin'), ageMax: val('ageMax'), answers: ans, ...(photo ? { photo } : {}), intent: me.intent, relocate: me.relocate, city: me.city });
      if (!r.ok) return (err.textContent = r.data.error); me = await (await fetch('/api/me')).json(); toast('Saved'); go('today'); route(); } }, first ? 'Start meeting people' : 'Save changes')));
}
function shrink(file) { // client-side resize to ~480px JPEG so photos stay small
  return new Promise((res) => { const img = new Image(); img.onload = () => { const s = Math.min(1, 480 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.78)); }; img.src = URL.createObjectURL(file); });
}

// ---------- today ----------
async function today() {
  mount(shell('today', h('p', { class: 'mute' }, 'Finding people for you...')));
  const r = await api('GET', '/api/intros'); if (!r.ok) return mount(shell('today', h('p', { class: 'err' }, r.data.error)));
  const d = r.data; const done = d.intros.filter((i) => i.state !== 'new').length;
  const cards = d.intros.map((p) => introCard(p, d));
  mount(shell('today', h('h2', {}, 'Today\'s introductions'),
    h('p', { class: 'mute' }, `${done} of ${d.intros.length} answered. ` + (d.quota.notesLeft == null ? 'Unlimited notes with Plus.' : `${d.quota.notesLeft} note${d.quota.notesLeft === 1 ? '' : 's'} left today.`)),
    h('div', { class: 'banner' }, 'Demo community: the other profiles here are fictional so you can try every feature.'),
    ...(cards.length ? cards : [h('div', { class: 'card' }, h('h3', {}, 'Nobody new right now'), h('p', { class: 'mute' }, 'We only introduce people who fit your intent, city and age range. Widen your age range in Me, or check back tomorrow.'))]),
    cards.length ? h('div', { class: 'card', style: 'text-align:center' }, h('h3', {}, 'That is it for today'), h('p', { class: 'mute' }, 'Three good conversations beat three hundred swipes. New introductions arrive tomorrow.'),
      d.plus ? null : h('a', { class: 'btn ghost', href: '#plus' }, 'Want more per day? See Plus')) : null));
}
function introCard(p, d) {
  let sel = p.answers[0].q; const note = h('textarea', { maxlength: 280, placeholder: 'Reply to the answer you selected. Be specific, not "hey".' });
  const ansEls = p.answers.map((a) => h('div', { class: 'ans' + (a.q === sel ? ' sel' : ''), onclick: () => { sel = a.q; ansEls.forEach((e, i) => e.classList.toggle('sel', p.answers[i].q === sel)); } },
    h('div', { class: 'q' }, a.qText), h('div', { class: 'a' }, a.a), a.why ? h('div', { class: 'w' }, '"' + a.why + '"') : null));
  const box = h('div', { class: 'card' },
    h('div', { class: 'row' }, avatar({ id: p.id, name: p.name, hasPhoto: false }), h('div', {}, h('h3', { style: 'margin:0' }, `${p.name}, ${p.age}`), h('div', { class: 'mute small' }, `${p.role || 'Early career'} · ${p.city}` + (p.cohort ? ` · batch ${p.cohort}` : '')))),
    h('div', { style: 'margin-top:8px' }, h('span', { class: 'chip acc' }, intentLabel(p.intent)), p.verified ? h('span', { class: 'chip ok' }, '✓ eLitmus verified') : null, p.demo ? h('span', { class: 'chip demo' }, 'Fictional demo profile') : null, p.notedYou ? h('span', { class: 'chip ok' }, 'Noted you first') : null),
    p.bio ? h('p', {}, p.bio) : null,
    p.reasons?.length ? h('div', { class: 'why' }, h('b', {}, 'Why you two'), h('ul', {}, p.reasons.map((r) => h('li', {}, r)))) : null,
    h('div', { class: 'mute small' }, 'Tap an answer to reply to it'), ...ansEls);
  if (p.state !== 'new') { box.append(h('p', { class: 'mute' }, p.state === 'noted' ? '✓ Note sent. You will be told if it is mutual.' : 'Passed.')); return box; }
  box.append(note, h('div', { class: 'row', style: 'margin-top:10px' },
    h('button', { onclick: async (e) => { e.target.disabled = true; const r = await api('POST', '/api/notes', { to: p.id, q: sel, text: note.value });
      if (r.status === 402) { toast(r.data.error); e.target.disabled = false; return go('plus'); } if (!r.ok) { e.target.disabled = false; return toast(r.data.error); }
      if (r.data.matched) { toast(`It's a match with ${r.data.name}!`); go('match-' + r.data.matchId); } else { toast('Note sent'); today(); } } }, 'Send note'),
    h('button', { class: 'ghost', onclick: async () => { await api('POST', '/api/pass', { to: p.id }); today(); } }, 'Pass'),
    h('button', { class: 'link small', onclick: () => reportDialog(p) }, 'Report')));
  return box;
}
async function reportDialog(p) { const r = await ask(`Report ${p.name}`, 'Tell us what happened. Our team reviews every report. This person will also be hidden from you.'); if (r == null) return; await api('POST', '/api/report', { target: p.id, reason: r || 'unspecified' }); toast('Thank you. Reported and hidden.'); route(); }
function ask(title, body) { // alert/prompt are unavailable in sandboxed frames, so use an in-page dialog
  return new Promise((res) => { const ta = h('textarea', { placeholder: 'Details (optional)' }); const bg = h('div', { style: 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:grid;place-items:center;z-index:20;padding:16px' },
    h('div', { class: 'card', style: 'max-width:420px;width:100%' }, h('h3', {}, title), h('p', { class: 'mute' }, body), ta, h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: () => { bg.remove(); res(ta.value); } }, 'Submit'), h('button', { class: 'ghost', onclick: () => { bg.remove(); res(null); } }, 'Cancel')))); document.body.append(bg); ta.focus(); }); }

// ---------- inbox ----------
async function inbox() {
  mount(shell('inbox', h('p', { class: 'mute' }, 'Loading...')));
  const r = await api('GET', '/api/inbox'); const d = r.data; shell.inboxN = d.items.length || 0;
  mount(shell('inbox', h('h2', {}, 'Notes for you'),
    h('p', { class: 'mute' }, d.plus ? 'People who responded to your answers. Respond to match instantly.' : 'People have responded to your answers. They will also appear in your daily introductions, so you never need to pay to meet someone who likes you. Plus just shows you now.'),
    ...(d.items.length ? d.items.map((i) => i.plus ? plusNote(i) : h('div', { class: 'card' }, h('div', { class: 'mute small' }, `Someone, ${i.age}, ${i.city} · replying to "${i.q}"`), h('p', {}, '"' + i.note + '"'))) : [h('div', { class: 'card' }, h('p', { class: 'mute' }, 'No notes waiting. When someone responds to one of your answers, it shows up here.'))]),
    d.plus || !d.items.length ? null : h('a', { class: 'btn', href: '#plus' }, 'See who they are with Plus')));
}
function plusNote(i) { const p = i.profile; let sel = p.answers[0].q; const t = h('textarea', { placeholder: 'Reply to one of their answers to match' });
  return h('div', { class: 'card' }, h('div', { class: 'row' }, avatar({ id: p.id, name: p.name }), h('div', {}, h('h3', { style: 'margin:0' }, `${p.name}, ${p.age}`), h('div', { class: 'mute small' }, `${p.role || ''} · ${p.city}`))),
    h('p', {}, '"' + i.note + '" ', h('span', { class: 'mute small' }, `(on "${i.q}")`)), p.bio ? h('p', { class: 'mute' }, p.bio) : null,
    h('select', { onchange: (e) => (sel = e.target.value) }, p.answers.map((a) => h('option', { value: a.q }, `${a.qText} ${a.a}`))), t,
    h('button', { style: 'margin-top:10px', onclick: async () => { const r = await api('POST', '/api/notes', { to: p.id, q: sel, text: t.value }); if (!r.ok) return toast(r.data.error); toast("It's a match!"); go('match-' + r.data.matchId); } }, 'Send note and match')); }

// ---------- matches / chat ----------
async function matches() {
  mount(shell('matches', h('p', { class: 'mute' }, 'Loading...')));
  const r = await api('GET', '/api/matches'); const list = r.data.matches || [];
  mount(shell('matches', h('h2', {}, 'Your matches'), h('p', { class: 'mute' }, 'Say hello within 72 hours. After that the match closes so nobody is left waiting.'),
    ...(list.length ? list.map((m) => h('a', { href: '#match-' + m.id, style: 'text-decoration:none;color:inherit' }, h('div', { class: 'card row between' }, h('div', { class: 'row' }, avatar(m.partner), h('div', {}, h('b', {}, `${m.partner.name}, ${m.partner.age}`), h('div', { class: 'mute small' }, m.last ? m.last.slice(0, 60) : m.status === 'active' ? 'Say hello first. ' + timeLeft(m.expiresAt) : '')))
      , m.status !== 'active' ? h('span', { class: 'chip' }, m.status) : m.waiting ? h('span', { class: 'chip acc' }, timeLeft(m.expiresAt)) : null))) : [h('div', { class: 'card' }, h('p', { class: 'mute' }, 'No matches yet. Send a thoughtful note on the Today tab.'))])));
}
async function chat(id) {
  const draw = async (keepScroll) => {
    const r = await api('GET', '/api/matches/' + id); if (!r.ok) return go('matches'); const m = r.data; const p = m.profile; const active = m.status === 'active';
    const input = h('input', { id: 'msg', placeholder: 'Write a message', maxlength: 1000, autocomplete: 'off' });
    const sendIt = async () => { const b = input.value.trim(); if (!b) return; const rr = await api('POST', `/api/matches/${id}/messages`, { body: b }); if (!rr.ok) return toast(rr.data.error); input.value = ''; draw(); };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && sendIt());
    const node = shell('matches', h('div', { class: 'row between' }, h('a', { href: '#matches' }, '← Matches'), h('span', { class: 'mute small' }, m.waiting && active ? timeLeft(m.expiresAt) + ' to say hello' : '')),
      h('div', { class: 'card' }, h('div', { class: 'row' }, avatar({ ...p, hasPhoto: p.hasPhoto }, true), h('div', {}, h('h3', { style: 'margin:0' }, `${p.name}, ${p.age}`), h('div', { class: 'mute small' }, `${p.role || ''} · ${p.city}`), h('div', {}, p.verified ? h('span', { class: 'chip ok' }, '✓ eLitmus verified') : null, p.demo ? h('span', { class: 'chip demo' }, 'Fictional demo profile') : null))),
        p.bio ? h('p', { class: 'mute' }, p.bio) : null, p.hasPhoto ? null : h('p', { class: 'mute small' }, 'Photo unlocked, but this person has not added one.')),
      h('div', { class: 'chat' }, m.messages.map((x) => h('div', { class: 'msg' + (x.system ? ' sys' : x.mine ? ' me' : '') }, x.body))),
      active ? h('div', { class: 'composer' }, input, h('button', { onclick: sendIt }, 'Send')) : h('p', { class: 'mute', style: 'text-align:center' }, m.status === 'expired' ? 'This match expired because nobody said hello in time.' : 'This conversation is closed.'),
      h('div', { class: 'row small' }, active ? h('button', { class: 'link', onclick: async () => { await api('POST', `/api/matches/${id}/close`); toast('Closed kindly'); draw(); } }, 'Close kindly') : null,
        h('button', { class: 'link', onclick: async () => { const r = await ask('Report and block', 'This person will be blocked and our team will review. Add details if you can.'); if (r == null) return; await api('POST', '/api/report', { target: p.id, reason: r || 'unspecified' }); toast('Reported and blocked'); go('matches'); } }, 'Report / block')));
    mount(node); if (!keepScroll) window.scrollTo(0, document.body.scrollHeight);
    clearInterval(poll); if (active) poll = setInterval(async () => { const q = await api('GET', '/api/matches/' + id); if (q.ok && q.data.messages.length !== m.messages.length) draw(); }, 4000);
  }; draw();
}

// ---------- me / plus / legal ----------
function meTab() {
  mount(shell('me', h('h2', {}, me.name), h('p', { class: 'mute' }, `${me.age} · ${me.city} · ${intentLabel(me.intent)}`),
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('b', {}, 'Tandem Plus'), me.plus ? h('span', { class: 'chip ok' }, 'Active until ' + new Date(me.plusUntil).toLocaleDateString()) : h('a', { class: 'btn', href: '#plus' }, 'See Plus'))),
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => profile(false) }, 'Edit profile'), h('button', { class: 'ghost', onclick: () => go('legal') }, 'Safety & legal'))),
    h('div', { class: 'card' }, h('h3', {}, 'Your data'), h('p', { class: 'mute small' }, 'Under India\'s DPDP Act you can access, export and erase your data at any time.'),
      h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: async () => { const r = await api('GET', '/api/export'); const w = h('pre', { style: 'white-space:pre-wrap;font-size:.75rem;max-height:240px;overflow:auto;background:var(--soft);padding:10px;border-radius:10px' }, JSON.stringify(r.data, null, 1)); document.querySelector('.wrap').append(w); } }, 'View my data'),
        h('button', { class: 'ghost', style: 'color:#b3261e', onclick: async () => { const r = await ask('Delete account', 'This permanently erases your profile, notes and messages. It cannot be undone. Press Submit to confirm.'); if (r == null) return; await api('DELETE', '/api/account'); me = null; location.hash = ''; boot(); } }, 'Delete account'))),
    h('button', { class: 'ghost block', onclick: async () => { await api('POST', '/api/logout'); me = null; location.hash = ''; boot(); } }, 'Sign out')));
}
function plus() {
  mount(shell('me', h('h2', {}, 'Tandem Plus'),
    h('p', { class: 'mute' }, 'Free is a complete experience: you can always meet, match and chat. Plus is for people who want to move a little faster. We will never charge to reply to a match.'),
    h('div', { class: 'card' }, h('table', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Free'), h('th', {}, 'Plus')),
      ...[['Introductions per day', '3', '8'], ['Notes per day', '2', 'Unlimited'], ['See who noted you', 'After they appear in your intros', 'Instantly, and match back'], ['Matches, chat, safety, verification', 'Always free', 'Always free']].map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))),
    ...Object.entries(cfg.plans).map(([k, p], i) => h('div', { class: 'plan' + (i ? ' best' : '') }, h('div', { class: 'row between' }, h('div', {}, h('b', {}, p.label), h('div', { class: 'mute small' }, 'GST included · cancel anytime')), h('div', { class: 'big' }, '₹' + p.inr)),
      h('button', { class: 'block', style: 'margin-top:10px', disabled: me.plus && false, onclick: async () => { const r = await api('POST', '/api/checkout', { plan: k }); if (!r.ok) return toast(r.data.error); me = await (await fetch('/api/me')).json(); toast('Plus is active (demo checkout, no real charge)'); go('today'); route(); } }, 'Choose this plan'))),
    h('p', { class: 'mute small' }, 'Demo checkout: no real payment is taken. Production uses Razorpay (UPI, cards, netbanking).')));
}
function legal() {
  mount(shell('me', h('div', { class: 'legal' }, h('h2', {}, 'Safety, Terms & Privacy'),
    h('p', { class: 'mute' }, 'Plain-language summary. This is a product prototype, so have counsel review before launch.'),
    h('h3', {}, 'Who can use Tandem'), h('p', {}, 'Adults aged 18 and over only. We check date of birth at sign-up and remove accounts we believe belong to minors.'),
    h('h3', {}, 'Safety rules'), h('ul', {},
      h('li', {}, 'Be honest about who you are. Fake profiles, impersonation and romance scams lead to a permanent ban.'), h('li', {}, 'No harassment, hate, sexual content, solicitation or requests for money. Phone numbers and links are blocked in the first messages of a match.'), h('li', {}, 'Report or block anyone at any time. Reports are reviewed by our team, and blocked people can never see or contact you.'), h('li', {}, 'Meet in public places, tell a friend, and never send money to someone you have not met.')),
    h('h3', {}, 'Privacy (DPDP Act, 2023)'), h('ul', {}, h('li', {}, 'We collect only what the service needs: your profile, answers, notes, messages and payment status.'), h('li', {}, 'Consent is specific to Tandem. Data you gave eLitmus for hiring is never used here without your fresh, separate opt-in.'), h('li', {}, 'Photos are shown only to people you match with.'), h('li', {}, 'You can view, export and erase your data from Me at any time. Erasure removes your messages and notes.'), h('li', {}, 'We do not sell personal data or share it with advertisers.')),
    h('h3', {}, 'Grievance officer'), h('p', {}, 'Complaints about content or accounts are acknowledged within 24 hours and resolved within 15 days, as required under the IT (Intermediary Guidelines) Rules, 2021. Contact: grievance@tandem.example (replace with a real address before launch).'),
    h('h3', {}, 'Payments'), h('p', {}, 'Plus is a digital service; prices include GST. Payments are handled by a licensed payment gateway; we never store card details.'),
    h('p', {}, h('a', { href: '#' + (me ? 'me' : '') }, '← Back')))));
}

// ---------- router ----------
async function route() {
  clearInterval(poll); const hash = location.hash.slice(1);
  if (hash === 'legal') return me ? legal() : (landing(), void 0) || legal();
  if (!me) return landing();
  if (!me.onboarded) return profile(true);
  const [k, id] = hash.split('-');
  if (k === 'inbox') return inbox(); if (k === 'matches') return matches(); if (k === 'match' && id) return chat(Number(id));
  if (k === 'me') return meTab(); if (k === 'plus') return plus(); return today();
}
async function boot() {
  if (!cfg) cfg = (await api('GET', '/api/config')).data;
  const r = await api('GET', '/api/me'); me = r.ok ? r.data : null;
  if (me?.onboarded) { const ib = await api('GET', '/api/inbox'); shell.inboxN = ib.ok ? ib.data.items.length : 0; }
  route();
}
window.addEventListener('hashchange', route);
boot();
