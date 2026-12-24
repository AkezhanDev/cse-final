(() => {
'use strict';
const D = window.DATA, BASE = window.VIDEO_BASE || {}, main = document.getElementById('main'), nav = document.getElementById('nav');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bold = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b>$1</b>');
const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return n + ' ' + (x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c); };
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const DAY = 864e5, MOCK_SEC = 6000, PASS = 5;

// ---------- справочники ----------
const T = {}, V = {}, Q = {};
for (const d of D.days) {
  for (const t of d.topics) { T[t.id] = t; t.day = d; t.v.forEach((v, i) => { V[v.id] = Object.assign(v, { topic: t, i }); }); t.test.forEach((q) => { Q[q.id] = q; q.tp = t.id; }); }
  d.final.forEach((q) => { Q[q.id] = q; });
}
for (const m in D.mocks) D.mocks[m].forEach((q) => { Q[q.id] = q; });
D.checks = D.checks || [];
for (const c of D.checks) c.q.forEach((q) => { Q[q.id] = q; });
const topicList = D.days.flatMap((d) => d.topics).filter((t) => t.ready);
const src = (v) => (BASE[v.topic.day.n] || 'v/') + v.f;
const poster = (v) => 'v/' + v.id + '.jpg';

// ---------- прогресс: только в этом браузере ----------
const KEY = 'cse-final-v1';
let S;
const fresh = () => ({ seen: {}, pos: {}, test: {}, wrong: {}, run: {}, ru: false, last: null });
const load = () => { try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = fresh(); } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* хранилище закрыто: страница работает без памяти */ } };
load();
const seen = (t) => t.v.length > 0 && t.v.every((v) => S.seen[v.id]);
const passed = (t) => S.test[t.id] && S.test[t.id].best >= PASS;
const due = () => Object.keys(S.wrong).filter((id) => Q[id] && S.wrong[id] <= Date.now());
const allWrong = () => Object.keys(S.wrong).filter((id) => Q[id]);
// ошибка возвращается на следующий день и уходит, только когда ответ верный не в день ошибки
function note(id, ok) {
  if (!ok) S.wrong[id] = today() + DAY;
  else if (S.wrong[id] && S.wrong[id] <= Date.now()) delete S.wrong[id];
}
function nextStep() {
  for (const d of D.days) {
    for (const t of d.topics) { if (!t.ready) continue; if (!seen(t)) return { t, kind: 'video' }; if (!S.test[t.id]) return { t, kind: 'test' }; }
    if (d.ready && !S.test['d' + d.n + 'f']) return { d, kind: 'final' };
  }
  return null;
}

// ---------- разметка ----------
let tick = null, leave = null;
// закрыть загрузку видео: иначе видео с прошлых страниц держат соединение и новое зависает
function drop(v) { v.pause(); v.removeAttribute('src'); v.load(); }
function show(html, title) { main.querySelectorAll('video').forEach(drop); main.innerHTML = html; document.title = (title ? title + ' · ' : '') + 'К финалу'; }
function paintNav(at) {
  const w = due().length;
  nav.innerHTML = [['', 'Дни'], ['mistakes', 'Ошибки' + (w ? `<b>${w}</b>` : '')], ['mock', 'Экзамен'], ['search', 'Поиск']]
    .map(([h, n]) => `<a href="#/${h}"${h === at ? ' class="on" aria-current="page"' : ''}>${n}</a>`).join('');
}
const on = (sel, ev, f) => main.querySelectorAll(sel).forEach((e) => e.addEventListener(ev, f));

