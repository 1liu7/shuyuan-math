/* 数源数学 · 网页版：函数绘制器 / 3D构造器 / 学习记录 / 错题本 / 教师端 */
(function () {
  'use strict';
  const { D, Store, ROUTES, go, detail, esc, toast, app, $ } = window.__APP__;

  // ===== 函数绘制器（多函数叠加 + 全屏）=====
  const COLORS = ['#2B5CE6', '#E54D42', '#18A058', '#C77800', '#8B5CF6', '#0891B2', '#DB2777', '#65A30D'];
  const PRESETS = [
    ['x²', 'x^2'], ['sin x', 'sin(x)'], ['cos x', 'cos(x)'], ['|x|', 'abs(x)'], ['1/x', '1/x'],
    ['√x', 'sqrt(x)'], ['eˣ', 'exp(x)'], ['ln x', 'ln(x)'], ['x³-2x', 'x^3-2*x'], ['tan x', 'tan(x)']
  ];
  const gState = { funcs: [], scale: 40, fullscreen: false };
  ROUTES.grapher = function () { renderGrapher(); };
  function renderGrapher() {
    const body =
      '<div class="card-title">⌁ 函数图像绘制器</div>' +
      '<div class="section-desc">输入表达式添加函数，可同时叠加多个对比观察。支持 + - * / ^ 与 sin cos tan sqrt abs ln log exp 等。</div>' +
      '<div class="tool-controls"><input type="text" id="exprInput" placeholder="如 sin(x)+x^2" style="flex:1;min-width:200px;">' +
      '<button class="btn btn-primary" id="addFunc">＋ 添加</button><button class="btn btn-sm" id="gZoomOut">－</button>' +
      '<span class="muted" id="gScaleLabel" style="font-size:13px;">缩放 ' + gState.scale + '</span>' +
      '<button class="btn btn-sm" id="gZoomIn">＋</button><button class="btn btn-sm" id="gFull">⛶ 全屏</button></div>' +
      '<div id="funcChips" style="margin-bottom:12px;"></div>' +
      '<canvas id="gCanvas" class="tool-canvas" style="width:100%;aspect-ratio:3/2;"></canvas>' +
      '<div class="muted" style="font-size:13px;margin-top:10px;">预设：' +
      PRESETS.map(p => '<span class="chip" data-expr="' + p[1] + '" style="margin:2px;">y=' + p[0] + '</span>').join('') + '</div>';
    if (gState.fullscreen) {
      app.innerHTML = '<div class="fullscreen-overlay"><div class="fs-bar"><span style="font-weight:600;">函数图像绘制器 · 全屏</span><button class="btn btn-sm" id="gExitFull">✕ 退出全屏</button></div>' +
        '<div class="fs-canvas-wrap"><canvas id="gCanvas" class="tool-canvas" width="1600" height="1000" style="width:100%;height:100%;"></canvas></div></div>';
      drawGrapher();
      $('#gExitFull').addEventListener('click', () => { gState.fullscreen = false; ROUTES.grapher(); });
    } else {
      app.innerHTML = '<div class="card">' + body + '</div>';
      bindGrapher(); drawGrapher();
    }
  }
  function bindGrapher() {
    const add = () => {
      const expr = $('#exprInput').value.trim();
      if (!expr) { toast('先输入表达式'); return; }
      if (!window.Expr.validate(expr)) { toast('表达式无法解析'); return; }
      if (gState.funcs.some(f => f.expr === expr)) { toast('该函数已添加'); return; }
      if (gState.funcs.length >= 8) { toast('最多叠加 8 个函数'); return; }
      gState.funcs.push({ expr, fn: window.Expr.compile(expr), color: COLORS[gState.funcs.length] });
      $('#exprInput').value = '';
      renderFuncChips(); drawGrapher();
    };
    $('#addFunc').addEventListener('click', add);
    $('#exprInput').addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    app.querySelectorAll('[data-expr]').forEach(el => el.addEventListener('click', () => {
      const expr = el.dataset.expr;
      if (!gState.funcs.some(f => f.expr === expr) && gState.funcs.length < 8) {
        gState.funcs.push({ expr, fn: window.Expr.compile(expr), color: COLORS[gState.funcs.length] });
        renderFuncChips(); drawGrapher();
      }
    }));
    $('#gZoomIn').addEventListener('click', () => { gState.scale = Math.min(160, gState.scale * 1.25); $('#gScaleLabel').textContent = '缩放 ' + Math.round(gState.scale); drawGrapher(); });
    $('#gZoomOut').addEventListener('click', () => { gState.scale = Math.max(8, gState.scale / 1.25); $('#gScaleLabel').textContent = '缩放 ' + Math.round(gState.scale); drawGrapher(); });
    $('#gFull').addEventListener('click', () => { gState.fullscreen = true; ROUTES.grapher(); });
    renderFuncChips();
  }
  function renderFuncChips() {
    const box = $('#funcChips'); if (!box) return;
    box.innerHTML = gState.funcs.length ?
      '<div class="filter-row">' + gState.funcs.map((f, i) =>
        '<span class="chip on" style="border-color:' + f.color + ';color:' + f.color + ';">y=' + esc(f.expr) +
        ' <b data-rm="' + i + '" style="margin-left:6px;cursor:pointer;">✕</b></span>').join('') +
        '<span class="chip" id="clearFuncs">清空</span></div>' :
      '<div class="muted" style="font-size:13px;">还没有函数，输入或点下方预设添加</div>';
    box.querySelectorAll('[data-rm]').forEach(el => el.addEventListener('click', () => {
      gState.funcs.splice(+el.dataset.rm, 1);
      gState.funcs.forEach((f, i) => f.color = COLORS[i]);
      renderFuncChips(); drawGrapher();
    }));
    const cf = $('#clearFuncs'); if (cf) cf.addEventListener('click', () => { gState.funcs = []; renderFuncChips(); drawGrapher(); });
  }
  function drawGrapher() {
    const cv = $('#gCanvas'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const cssW = cv.clientWidth || 900, cssH = cv.clientHeight || Math.round(cssW * 2 / 3);
    const W = Math.max(300, Math.round(cssW * dpr)), H = Math.max(200, Math.round(cssH * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const scale = gState.scale * (W / 900) * (gState.fullscreen ? 1.5 : 1);
    const ox = W / 2, oy = H / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#EEF1F7'; ctx.lineWidth = 1;
    const gs = scale < 15 ? 2 : 1;
    for (let x = -Math.ceil(ox / scale / gs) * gs; x * scale < ox; x += gs) { const px = ox + x * scale; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); }
    for (let y = -Math.ceil(oy / scale / gs) * gs; y * scale < oy; y += gs) { const py = oy - y * scale; ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke(); }
    ctx.strokeStyle = '#2B2F3A'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(W, oy); ctx.moveTo(ox, 0); ctx.lineTo(ox, H); ctx.stroke();
    ctx.font = '16px sans-serif'; ctx.fillStyle = '#2B2F3A';
    ctx.fillText('x', W - 24, oy - 8); ctx.fillText('y', ox + 10, 24); ctx.fillText('O', ox + 8, oy + 20);
    gState.funcs.forEach(f => {
      ctx.strokeStyle = f.color; ctx.lineWidth = 3; ctx.beginPath();
      let drawing = false, prev = null;
      for (let px = 0; px <= W; px += 1) {
        const x = (px - ox) / scale, y = f.fn(x);
        if (!isFinite(y)) { drawing = false; prev = null; continue; }
        const py = oy - y * scale;
        if (py < -H || py > 2 * H) { drawing = false; prev = null; continue; }
        if (!drawing || (prev !== null && Math.abs(py - prev) > H * 0.8)) { ctx.moveTo(px, py); drawing = true; }
        else ctx.lineTo(px, py);
        prev = py;
      }
      ctx.stroke();
    });
  }

  // ===== 3D 立体几何构造器 v3：三点截面 / 多体组合 / 全屏 / 触屏 =====
  // 核心变化：
  //   1) 切割不再「拖一条线」，改成在立体上点 3 个点（顶点自动吸附），三点定平面
  //   2) 场景里可以同时摆多个立体，每个能单独移动、单独旋转
  //   3) 视角拖动 / 双指缩放 / 滚轮缩放，全屏观察时画布铺满屏幕
  const SOLID_LABELS = ['正方体', '长方体', '三棱柱', '四棱锥', '三棱锥', '圆柱', '圆锥'];
  const BODY_COLORS = ['#4C8DFF', '#F2994A', '#2FBF71', '#C77DFF', '#FF6B9A', '#3DC9C9'];
  const CAM = 4.8;              // 相机到原点的距离（透视强度）

  const sState = {
    bodies: [{ id: 1, kind: 0, pos: [0, 0, 0], rot: [0, 0, 0], c: 0 }],
    sel: 0, nextId: 2,
    view: { rx: 0.42, ry: 0.62, zoom: 1 },
    mode: 'view',               // view 观察 | move 移动选中体 | spin 旋转选中体
    cutKind: 'points',          // points 三点截面 | para 平行切 | none 不切
    para: { axis: 'y', pos: 0 },
    picks: [],                  // 选中的点 { bodyId, kind:'v'|'m'|'f', i, j, p }
    keep: 1,
    secLabel: true,             // 截面顶点是否标 A₁ B₁ C₁
    full: false, sheet: false, auto: false,
    msg: '',
    lastS: 1,                   // 上一帧的缩放系数，拾取与反投影要跟它一致
    fit: { base: 1, cx: 0, cy: 0, W: 0, H: 0 },
    fitDirty: true              // 结构变了才重算取景，拖动时不动镜头
  };
  let sAutoTimer = null, sKeyHandler = null, sResizeHandler = null;

  // ---------- 向量 ----------
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vlen = a => Math.hypot(a[0], a[1], a[2]);
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // ---------- 变换 ----------
  // 每个体绕「自身体心」转，而不是绕世界原点转。
  // 四棱锥、三棱柱的顶点并不关于原点对称，不修正的话一给角度整块就甩出画面。
  const centerCache = new WeakMap();
  function bodyCenter(b) {
    let c = centerCache.get(b);
    if (c) return c;
    const vs = D.solids[b.kind].vertices;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    vs.forEach(v => { for (let i = 0; i < 3; i++) { if (v[i] < mn[i]) mn[i] = v[i]; if (v[i] > mx[i]) mx[i] = v[i]; } });
    c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    centerCache.set(b, c);
    return c;
  }

  // 体自身变换：顶点先移到以体心为原点，再绕自身 X→Y→Z 三轴旋转，最后落回原位并叠加 pos
  function bodyPoint(b, v) {
    const ct = bodyCenter(b);
    const lx0 = v[0] - ct[0], ly0 = v[1] - ct[1], lz0 = v[2] - ct[2];
    const r = b.rot;
    const cx = Math.cos(r[0]), sx = Math.sin(r[0]);
    const y1 = ly0 * cx - lz0 * sx, z1 = ly0 * sx + lz0 * cx;
    const cy = Math.cos(r[1]), sy = Math.sin(r[1]);
    const x1 = lx0 * cy + z1 * sy, z2 = -lx0 * sy + z1 * cy;
    const cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    const x2 = x1 * cz - y1 * sz, y2 = x1 * sz + y1 * cz;
    return [x2 + b.pos[0] + ct[0], y2 + b.pos[1] + ct[1], z2 + b.pos[2] + ct[2]];
  }
  function bodyVerts(b) { return D.solids[b.kind].vertices.map(v => bodyPoint(b, v)); }
  function bodyColor(b) { return BODY_COLORS[b.c % BODY_COLORS.length]; }

  // 视角旋转：先绕 Y（左右），再绕 X（上下）
  function viewRot(p) {
    const ry = sState.view.ry, rx = sState.view.rx;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x1 = p[0] * cy - p[2] * sy;
    const z1 = p[0] * sy + p[2] * cy;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y2 = p[1] * cx - z1 * sx;
    const z2 = p[1] * sx + z1 * cx;
    return [x1, y2, z2];
  }

  // 取景：只在「结构变化」时重算（增删立体、复位视角、画布尺寸变了）。
  // 拖动、转体时不重算，否则镜头会跟着体跑，手感发飘，也会出现甩不掉的回弹。
  function computeFit(W, H) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    sState.bodies.forEach(b => bodyVerts(b).forEach(w => {
      const q = viewRot(w), pe = CAM / (CAM + q[2]);
      const x = q[0] * pe, y = q[1] * pe;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }));
    if (!isFinite(minX)) { minX = -1; maxX = 1; minY = -1; maxY = 1; }
    // 宽高各留 8% / 13% 边距，上面那点空间留给 HUD 文字
    const cw = Math.max(0.8, maxX - minX), ch = Math.max(0.8, maxY - minY);
    sState.fit = {
      base: Math.min(W * 0.88 / cw, H * 0.74 / ch),
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, W, H
    };
  }
  function curScale() { return (sState.fit.base || 1) * sState.view.zoom; }

  // 兼容旧调用：传尺寸即强制重算一次取景
  function fitScale(W, H) { computeFit(W, H); return curScale(); }

  function project(world, W, H, sc) {
    const S = sc || sState.lastS || curScale();
    const f = sState.fit;
    const q = viewRot(world), pe = CAM / (CAM + q[2]);
    return {
      x: W / 2 + (q[0] * pe - f.cx) * S,
      y: H / 2 - (q[1] * pe - f.cy) * S,
      depth: q[2], pe
    };
  }

  // 屏幕点（给定深度）→ 世界坐标：旋转矩阵正交，逆 = 转置
  function unprojectAt(x, y, W, H, depth) {
    const S = sState.lastS || 1, f = sState.fit;
    const pe = CAM / (CAM + depth);
    const x1 = ((x - W / 2) / S + f.cx) / pe;
    const y2 = ((H / 2 - y) / S + f.cy) / pe;
    const rx = sState.view.rx, ry = sState.view.ry;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y1 = y2 * cx + depth * sx;
    const z1 = -y2 * sx + depth * cx;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    return [x1 * cy + z1 * sy, y1, -x1 * sy + z1 * cy];
  }
  function unproject(x, y, W, H) { return unprojectAt(x, y, W, H, 0); }

  // 屏幕位移 → 世界位移（移动选中体时用，保持「手往哪拖、体往哪走」）
  function screenDeltaToWorld(dx, dy, depth) {
    const S = sState.lastS || 1;
    const pe = CAM / (CAM + depth);
    const vx = dx / (S * pe), vy = -dy / (S * pe);
    const rx = sState.view.rx, ry = sState.view.ry;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y1 = vy * cx, z1 = -vy * sx;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    return [vx * cy + z1 * sy, y1, -vx * sy + z1 * cy];
  }

  // ---------- 选点 ----------
  function pickWorld(pk) {
    if (!pk) return null;
    if (pk.kind === 'f') return pk.p ? pk.p.slice() : null;
    const b = sState.bodies.find(x => x.id === pk.bodyId);
    if (!b) return null;
    const vs = D.solids[b.kind].vertices;
    if (pk.kind === 'v') return bodyPoint(b, vs[pk.i]);
    if (pk.kind === 'm' || pk.kind === 'e') {
      const a = vs[pk.i], c = vs[pk.j];
      const t = pk.kind === 'e' ? Math.max(0, Math.min(1, pk.t)) : 0.5;   // 棱上参数点
      return bodyPoint(b, [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]);
    }
    return null;
  }

  // ---------- 截面顶点命名 ----------
  // 截面点由 cut.js 的 sortPlanar 按平面内极角排好序，顺序只取决于平面法向，
  // 所以转动视角时字母不会乱跳；多个体被同一平面切开就接着往下排，不重名。
  const SEC_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function sectionLabels(count, offset) {
    const out = [];
    for (let i = 0; i < count; i++) out.push(SEC_LETTERS[(offset + i) % 26] + '₁');
    return out;
  }

  // 由三个点确定平面；共线时返回 null（不硬凑一个平面出来）
  function currentPlane() {
    const st = sState;
    if (st.cutKind === 'none') return null;
    if (st.cutKind === 'para') return window.Cut.makePlane(st.para.axis, st.para.pos);
    if (st.picks.length < 3) return null;
    const P = st.picks.map(pickWorld);
    if (P.some(p => !p)) return null;
    let n = vcross(vsub(P[1], P[0]), vsub(P[2], P[0]));
    const L = vlen(n);
    if (L < 1e-6) return null;
    n = [n[0] / L, n[1] / L, n[2] / L];
    return { a: n[0], b: n[1], c: n[2], d: vdot(n, P[0]), label: '三点截面' };
  }

  // 客户端坐标 → 命中的点：顶点优先，其次棱中点，都没有就落到视平面上的自由点
  function hitTest(clientX, clientY, cv) {
    const r = cv.getBoundingClientRect();
    const W = cv.width, H = cv.height;
    if (!W || !r.width) return null;
    const xd = (clientX - r.left) / r.width * W;
    const yd = (clientY - r.top) / r.height * H;
    const px = W / r.width;                      // 1 个 CSS 像素 = 几个设备像素
    const thr = 30 * px;
    let best = null, bd = Infinity;
    const consider = (d, item) => { if (d < bd) { bd = d; best = item; } };

    sState.bodies.forEach(b => {
      const pv = bodyVerts(b).map(w => project(w, W, H));
      // 顶点优先级最高（截面题多数是过顶点）
      pv.forEach((q, i) => consider(Math.hypot(q.x - xd, q.y - yd), { bodyId: b.id, kind: 'v', i }));
      D.solids[b.kind].edges.forEach(([a, c]) => {
        const A = pv[a], B = pv[c];
        const dx = B.x - A.x, dy = B.y - A.y;
        const L2 = dx * dx + dy * dy;
        if (L2 < 1e-9) return;
        const t = Math.max(0, Math.min(1, ((xd - A.x) * dx + (yd - A.y) * dy) / L2));
        // 棱中点单独成档：中位线截面要求精确中点，不能被「任意点」吃掉
        consider(Math.hypot(A.x + dx / 2 - xd, A.y + dy / 2 - yd) + 5 * px, { bodyId: b.id, kind: 'm', i: a, j: c });
        // 棱上任意点（两端留给顶点，避免同一个位置两种解）
        if (t > 0.04 && t < 0.96) {
          consider(Math.hypot(A.x + t * dx - xd, A.y + t * dy - yd) + 9 * px, { bodyId: b.id, kind: 'e', i: a, j: c, t });
        }
      });
    });
    if (best && bd < thr) return best;
    return { bodyId: 0, kind: 'f', p: unprojectAt(xd, yd, W, H, 0) };
  }

  function addPick(pk) {
    const st = sState;
    if (!pk) return;
    if (st.picks.length >= 3) { st.picks = []; toast('三点已定面，重新开始选点'); }
    const np = pickWorld(pk);
    const lp = st.picks.length ? pickWorld(st.picks[st.picks.length - 1]) : null;
    if (lp && np && vlen(vsub(np, lp)) < 1e-4) return;   // 同一点连点两次，忽略
    st.picks.push(pk);
    st.cutKind = 'points';
    st.msg = st.picks.length === 3 && !currentPlane() ? '这三点共线，定不出平面，撤销一个点重选' : '';
    drawSolid(); syncHud();
  }

  // ---------- 页面 ----------
  ROUTES.solid3d = function () {
    if (sAutoTimer) { clearInterval(sAutoTimer); sAutoTimer = null; }
    sState.fitDirty = true;
    renderSolid();
    if (sState.auto) startAuto();
  };

  function startAuto() {
    if (sAutoTimer) clearInterval(sAutoTimer);
    sAutoTimer = setInterval(() => {
      const cv = $('#sCanvas');
      if (!cv || !document.body.contains(cv)) { clearInterval(sAutoTimer); sAutoTimer = null; sState.auto = false; return; }
      sState.view.ry += 0.018;
      drawSolid();
    }, 33);
  }

  function modeBar() {
    return '<div class="solid-modes">' +
      [['view', '👁 观察'], ['move', '✥ 移动体'], ['spin', '↻ 转体']].map(([k, l]) =>
        '<button class="solid-mode' + (sState.mode === k ? ' on' : '') + '" data-mode="' + k + '">' + l + '</button>').join('') +
      '</div>';
  }

  function posRow(k, v) {
    return '<label class="pos-item"><span>' + k.toUpperCase() + '</span>' +
      '<input type="range" data-pos="' + k + '" min="-8" max="8" step="0.05" value="' + v + '">' +
      '<b>' + v.toFixed(1) + '</b></label>';
  }

  const RAD2DEG = 180 / Math.PI;
  function rotRow(k, rad) {
    const deg = Math.round(rad * RAD2DEG);
    return '<label class="pos-item pos-rot"><span>绕 ' + k.toUpperCase() + '</span>' +
      '<input type="range" data-rot="' + k + '" min="-180" max="180" step="1" value="' + deg + '">' +
      '<b>' + deg + '°</b></label>';
  }

  function panelHTML() {
    const st = sState, b = st.bodies[st.sel] || st.bodies[0];
    const tabs = st.bodies.map((x, i) => {
      const c = bodyColor(x);
      return '<span class="body-tab' + (i === st.sel ? ' on' : '') + '" data-sel="' + i + '" style="border-color:' + (i === st.sel ? c : 'transparent') + ';">' +
        '<i style="background:' + c + ';"></i>' + (i + 1) + '·' + SOLID_LABELS[x.kind] + '</span>';
    }).join('');

    const cutChips = [['points', '✎ 三点截面'], ['para', '▤ 平行切'], ['none', '不切']].map(([k, l]) =>
      '<span class="chip ' + (st.cutKind === k ? 'on' : '') + '" data-cut="' + k + '">' + l + '</span>').join('') +
      '<span class="chip ' + (st.secLabel ? 'on' : '') + '" data-seclabel="1">顶点标 A₁B₁C₁</span>';

    let sub = '';
    if (st.cutKind === 'points') {
      sub = '<div class="tool-controls">' +
        '<button class="btn btn-sm" id="pickUndo">↩ 撤销点</button>' +
        '<button class="btn btn-sm" id="pickClear">清空点</button>' +
        '<button class="btn btn-sm" id="keepFlip">' + (st.keep > 0 ? '保留一侧 ⇄' : '补足侧 ⇄') + '</button>' +
        '<span class="muted" style="font-size:13px;">已选 <b>' + st.picks.length + '</b> / 3 个点</span></div>' +
        '<div class="cut-hint">轻点立体上的<b>顶点或棱上任意位置</b>（会自动吸附），选满 3 个点即确定截面并把立体切开；再点第 4 个点会重新开始选。切完可以「保留一侧 / 补足侧」翻面看。</div>';
    } else if (st.cutKind === 'para') {
      sub = '<div class="tool-controls">' +
        ['x', 'y', 'z', 'diag'].map(a => '<span class="chip ' + (st.para.axis === a ? 'on' : '') + '" data-axis="' + a + '">' +
          ({ x: '竖直 x', y: '水平 y', z: '前后 z', diag: '斜切 x+y' })[a] + '</span>').join('') +
        '<button class="btn btn-sm" id="keepFlip">' + (st.keep > 0 ? '保留一侧 ⇄' : '补足侧 ⇄') + '</button></div>' +
        '<div style="max-width:460px;"><input type="range" id="cutPos" min="0" max="200" value="' +
        Math.round((st.para.pos + 1.2) / 2.4 * 200) + '"></div>';
    }

    return '<div class="solid-tabs">' + tabs + '</div>' +
      '<div class="tool-controls">' +
      '<select id="addKind" style="width:auto;">' + SOLID_LABELS.map((l, i) => '<option value="' + i + '">' + l + '</option>').join('') + '</select>' +
      '<button class="btn btn-sm btn-primary" id="addBody">＋ 添加立体</button>' +
      '<button class="btn btn-sm" id="bodyDel">🗑 删除选中</button>' +
      '<button class="btn btn-sm" id="solidAuto">' + (st.auto ? '⏸ 停转' : '▶ 自动转') + '</button></div>' +
      '<div class="sec-h">📍 选中体位置</div>' +
      '<div class="pos-grid">' + posRow('x', b.pos[0]) + posRow('y', b.pos[1]) + posRow('z', b.pos[2]) + '</div>' +
      '<div class="sec-h">↻ 选中体朝向 <span class="muted" style="font-weight:400;font-size:12px;">绕自身体心转</span></div>' +
      '<div class="pos-grid rot-grid">' + rotRow('x', b.rot[0]) + rotRow('y', b.rot[1]) + rotRow('z', b.rot[2]) + '</div>' +
      '<div class="tool-controls">' +
      '<button class="btn btn-sm" id="bodyReset">↺ 转正</button>' +
      '<button class="btn btn-sm" id="bodySkew">⟳ 斜放 45°</button>' +
      '<span class="muted" style="font-size:12.5px;">每个立体各转各的，互不影响</span></div>' +
      '<div class="sec-h">🔪 截面</div>' +
      '<div class="tool-controls">' + cutChips + '</div>' + sub +
      '<div id="sectionInfo" class="solid-info">拖动旋转视角 · 双指或滚轮缩放</div>';
  }

  function renderSolid() {
    const st = sState;
    const stage = '<div class="solid-stage" id="solidStage"><canvas id="sCanvas"></canvas>' +
      '<div class="solid-hud" id="solidHud"></div></div>';
    if (st.full) {
      app.innerHTML = '<div class="solid-fs">' +
        '<div class="solid-fs-top"><span>◈ 3D 构造器 · 全屏观察</span>' +
        '<span class="solid-fs-tip">拖动旋转 · 双指缩放 · 轻点选点</span>' +
        '<button class="btn btn-sm" id="solidExitFull">✕ 退出</button></div>' +
        stage +
        '<div class="solid-fs-bar">' + modeBar() + '<button class="btn btn-sm" id="sheetToggle">⚙ 面板</button></div>' +
        '<div class="solid-sheet' + (st.sheet ? ' on' : '') + '" id="solidSheet">' +
        '<div class="solid-sheet-h"><b>立体与截面</b><button class="btn btn-sm" id="sheetClose">收起</button></div>' +
        panelHTML() + '</div></div>';
    } else {
      app.innerHTML = '<div class="card"><div class="card-title">◈ 3D 立体几何构造器</div>' +
        '<div class="section-desc">7 种立体，可同时摆多个。拖动转视角，<b>轻点立体上的顶点选 3 个点</b>即确定截面并切开；每个立体都能单独移动、单独转。</div>' +
        '<div style="display:flex;justify-content:center;">' + stage + '</div>' +
        '<div class="tool-controls" style="margin-top:10px;">' +
        '<button class="btn btn-sm" id="solidFull">⛶ 全屏观察</button>' +
        '<button class="btn btn-sm" id="viewReset">↺ 复位视角</button>' +
        '<span class="muted" style="font-size:13px;" id="zoomLabel">缩放 100%</span></div>' +
        modeBar() + panelHTML() + '</div>';
    }
    bindSolid();
    drawSolid();
    syncHud();

    if (sResizeHandler) window.removeEventListener('resize', sResizeHandler);
    sResizeHandler = () => { drawSolid(); };
    window.addEventListener('resize', sResizeHandler);
  }

  function bindSolid() {
    const st = sState;
    const cv = $('#sCanvas');
    const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };

    app.querySelectorAll('[data-mode]').forEach(el => el.addEventListener('click', () => {
      st.mode = el.dataset.mode;
      app.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === st.mode));
      syncHud();
    }));
    app.querySelectorAll('[data-sel]').forEach(el => el.addEventListener('click', () => {
      st.sel = +el.dataset.sel; renderSolid();
    }));
    app.querySelectorAll('[data-cut]').forEach(el => el.addEventListener('click', () => {
      st.cutKind = el.dataset.cut;
      if (st.cutKind === 'none') { st.picks = []; st.msg = ''; }
      renderSolid();
    }));
    app.querySelectorAll('[data-axis]').forEach(el => el.addEventListener('click', () => {
      st.para.axis = el.dataset.axis; st.cutKind = 'para'; renderSolid();
    }));
    app.querySelectorAll('[data-pos]').forEach(el => {
      el.addEventListener('input', e => {
        const b = st.bodies[st.sel]; if (!b) return;
        b.pos[{ x: 0, y: 1, z: 2 }[el.dataset.pos]] = +e.target.value;
        const out = el.parentElement.querySelector('b');
        if (out) out.textContent = (+e.target.value).toFixed(1);
        drawSolid(); syncHud();
      });
    });

    app.querySelectorAll('[data-rot]').forEach(el => {
      el.addEventListener('input', e => {
        const b = st.bodies[st.sel]; if (!b) return;
        b.rot[{ x: 0, y: 1, z: 2 }[el.dataset.rot]] = +e.target.value / RAD2DEG;
        const out = el.parentElement.querySelector('b');
        if (out) out.textContent = e.target.value + '°';
        drawSolid(); syncHud();
      });
    });
    app.querySelectorAll('[data-seclabel]').forEach(el => el.addEventListener('click', () => {
      st.secLabel = !st.secLabel; renderSolid();
    }));

    on('#addBody', 'click', () => {
      if (st.bodies.length >= 6) { toast('最多同时摆 6 个立体'); return; }
      const kind = +($('#addKind') ? $('#addKind').value : 0);
      // 间距按已有立体的横向半宽算，避免新体和老体穿插在一起
      let rightmost = -Infinity;
      st.bodies.forEach(b => {
        const half = Math.max.apply(null, D.solids[b.kind].vertices.map(v => Math.abs(v[0])));
        rightmost = Math.max(rightmost, b.pos[0] + half);
      });
      const half = Math.max.apply(null, D.solids[kind].vertices.map(v => Math.abs(v[0])));
      const nx = (isFinite(rightmost) ? rightmost : 0) + half + 0.9;
      st.bodies.push({ id: st.nextId++, kind, pos: [nx, 0, 0], rot: [0, 0, 0], c: st.bodies.length % BODY_COLORS.length });
      st.sel = st.bodies.length - 1;
      st.fitDirty = true;                 // 新体可能超出取景，重新装一下
      renderSolid();
      toast('已添加，可用下方「选中体朝向」单独调角度');
    });
    on('#bodyDel', 'click', () => {
      if (st.bodies.length <= 1) { toast('至少保留一个立体'); return; }
      st.bodies.splice(st.sel, 1);
      st.sel = Math.max(0, st.sel - 1);
      st.picks = [];
      st.fitDirty = true;
      renderSolid();
    });
    on('#bodyReset', 'click', () => {
      const b = st.bodies[st.sel]; if (!b) return;
      b.rot = [0, 0, 0];
      renderSolid();          // 滑块读数跟着回零
    });
    on('#bodySkew', 'click', () => {
      const b = st.bodies[st.sel]; if (!b) return;
      b.rot = [18 / RAD2DEG, 32 / RAD2DEG, 0];
      renderSolid();
    });
    on('#solidAuto', 'click', () => {
      st.auto = !st.auto;
      const btn = $('#solidAuto');
      if (btn) btn.textContent = st.auto ? '⏸ 停转' : '▶ 自动转';
      if (st.auto) startAuto();
      else if (sAutoTimer) { clearInterval(sAutoTimer); sAutoTimer = null; }
    });
    on('#solidFull', 'click', () => {
      st.full = true;
      st.sheet = (window.innerWidth || 0) >= 1100;   // 窄屏先让画布占满屏幕
      renderSolid();
    });
    on('#solidExitFull', 'click', () => { st.full = false; renderSolid(); });
    on('#sheetToggle', 'click', () => { st.sheet = !st.sheet; const sh = $('#solidSheet'); if (sh) sh.classList.toggle('on', st.sheet); });
    on('#sheetClose', 'click', () => { st.sheet = false; const sh = $('#solidSheet'); if (sh) sh.classList.remove('on'); });
    on('#viewReset', 'click', () => { st.view = { rx: 0.42, ry: 0.62, zoom: 1 }; st.fitDirty = true; drawSolid(); syncHud(); });
    on('#pickUndo', 'click', () => { st.picks.pop(); st.msg = ''; drawSolid(); syncHud(); });
    on('#pickClear', 'click', () => { st.picks = []; st.msg = ''; drawSolid(); syncHud(); });
    on('#keepFlip', 'click', () => {
      st.keep = -st.keep;
      const btn = $('#keepFlip');
      if (btn) btn.textContent = st.keep > 0 ? '保留一侧 ⇄' : '补足侧 ⇄';
      drawSolid(); syncHud();
    });
    on('#cutPos', 'input', e => { st.para.pos = (e.target.value - 100) / 100 * 1.2; drawSolid(); syncHud(); });

    if (!cv) return;
    const pts = new Map();
    let drag = null, pinch0 = 0, zoom0 = 1;

    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        const v = [...pts.values()];
        pinch0 = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) || 1;
        zoom0 = st.view.zoom;
        drag = null;
        return;
      }
      const b = st.bodies[st.sel];
      drag = {
        mode: st.mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0,
        pos0: b ? b.pos.slice() : null, rot0: b ? b.rot.slice() : null, acc: [0, 0, 0],
        // 拖动换算是按该体所在深度算的：远近不同的立体手感才一致，不会越远拖得越慢
        depth: b ? viewRot(b.pos)[2] : 0
      };
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        const v = [...pts.values()];
        const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) || 1;
        st.view.zoom = Math.min(4, Math.max(0.3, zoom0 * d / pinch0));
        drawSolid(); syncHud();
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.mode === 'view') {
        st.view.ry += dx * 0.009;
        st.view.rx = Math.max(-1.35, Math.min(1.35, st.view.rx - dy * 0.009));
      } else if (drag.mode === 'move') {
        const b = st.bodies[st.sel]; if (!b || !drag.pos0) return;
        const d = screenDeltaToWorld(dx, dy, drag.depth);
        drag.acc = [drag.acc[0] + d[0], drag.acc[1] + d[1], drag.acc[2] + d[2]];
        b.pos = [drag.pos0[0] + drag.acc[0], drag.pos0[1] + drag.acc[1], drag.pos0[2] + drag.acc[2]];
      } else if (drag.mode === 'spin') {
        const b = st.bodies[st.sel]; if (!b) return;
        b.rot = [b.rot[0] + dy * 0.009, b.rot[1] + dx * 0.009, b.rot[2]];
      }
      drawSolid(); syncHud();
    });
    const up = e => {
      pts.delete(e.pointerId);
      // 轻点（没怎么移动）= 选一个点；拖动 = 转视角/移动/转体
      if (drag && drag.moved < 8 && drag.mode === 'view' && sState.cutKind === 'points') {
        addPick(hitTest(e.clientX, e.clientY, cv));
      }
      // 拖出画面就把镜头拉回来，别让立体「丢了」
      if (drag && drag.mode === 'move' && drag.moved >= 8) {
        const b = sState.bodies[sState.sel];
        if (b) {
          const q = project(b.pos, cv.width, cv.height);
          if (q.x < 0 || q.x > cv.width || q.y < 0 || q.y > cv.height) {
            sState.fitDirty = true;
            drawSolid();
            toast('立体拖出画面了，已自动重新取景');
          }
        }
      }
      drag = null;
      if (!pts.size) pinch0 = 0;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      st.view.zoom = Math.min(4, Math.max(0.3, st.view.zoom * Math.exp(-e.deltaY * 0.0012)));
      drawSolid(); syncHud();
    }, { passive: false });

    if (sKeyHandler) window.removeEventListener('keydown', sKeyHandler);
    sKeyHandler = e => {
      if (!sState.full) return;
      if (e.key === 'Escape') { sState.full = false; renderSolid(); }
    };
    window.addEventListener('keydown', sKeyHandler);
  }

  function syncHud() {
    const st = sState, b = st.bodies[st.sel];
    const hud = $('#solidHud');
    if (hud) {
      const hint = st.mode === 'move' ? '✥ 拖动移动选中体' : st.mode === 'spin' ? '↻ 拖动旋转选中体' : '👁 拖动旋转视角';
      hud.innerHTML = '<b>' + st.bodies.length + ' 个立体</b>' + (b ? ' · #' + (st.sel + 1) + ' ' + SOLID_LABELS[b.kind] : '') +
        '<br>' + hint + (st.cutKind === 'points' && st.mode === 'view' ? ' · 轻点选点' : '') +
        ' · 缩放 ' + Math.round(st.view.zoom * 100) + '%';
    }
    const zl = $('#zoomLabel');
    if (zl) zl.textContent = '缩放 ' + Math.round(st.view.zoom * 100) + '%';
  }

  function drawSolid() {
    const cv = $('#sCanvas'); if (!cv) return;
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    const st = sState;
    const dpr = window.devicePixelRatio || 1;
    const rect = cv.getBoundingClientRect();
    const cssW = Math.max(180, Math.round(rect.width || cv.clientWidth || 420));
    const cssH = Math.max(180, Math.round(rect.height || cv.clientHeight || cssW * 0.75));
    const W = Math.max(180, Math.round(cssW * dpr)), H = Math.max(180, Math.round(cssH * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14181F'; ctx.fillRect(0, 0, W, H);

    const k = Math.max(0.8, Math.min(2.2, W / 520));   // 线宽/字号随画布缩放
    if (st.fitDirty || st.fit.W !== W || st.fit.H !== H) { computeFit(W, H); st.fitDirty = false; }
    const sc = curScale();
    st.lastS = sc;
    const lineW = Math.max(1.4, 1.7 * k);

    const plane = currentPlane();
    const faceList = [];
    const sections = [];

    st.bodies.forEach((b, bi) => {
      const col = bodyColor(b);
      const base = D.solids[b.kind];
      const wv = bodyVerts(b);
      let faces = base.faces.map(f => f.map(i => wv[i]));
      if (plane) {
        const res = window.Cut.cutSolid({ vertices: wv, edges: base.edges, faces: base.faces }, plane, st.keep);
        faces = res.faces;
        if (res.section && res.section.length >= 3) {
          sections.push({ bi, sec: res.section, area: window.Cut.sectionArea(res.section, plane) });
        }
      }
      faces.forEach(poly => {
        if (poly.length < 3) return;
        const ps = poly.map(p => project(p, W, H, sc));
        const depth = ps.reduce((s, q) => s + q.depth, 0) / ps.length;
        faceList.push({ ps, depth, col, sel: bi === st.sel });
      });
    });

    // 画家算法：远的先画
    faceList.sort((a, b) => b.depth - a.depth);
    faceList.forEach(f => {
      ctx.beginPath();
      f.ps.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath();
      ctx.fillStyle = hexA(f.col, f.sel ? 0.34 : 0.2);
      ctx.fill();
      ctx.strokeStyle = hexA(f.col, f.sel ? 0.65 : 0.4);
      ctx.lineWidth = lineW * 0.8;
      ctx.stroke();
    });

    // 未切时补画棱，背面虚线，形体更清楚
    if (!plane) {
      st.bodies.forEach((b, bi) => {
        const col = bodyColor(b);
        const ps = bodyVerts(b).map(p => project(p, W, H, sc));
        D.solids[b.kind].edges.forEach(([a, c]) => {
          const back = (ps[a].depth + ps[c].depth) / 2 > 0;   // 深度大 = 远 = 背面
          ctx.save();
          ctx.strokeStyle = back ? 'rgba(150,168,196,0.5)' : hexA(col, bi === st.sel ? 1 : 0.8);
          ctx.lineWidth = back ? lineW * 0.7 : lineW;
          if (back) ctx.setLineDash([5 * k, 4 * k]);
          ctx.beginPath(); ctx.moveTo(ps[a].x, ps[a].y); ctx.lineTo(ps[c].x, ps[c].y); ctx.stroke();
          ctx.restore();
        });
        // 顶点：可点的点画成小圆，选中体更亮
        ps.forEach(q => {
          ctx.beginPath();
          ctx.arc(q.x, q.y, (bi === st.sel ? 3.4 : 2.6) * k, 0, Math.PI * 2);
          ctx.fillStyle = bi === st.sel ? '#FFD666' : 'rgba(255,214,102,0.55)';
          ctx.fill();
        });
      });
    } else {
      // 切了以后仍标出顶点点位，方便继续选点
      st.bodies.forEach((b, bi) => {
        if (bi !== st.sel) return;
        bodyVerts(b).map(p => project(p, W, H, sc)).forEach(q => {
          ctx.beginPath(); ctx.arc(q.x, q.y, 3 * k, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,214,102,0.7)'; ctx.fill();
        });
      });
    }

    // 截面（琥珀色，画在最上面，不会被遮住），顶点依次标 A₁ B₁ C₁ …
    let letterAt = 0;
    sections.forEach(s => {
      const ps = s.sec.map(p => project(p, W, H, sc));
      s.labels = sectionLabels(ps.length, letterAt);
      letterAt += ps.length;
      ctx.beginPath();
      ps.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(245,166,35,0.55)'; ctx.fill();
      ctx.strokeStyle = '#FFD666'; ctx.lineWidth = 2.4 * k; ctx.stroke();
      ps.forEach(q => { ctx.beginPath(); ctx.arc(q.x, q.y, 3.2 * k, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); });

      if (!st.secLabel) return;
      // 从截面中心朝外推一段再落字，标签不会压在棱上
      let mx = 0, my = 0;
      ps.forEach(q => { mx += q.x; my += q.y; });
      mx /= ps.length; my /= ps.length;
      ctx.save();
      ctx.font = 'bold ' + Math.round(13 * k) + 'px -apple-system,"Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.6 * k; ctx.strokeStyle = 'rgba(12,16,22,0.94)'; ctx.lineJoin = 'round';
      ps.forEach((q, i) => {
        let dx = q.x - mx, dy = q.y - my;
        const d = Math.hypot(dx, dy) || 1;
        dx /= d; dy /= d;
        const tx = Math.max(18 * k, Math.min(W - 18 * k, q.x + dx * 17 * k));
        const ty = Math.max(18 * k, Math.min(H - 18 * k, q.y + dy * 17 * k));
        ctx.strokeText(s.labels[i], tx, ty);
        ctx.fillStyle = '#FFE9A8';
        ctx.fillText(s.labels[i], tx, ty);
      });
      ctx.restore();
    });

    // 已选的点 + 序号
    if (st.cutKind === 'points' && st.picks.length && !(plane && sections.length)) {
      const pp = st.picks.map(pickWorld).filter(Boolean).map(p => project(p, W, H, sc));
      if (pp.length === 2) {
        ctx.save(); ctx.setLineDash([6 * k, 5 * k]);
        ctx.strokeStyle = 'rgba(255,122,220,0.8)'; ctx.lineWidth = 1.8 * k;
        ctx.beginPath(); ctx.moveTo(pp[0].x, pp[0].y); ctx.lineTo(pp[1].x, pp[1].y); ctx.stroke();
        ctx.restore();
      }
      pp.forEach((q, i) => {
        ctx.beginPath(); ctx.arc(q.x, q.y, 10.5 * k, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(233,88,196,0.92)'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * k; ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold ' + Math.round(12.5 * k) + 'px -apple-system,"Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), q.x, q.y + 0.5 * k);
      });
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }

    // 底部提示
    let tip = st.msg;
    if (!tip) {
      if (st.cutKind === 'points') {
        if (st.picks.length < 3) tip = '轻点顶点或棱上一点，已选 ' + st.picks.length + '/3';
        else if (!plane) tip = '三点共线，撤一个点重选';
      } else if (st.cutKind === 'para' && !sections.length) {
        tip = '这个位置没切到立体，拖滑块换个位置';
      } else if (plane && !sections.length) {
        tip = '平面没穿过立体，换几个点试试';
      }
    }
    if (tip) {
      ctx.save();
      ctx.font = Math.round(13.5 * k) + 'px -apple-system,"Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillText(tip, W / 2, H - 16 * k);
      ctx.restore();
    }

    // 面板里的文字信息
    const info = $('#sectionInfo');
    if (info) {
      if (sections.length) {
        if (sections.length === 1) {
          info.textContent = '📐 截面 ' + sections[0].sec.length + ' 边形 ' + (sections[0].labels || []).join('') +
            ' · 面积 ' + sections[0].area.toFixed(2) +
            ' · ' + (plane.label || '三点截面') + (st.keep < 0 ? ' · 补足侧' : '');
        } else {
          info.textContent = '📐 ' + sections.length + ' 个立体被切开 · ' +
            sections.map(s => (s.labels || []).join('') + ' / ' + s.area.toFixed(2)).join(' · ');
        }
      } else if (st.cutKind === 'points') {
        // 三个点选满了但没截面，有两种原因，别混成一句话
        if (st.picks.length === 3) {
          info.textContent = plane ? '⚠ 这个平面没穿过立体，换几个点试试' : '⚠ 三点共线，定不出平面，撤掉一个点重选';
        } else {
          info.textContent = '✎ 已选 ' + st.picks.length + '/3 个点，再点 ' + (3 - st.picks.length) + ' 个就能切';
        }
      } else {
        info.textContent = '拖动旋转视角 · 双指或滚轮缩放';
      }
    }
  }

  // 测试钩子：几何换算的纯函数（不影响页面行为）
  window.__SOLID__ = {
    sState, project, unprojectAt, unproject, screenDeltaToWorld,
    currentPlane, pickWorld, bodyVerts, bodyPoint, bodyCenter, sectionLabels,
    fitScale, viewRot, hitTest, addPick, drawSolid
  };

  // ===== 学习记录 =====
  ROUTES.records = function () {
    const m = Store.mastery(), rec = Store.records();
    const learned = D.principles.filter(p => m[p.id] !== undefined).sort((a, b) => m[b.id] - m[a.id]);
    app.innerHTML =
      '<div class="card"><div class="card-title">学习记录</div>' +
      '<div class="stat-row"><div class="stat"><div class="num">' + learned.length + '</div><div class="label">已学原理</div></div>' +
      '<div class="stat"><div class="num">' + rec.length + '</div><div class="label">累计答题</div></div>' +
      '<div class="stat"><div class="num">' + Store.mistakes().length + '</div><div class="label">原理错题</div></div></div></div>' +
      '<div class="card"><div class="card-title">原理掌握度</div>' +
      (learned.length ? learned.map(p =>
        '<div style="margin-bottom:14px;"><div style="display:flex;justify-content:space-between;font-size:14px;"><span>' + esc(p.name) + '</span><span>' + m[p.id] + '%</span></div>' +
        '<div style="background:var(--bg);height:8px;border-radius:4px;margin-top:4px;"><div style="background:var(--primary);height:8px;border-radius:4px;width:' + m[p.id] + '%;"></div></div></div>'
      ).join('') : '<div class="empty">还没有学习记录，去知识库学一个原理吧</div>') + '</div>';
  };

  // ===== 错题本 =====
  const ERR_TAGS = ['原理未理解', '原理混淆', '忽略适用条件', '逻辑漏洞', '计算失误'];
  ROUTES.mistakes = function () {
    const all = Store.mistakes();
    app.innerHTML =
      '<div class="card"><div class="card-title">原理型错题本</div>' +
      '<div class="section-desc">按「错误原理标签」归类，错一题补学一个原理。</div>' +
      '<div style="display:flex;gap:10px;"><button class="btn btn-sm" id="exportM">📄 导出打印</button><button class="btn btn-sm" id="clearM">清空错题本</button></div></div>' +
      (all.length ? all.map((m, i) =>
        '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><b>' + esc(m.principleName || '未知原理') + '</b><span class="tag tag-danger">' + esc(m.errorTag || '其他') + '</span></div>' +
        '<div class="sec-body" style="font-size:14px;margin-top:8px;">' + esc(m.stem) + '</div>' +
        '<div class="muted" style="font-size:13px;margin-top:8px;">错因原理：' + esc(m.summary) + '</div>' +
        '<div style="margin-top:10px;display:flex;gap:8px;">' + (m.principleId ? '<button class="btn btn-sm" data-review="' + m.principleId + '">复习对应原理</button>' : '') +
        '<button class="btn btn-sm" data-del="' + i + '">删除</button></div></div>'
      ).join('') : '<div class="card"><div class="empty">还没有错题。去刷题，系统会把错题自动归入「原理漏洞」</div></div>');
    app.querySelectorAll('[data-review]').forEach(el => el.addEventListener('click', () => detail(el.dataset.review)));
    app.querySelectorAll('[data-del]').forEach(el => el.addEventListener('click', () => { Store.removeMistake(all[+el.dataset.del].id); ROUTES.mistakes(); }));
    $('#clearM').addEventListener('click', () => { if (confirm('确定清空全部错题？')) { Store.clearMistakes(); ROUTES.mistakes(); } });
    $('#exportM').addEventListener('click', () => {
      if (!all.length) { toast('暂无错题可导出'); return; }
      const groups = {};
      all.forEach(m => { const t = m.errorTag || '其他'; (groups[t] = groups[t] || []).push(m); });
      const lines = ['《数源数学》原理错题本', '导出时间：' + new Date().toLocaleString('zh-CN'), '共 ' + all.length + ' 题', ''];
      Object.keys(groups).forEach(t => {
        lines.push('【' + t + '】' + groups[t].length + ' 题');
        groups[t].forEach((m, i) => { lines.push((i + 1) + '. [' + (m.principleName || '') + ']'); lines.push('   题目：' + (m.stem || '')); lines.push('   错因原理：' + (m.summary || '')); lines.push(''); });
      });
      navigator.clipboard.writeText(lines.join('\n')).then(() => toast('已复制到剪贴板，可粘贴打印')).catch(() => toast('复制失败，请手动选择文本'));
    });
  };

  // ===== 教师端（本地答题聚合）=====
  ROUTES.teacher = function () {
    const rec = Store.records();
    const byP = {};
    rec.forEach(r => {
      if (!r.principleId) return;
      const g = byP[r.principleId] || (byP[r.principleId] = { total: 0, right: 0 });
      g.total++; if (r.correct) g.right++;
    });
    const rows = Object.keys(byP).map(pid => {
      const p = D.principles.find(x => x.id === pid) || {};
      const g = byP[pid];
      return { name: p.name || pid, rate: Math.round(g.right / g.total * 100), total: g.total };
    }).sort((a, b) => a.rate - b.rate);
    app.innerHTML =
      '<div class="card"><div class="card-title">教师学情（本机答题数据）</div>' +
      '<div class="section-desc">网页版基于本机 localStorage 的答题记录聚合（非云端多人数据）。云版本请见小程序端。</div>' +
      '<div class="stat-row"><div class="stat"><div class="num">' + rec.length + '</div><div class="label">累计答题</div></div>' +
      '<div class="stat"><div class="num">' + rows.length + '</div><div class="label">涉及原理</div></div></div></div>' +
      '<div class="card"><div class="card-title">按原理正确率（薄弱在前）</div>' +
      (rows.length ? rows.map(r =>
        '<div style="margin-bottom:14px;"><div style="display:flex;justify-content:space-between;font-size:14px;"><span>' + esc(r.name) + ' <span class="muted">(' + r.total + '题)</span></span><span style="color:' + (r.rate < 60 ? 'var(--danger)' : 'var(--success)') + ';">' + r.rate + '%</span></div>' +
        '<div style="background:var(--bg);height:8px;border-radius:4px;margin-top:4px;"><div style="background:' + (r.rate < 60 ? 'var(--danger)' : 'var(--success)') + ';height:8px;border-radius:4px;width:' + r.rate + '%;"></div></div></div>'
      ).join('') : '<div class="empty">还没有答题数据。先去刷题，学情会在这里显示</div>') + '</div>';
  };
})();
