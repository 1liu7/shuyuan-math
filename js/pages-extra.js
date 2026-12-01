/* 数源数学 · 网页版：刷题（任意跳题）/ 高考真题（全屏精讲） */
(function () {
  'use strict';
  const { D, Store, ROUTES, go, detail, esc, toast, app, $ } = window.__APP__;
  const S = {};   // 本文件自己的页面状态，别去碰 app.js 里的 state

  /* ==================================================================
     刷题：题号导航 + 每题独立作答状态（随时跳到任意一题）
     ================================================================== */
  let quiz = null;   // { list:[], idx, ans:{i:{picked,filled,submitted,right}}, summary:false }

  ROUTES.quiz = function () {
    if (!quiz || !quiz.list.length) { renderQuizSetup(); return; }
    if (quiz.summary) { renderQuizSummary(); return; }
    renderQuizQuestion();
  };

  function renderQuizSetup() {
    const books = D.books;
    const types = [{ id: 'all', name: '全部题型' }, { id: 'choice', name: '选择题' }, { id: 'fill', name: '填空题' }, { id: 'solution', name: '解答大题' }];
    app.innerHTML =
      '<div class="card"><div class="card-title">✎ 智能组卷</div>' +
      '<div class="section-desc">题库共 ' + D.bankStats.total + ' 题（选择 ' + D.bankStats.choice + ' · 填空 ' + D.bankStats.fill + ' · 大题 ' + D.bankStats.solution + '）。组卷后可以用题号条随时跳到任何一题，答案会留着。</div>' +
      '<div class="muted" style="font-size:14px;margin-bottom:8px;">教材范围</div>' +
      '<div class="filter-row" id="bookChips"><span class="chip on" data-b="all">全部</span>' + books.map(b => '<span class="chip" data-b="' + b.id + '">' + b.name + '</span>').join('') + '</div>' +
      '<div class="muted" style="font-size:14px;margin-bottom:8px;">题型</div>' +
      '<div class="filter-row" id="typeChips">' + types.map(t => '<span class="chip ' + (t.id === 'all' ? 'on' : '') + '" data-t="' + t.id + '">' + t.name + '</span>').join('') + '</div>' +
      '<div class="muted" style="font-size:14px;margin-bottom:8px;">题量</div>' +
      '<div class="filter-row" id="countChips">' + [5, 10, 15, 20].map(n => '<span class="chip ' + (n === 10 ? 'on' : '') + '" data-n="' + n + '">' + n + ' 题</span>').join('') + '</div>' +
      '<button class="btn btn-primary" id="startQuiz" style="margin-top:10px;">开始组卷</button></div>';
    const sel = { book: 'all', type: 'all', count: 10 };
    app.querySelectorAll('#bookChips .chip').forEach(el => el.addEventListener('click', () => {
      sel.book = el.dataset.b; app.querySelectorAll('#bookChips .chip').forEach(c => c.classList.toggle('on', c === el));
    }));
    app.querySelectorAll('#typeChips .chip').forEach(el => el.addEventListener('click', () => {
      sel.type = el.dataset.t; app.querySelectorAll('#typeChips .chip').forEach(c => c.classList.toggle('on', c === el));
    }));
    app.querySelectorAll('#countChips .chip').forEach(el => el.addEventListener('click', () => {
      sel.count = +el.dataset.n; app.querySelectorAll('#countChips .chip').forEach(c => c.classList.toggle('on', c === el));
    }));
    $('#startQuiz').addEventListener('click', () => {
      let pool = D.bank.slice();
      if (sel.book !== 'all') {
        const bk = D.books.find(b => b.id === sel.book);
        if (bk) pool = pool.filter(q => q.chapter && q.chapter.indexOf(bk.name.split(' ')[0]) >= 0);
      }
      if (sel.type !== 'all') pool = pool.filter(q => q.type === sel.type);
      pool = pool.sort(() => Math.random() - .5).slice(0, sel.count);
      if (!pool.length) { toast('该条件下没有题目，换个筛选'); return; }
      quiz = { list: pool, idx: 0, ans: {}, summary: false };
      renderQuizQuestion();
    });
  }

  // 题号条：一眼看到哪些题做过、对错、当前停在第几题
  function qnavHtml(total, cur, statusOf) {
    let html = '<div class="qnav">';
    for (let i = 0; i < total; i++) {
      const st = statusOf(i);
      html += '<button class="qnav-btn ' + st + '" data-jump="' + i + '">' + (i + 1) + '</button>';
    }
    return html + '</div>';
  }

  function renderQuizQuestion() {
    const q = quiz.list[quiz.idx];
    if (!q) return;
    const a = quiz.ans[quiz.idx] || (quiz.ans[quiz.idx] = { picked: null, filled: '', submitted: false, right: false });
    const doneCount = Object.keys(quiz.ans).filter(k => quiz.ans[k].submitted).length;
    const num = '第 ' + (quiz.idx + 1) + ' / ' + quiz.list.length + ' 题';

    let answerHtml = '';
    if (q.type === 'choice') {
      answerHtml = (q.options || []).map((o, i) => {
        let cls = '';
        if (a.submitted) {
          if (i === q.answer) cls = 'right';
          else if (i === a.picked) cls = 'wrong';
        } else if (a.picked === i) cls = 'picked';
        return '<div class="option ' + cls + '" data-opt="' + i + '"><span class="opt-key">' + 'ABCD'[i] + '</span>' + esc(o) + '</div>';
      }).join('');
    } else if (q.type === 'fill') {
      answerHtml = '<input type="text" id="fillInput" placeholder="输入你的答案" value="' + esc(a.filled || '') + '"' + (a.submitted ? ' disabled' : '') + '>' +
        (a.submitted ? '<div class="muted" style="font-size:14px;margin-top:8px;">参考答案：' + esc(Array.isArray(q.accept) ? q.accept.join(' 或 ') : q.answer) + '</div>' : '');
    } else {
      answerHtml = (q.parts || []).map((p, i) =>
        '<div class="part"><div class="part-q">(' + (i + 1) + ') ' + esc(p.q || p) + '</div>' +
        (a.submitted
          ? '<div class="part-a">' + esc(p.a || p.answer || '') + '</div>'
          : '<textarea id="sol' + i + '" rows="2" placeholder="写出你的解答（提交后自评对照）"></textarea>') + '</div>').join('');
    }

    const pct = Math.round(quiz.idx / quiz.list.length * 100);
    app.innerHTML =
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px;flex-wrap:wrap;">' +
      '<span class="tag">' + num + '</span>' +
      '<span class="muted" style="font-size:13px;">' + esc(q.type === 'choice' ? '选择题' : q.type === 'fill' ? '填空题' : '解答大题') + ' · ' + esc(q.source || '精编') +
      ' · 已完成 ' + doneCount + '/' + quiz.list.length + '</span></div>' +
      '<div style="height:4px;background:var(--bg);border-radius:2px;overflow:hidden;margin-bottom:16px;"><div style="height:4px;width:' + pct + '%;background:var(--primary);"></div></div>' +
      '<div class="quiz-stem">' + esc(q.stem) + '</div>' + answerHtml +
      (a.submitted ? renderAnalysis(q, a) : '') +
      '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">' +
      '<button class="btn" id="prevQ"' + (quiz.idx === 0 ? ' disabled' : '') + '>← 上一题</button>' +
      (!a.submitted
        ? '<button class="btn btn-primary" id="submitA">提交答案</button>'
        : q.type === 'solution' && !a.selfEval
          ? '<button class="btn btn-primary" id="selfRight">我答对了</button><button class="btn" id="selfWrong">我没答对</button>'
          : '<button class="btn btn-primary" id="nextQ">' + (quiz.idx + 1 >= quiz.list.length ? '看成绩 →' : '下一题 →') + '</button>') +
      (!a.submitted ? '<button class="btn" id="skipQ">跳过</button>' : '') +
      '<button class="btn" id="toSummary">交卷看成绩</button></div>' +
      '<div style="margin-top:18px;border-top:1px solid var(--border);padding-top:14px;">' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><b style="font-size:14px;">题号导航</b><span class="muted" style="font-size:12.5px;">点任意题号直接跳过去</span></div>' +
      qnavHtml(quiz.list.length, quiz.idx, i => {
        const x = quiz.ans[i];
        // 当前题也要带上对错颜色，否则答完这一题就"看不见"自己的结果了
        const res = x && x.submitted ? (x.right ? 'done-right' : 'done-wrong') : '';
        return quiz.idx === i ? (res + ' cur').trim() : res;
      }) +
      '<div class="qnav-legend"><span><i style="background:#2B5CE6"></i>当前题</span><span><i style="background:#9AD7A0"></i>答对</span><span><i style="background:#EFA9A2"></i>答错</span><span><i style="background:#E3E6ED"></i>未做</span></div>' +
      '<div class="qnav-jump">跳到第 <input type="number" id="jumpNum" min="1" max="' + quiz.list.length + '" placeholder="' + (quiz.idx + 1) + '"> 题 <button class="btn btn-sm" id="jumpGo">跳转</button>' +
      '<span class="qpos">' + num + '</span></div></div></div>';

    // 选项
    app.querySelectorAll('[data-opt]').forEach(el => el.addEventListener('click', () => {
      if (a.submitted) return;
      a.picked = +el.dataset.opt;
      app.querySelectorAll('.option').forEach((o, i) => o.classList.toggle('picked', i === a.picked));
    }));
    const fi = $('#fillInput'); if (fi) fi.addEventListener('input', e => a.filled = e.target.value);
    const sa = $('#submitA'); if (sa) sa.addEventListener('click', () => submitAnswer(q, a));
    const nx = $('#nextQ'); if (nx) nx.addEventListener('click', () => gotoQ(quiz.idx + 1 >= quiz.list.length ? -1 : quiz.idx + 1));
    const pv = $('#prevQ'); if (pv) pv.addEventListener('click', () => gotoQ(Math.max(0, quiz.idx - 1)));
    const sk = $('#skipQ'); if (sk) sk.addEventListener('click', () => gotoQ(Math.min(quiz.list.length - 1, quiz.idx + 1)));
    const sr = $('#selfRight'); if (sr) sr.addEventListener('click', () => selfEval(q, a, true));
    const sw = $('#selfWrong'); if (sw) sw.addEventListener('click', () => selfEval(q, a, false));
    const ts = $('#toSummary'); if (ts) ts.addEventListener('click', () => { quiz.summary = true; renderQuizSummary(); });
    app.querySelectorAll('[data-jump]').forEach(el => el.addEventListener('click', () => gotoQ(+el.dataset.jump)));
    const jg = $('#jumpGo'); if (jg) jg.addEventListener('click', () => {
      const n = parseInt($('#jumpNum').value, 10);
      if (!n || n < 1 || n > quiz.list.length) { toast('题号范围 1~' + quiz.list.length); return; }
      gotoQ(n - 1);
    });
    const jn = $('#jumpNum'); if (jn) jn.addEventListener('keydown', e => { if (e.key === 'Enter') jg.click(); });
    bindPrincipleJump();   // 解析里的「回看原理详情」，不挂事件就是个死按钮
  }

  function gotoQ(i) {
    if (i < 0) { quiz.summary = true; renderQuizSummary(); return; }
    quiz.idx = i;
    window.scrollTo(0, 0);
    renderQuizQuestion();
  }

  function submitAnswer(q, a) {
    if (q.type === 'choice') {
      if (a.picked == null) { toast('先选一个答案'); return; }
      a.right = a.picked === q.answer;
    } else if (q.type === 'fill') {
      const v = (a.filled || '').trim().toLowerCase().replace(/\s/g, '');
      if (!v) { toast('先填一个答案'); return; }
      const accepts = Array.isArray(q.accept) ? q.accept : [q.answer];
      a.right = accepts.some(x => String(x).toLowerCase().replace(/\s/g, '') === v);
    } else {
      // 大题不自动判分，先给参考答案，再自评
      a.right = false; a.selfEval = false;
    }
    a.submitted = true;
    if (q.type !== 'solution') recordResult(q, a.right);
    renderQuizQuestion();
  }

  function selfEval(q, a, right) {
    a.right = right; a.selfEval = true;
    recordResult(q, right);
    renderQuizQuestion();
  }

  function recordResult(q, right) {
    Store.addRecord({ type: q.type, principleId: q.principleId, correct: right });
    if (!right && q.principleId) {
      Store.addMistake({
        principleId: q.principleId,
        principleName: (D.principles.find(p => p.id === q.principleId) || {}).name,
        stem: q.stem,
        errorTag: (q.analysis && q.analysis.errorType) || '原理未理解',
        summary: (q.analysis && q.analysis.corePrinciple) || ''
      });
    }
  }

  function renderQuizSummary() {
    const total = quiz.list.length;
    const done = quiz.list.map((q, i) => quiz.ans[i]).filter(x => x && x.submitted);
    const right = done.filter(x => x.right).length;
    const rate = done.length ? Math.round(right / done.length * 100) : 0;
    app.innerHTML =
      '<div class="card"><div class="card-title">📊 本组成绩</div>' +
      '<div class="stat-row"><div class="stat"><div class="num">' + right + '/' + total + '</div><div class="label">答对题数</div></div>' +
      '<div class="stat"><div class="num">' + done.length + '/' + total + '</div><div class="label">已作答</div></div>' +
      '<div class="stat"><div class="num">' + rate + '%</div><div class="label">正确率</div></div></div>' +
      '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">' +
      '<button class="btn btn-primary" id="backToQ">← 回到题号导航</button>' +
      '<button class="btn" id="againQuiz">再来一组</button></div></div>' +
      '<div class="card"><div class="card-title">逐题结果（点哪题回哪题）</div>' +
      '<div class="qnav">' + quiz.list.map((q, i) => {
        const x = quiz.ans[i];
        const st = !x || !x.submitted ? '' : (x.right ? 'done-right' : 'done-wrong');
        return '<button class="qnav-btn ' + st + '" data-jump="' + i + '">' + (i + 1) + '</button>';
      }).join('') + '</div>' +
      quiz.list.map((q, i) => {
        const x = quiz.ans[i];
        const st = !x || !x.submitted ? '<span class="tag">未做</span>' : (x.right ? '<span class="tag" style="color:#1B7A2E;border-color:#9AD7A0;">答对</span>' : '<span class="tag tag-danger">答错</span>');
        return '<div class="p-item" data-jump="' + i + '"><div style="flex:1;"><div class="p-name" style="font-size:14px;">' + (i + 1) + '. ' + esc(q.stem).slice(0, 46) + '…</div>' +
          '<div class="p-chapter">' + esc(q.chapter || '') + '</div></div>' + st + '</div>';
      }).join('') + '</div>';
    app.querySelectorAll('[data-jump]').forEach(el => el.addEventListener('click', () => {
      quiz.summary = false; gotoQ(+el.dataset.jump);
    }));
    const bq = $('#backToQ'); if (bq) bq.addEventListener('click', () => { quiz.summary = false; quiz.idx = Math.min(quiz.idx, total - 1); renderQuizQuestion(); });
    const ag = $('#againQuiz'); if (ag) ag.addEventListener('click', () => { quiz = null; ROUTES.quiz(); });
  }

  // 解析卡片：刷题与真题共用
  function renderAnalysis(q, a) {
    const an = q.analysis || {};
    const blocks = [
      ['🎯 考察原理', an.corePrinciple],
      ['📖 原理复述', an.review],
      ['💡 解题逻辑', an.logic],
      ['📝 参考步骤', an.steps || (q.parts ? q.parts.map((p, i) => '(' + (i + 1) + ') ' + (p.a || p.answer || '')).join('\n') : '')],
      ['⚠ 错因原理复盘', an.review2 || an.pitfall]
    ].filter(x => x[1]);
    const verdict = a && a.submitted
      ? (q.type === 'solution' ? '' : '<div style="margin-bottom:14px;font-weight:600;color:' + (a.right ? 'var(--success)' : 'var(--danger)') + ';">' + (a.right ? '✓ 答对了' : '✗ 答错了，看下面的原理') + '</div>')
      : '';
    return '<div style="margin-top:18px;border-top:1px solid var(--border);padding-top:16px;">' +
      verdict + '<div class="card-title">解析（侧重原理）</div>' +
      blocks.map(b => '<div class="analysis-block"><div class="analysis-label">' + b[0] + '</div><div class="sec-body">' + esc(b[1]) + '</div></div>').join('') +
      (q.principleId ? '<button class="btn btn-sm" id="backPrinciple" data-pid="' + esc(q.principleId) + '">回看原理详情 →</button>' : '') + '</div>';
  }
  // 解析里的「回看原理」按钮统一挂事件（刷题/真题都可能出现）
  function bindPrincipleJump() {
    const b = $('#backPrinciple');
    if (b) b.addEventListener('click', () => {
      const pid = b.dataset.pid || (quiz && quiz.list[quiz.idx] && quiz.list[quiz.idx].principleId);
      if (pid) detail(pid);
    });
  }

  /* ==================================================================
     高考真题：专题筛选 + 全屏精讲（← → 换题，Esc 退出）
     ================================================================== */
  // 专题 key → 中文名（分类 key 是英文，直接显示会很难看）
  const CAT_NAME = {
    function: '函数与导数', trig: '三角函数', conic: '圆锥曲线', sequence: '数列',
    prob: '概率统计', solid: '立体几何', basic: '集合·复数·向量'
  };
  const catName = k => CAT_NAME[k] || k;
  const examState = { cat: 'all', type: 'all', page: 0, fsIndex: -1 };
  const TYPE_OF = q => (q.type === 'solution' ? 'solution' : (q.type || 'choice'));

  function examList() {
    let list = D.examQuestions;
    if (examState.cat !== 'all') list = list.filter(q => q.category === examState.cat);
    if (examState.type !== 'all') list = list.filter(q => TYPE_OF(q) === examState.type);
    return list;
  }

  ROUTES.exam = function () {
    const cats = D.examQuestions.reduce((m, q) => { m[q.category] = (m[q.category] || 0) + 1; return m; }, {});
    const catList = [{ id: 'all', name: '全部专题' }].concat(Object.keys(cats).map(k => ({ id: k, name: k })));
    const typeList = [{ id: 'all', name: '全部题型' }, { id: 'choice', name: '选择题' }, { id: 'solution', name: '解答大题' }];
    const list = examList();
    const PAGE = 30;
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (examState.page >= pages) examState.page = 0;
    const shown = list.slice(examState.page * PAGE, examState.page * PAGE + PAGE);

    app.innerHTML =
      '<div class="card"><div class="card-title">高考真题 · 原理精讲</div>' +
      '<div class="section-desc">共 <b>' + D.examQuestions.length + '</b> 道（选择 ' + D.examQuestions.filter(q => TYPE_OF(q) === 'choice').length +
      ' · 解答 ' + D.examQuestions.filter(q => TYPE_OF(q) === 'solution').length + '）。题目为依据高考经典题型自编的原创题，<b>非原题原文</b>，来源逐题标注；讲解侧重「考什么原理、为什么这样想」。</div>' +
      '<div class="filter-row">' + catList.map(c => '<span class="chip ' + (examState.cat === c.id ? 'on' : '') + '" data-cat="' + c.id + '">' + (c.id === 'all' ? '全部专题' : catName(c.id)) + '(' + (c.id === 'all' ? D.examQuestions.length : cats[c.id]) + ')</span>').join('') + '</div>' +
      '<div class="filter-row" style="margin-bottom:6px;">' + typeList.map(t => '<span class="chip ' + (examState.type === t.id ? 'on' : '') + '" data-et="' + t.id + '">' + t.name + '</span>').join('') + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px;"><span class="muted" style="font-size:13px;">筛选结果 ' + list.length + ' 题</span>' +
      (list.length ? '<button class="btn btn-sm btn-primary" id="examReadAll">⛶ 全屏连读这 ' + list.length + ' 题</button>' : '') + '</div></div>' +
      '<div class="card">' + (shown.length ? shown.map((q, i) => {
        const n = examState.page * PAGE + i + 1;
        return '<div class="p-item" data-eid="' + q.id + '"><div style="flex:1;"><div class="p-name">' + n + '. ' + esc(q.stem).slice(0, 72) + (q.stem.length > 72 ? '…' : '') + '</div>' +
          '<div class="p-chapter">' + esc(q.source || '') + ' · ' + esc(q.principleName || '') + (q.difficulty ? ' · ' + esc(q.difficulty) : '') + '</div></div>' +
          '<span class="p-badge">' + (TYPE_OF(q) === 'solution' ? '解答大题' : '选择题') + '</span></div>';
      }).join('') : '<div class="empty">该筛选下没有题目</div>') + '</div>' +
      (pages > 1 ? '<div class="filter-row" style="justify-content:center;">' + Array.from({ length: pages }, (_, p) =>
        '<span class="chip ' + (examState.page === p ? 'on' : '') + '" data-page="' + p + '">第 ' + (p + 1) + ' 页</span>').join('') + '</div>' : '');

    app.querySelectorAll('[data-cat]').forEach(el => el.addEventListener('click', () => { examState.cat = el.dataset.cat; examState.page = 0; ROUTES.exam(); }));
    app.querySelectorAll('[data-et]').forEach(el => el.addEventListener('click', () => { examState.type = el.dataset.et; examState.page = 0; ROUTES.exam(); }));
    app.querySelectorAll('[data-page]').forEach(el => el.addEventListener('click', () => { examState.page = +el.dataset.page; ROUTES.exam(); }));
    app.querySelectorAll('[data-eid]').forEach(el => el.addEventListener('click', () => {
      const i = list.findIndex(x => x.id === el.dataset.eid);
      examDetail(el.dataset.eid, list, i);
    }));
    const ra = $('#examReadAll'); if (ra) ra.addEventListener('click', () => openExamFs(list, 0));
  };

  function examDetail(eid, list, index) {
    const q = D.examQuestions.find(x => x.id === eid);
    if (!q) return;
    S.examQ = q;
    S.examList = list || [q];
    S.examIndex = index == null ? 0 : index;
    S.examPicked = null;
    S.examShow = false;
    renderExamDetail(q);
  }

  function renderExamDetail(q) {
    const isSol = TYPE_OF(q) === 'solution';
    app.innerHTML =
      '<button class="btn btn-sm" id="backExam" style="margin-bottom:16px;">← 返回真题列表</button>' +
      '<div class="card"><div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap;align-items:center;">' +
      '<span class="tag">' + (isSol ? '解答大题' : '选择题') + '</span><span class="tag">' + esc(q.source) + '</span>' +
      (q.difficulty ? '<span class="tag">' + esc(q.difficulty) + '</span>' : '') +
      '<button class="btn btn-sm btn-primary" id="examFs" style="margin-left:auto;">⛶ 全屏看题与解析</button></div>' +
      '<div class="quiz-stem">' + esc(q.stem) + '</div>' +
      (isSol
        ? (q.parts || []).map((p, i) => '<div class="part"><div class="part-q">(' + (i + 1) + ') ' + esc(p.q) + '</div><div class="part-a">' + esc(p.a) + '</div></div>').join('')
        : (q.options || []).map((o, i) => {
          let cls = '';
          if (S.examShow) { if (i === q.answer) cls = 'right'; else if (i === S.examPicked) cls = 'wrong'; }
          else if (S.examPicked === i) cls = 'picked';
          return '<div class="option ' + cls + '" data-eopt="' + i + '"><span class="opt-key">' + 'ABCD'[i] + '</span>' + esc(o) + '</div>';
        }).join('')) +
      (S.examShow ? renderAnalysis(q, S.examPicked != null ? { submitted: true, right: S.examPicked === q.answer } : null) : '') +
      '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">' +
      (!isSol && !S.examShow ? '<button class="btn btn-primary" id="examSubmit">提交查看答案</button>' : '') +
      (!isSol && S.examShow ? '<button class="btn btn-primary" id="examNext">下一题 →</button>' : '') +
      (isSol ? '<button class="btn" id="examNext2">下一题 →</button>' : '') +
      '<button class="btn" id="examBack2">返回列表</button></div></div>';

    $('#backExam').addEventListener('click', () => ROUTES.exam());
    $('#examBack2').addEventListener('click', () => ROUTES.exam());
    $('#examFs').addEventListener('click', () => openExamFs(S.examList, S.examIndex));
    app.querySelectorAll('[data-eopt]').forEach(el => el.addEventListener('click', () => {
      if (S.examShow) return;
      S.examPicked = +el.dataset.eopt;
      app.querySelectorAll('.option').forEach((o, i) => o.classList.toggle('picked', i === S.examPicked));
    }));
    const sb = $('#examSubmit'); if (sb) sb.addEventListener('click', () => {
      if (S.examPicked == null) { toast('先选一个答案'); return; }
      const right = S.examPicked === q.answer;
      Store.addRecord({ type: 'exam-choice', principleId: q.principleId, correct: right });
      if (!right && q.principleId) Store.addMistake({ principleId: q.principleId, principleName: q.principleName, stem: q.stem, errorTag: '原理未理解', summary: (q.analysis || {}).corePrinciple || '' });
      S.examShow = true; renderExamDetail(q);
    });
    const next = () => {
      const l = S.examList || [q];
      const i = l.findIndex(x => x.id === q.id);
      const n = i + 1 < l.length ? l[i + 1] : null;
      if (!n) { toast('已经是最后一题'); return; }
      examDetail(n.id, l, i + 1);
      window.scrollTo(0, 0);
    };
    const nb = $('#examNext'); if (nb) nb.addEventListener('click', next);
    const nb2 = $('#examNext2'); if (nb2) nb2.addEventListener('click', next);
    bindPrincipleJump();
  }

  // ===== 全屏阅读：题面 + 选项 + 答案 + 完整解析，← → 换题，Esc 退出 =====
  let fsHost = null, fsList = [], fsIdx = 0, fsKey = null, fsScrollY = 0;

  function openExamFs(list, idx) {
    fsList = list && list.length ? list : [D.examQuestions[0]];
    fsIdx = Math.max(0, Math.min(idx || 0, fsList.length - 1));
    if (fsHost) closeExamFs(true);
    fsScrollY = window.scrollY || 0;
    fsHost = document.createElement('div');
    fsHost.className = 'exam-fs';
    document.body.appendChild(fsHost);
    document.body.style.overflow = 'hidden';
    paintExamFs();
    fsKey = e => {
      if (e.key === 'Escape') { closeExamFs(); }
      else if (e.key === 'ArrowRight') { stepExamFs(1); }
      else if (e.key === 'ArrowLeft') { stepExamFs(-1); }
    };
    document.addEventListener('keydown', fsKey);
  }

  function closeExamFs(silent) {
    if (fsKey) { document.removeEventListener('keydown', fsKey); fsKey = null; }
    if (fsHost && fsHost.parentNode) fsHost.parentNode.removeChild(fsHost);
    fsHost = null;
    document.body.style.overflow = '';
    if (!silent) window.scrollTo(0, fsScrollY || 0);
  }

  function stepExamFs(d) {
    const n = fsIdx + d;
    if (n < 0 || n >= fsList.length) { toast(d > 0 ? '已经是最后一题' : '已经是第一题'); return; }
    fsIdx = n;
    paintExamFs();
    const body = fsHost.querySelector('.exam-fs-body');
    if (body) body.scrollTop = 0;
  }

  function paintExamFs() {
    const q = fsList[fsIdx];
    const isSol = TYPE_OF(q) === 'solution';
    const an = q.analysis || {};
    const blocks = [
      ['🎯 考察原理', an.corePrinciple],
      ['📖 原理复述', an.review],
      ['💡 解题逻辑', an.logic],
      ['📝 参考步骤', an.steps || (q.parts ? q.parts.map((p, i) => '(' + (i + 1) + ') ' + (p.a || '')).join('\n') : '')],
      ['⚠ 错因原理复盘', an.review2 || an.pitfall]
    ].filter(x => x[1]);

    fsHost.innerHTML =
      '<div class="exam-fs-bar">' +
      '<span class="t">' + (isSol ? '解答大题' : '选择题') + ' · 第 ' + (fsIdx + 1) + ' / ' + fsList.length + ' 题</span>' +
      '<span class="muted" style="font-size:13px;">' + esc(q.source || '') + (q.principleName ? ' · ' + esc(q.principleName) : '') + '</span>' +
      '<span style="margin-left:auto;display:flex;gap:8px;">' +
      '<button class="btn btn-sm" data-fs="prev"' + (fsIdx === 0 ? ' disabled' : '') + '>← 上一题</button>' +
      '<button class="btn btn-sm" data-fs="next"' + (fsIdx >= fsList.length - 1 ? ' disabled' : '') + '>下一题 →</button>' +
      '<button class="btn btn-sm" data-fs="close">✕ 退出全屏</button></span></div>' +
      '<div class="exam-fs-body"><div class="exam-fs-inner">' +
      '<div class="quiz-stem">' + esc(q.stem) + '</div>' +
      (isSol
        ? (q.parts || []).map((p, i) => '<div class="part"><div class="part-q">(' + (i + 1) + ') ' + esc(p.q) + '</div><div class="part-a">' + esc(p.a) + '</div></div>').join('')
        : (q.options || []).map((o, i) =>
          '<div class="option ' + (i === q.answer ? 'right' : '') + '"><span class="opt-key">' + 'ABCD'[i] + '</span>' + esc(o) + '</div>').join('')) +
      (blocks.length ? '<div style="margin-top:24px;border-top:1px solid var(--border);padding-top:18px;"><div class="card-title">解析（侧重原理）</div>' +
        blocks.map(b => '<div class="analysis-block"><div class="analysis-label">' + b[0] + '</div><div class="sec-body">' + esc(b[1]) + '</div></div>').join('') + '</div>' : '') +
      '</div></div>' +
      '<div class="exam-fs-foot">' +
      '<button class="btn" data-fs="prev"' + (fsIdx === 0 ? ' disabled' : '') + '>← 上一题</button>' +
      '<button class="btn" data-fs="next"' + (fsIdx >= fsList.length - 1 ? ' disabled' : '') + '>下一题 →</button>' +
      '<button class="btn" data-fs="close">退出全屏</button>' +
      '<span class="muted" style="font-size:12.5px;align-self:center;">键盘 ← → 换题 · Esc 退出</span></div>';

    fsHost.querySelectorAll('[data-fs]').forEach(el => el.addEventListener('click', () => {
      const k = el.dataset.fs;
      if (k === 'close') closeExamFs();
      else stepExamFs(k === 'next' ? 1 : -1);
    }));
  }

  /* ==================================================================
     数学工具页
     ================================================================== */
  ROUTES.tools = function () {
    app.innerHTML =
      '<div class="tool-grid">' +
      '<div class="tool-item blue" id="toGrapher">⌁<div>函数图像绘制器</div></div>' +
      '<div class="tool-item purple" id="toSolid">◈<div>3D 立体几何</div></div>' +
      '</div>' +
      '<div class="card-title">常用公式原理大全（附推导 + 使用前提）</div>' +
      D.formulas.map(f =>
        '<div class="card"><div style="font-size:17px;font-weight:600;">' + esc(f.name) + '</div>' +
        '<div class="tag" style="margin:8px 0;">' + esc(f.formula) + '</div>' +
        '<div class="sec-body" style="font-size:14px;margin-top:8px;">推导：' + esc(f.derivation) + '</div>' +
        '<div class="sec-body danger-text" style="font-size:14px;">使用前提：' + esc(f.premise) + '</div></div>'
      ).join('');
    $('#toGrapher').addEventListener('click', () => go('grapher'));
    $('#toSolid').addEventListener('click', () => go('solid3d'));
  };

  // 暴露给其它脚本
  window.__EXTRA__ = { examDetail, renderAnalysis, openExamFs, closeExamFs };
})();