function home() {
  const n = nextStep(), w = due().length, any = Object.keys(S.seen).length + Object.keys(S.test).length;
  let h = `<h1>Видео, тест, разбор ошибок</h1><p class="mut gap">Каждая тема: до пяти минут видео и шесть вопросов на английском, как на экзамене.</p>`;
  if (n) {
    const t = n.t, v = t && (t.v.find((x) => !S.seen[x.id]) || t.v[0]);
    const href = n.kind === 'video' ? '#/t/' + t.id : n.kind === 'test' ? '#/test/' + t.id : '#/final/' + n.d.n;
    h += `<div class="next">${t ? `<img src="${poster(v)}" alt="">` : ''}<div><div class="mut sm">${any ? 'Дальше' : 'Начни отсюда'}: день ${t ? t.day.n + ', тема ' + t.n : n.d.n}</div>
      <h2>${esc(t ? t.tr : 'Итоговый тест дня: 30 вопросов')}</h2><div class="row gap"><a class="btn main" href="${href}">${n.kind === 'video' ? 'Смотреть видео' : n.kind === 'test' ? 'Пройти 6 вопросов' : 'Начать тест'}</a>
      ${w ? `<a class="btn" href="#/mistakes">Повторить ошибки: ${w}</a>` : ''}</div></div></div>`;
  }
  h += `<h2 class="gapl">Дни</h2><div class="days">` + D.days.map((d) => {
    const r = d.topics.filter((t) => t.ready), done = r.filter((t) => seen(t) && S.test[t.id]).length;
    const f = S.test['d' + d.n + 'f'];
    return r.length ? `<a class="day" href="#/day/${d.n}"><span class="n">${d.n}</span><span><span class="t">${esc(d.title[0])}</span><br><span class="mut sm">Модули ${d.mod}${d.ready ? '' : ` · готово тем: ${r.length} из ${d.topics.length}`}${f ? ` · итог дня ${f.best} из 30` : ''}</span><span class="bar" style="display:block"><i style="width:${done / d.topics.length * 100}%"></i></span></span><span class="cnt">${done}/${d.topics.length}</span></a>`
      : `<div class="day off"><span class="n">${d.n}</span><span><span class="t">${esc(d.title[0])}</span><br><span class="mut sm">Модули ${d.mod} · скоро</span></span><span></span></div>`;
  }).join('') + `</div>`;
  h += `<h2 class="gapl" id="checks">Чекпоинты</h2><p class="mut">По словам преподавателя, финал будет такой же, как чекпоинты. Проходи после дней, которые указаны в строке.</p><div class="days">` + D.checks.map(checkRow).join('') + `</div>`;
  show(h);
}

const checkRow = (c) => { const r = S.test['cp' + c.n], u = validRun(S.run['cp' + c.n]); return `<a class="day" href="#/check/${c.n}"><span class="n">${c.n}</span><span><span class="t">${esc(c.tr)}</span><br><span class="mut sm">Модули ${c.mod} · после дня ${c.day}${u ? ' · начат' : ''}</span></span><span class="cnt">${r ? `${r.best} из ${c.q.length}` : plural(c.q.length, 'вопрос', 'вопроса', 'вопросов')}</span></a>`; };
function dayPage(n) {
  const d = D.days[n - 1]; if (!d) return home();
  const f = S.test['d' + n + 'f'];
  let h = `<p class="mut sm"><a href="#/">Все дни</a> · Модули ${d.mod}</p><h1>День ${n}. ${esc(d.title[0])}</h1><p class="en">${esc(d.title[1])}</p><div class="cards">` + d.topics.map((t) => {
    const r = S.test[t.id], len = t.v.reduce((a, v) => a + v.d, 0);
    const body = `<span class="pic">${t.v.length ? `<img loading="lazy" src="${poster(t.v[0])}" alt=""><span class="len">${t.v.length > 1 ? '2 части · ' : ''}${mmss(len)}</span>` : ''}</span><span class="bd"><span class="mut sm">Тема ${t.n}</span><span class="t">${esc(t.tr)}</span><span class="en">${esc(t.t)}</span><span class="tags">${!t.ready ? '<span class="tag">скоро</span>' : `${seen(t) ? '<span class="tag ok">посмотрел</span>' : ''}${r ? `<span class="tag ${r.best >= PASS ? 'ok' : 'bad'}">тест ${r.best} из ${t.test.length}</span>` : ''}`}</span></span>`;
    return t.ready ? `<a class="card" href="#/t/${t.id}">${body}</a>` : `<div class="card off">${body}</div>`;
  }).join('') + `</div>`;
  h += `<div class="next" style="grid-template-columns:1fr"><div><h2>Итоговый тест дня</h2><p class="mut gap">${d.ready ? '30 вопросов по всем темам. В конце список слабых тем.' + (f ? ` Лучший результат: ${f.best} из 30.` : '') : 'Откроется, когда будут готовы все темы дня.'}</p>${d.ready ? `<div class="row gap"><a class="btn main" href="#/final/${n}">${S.run['d' + n + 'f'] ? 'Продолжить тест' : 'Начать тест'}</a></div>` : ''}</div></div>`;
  const ck = D.checks.filter((c) => c.day === n);
  if (ck.length) h += `<h2 class="gapl">${ck.length > 1 ? 'Чекпоинты' : 'Чекпоинт'} после этого дня</h2><div class="days">${ck.map(checkRow).join('')}</div>`;
  show(h, 'День ' + n);
}

