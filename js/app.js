/* 数源数学 · 网页版主应用（SPA） */
(function () {
  'use strict';
  const D = window.DATA;
  const $ = (sel) => document.querySelector(sel);
  const app = $('#app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ===== 本地存储（学习数据/错题/掌握度）=====
  const Store = {
    k: { mastery: 'sy_web_mastery', mistakes: 'sy_web_mistakes', records: 'sy_web_records' },
    get(key, def) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} },
    mastery() { return this.get(this.k.mastery, {}); },
    setMastery(id, pct) { const m = this.mastery(); m[id] = Math.max(0, Math.min(100, pct)); this.set(this.k.mastery, m); },
    mistakes() { return this.get(this.k.mistakes, []); },
    addMistake(m) { const l = this.mistakes(); l.unshift(Object.assign({ id: 'm' + Date.now() + Math.random().toString(16).slice(2, 6), time: Date.now() }, m)); this.set(this.k.mistakes, l); },
    removeMistake(id) { this.set(this.k.mistakes, this.mistakes().filter(m => m.id !== id)); },
    clearMistakes() { this.set(this.k.mistakes, []); },
    records() { return this.get(this.k.records, []); },
    addRecord(r) { const l = this.records(); l.unshift(Object.assign({ id: 'r' + Date.now() + Math.random().toString(16).slice(2, 6), time: Date.now() }, r)); this.set(this.k.records, l.slice(0, 500)); }
  };

  // 输入防抖：搜索框每敲一个字都会全量重渲染，动画库还要重画 29 张缩略图
  function debounce(fn, ms) {
    let tm = null;
    return function () {
      const args = arguments, self = this;
      if (tm) clearTimeout(tm);
      tm = setTimeout(() => fn.apply(self, args), ms || 180);
    };
  }

  function toast(msg) {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  // ===== 路由 =====
  const NAV = [
    { group: '学习', items: [
      { id: 'home', icon: '⌂', name: '首页', title: '首页', mobile: true },
      { id: 'learn', icon: '▤', name: '知识库', title: '原理知识库', mobile: true },
      { id: 'anims', icon: '🎬', name: '动画库', title: '可视化动画库', mobile: true },
      { id: 'quiz', icon: '✎', name: '刷题', title: '专题刷题', mobile: true },
      { id: 'exam', icon: '◇', name: '真题', title: '高考真题 · 原理精讲', mobile: true }
    ]},
    { group: '工具', items: [
      { id: 'tools', icon: '∑', name: '数学工具', title: '数学工具' },
      { id: 'grapher', icon: '⌁', name: '函数绘制', title: '函数图像绘制器' },
      { id: 'solid3d', icon: '◈', name: '3D构造器', title: '3D 立体几何构造器' }
    ]},
    { group: '我的', items: [
      { id: 'records', icon: '▥', name: '学习记录', title: '学习记录' },
      { id: 'mistakes', icon: '⚑', name: '错题本', title: '原理型错题本', mobile: true },
      { id: 'teacher', icon: '▦', name: '教师端', title: '教师学情' }
    ]}
  ];
  const ALL = NAV.flatMap(g => g.items);
  let current = 'home';
  let state = {}; // 页面状态

  function renderNav() {
    const nav = $('#nav');
    nav.innerHTML = NAV.map(g =>
      '<div class="nav-group nav-desktop-only">' + g.group + '</div>' +
      g.items.map(it => '<div class="nav-item ' + (current === it.id ? 'active' : '') + (it.mobile ? ' nav-mobile-keep' : ' nav-desktop-only') + '" data-id="' + it.id + '">' +
        '<span class="nav-icon">' + it.icon + '</span><span>' + it.name + '</span></div>').join('')
    ).join('') +
    '<div class="nav-item nav-more" id="navMore"><span class="nav-icon">☰</span><span>更多</span></div>';
    nav.querySelectorAll('.nav-item[data-id]').forEach(el => el.addEventListener('click', () => go(el.dataset.id)));
    const more = $('#navMore');
    if (more) more.addEventListener('click', () => toggleMore());
  }

  function toggleMore() {
    const nav = $('#nav');
    const showing = nav.classList.toggle('show-all');
    const more = $('#navMore');
    if (more) more.querySelector('span:last-child').textContent = showing ? '收起' : '更多';
  }

  // 离开页面时销毁动画播放器，避免 rAF 在后台空转
  let animPlayer = null;
  function killAnim() { if (animPlayer) { try { animPlayer.destroy(); } catch (e) {} animPlayer = null; } }

  function go(id) {
    killAnim();
    current = id;
    if (location.hash.slice(1) !== id) location.hash = id;
    renderNav();
    const meta = ALL.find(x => x.id === id);
    $('#pageTitle').textContent = meta ? meta.title : '';
    $('#pageMeta').textContent = '';
    window.scrollTo(0, 0);
    ROUTES[id] ? ROUTES[id]() : ROUTES.home();
  }

  // ===== 页面渲染函数 =====
  const ROUTES = {};

  // 首页
  ROUTES.home = function () {
    const mastery = Store.mastery();
    const weak = D.principles.filter(p => mastery[p.id] !== undefined).sort((a, b) => mastery[a.id] - mastery[b.id])[0];
    const animCount = window.MathAnim ? window.MathAnim.types().length : 0;
    const entries = [
      { icon: '▤', title: '原理知识库', desc: D.principles.length + ' 个原理 · 全带动画', id: 'learn' },
      { icon: '🎬', title: '可视化动画库', desc: animCount + ' 个推导动画 · 可全屏', id: 'anims' },
      { icon: '✎', title: '专题刷题', desc: D.bankStats.total + ' 道题 · 先原理后解题', id: 'quiz' },
      { icon: '◇', title: '高考真题', desc: D.examQuestions.length + ' 题 · 原理精讲', id: 'exam' },
      { icon: '⚑', title: '我的错题本', desc: '按原理漏洞归类', id: 'mistakes' }
    ];
    app.innerHTML =
      '<div class="card hero"><div class="hero-t">先懂原理，再做对题</div>' +
      '<div class="muted">面向高中生的原理型数学学习工具 —— ' + D.books.length + ' 册教材 · ' + D.principles.length + ' 个原理 · ' + D.bankStats.total + ' 道精编题 · ' + animCount + ' 个推导动画</div></div>' +
      '<div class="grid grid-entries">' + entries.map(e =>
        '<div class="entry" data-go="' + e.id + '"><div class="entry-icon">' + e.icon + '</div><div class="entry-title">' + e.title + '</div><div class="entry-desc">' + e.desc + '</div></div>'
      ).join('') + '</div>' +
      (weak ? '<div class="card" style="margin-top:18px;"><div class="card-title">⚠ 今日薄弱原理</div>' +
        '<div class="section-desc">「' + esc(weak.name) + '」掌握度 ' + mastery[weak.id] + '% —— 建议先补这个原理</div>' +
        '<button class="btn btn-primary" data-pid="' + weak.id + '" id="goWeak">去补学原理</button></div>' : '') +
      '<div class="card" style="margin-top:18px;"><div class="card-title">📊 我的学习进度</div>' +
      '<div class="stat-row"><div class="stat"><div class="num">' + Object.keys(mastery).filter(k => mastery[k] > 0).length + '/' + D.principles.length + '</div><div class="label">已学原理</div></div>' +
      '<div class="stat"><div class="num">' + Store.records().length + '</div><div class="label">累计答题</div></div>' +
      '<div class="stat"><div class="num">' + Store.mistakes().length + '</div><div class="label">原理错题</div></div></div></div>';
    app.querySelectorAll('[data-go]').forEach(el => el.addEventListener('click', () => go(el.dataset.go)));
    const gw = $('#goWeak'); if (gw) gw.addEventListener('click', () => detail(gw.dataset.pid));
  };

  // 知识库列表
  ROUTES.learn = function () {
    const q = state.learnQ || '';
    const book = state.learnBook || 'all';
    const books = [{ id: 'all', name: '全部' }].concat(D.books);
    let list = D.principles;
    if (book !== 'all') list = list.filter(p => p.chapter && p.chapter.indexOf(book.name.split(' ')[0]) >= 0);
    if (q) list = list.filter(p => (p.name + p.chapter + p.origin).indexOf(q) >= 0);
    app.innerHTML =
      '<div class="card"><div class="card-title">🔍 知识库</div>' +
      '<input type="text" id="learnSearch" placeholder="搜索原理，如 导数 / 椭圆 / 均值" value="' + esc(q) + '">' +
      '<div class="filter-row" style="margin-top:14px;">' + books.map(b =>
        '<span class="chip ' + (book === b.id ? 'on' : '') + '" data-book="' + b.id + '">' + b.name + '</span>').join('') + '</div>' +
      '<div class="muted" style="font-size:13px;">共 ' + list.length + ' 个原理</div></div>' +
      '<div class="card">' + (list.length ? list.map(p =>
        '<div class="p-item" data-pid="' + p.id + '"><div><div class="p-name">' + esc(p.name) + '</div><div class="p-chapter">' + esc(p.chapter) + '</div></div>' +
        '<span class="p-badge">' + (p.animationType ? '🎬 动画' : '原理') + '</span><span class="p-weight">' + esc(p.weight) + '</span></div>'
      ).join('') : '<div class="empty">没有匹配的原理，换个关键词试试</div>') + '</div>';
    const onLearnInput = debounce(e => {
      state.learnQ = e.target.value; ROUTES.learn();
      const el = $('#learnSearch');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 200);
    $('#learnSearch').addEventListener('input', onLearnInput);
    app.querySelectorAll('[data-book]').forEach(el => el.addEventListener('click', () => {
      state.learnBook = el.dataset.book; ROUTES.learn();
    }));
    app.querySelectorAll('[data-pid]').forEach(el => el.addEventListener('click', () => detail(el.dataset.pid)));
  };

  // ===== 动画库 =====
  ROUTES.anims = function () {
    const MA = window.MathAnim;
    if (!MA) { app.innerHTML = '<div class="card"><div class="empty">动画引擎未加载</div></div>'; return; }
    const types = MA.types();
    const q = state.animQ || '';
    // 建立 type → 使用它的原理
    const owner = {};
    D.principles.forEach(p => { if (p.animationType) (owner[p.animationType] = owner[p.animationType] || []).push(p); });
    let list = types.map(t => ({ type: t, name: MA.name(t), formula: MA.formula(t), tip: MA.tip(t), period: MA.period(t), owners: owner[t] || [] }));
    if (q) list = list.filter(x => (x.name + x.formula + x.tip + x.owners.map(o => o.name).join('')).indexOf(q) >= 0);
    const used = list.filter(x => x.owners.length).length;

    app.innerHTML =
      '<div class="card"><div class="card-title">🎬 可视化动画库</div>' +
      '<div class="section-desc">共 ' + types.length + ' 个动画场景，每个都能点开放大到全屏。动画里的读数是当场按公式算出来的，不是写死的文字。</div>' +
      '<input type="text" id="animSearch" placeholder="搜索动画，如 割线 / 离心率 / 切线" value="' + esc(q) + '">' +
      '<div class="anim-lib-bar">' +
      '<span class="muted" style="font-size:13px;">' + list.length + ' 个结果 · ' + used + ' 个已被原理引用</span>' +
      (list.length ? '<button class="anim-btn primary" id="animPlayAll">▶ 连播这 ' + list.length + ' 个</button>' : '') +
      '</div></div>' +
      '<div class="anim-lib">' + list.map(x =>
        '<div class="anim-card" data-anim="' + x.type + '" data-title="' + esc(x.name) + '">' +
        '<div class="anim-thumb"><canvas data-thumb="' + x.type + '"></canvas><span class="anim-zoom">⤢</span></div>' +
        '<div class="anim-info"><div class="anim-t">' + esc(x.name) + '</div>' +
        '<div class="anim-f">' + esc(x.formula) + '</div>' +
        (x.owners.length ? '<div class="anim-owner">用于：' + esc(x.owners.slice(0, 2).map(o => o.name).join('、')) + (x.owners.length > 2 ? ' 等' : '') + '</div>' : '<div class="anim-owner dim">独立演示</div>') +
        '</div></div>'
      ).join('') + '</div>';

    // 缩略图：静态渲染一帧（不跑循环，29 个也很快）
    app.querySelectorAll('canvas[data-thumb]').forEach(cv => {
      const t = cv.dataset.thumb;
      const box = cv.parentElement;
      const w = Math.max(220, Math.round(box.clientWidth || 300));
      const h = Math.round(w * 0.62);
      cv.style.width = '100%'; cv.style.height = 'auto'; cv.style.display = 'block';
      try { MA.render(cv, t, MA.period(t) * 0.42, w, h); } catch (e) {}
    });
    app.querySelectorAll('[data-anim]').forEach(el => el.addEventListener('click', () => {
      MA.openFullscreen(el.dataset.anim, el.dataset.title);
    }));
    const playAll = $('#animPlayAll');
    if (playAll) playAll.addEventListener('click', () => {
      MA.openFullscreen(list[0].type, '', list.map(x => x.type));
    });
    const si = $('#animSearch');
    si.addEventListener('input', debounce(e => {
      state.animQ = e.target.value; ROUTES.anims();
      const el = $('#animSearch');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 220));
  };

  // 原理详情
  function detail(pid) {
    const p = D.principles.find(x => x.id === pid);
    if (!p) { toast('未找到该原理'); return; }
    killAnim();
    Store.setMastery(p.id, Math.min(100, (Store.mastery()[p.id] || 0) + 5));
    state.detailPid = pid;
    state.revealed = p.derivation.map(() => false);
    state.qi = 0; state.picked = -1; state.qDone = false; state.qCorrect = 0;
    renderDetail(p);
  }
  function renderDetail(p) {
    killAnim();
    const MA = window.MathAnim;
    const at = p.animationType;
    const hasAnim = at && MA && MA.types().indexOf(at) >= 0;
    app.innerHTML =
      '<button class="btn btn-sm" id="backLearn" style="margin-bottom:16px;">← 返回知识库</button>' +
      '<div class="detail-head"><div class="detail-name">' + esc(p.name) + '</div>' +
      '<div class="detail-meta"><span class="tag">' + esc(p.chapter) + '</span><span class="muted">高考权重 ' + esc(p.weight) + '</span></div></div>' +
      '<div class="card"><div class="card-title">🔍 知识溯源</div><div class="sec-body">' + esc(p.origin) + '</div></div>' +
      (hasAnim ? '<div class="card"><div class="card-title">🎬 可视化动画</div>' +
        '<div class="anim-head"><b>' + esc(MA.name(at)) + '</b><span>' + esc(MA.formula(at)) + '</span></div>' +
        '<div class="anim-box"><canvas id="animCanvas"></canvas></div>' +
        '<div class="anim-bar">' +
        '<button class="anim-btn" id="animToggle">⏸ 暂停</button>' +
        '<button class="anim-btn" id="animSpeed">1×</button>' +
        '<button class="anim-btn" id="animReset">↺ 重播</button>' +
        '<span class="anim-hint">' + esc(MA.tip(at)) + '</span>' +
        '<button class="anim-btn primary" id="animFull">⤢ 全屏放大</button></div></div>' : '') +
      '<div class="card"><div class="card-title">📐 完整推导（点步骤揭示自测）</div>' +
      p.derivation.map((s, i) => '<div class="step ' + (state.revealed[i] ? '' : 'hidden-text') + '" data-step="' + i + '">' +
        (state.revealed[i] ? esc(s) : '👇 点我显示第 ' + (i + 1) + ' 步') + '</div>').join('') + '</div>' +
      '<div class="card"><div class="card-title danger">⚠ 适用边界（什么情况不能用）</div><div class="sec-body danger-text">' + esc(p.boundary) + '</div></div>' +
      '<div class="card"><div class="card-title">🧩 常见错误原理解读</div><div class="sec-body">' + esc(p.pitfalls) + '</div></div>' +
      '<div class="card"><div class="card-title">✏ 原理小测（' + p.quiz.length + ' 题）</div>' + renderQuiz(p) + '</div>';
    $('#backLearn').addEventListener('click', () => go('learn'));
    app.querySelectorAll('[data-step]').forEach(el => el.addEventListener('click', () => {
      const i = +el.dataset.step; state.revealed[i] = true; el.classList.remove('hidden-text'); el.textContent = p.derivation[i];
    }));
    if (hasAnim) mountDetailAnim(at);
    bindQuiz(p);
  }
  function mountDetailAnim(type) {
    const cv = $('#animCanvas');
    if (!cv || !window.MathAnim) return;
    const MA = window.MathAnim;
    animPlayer = MA.mount(cv, type, { playing: true });
    const btn = $('#animToggle'), spd = $('#animSpeed'), rst = $('#animReset'), full = $('#animFull');
    if (btn) btn.addEventListener('click', () => {
      const playing = animPlayer.toggle();
      btn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    });
    let sp = 1;
    if (spd) spd.addEventListener('click', () => {
      sp = sp === 1 ? 1.6 : sp === 1.6 ? 0.5 : 1;
      animPlayer.speed(sp);
      spd.textContent = sp + '×';
    });
    if (rst) rst.addEventListener('click', () => { animPlayer.t = 0; if (!animPlayer.playing) { animPlayer.play(); if (btn) btn.textContent = '⏸ 暂停'; } });
    if (full) full.addEventListener('click', () => { animPlayer.pause(); if (btn) btn.textContent = '▶ 播放'; MA.openFullscreen(type); });
  }
  function renderQuiz(p) {
    const qi = state.qi || 0, picked = state.picked == null ? -1 : state.picked, done = state.qDone || false;
    if (done) return '<div class="section-desc">答对 ' + state.qCorrect + '/' + p.quiz.length + ' 题，掌握度已更新 📈</div><button class="btn" id="quizRestart">再测一轮</button>';
    const q = p.quiz[qi];
    return '<div class="quiz-stem">' + esc(q.q) + '</div>' +
      q.options.map((o, i) => '<div class="option ' + (picked === i ? 'picked' : '') + '" data-opt="' + i + '"><span class="opt-key">' + 'ABCD'[i] + '</span>' + esc(o) + '</div>').join('') +
      '<button class="btn btn-primary" id="quizNext" style="margin-top:12px;">提交并下一题</button>';
  }
  function bindQuiz(p) {
    app.querySelectorAll('[data-opt]').forEach(el => el.addEventListener('click', () => {
      state.picked = +el.dataset.opt;
      app.querySelectorAll('.option').forEach((o, i) => o.classList.toggle('picked', i === state.picked));
    }));
    const nx = $('#quizNext');
    if (nx) nx.addEventListener('click', () => {
      if (state.picked == null || state.picked < 0) { toast('先选一个答案'); return; }
      const q = p.quiz[state.qi || 0];
      const right = state.picked === q.answer;
      state.qCorrect = (state.qCorrect || 0) + (right ? 1 : 0);
      Store.addRecord({ type: 'principle-quiz', principleId: p.id, correct: right });
      if (!right) Store.addMistake({ principleId: p.id, principleName: p.name, stem: q.q, errorTag: '原理未理解', summary: p.pitfalls });
      if ((state.qi || 0) + 1 >= p.quiz.length) {
        const rate = Math.round(state.qCorrect / p.quiz.length * 100);
        Store.setMastery(p.id, Math.min(100, (Store.mastery()[p.id] || 10) + Math.round(rate * 0.4)));
        state.qDone = true;
      } else { state.qi = (state.qi || 0) + 1; state.picked = -1; }
      renderDetail(p);
    });
    const rs = $('#quizRestart');
    if (rs) rs.addEventListener('click', () => { state.qi = 0; state.picked = -1; state.qDone = false; state.qCorrect = 0; renderDetail(p); });
  }

  // 启动
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (ALL.some(x => x.id === id) && id !== current) go(id);
  });
  const initial = location.hash.slice(1);
  go(ALL.some(x => x.id === initial) ? initial : 'home');

  // 暴露给后续脚本追加路由
  window.__APP__ = { D, Store, ROUTES, go, detail, esc, toast, app, $ };
})();