function player(el, v, at, auto) {
  el.src = src(v); el.poster = poster(v); let last = 0;
  el.addEventListener('loadedmetadata', () => { const p = at != null ? at : (S.pos[v.id] || 0); if (p > 0 && p < el.duration - 3) el.currentTime = p; if (auto) el.play().catch(() => {}); }, { once: true });
  el.addEventListener('error', () => { if (el.isConnected && !el.nextElementSibling?.classList.contains('verr')) el.insertAdjacentHTML('afterend', '<p class="verr" style="color:var(--red);margin-top:8px">Видео не загрузилось. Проверь интернет и обнови страницу.</p>'); });
  el.addEventListener('timeupdate', () => {
    if (!el.hasAttribute('src') || Math.abs(el.currentTime - last) < 3) return; last = el.currentTime; S.pos[v.id] = Math.floor(last);
    if (el.duration && last > el.duration * 0.9 && !S.seen[v.id]) { S.seen[v.id] = Date.now(); el.dispatchEvent(new Event('seen')); } save();
  });
  el.addEventListener('ended', () => { S.pos[v.id] = 0; if (!S.seen[v.id]) S.seen[v.id] = Date.now(); save(); el.dispatchEvent(new Event('seen')); });
}

// строка шпоры: английский, под ним русский
const enru = ([a, b]) => `<li><span lang="en">${bold(a)}</span><span class="ru">${bold(b)}</span></li>`;

function topicPage(id, vid, at) {
  const t = T[id]; if (!t || !t.ready) return home();
  let v = V[vid] && V[vid].topic === t ? V[vid] : (t.v.find((x) => !S.seen[x.id]) || t.v[0]);
  const i = topicList.indexOf(t), nx = topicList[i + 1];
  show(`<p class="mut sm"><a href="#/">Все дни</a> · <a href="#/day/${t.day.n}">День ${t.day.n}</a> · Тема ${t.n}</p><h1>${esc(t.tr)}</h1><p class="en">${esc(t.t)}</p>
  ${t.v.length > 1 ? `<div class="parts">${t.v.map((x) => `<button class="btn" data-p="${x.id}">Часть ${x.i + 1} · ${mmss(x.d)}</button>`).join('')}</div>` : '<div class="gap"></div>'}
  <video controls playsinline preload="metadata"></video>
  <div class="row gap"><a class="btn main" href="#/test/${id}">${S.run[id] ? 'Продолжить тест' : 'Пройти тест: 6 вопросов'}</a><button class="btn" id="mark"></button>${nx ? `<a class="btn" href="#/t/${nx.id}">Следующая тема</a>` : ''}</div>
  <details class="tip"><summary>Шпора: повторить за минуту</summary>
    <h3>Key points <i>Главное</i></h3><ul>${t.tip.sum.map(enru).join('')}</ul>
    ${t.tip.pairs.length ? `<h3>Don’t confuse <i>Не путай</i></h3><ul>${t.tip.pairs.map(([a, b, x, y]) => `<li><strong>${esc(a)} ≠ ${esc(b)}</strong><span lang="en">${bold(x)}</span><span class="ru">${bold(y)}</span></li>`).join('')}</ul>` : ''}
    ${t.tip.traps.length ? `<h3>Exam traps <i>Ловушки</i></h3><ul>${t.tip.traps.map(enru).join('')}</ul>` : ''}
  </details>
  <details><summary>Термины в видео: ${t.terms.length}</summary><ul class="terms">${t.terms.map(([n, vv, s]) => `<li><button class="tm" data-v="${vv}" data-s="${s}"><i>${t.v.length > 1 ? 'ч' + (V[vv].i + 1) + ' ' : ''}${mmss(s)}</i><span>${esc(n)}</span></button></li>`).join('')}</ul></details>
`, t.tr);
  let el = main.querySelector('video');
  const mark = main.querySelector('#mark');
  const paint = () => { mark.textContent = S.seen[v.id] ? 'Посмотрел ✓' : 'Отметить: посмотрел'; on2(); };
  const on2 = () => main.querySelectorAll('[data-p]').forEach((b) => { const o = b.dataset.p === v.id; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
  const put = (nv, s, auto) => { const e = document.createElement('video'); e.controls = true; e.playsInline = true; e.preload = 'metadata'; drop(el); el.replaceWith(e); el = e; v = nv; player(e, nv, s, auto); e.addEventListener('seen', paint); paint(); };
  put(v, at, at != null);
  mark.onclick = () => { if (S.seen[v.id]) delete S.seen[v.id]; else S.seen[v.id] = Date.now(); save(); paint(); };
  on('[data-p]', 'click', (e) => put(V[e.currentTarget.dataset.p], null, false));
  on('.tm', 'click', (e) => { const b = e.currentTarget, s = Math.max(0, +b.dataset.s - 1); if (b.dataset.v === v.id) { el.currentTime = s; el.play().catch(() => {}); } else put(V[b.dataset.v], s, true); el.scrollIntoView({ block: 'center' }); });
}

// ---------- тесты ----------
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const newRun = (ids, mix) => ({ ids: mix ? shuffle(ids.slice()) : ids.slice(), perm: ids.map(() => shuffle([0, 1, 2, 3])), ans: ids.map(() => -1), i: 0 });
const ruBtn = () => `<button class="btn" id="ru" aria-pressed="${S.ru}">${S.ru ? 'Скрыть перевод' : 'Показать перевод'}</button>`;
const right = (r, i) => r.ans[i] >= 0 && r.perm[i][r.ans[i]] === Q[r.ids[i]].a;
const validRun = (r) => r && r.ids && r.ids.length && r.ids.every((x) => Q[x]);

// тест с объяснением сразу после ответа: тема, конец дня, «мои ошибки»
function quiz(key, ids, o) {
  let r = validRun(S.run[key]) ? S.run[key] : (S.run[key] = newRun(ids, o.mix)); save();
  const draw = () => {
    const i = r.i, q = Q[r.ids[i]], a = r.ans[i], done = a >= 0, ok = right(r, i);
    show(`<div class="qh"><p class="mut sm">${o.crumb}</p><div class="row">${ruBtn()}</div></div>
    <div class="prog" role="img" aria-label="Вопрос ${i + 1} из ${r.ids.length}">${r.ids.map((_, k) => `<i class="${k === i && !done ? 'cur' : r.ans[k] < 0 ? '' : right(r, k) ? 'ok' : 'bad'}"></i>`).join('')}</div>
    <p class="mut sm">Вопрос ${i + 1} из ${r.ids.length}</p><h1 class="q" lang="en">${esc(q.q)}</h1>${S.ru ? `<span class="ru">${esc(q.qr)}</span>` : ''}
    <div class="opts">${r.perm[i].map((p, k) => `<button class="opt${done ? (p === q.a ? ' good' : k === a ? ' wrong' : '') : ''}" data-k="${k}"${done ? ' disabled' : ''}><b>${'ABCD'[k]}</b><span lang="en">${esc(q.o[p])}${S.ru && q.or ? `<span class="ru" lang="ru">${esc(q.or[p])}</span>` : ''}</span></button>`).join('')}</div>
    ${done ? `<div class="exp ${ok ? 'good' : 'bad'}" role="status"><h2>${ok ? 'Верно' : 'Неверно. Верный ответ: ' + 'ABCD'[r.perm[i].indexOf(q.a)]}</h2><p lang="en">${esc(q.e)}</p><p class="ru">${esc(q.er)}</p><div id="clip"></div></div>
    <div class="row gap stick">${q.see ? `<button class="btn" id="see">Пересмотреть это место</button>` : ''}<button class="btn main" id="go">${i + 1 < r.ids.length ? 'Дальше' : 'Итог'}</button></div>` : ''}`, o.title);
    main.querySelector('#ru').onclick = () => { S.ru = !S.ru; save(); draw(); };
    on('.opt:not([disabled])', 'click', (e) => { r.ans[i] = +e.currentTarget.dataset.k; note(q.id, right(r, i)); save(); paintNav(o.nav); draw(); main.querySelector('.exp').scrollIntoView({ block: 'nearest' }); main.querySelector('#go').focus({ preventScroll: true }); });
    if (!done) return;
    main.querySelector('#go').onclick = () => { if (i + 1 < r.ids.length) { r.i++; save(); draw(); scrollTo(0, 0); } else finish(); };
    const see = main.querySelector('#see');
    if (see) see.onclick = () => { const [vid, s] = q.see, v = V[vid], box = main.querySelector('#clip'); see.remove(); const e = document.createElement('video'); e.controls = true; e.playsInline = true; box.innerHTML = `<p class="mut sm" style="margin-top:12px">День ${v.topic.day.n}, тема ${v.topic.n}, с ${mmss(s)}</p>`; box.append(e); player(e, v, Math.max(0, s - 1), true); e.scrollIntoView({ block: 'center' }); };
  };
  const finish = () => {
    const n = r.ids.length, good = r.ids.filter((_, i) => right(r, i)).length, bad = r.ids.map((id, i) => i).filter((i) => !right(r, i));
    if (o.store) { const p = S.test[o.store] || { best: 0, n: 0 }; S.test[o.store] = { best: Math.max(p.best, good), last: good, n: p.n + 1, at: Date.now() }; }
    delete S.run[key]; save(); paintNav(o.nav);
    let weak = '';
    if (o.weak) {
      const m = {}; r.ids.forEach((id, i) => { const t = Q[id].tp; (m[t] = m[t] || [0, 0])[1]++; if (!right(r, i)) m[t][0]++; });
      const l = Object.entries(m).filter(([, x]) => x[0]).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]);
      weak = l.length ? `<h2 class="gapl">Слабые темы: пересмотри в этом порядке</h2><div class="days">${l.map(([t, x]) => `<a class="day" href="#/t/${t}"><span class="n">${T[t].n}</span><span class="t">${esc(T[t].tr)}</span><span class="cnt">ошибок ${x[0]} из ${x[1]}</span></a>`).join('')}</div>` : '';
    }
    show(`<p class="mut sm">${o.crumb}</p><div class="score">${good} из ${n}</div><h1 class="gap">${good === n ? 'Всё верно' : o.mist ? 'Неверные вернутся завтра' : plural(bad.length, 'ошибка вернётся', 'ошибки вернутся', 'ошибок вернутся') + ' завтра в «Ошибки»'}</h1>
    <div class="row gap">${o.after(good)}</div>${weak}${review(r, bad)}`, o.title);
    on('[data-again]', 'click', () => route()); scrollTo(0, 0);
  };
  draw();
}
function review(r, bad) {
  return bad.length ? `<h2 class="gapl">Разбор ошибок</h2><div class="list">${bad.map((i) => { const q = Q[r.ids[i]], a = r.ans[i]; return `<div class="item"><p lang="en"><strong>${esc(q.q)}</strong></p><span class="ru">${esc(q.qr)}</span><p class="w">${a >= 0 ? 'Твой ответ: ' + esc(q.o[r.perm[i][a]]) : 'Без ответа'}</p><p class="a">Верно: ${esc(q.o[q.a])}</p><p class="gap sm" lang="en">${esc(q.e)}</p><span class="ru">${esc(q.er)}</span>${q.see ? `<p class="gap"><a href="#/t/${V[q.see[0]].topic.id}/${q.see[0]}/${Math.max(0, q.see[1] - 1)}">Пересмотреть это место: день ${V[q.see[0]].topic.day.n}, ${mmss(q.see[1])}</a></p>` : ''}</div>`; }).join('')}</div>` : '';
}
function topicTest(id) {
  const t = T[id]; if (!t || !t.ready) return home(); const nx = topicList[topicList.indexOf(t) + 1];
  const lastOfDay = t.day.ready && t.day.topics[t.day.topics.length - 1] === t;
  quiz(id, t.test.map((q) => q.id), { store: id, nav: '', title: 'Тест: ' + t.tr, crumb: `<a href="#/day/${t.day.n}">День ${t.day.n}</a> · <a href="#/t/${id}">${esc(t.tr)}</a>`,
    after: (g) => (g < PASS ? `<a class="btn main" href="#/t/${id}">Пересмотреть видео</a><button class="btn" data-again>Пройти ещё раз</button>` : '') + (lastOfDay ? `<a class="btn${g >= PASS ? ' main' : ''}" href="#/final/${t.day.n}">Итоговый тест дня</a>` : nx ? `<a class="btn${g >= PASS ? ' main' : ''}" href="#/t/${nx.id}">Следующая тема</a>` : '') });
}
function finalTest(n) {
  const d = D.days[n - 1]; if (!d || !d.ready) return home();
  quiz('d' + n + 'f', d.final.map((q) => q.id), { store: 'd' + n + 'f', mix: true, weak: true, nav: '', title: 'Итог дня ' + n, crumb: `<a href="#/day/${n}">День ${n}</a> · Итоговый тест`,
    after: () => `<a class="btn main" href="#/day/${n}">К темам дня</a><button class="btn" data-again>Пройти ещё раз</button>` });
}
function checkTest(n) {
  const c = D.checks[n - 1]; if (!c) return home(); const nx = D.checks[n];
  quiz('cp' + n, c.q.map((q) => q.id), { store: 'cp' + n, mix: true, nav: '', title: 'Чекпоинт ' + n, crumb: `<a href="#/">Все дни</a> · Чекпоинт ${n}: ${esc(c.tr)}`,
    after: () => `<a class="btn main" href="#/">К дням</a><button class="btn" data-again>Пройти ещё раз</button>${nx ? `<a class="btn" href="#/check/${nx.n}">Чекпоинт ${nx.n}</a>` : ''}` });
}
function mistakes(all) {
  const d = due(), w = allWrong();
  if (all || (d.length && all !== null)) {
    if (validRun(S.run.mist)) return go(); if (!(all ? w : d).length) return mistakes(null); return go();
  }
  function go() { quiz('mist', all ? w : d, { mix: true, mist: true, nav: 'mistakes', title: 'Мои ошибки', crumb: 'Мои ошибки', after: () => `<a class="btn main" href="#/">К дням</a>` }); }
  delete S.run.mist;
  const byT = {}; w.forEach((id) => { const t = Q[id].tp || 'm'; byT[t] = (byT[t] || 0) + 1; });
  show(`<h1>Мои ошибки</h1><p class="mut gap">${w.length ? `Сегодня повторять нечего. Завтра и позже вернётся: ${w.length}. Вопрос уйдёт из списка, когда ответишь верно на следующий день или позже.` : 'Пока пусто. Сюда попадут вопросы, на которые ответишь неверно, и будут возвращаться, пока не ответишь правильно.'}</p>
  <div class="row gap">${w.length ? '<a class="btn main" href="#/mistakes/all">Повторить все сейчас</a>' : '<a class="btn main" href="#/">К дням</a>'}</div>
  ${w.length ? `<h2 class="gapl">Где ошибок больше</h2><div class="days">${Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([t, k]) => (T[t] ? `<a class="day" href="#/t/${t}"><span class="n">${T[t].day.n}</span><span class="t">${esc(T[t].tr)}</span><span class="cnt">${k}</span></a>` : `<div class="day"><span class="n">10</span><span class="t">Чекпоинты и экзамены</span><span class="cnt">${k}</span></div>`)).join('')}</div>` : ''}`, 'Мои ошибки');
}

// ---------- пробный экзамен: на время, ответы в конце ----------
const MOCK = { C: ['Экзамен 1', 'Короткие прямые вопросы. Начни с него.'], A: ['Экзамен 2', 'Сложнее: ситуации подлиннее.'], B: ['Экзамен 3', 'Сложнее, для закрепления.'], D: ['Экзамен 4', 'Короткие вопросы, ближе всего к чекпоинтам. Реши после первого.'] };
function mockList() {
  show(`<h1>Пробный экзамен</h1><p class="mut gap">40 вопросов, 100 минут, ответы и объяснения только в конце. Цель: 40 из 40.</p><div class="cards">${Object.keys(MOCK).map((m) => {
    const r = S.test['m' + m], u = validRun(S.run['m' + m]); return `<div class="card"><div class="bd"><span class="t" style="font-size:20px">${MOCK[m][0]}</span><span class="mut">${MOCK[m][1]}</span><span class="tags">${r ? `<span class="tag ${r.best >= 36 ? 'ok' : 'bad'}">лучший ${r.best} из 40</span><span class="tag">последний ${r.last}</span>` : ''}</span><a class="btn main gap" href="#/mock/${m}">${u ? 'Продолжить' : r ? 'Пройти ещё раз' : 'Начать'}</a></div></div>`;
  }).join('')}</div>`, 'Пробный экзамен');
}
function mock(m) {
  if (!MOCK[m]) return mockList(); const key = 'm' + m;
  const r = validRun(S.run[key]) ? S.run[key] : (S.run[key] = Object.assign(newRun(D.mocks[m].map((q) => q.id), true), { left: MOCK_SEC, flag: {} })); save();
  let ask = false;
  const draw = () => {
    const i = r.i, q = Q[r.ids[i]], left = r.ans.filter((a) => a < 0).length;
    show(`<div class="qh"><p class="mut sm"><a href="#/mock">Пробные экзамены</a> · ${MOCK[m][0]}</p><span class="time" role="timer">${mmss(r.left)}</span></div>
    <p class="mut sm gap">Вопрос ${i + 1} из 40</p><h1 class="q" lang="en">${esc(q.q)}</h1>
    <div class="opts">${r.perm[i].map((p, k) => `<button class="opt${k === r.ans[i] ? ' sel' : ''}" data-k="${k}" aria-pressed="${k === r.ans[i]}"><b>${'ABCD'[k]}</b><span lang="en">${esc(q.o[p])}</span></button>`).join('')}</div>
    <div class="row gap stick"><button class="btn" id="prev"${i ? '' : ' disabled'}>Назад</button><button class="btn" id="fl" aria-pressed="${!!r.flag[i]}">${r.flag[i] ? 'Снять отметку' : 'Вернуться позже'}</button>${i < 39 ? '<button class="btn main" id="nx">Дальше</button>' : ''}</div>
    <div class="pal" role="group" aria-label="Вопросы">${r.ids.map((_, k) => `<button data-i="${k}" class="${r.ans[k] >= 0 ? 'has' : ''}${k === i ? ' cur' : ''}${r.flag[k] ? ' fl' : ''}" aria-label="Вопрос ${k + 1}${r.ans[k] >= 0 ? ', отвечен' : ''}${r.flag[k] ? ', отмечен' : ''}">${k + 1}</button>`).join('')}</div>
    <div class="row gap">${ask ? `<span>${left ? `Без ответа: ${left}. Завершить?` : 'Завершить экзамен?'}</span><button class="btn main" id="yes">Да, завершить</button><button class="btn" id="no">Нет</button>` : '<button class="btn" id="end">Завершить экзамен</button>'}</div>`, MOCK[m][0]);
    on('.opt', 'click', (e) => { r.ans[i] = +e.currentTarget.dataset.k; save(); draw(); });
    on('.pal button', 'click', (e) => { r.i = +e.currentTarget.dataset.i; save(); draw(); scrollTo(0, 0); });
    const b = (id, f) => { const e = main.querySelector('#' + id); if (e) e.onclick = f; };
    b('prev', () => { r.i--; save(); draw(); }); b('nx', () => { r.i++; save(); draw(); }); b('fl', () => { r.flag[i] = !r.flag[i]; save(); draw(); });
    b('end', () => { ask = true; draw(); }); b('no', () => { ask = false; draw(); }); b('yes', finish);
  };
  const finish = () => {
    clearInterval(tick); const good = r.ids.filter((_, i) => right(r, i)).length, bad = r.ids.map((_, i) => i).filter((i) => !right(r, i));
    r.ids.forEach((id, i) => note(id, right(r, i)));
    const p = S.test[key] || { best: 0, n: 0 }; S.test[key] = { best: Math.max(p.best, good), last: good, n: p.n + 1, at: Date.now() }; delete S.run[key]; save(); paintNav('mock');
    const md = {}; bad.forEach((i) => { const x = Q[r.ids[i]].mod; md[x] = (md[x] || 0) + 1; });
    show(`<p class="mut sm"><a href="#/mock">Пробные экзамены</a> · ${MOCK[m][0]}</p><div class="score">${good} из 40</div><h1 class="gap">${r.left <= 0 ? 'Время вышло. ' : ''}${good === 40 ? '40 из 40. Так держать' : 'Ошибки вернутся завтра в «Ошибки»'}</h1><p class="mut gap">Ушло времени: ${mmss(MOCK_SEC - r.left)}.${bad.length ? ' Повтори модули: ' + Object.entries(md).sort((a, b) => b[1] - a[1]).map(([x, k]) => `${x} (ошибок ${k})`).join(', ') + '.' : ''}</p><div class="row gap"><a class="btn main" href="#/mock">К экзаменам</a></div>${review(r, bad)}`, MOCK[m][0]);
    scrollTo(0, 0);
  };
  draw(); let t0 = Date.now();
  tick = setInterval(() => { const n = Date.now(); r.left -= Math.min(5, (n - t0) / 1000); t0 = n; const e = main.querySelector('.time'); if (e) e.textContent = mmss(r.left); if (r.left <= 0) return finish(); save(); }, 1000);
  leave = save;
}

// ---------- поиск и перенос прогресса ----------
const INDEX = topicList.flatMap((t) => t.terms.map(([n, v, s]) => ({ n, v, s, t, l: n.toLowerCase() })));
function search(q0) {
  show(`<h1>Поиск по терминам</h1><p class="mut gap">Введи термин, откроется видео с нужной секунды. Терминов: ${INDEX.length}.</p><div class="gap"><input type="search" id="s" placeholder="Например: phishing, ACL, RADIUS" aria-label="Термин" autocomplete="off" spellcheck="false" value="${esc(q0 || '')}"></div><div class="days" id="r" aria-live="polite"></div>`, 'Поиск');
  const inp = main.querySelector('#s'), out = main.querySelector('#r');
  const run = () => {
    const w = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) { out.innerHTML = ''; return; }
    const l = INDEX.filter((x) => w.every((k) => x.l.includes(k))).sort((a, b) => (b.l.startsWith(w[0]) - a.l.startsWith(w[0])) || a.l.length - b.l.length);
    const tp = topicList.filter((t) => w.every((k) => (t.t + ' ' + t.tr).toLowerCase().includes(k)));
    out.innerHTML = tp.slice(0, 5).map((t) => `<a class="day" href="#/t/${t.id}"><span class="n">${t.day.n}</span><span><span class="t">${esc(t.tr)}</span><br><span class="mut sm">Тема целиком</span></span><span></span></a>`).join('')
      + l.slice(0, 40).map((x) => `<a class="day" href="#/t/${x.t.id}/${x.v}/${Math.max(0, x.s - 1)}"><span class="n">${x.t.day.n}</span><span><span class="t">${esc(x.n)}</span><br><span class="mut sm">${esc(x.t.tr)}</span></span><span class="cnt">${mmss(x.s)}</span></a>`).join('') || '<p class="mut">Ничего не нашлось. Попробуй английское слово или его часть.</p>';
  };
  inp.oninput = run; run(); if (matchMedia('(hover:hover)').matches) inp.focus();
}
function progress(msg) {
  const code = btoa(unescape(encodeURIComponent(JSON.stringify({ seen: S.seen, pos: S.pos, test: S.test, wrong: S.wrong }))));
  show(`<h1>Перенести прогресс</h1><p class="mut gap">Прогресс хранится только в этом браузере. Чтобы продолжить на другом устройстве, скопируй код здесь и вставь его там.</p>
  <h2 class="gapl">1. Скопировать с этого устройства</h2><textarea class="gap" id="out" readonly aria-label="Код прогресса">${code}</textarea><div class="row gap"><button class="btn main" id="cp">Скопировать код</button></div>
  <h2 class="gapl">2. Вставить на новом устройстве</h2><textarea class="gap" id="in" aria-label="Вставь код"></textarea><div class="row gap"><button class="btn" id="im">Добавить прогресс</button><span id="ms" role="status">${msg || ''}</span></div>`, 'Перенести прогресс');
  const ms = main.querySelector('#ms');
  main.querySelector('#cp').onclick = async (e) => { try { await navigator.clipboard.writeText(code); } catch (x) { main.querySelector('#out').select(); document.execCommand('copy'); } e.target.textContent = 'Скопировано'; };
  main.querySelector('#im').onclick = () => {
    let o; try { o = JSON.parse(decodeURIComponent(escape(atob(main.querySelector('#in').value.trim())))); if (!o || typeof o.seen !== 'object') throw 0; } catch (x) { ms.textContent = 'Код не подошёл. Скопируй его целиком ещё раз.'; return; }
    const num = (x) => (Number.isFinite(+x) ? +x : 0);
    for (const k in o.seen) if (V[k]) S.seen[k] = S.seen[k] || num(o.seen[k]);
    for (const k in o.pos || {}) if (V[k] && !S.pos[k]) S.pos[k] = num(o.pos[k]);
    for (const k in o.wrong || {}) if (Q[k]) S.wrong[k] = S.wrong[k] ? Math.min(S.wrong[k], num(o.wrong[k])) : num(o.wrong[k]);
    for (const k in o.test || {}) if (/^(d\d(t\d|f)|m[ABCD]|cp[1-7])$/.test(k)) { const a = S.test[k], b = o.test[k] || {}; if (!a || num(b.at) > a.at) S.test[k] = { best: Math.max(a ? a.best : 0, num(b.best)), last: num(b.last), n: num(b.n), at: num(b.at) }; else a.best = Math.max(a.best, num(b.best)); }
    save(); paintNav(''); progress('Готово, прогресс добавлен.');
  };
}

// ---------- адреса ----------
function route() {
  if (tick) { clearInterval(tick); tick = null; } if (leave) { leave(); leave = null; }
  const [p, a, b, c] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  paintNav(['mistakes', 'mock', 'search'].includes(p) ? p : '');
  if (p === 'day') dayPage(+a); else if (p === 't') topicPage(a, b, c != null ? +c : null); else if (p === 'test') topicTest(a); else if (p === 'final') finalTest(+a);
  else if (p === 'check') checkTest(+a); else if (p === 'mistakes') mistakes(a === 'all'); else if (p === 'mock') a ? mock(a) : mockList(); else if (p === 'search') search(a); else if (p === 'progress') progress(); else home();
  scrollTo(0, 0);
}
addEventListener('hashchange', () => { route(); main.focus({ preventScroll: true }); });
addEventListener('storage', (e) => { if (e.key === KEY && !tick) load(); });
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|VIDEO/.test(e.target.tagName)) return;
  const k = '1234'.indexOf(e.key); if (k >= 0) { const o = main.querySelector(`.opt[data-k="${k}"]:not([disabled])`); if (o) o.click(); }
});
route();
})();
