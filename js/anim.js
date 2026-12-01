/* 数源数学 · 可视化动画引擎 v2（网页版）
   ---------------------------------------------------------------
   设计原则
   1) 等比坐标：数学单位 → 像素只有一个缩放系数 s，图形永不变形
      （割线斜率、椭圆离心率、渐近线角度在放大到全屏后依然严格正确）
   2) 每个动画都有：阶段字幕（现在在演示哪一步）+ 实时读数（当场算出的数）
      读数用同一套公式算，不是写死的文字
   3) 画布随容器自适应重绘，手机 / 平板 / 电脑 / 全屏用同一套绘制逻辑
   4) 对外 API
        MathAnim.render(canvas, type, t, w, h)   单帧渲染
        MathAnim.mount(canvas, type)             挂载播放器
        MathAnim.openFullscreen(type, title)     全屏放大
        MathAnim.tip / name / formula / period / types
*/
window.MathAnim = (function () {
  'use strict';

  const C = {
    bg1: '#121A28', bg2: '#0A0E15', grid: 'rgba(118,158,214,0.07)',
    axis: '#3A4760', text: '#DAE4F3', dim: '#818FA8', faint: '#4B576E',
    blue: '#6EA8FE', amber: '#F5A623', green: '#3ED598', red: '#FF6B6B',
    yellow: '#FFD666', purple: '#B693FF', cyan: '#4FD1E0', white: '#FFFFFF'
  };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const n2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  function seq(a, b, st) { const r = []; for (let x = a; x <= b + 1e-9; x += st) r.push(x); return r; }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  /* ================= 绘图上下文 ================= */
  function makeG(ctx, w, h) {
    const k = clamp(Math.min(w / 480, h / 320), 0.66, 2.2);
    const g = {
      ctx, w, h, k,
      fs(n) { return Math.max(9, Math.round(n * k * 10) / 10); },

      clear() {
        const gd = ctx.createLinearGradient(0, 0, w * 0.25, h);
        gd.addColorStop(0, C.bg1); gd.addColorStop(1, C.bg2);
        ctx.fillStyle = gd; ctx.fillRect(0, 0, w, h);
        const st = Math.max(18, 26 * k);
        ctx.fillStyle = C.grid;
        for (let y = st; y < h; y += st) for (let x = st; x < w; x += st) ctx.fillRect(x, y, 1.5, 1.5);
      },

      txt(s, x, y, o) {
        o = o || {};
        const sz = o.fs || 13 * k;
        ctx.save();
        ctx.font = (o.bold ? '600 ' : '') + sz + 'px -apple-system,"Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textBaseline = 'alphabetic';
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        if (o.pill) {
          ctx.textAlign = 'left';
          const tw = ctx.measureText(s).width;
          const pw = tw + sz * 1.0, ph = sz * 1.75;
          let px = x - pw / 2;
          if (o.align === 'left') px = x - sz * 0.4;
          if (o.align === 'right') px = x - pw + sz * 0.4;
          const py = y - ph * 0.74;
          ctx.fillStyle = o.pillBg || 'rgba(8,12,19,0.78)';
          roundRect(ctx, px, py, pw, ph, ph / 2); ctx.fill();
          ctx.strokeStyle = o.pillBorder || 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = o.c || C.text; ctx.textAlign = 'center';
          ctx.fillText(s, px + pw / 2, y);
        } else {
          ctx.textAlign = o.align || 'left';
          ctx.fillStyle = o.c || C.text;
          ctx.fillText(s, x, y);
        }
        ctx.restore();
      },

      dot(x, y, r, c, glow) {
        ctx.save();
        if (glow) { ctx.shadowColor = c; ctx.shadowBlur = r * 3.4; }
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.restore();
      },

      seg(x1, y1, x2, y2, o) {
        o = o || {};
        ctx.save();
        ctx.strokeStyle = o.c || C.axis; ctx.lineWidth = o.lw || 1.5;
        ctx.lineCap = 'round';
        if (o.dash) ctx.setLineDash(o.dash);
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        if (o.glow) { ctx.shadowColor = o.c; ctx.shadowBlur = o.glow; }
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
      },

      arrow(x1, y1, x2, y2, o) {
        o = o || {};
        this.seg(x1, y1, x2, y2, o);
        const a = Math.atan2(y2 - y1, x2 - x1), hl = o.hl || 8 * k;
        ctx.save(); ctx.fillStyle = o.c || C.axis;
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        ctx.beginPath(); ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - hl * Math.cos(a - 0.42), y2 - hl * Math.sin(a - 0.42));
        ctx.lineTo(x2 - hl * Math.cos(a + 0.42), y2 - hl * Math.sin(a + 0.42));
        ctx.closePath(); ctx.fill(); ctx.restore();
      },

      arc(cx, cy, r, a0, a1, o) {
        o = o || {};
        ctx.save();
        ctx.strokeStyle = o.c || C.axis; ctx.lineWidth = o.lw || 1.6;
        if (o.dash) ctx.setLineDash(o.dash);
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1, !!o.ccw); ctx.stroke();
        ctx.restore();
      },

      /* 闭合多边形：fill / stroke 可选 */
      poly(pts, o) {
        o = o || {};
        ctx.save();
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
        if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.lw || 1.5; if (o.dash) ctx.setLineDash(o.dash); ctx.stroke(); }
        ctx.restore();
      },

      curve(pts, o) {
        if (!pts.length) return;
        o = o || {};
        ctx.save();
        ctx.strokeStyle = o.c || C.blue; ctx.lineWidth = o.lw || 2.4;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (o.dash) ctx.setLineDash(o.dash);
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        if (o.glow) { ctx.shadowColor = o.c; ctx.shadowBlur = o.glow; }
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.stroke(); ctx.restore();
      },

      /* 一元函数曲线（自动跳过出界的点，出界处断开，不会拉出假线） */
      fn(x0, x1, st, f, P, o) {
        o = o || {};
        const pts = [];
        let run = [];
        for (let x = x0; x <= x1 + 1e-9; x += st) {
          const y = f(x);
          const px = P.X(x), py = P.Y(y);
          const ok = isFinite(px) && isFinite(py) && py > -4000 && py < 8000;
          if (!ok) { if (run.length > 1) pts.push(run); run = []; continue; }
          run.push([px, py]);
        }
        if (run.length > 1) pts.push(run);
        ctx.save();
        ctx.strokeStyle = o.c || C.blue; ctx.lineWidth = o.lw || 2.4;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (o.dash) ctx.setLineDash(o.dash);
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        if (o.glow) { ctx.shadowColor = o.c; ctx.shadowBlur = o.glow; }
        pts.forEach(line => {
          ctx.beginPath();
          line.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
          ctx.stroke();
        });
        ctx.restore();
      },

      /* 等比坐标：xmin..xmax / ymin..ymax，取同一像素缩放 s，居中放置 */
      plot(o) {
        const pad = Object.assign({ l: 46, r: 24, t: 58, b: 46 }, o.pad || {});
        const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
        const s = Math.min(pw / (o.xmax - o.xmin), ph / (o.ymax - o.ymin));
        const left = pad.l + (pw - (o.xmax - o.xmin) * s) / 2;
        const top = pad.t + (ph - (o.ymax - o.ymin) * s) / 2;
        return {
          s, left, top, ctx, xmin: o.xmin, xmax: o.xmax, ymin: o.ymin, ymax: o.ymax,
          X: (x) => left + (x - o.xmin) * s,
          Y: (y) => top + (o.ymax - y) * s,
          region: { x: left, y: top, w: (o.xmax - o.xmin) * s, h: (o.ymax - o.ymin) * s },
          clipRect() {
            ctx.save(); ctx.beginPath();
            ctx.rect(left - 2, top - 2, (o.xmax - o.xmin) * s + 4, (o.ymax - o.ymin) * s + 4);
            ctx.clip();
          }
        };
      },

      axis(P, o) {
        o = o || {};
        const r = P.region;
        const hasX = P.ymin <= 0 && P.ymax >= 0, hasY = P.xmin <= 0 && P.xmax >= 0;
        const ay = hasX ? P.Y(0) : r.y + r.h;
        const ax = hasY ? P.X(0) : r.x;
        this.arrow(r.x - 10, ay, r.x + r.w + 12, ay, { c: C.axis, lw: 1.3, hl: 7 * k });
        this.arrow(ax, r.y + r.h + 10, ax, r.y - 12, { c: C.axis, lw: 1.3, hl: 7 * k });
        if (P.s > 24) {
          for (let x = Math.ceil(P.xmin); x <= P.xmax; x++) {
            if (x === 0) continue;
            const px = P.X(x); this.seg(px, ay - 3 * k, px, ay + 3 * k, { c: C.axis, lw: 1 });
          }
          for (let y = Math.ceil(P.ymin); y <= P.ymax; y++) {
            if (y === 0) continue;
            const py = P.Y(y); this.seg(ax - 3 * k, py, ax + 3 * k, py, { c: C.axis, lw: 1 });
          }
        }
        // 轴标贴边时改成右对齐，避免被画布裁掉半个字
        const xr = r.x + r.w + 12 * k, xrx = Math.min(xr, w - 12 * k);
        this.txt('x', xrx, Math.min(ay + 15 * k, h - 10 * k), { c: C.dim, fs: 12 * k, align: xrx < xr ? 'right' : 'left' });
        this.txt('y', ax + 8 * k, Math.max(11 * k, r.y - 8 * k), { c: C.dim, fs: 12 * k });
        if (hasX && hasY) this.txt('O', ax - 13 * k, ay + 15 * k, { c: C.dim, fs: 12 * k });
      },

      /* 左上角实时读数 */
      hud(items) {
        const lh = 20 * k, maxW = w - 26 * k;
        items.forEach((it, i) => {
          const str = String(it.s);
          let sz = (it.fs || 12.5) * k;
          // 按「中文 1em / 西文 0.56em」估宽，窄画布上顶到边就等比收字号，不裁字
          const unit = Array.from(str).reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : 0.56), 0);
          if (unit * sz > maxW) sz = Math.max(8, sz * maxW / (unit * sz));
          this.txt(str, 14 * k, 24 * k + i * lh, { c: it.c || C.text, fs: sz, bold: !!it.bold });
        });
      },

      /* 底部字幕 */
      cap(s) {
        this.txt(s, w / 2, h - 14 * k, { c: '#C6D3E6', fs: 12.5 * k, align: 'center', pill: true, pillBg: 'rgba(8,12,19,0.82)' });
      },

      /* 竖直定长条：把「定值」画成一根长度不变的尺子 */
      vbar(x, yBot, yTop, cuts, cols) {
        const total = yBot - yTop;
        let acc = 0;
        cuts.forEach((v, i) => {
          const hh = total * v;
          ctx.fillStyle = cols[i];
          ctx.fillRect(x - 5 * k, yBot - acc - hh, 10 * k, hh);
          acc += hh;
        });
        this.seg(x, yTop, x, yBot, { c: '#0A0E15', lw: 1.2 });
        this.seg(x - 8 * k, yTop, x + 8 * k, yTop, { c: C.white, lw: 1.6, alpha: 0.8 });
        this.seg(x - 8 * k, yBot, x + 8 * k, yBot, { c: C.white, lw: 1.6, alpha: 0.8 });
        this.txt('定值', x, yTop - 8 * k, { c: C.dim, fs: 10.5 * k, align: 'center' });
      }
    };
    return g;
  }

  /* ================= 29 个场景 ================= */
  const SCENES = {

    /* 1 ── 导数：割线变切线 */
    secant: {
      name: '割线变切线（导数的定义）',
      formula: "f′(x₀) = lim(Δx→0) [f(x₀+Δx) − f(x₀)] / Δx",
      tip: 'Q 沿曲线逼近 P，割线 PQ 的斜率趋于 P 处切线斜率 f′(x₀)',
      period: 9,
      draw(g, t) {
        const P = g.plot({ xmin: -1.2, xmax: 6.8, ymin: -1.2, ymax: 10.6, pad: { l: 50, r: 24, t: 70, b: 50 } });
        const f = (x) => x * x / 4, d = (x) => x / 2;
        g.axis(P);
        P.clipRect();
        g.fn(-1, 6.7, 0.03, f, P, { c: C.blue, lw: 2.6 });
        const x0 = 3, y0 = f(x0), kT = d(x0);
        // 切线（先画，作为「目标」）
        g.seg(P.X(x0 - 1.5), P.Y(y0 - kT * 1.5), P.X(x0 + 1.5), P.Y(y0 + kT * 1.5),
          { c: C.green, lw: 1.8, dash: [7, 5], alpha: 0.9 });
        const cyc = (t % 9) / 9;
        const u = cyc < 0.16 ? 0 : clamp((cyc - 0.16) / 0.52, 0, 1);
        const dx = lerp(3.4, 0.05, easeIO(u)), x1 = x0 + dx, y1 = f(x1);
        const A = [P.X(x0), P.Y(y0)], B = [P.X(x1), P.Y(y1)];
        // Δx / Δy 直角三角形
        g.seg(B[0], A[1], B[0], B[1], { c: C.faint, lw: 1.1, dash: [3, 3] });
        g.seg(A[0], A[1], B[0], A[1], { c: C.faint, lw: 1.1, dash: [3, 3] });
        g.seg(A[0], A[1], B[0], B[1], { c: C.amber, lw: 2.6, glow: 6 });
        const kS = (y1 - y0) / dx;
        g.txt('Δx=' + n2(dx), (A[0] + B[0]) / 2, A[1] + 16 * g.k, { c: C.dim, fs: 11 * g.k, align: 'center' });
        g.txt('Δy=' + n2(y1 - y0), B[0] + 6 * g.k, (A[1] + B[1]) / 2, { c: C.dim, fs: 11 * g.k });
        g.dot(A[0], A[1], 5 * g.k, C.red, true); g.dot(B[0], B[1], 4.6 * g.k, C.yellow, true);
        g.txt('P(3, 2.25)', A[0] - 10 * g.k, A[1] - 10 * g.k, { c: C.red, fs: 11 * g.k, align: 'right' });
        g.txt('Q', B[0] + 8 * g.k, B[1] - 6 * g.k, { c: C.yellow, fs: 12 * g.k });
        P.ctx.restore();
        g.hud([
          { s: 'k(割线) = ' + n2(kS) + '   →   k(切线) = ' + n2(kT), c: C.amber },
          { s: '几何意义：差商的极限就是切线斜率', c: C.dim, fs: 11.5 }
        ]);
        g.cap(u < 0.02 ? '① 曲线上取两点 P、Q，连成割线 PQ'
          : u < 0.985 ? '② 割线斜率 = Δy / Δx（平均变化率）'
            : '③ Δx→0 时 Q 贴住 P，割线→切线，差商的极限 = f′(x₀)');
      }
    },

    /* 2 ── 单位圆生成正余弦 */
    unitcircle: {
      name: '单位圆生成正余弦曲线',
      formula: 'sinθ = y(P)，cosθ = x(P)；cosθ = sin(θ + π/2)',
      tip: 'θ 转动时，圆周点的纵坐标扫出 sin 波、横坐标扫出 cos 波',
      period: 11,
      draw(g, t) {
        const s = Math.min((g.w - 96) / 8.7, (g.h - 130) / 2.6);
        const R = s, cy = 66 + (g.h - 130) / 2, cx = 32 + R;
        const wx0 = cx + R + 44, ww = g.w - 18 - wx0;
        const X = (th) => wx0 + ww * th / TAU;
        const th = (t * 0.85) % TAU;

        // θ 轴（与圆心等高）
        g.arrow(wx0 - 10, cy, g.w - 12, cy, { c: C.axis, lw: 1.3, hl: 7 * g.k });
        g.txt('θ', g.w - 24, cy - 10 * g.k, { c: C.dim, fs: 12 * g.k });
        g.txt('0', wx0 - 4, cy + 14 * g.k, { c: C.dim, fs: 10 * g.k });
        [0.5, 1, 1.5, 2].forEach(m => {
          const x = X(m * Math.PI);
          g.seg(x, cy - 3 * g.k, x, cy + 3 * g.k, { c: C.axis, lw: 1 });
          g.txt(m + 'π', x, cy + 15 * g.k, { c: C.dim, fs: 9.5 * g.k, align: 'center' });
        });

        // 单位圆与轴
        g.arc(cx, cy, R, 0, TAU, { c: C.axis, lw: 1.6 });
        g.seg(cx - R - 14, cy, cx + R + 14, cy, { c: C.axis, lw: 1 });
        g.seg(cx, cy + R + 14, cx, cy - R - 14, { c: C.axis, lw: 1 });

        // 波形
        const sinPts = seq(0, TAU, 0.035).map(a => [X(a), cy - R * Math.sin(a)]);
        const cosPts = seq(0, TAU, 0.035).map(a => [X(a), cy - R * Math.cos(a)]);
        g.curve(cosPts, { c: C.blue, lw: 1.8, dash: [5, 4], alpha: 0.85 });
        g.curve(sinPts, { c: C.green, lw: 2.6, glow: 6 });
        g.txt('sinθ', X(Math.PI / 2) + 6 * g.k, cy - R - 6 * g.k, { c: C.green, fs: 11.5 * g.k });
        g.txt('cosθ', X(Math.PI) + 6 * g.k, cy + R + 16 * g.k, { c: C.blue, fs: 11.5 * g.k });

        // 角度弧
        g.arc(cx, cy, R * 0.3, 0, -th, { c: C.yellow, lw: 1.8, ccw: true });
        g.txt('θ=' + (th * 180 / Math.PI).toFixed(0) + '°', cx, cy + R + 34 * g.k, { c: C.yellow, fs: 11.5 * g.k, align: 'center' });

        const px = cx + R * Math.cos(th), py = cy - R * Math.sin(th);
        // 圆内的 sin / cos 两条「投影边」
        g.seg(px, py, px, cy, { c: C.green, lw: 2.6 });
        g.seg(cx, cy, px, cy, { c: C.blue, lw: 2.6 });
        g.seg(cx, cy, px, py, { c: C.text, lw: 1.4, alpha: 0.5 });
        // 到波形的水平投影
        g.seg(px, py, X(th), py, { c: C.amber, lw: 1.2, dash: [3, 3], alpha: 0.8 });
        g.dot(X(th), py, 4.4 * g.k, C.green, true);
        g.dot(cx + R * Math.cos((th + Math.PI / 2) % TAU) * 0, cy, 0, 'transparent');
        g.dot(px, py, 5 * g.k, C.amber, true);

        g.hud([
          { s: 'sinθ = ' + n2(Math.sin(th)) + '    cosθ = ' + n2(Math.cos(th)), c: C.green },
          { s: '横坐标→cos，纵坐标→sin；蓝虚线是 cos 波', c: C.dim, fs: 11.5 }
        ]);
        g.cap('圆周上的点匀速转动，它的纵坐标随时间画出 sin 波 —— 三角函数就是「圆周运动的分解」');
      }
    },

    /* 3 ── 椭圆：距离之和为定值 */
    conic: {
      name: '椭圆：到两焦点距离之和 = 2a',
      formula: '|PF₁| + |PF₂| = 2a，a² = b² + c²，e = c/a < 1',
      tip: 'P 沿椭圆运动时，|PF₁| 与 |PF₂| 此消彼长，但总和恒为长轴长 2a',
      period: 12,
      draw(g, t) {
        const a = 1, b = 0.63, c = Math.sqrt(a * a - b * b);
        const P = g.plot({ xmin: -1.28, xmax: 1.28, ymin: -1.08, ymax: 1.08, pad: { l: 34, r: 62, t: 66, b: 46 } });
        const f1 = -c, f2 = c;
        const th = t * 0.5;
        g.seg(P.X(-a - 0.2), P.Y(0), P.X(a + 0.2), P.Y(0), { c: C.faint, lw: 1, dash: [3, 3] });
        g.seg(P.X(0), P.Y(-b - 0.2), P.X(0), P.Y(b + 0.2), { c: C.faint, lw: 1, dash: [3, 3] });
        g.curve(seq(0, TAU, 0.03).map(u => [P.X(a * Math.cos(u)), P.Y(b * Math.sin(u))]), { c: C.blue, lw: 2.6 });
        g.dot(P.X(f1), P.Y(0), 4.6 * g.k, C.red, true);
        g.dot(P.X(f2), P.Y(0), 4.6 * g.k, C.red, true);
        g.txt('F₁', P.X(f1) - 6 * g.k, P.Y(0) - 9 * g.k, { c: C.red, fs: 11.5 * g.k, align: 'right' });
        g.txt('F₂', P.X(f2) + 6 * g.k, P.Y(0) - 9 * g.k, { c: C.red, fs: 11.5 * g.k });

        const px = a * Math.cos(th), py = b * Math.sin(th);
        const d1 = Math.hypot(px - f1, py), d2 = Math.hypot(px - f2, py);
        g.seg(P.X(f1), P.Y(0), P.X(px), P.Y(py), { c: C.amber, lw: 2.2 });
        g.seg(P.X(f2), P.Y(0), P.X(px), P.Y(py), { c: C.yellow, lw: 2.2 });
        g.dot(P.X(px), P.Y(py), 5 * g.k, C.green, true);
        g.txt('P', P.X(px) + 7 * g.k, P.Y(py) - 7 * g.k, { c: C.green, fs: 12 * g.k });
        g.txt('a', P.X(0) + 4 * g.k, P.Y(-b) + 14 * g.k, { c: C.dim, fs: 11 * g.k });
        g.txt('b', P.X(0) + 4 * g.k, P.Y(0) - 6 * g.k, { c: C.dim, fs: 11 * g.k, align: 'left' });

        // 右侧「定值尺」：两段拼起来总长不变
        const bx = g.w - 30, yTop = 74, yBot = g.h - 62;
        g.vbar(bx, yBot, yTop, [d1 / (2 * a), d2 / (2 * a)], [C.amber, C.yellow]);
        g.txt(n2(d1) + ' + ' + n2(d2) + ' = ' + n2(d1 + d2), g.w - 8 * g.k, yTop - 26 * g.k,
          { c: C.green, fs: 11 * g.k, align: 'right' });
        g.txt('2a', bx + 2 * g.k, yBot + 16 * g.k, { c: C.white, fs: 11 * g.k, align: 'center' });

        g.hud([{ s: 'e = c/a = ' + n2(c / a) + ' < 1（椭圆）', c: C.cyan, fs: 12 }]);
        g.cap('右边这把「尺子」总长始终是 2a：|PF₁| 变长，|PF₂| 就变短，和不变');
      }
    },

    /* 4 ── 双曲线：距离之差为定值 */
    hyperbola: {
      name: '双曲线：到两焦点距离之差 = 2a',
      formula: '| |PF₁| − |PF₂| | = 2a，c² = a² + b²，e = c/a > 1',
      tip: 'P 在右支上，到近焦点近、远焦点远，差的绝对值恒为 2a；渐近线 y=±(b/a)x',
      period: 12,
      draw(g, t) {
        const a = 0.78, b = 0.62, c = Math.sqrt(a * a + b * b), kA = b / a;
        const P = g.plot({ xmin: -1.95, xmax: 1.95, ymin: -1.55, ymax: 1.55, pad: { l: 34, r: 62, t: 66, b: 46 } });
        const X = P.region;
        // 渐近线
        const XL = (X.w / 2) / P.s + 0.2;
        g.seg(P.X(-XL), P.Y(-kA * XL), P.X(XL), P.Y(kA * XL), { c: 'rgba(245,166,35,0.45)', lw: 1.3, dash: [5, 5] });
        g.seg(P.X(-XL), P.Y(kA * XL), P.X(XL), P.Y(-kA * XL), { c: 'rgba(245,166,35,0.45)', lw: 1.3, dash: [5, 5] });
        g.txt('y=±(b/a)x', P.X(XL) - 4 * g.k, P.Y(kA * XL) + 14 * g.k, { c: C.amber, fs: 10.5 * g.k, align: 'right' });

        [-1, 1].forEach(sg => {
          const pts = seq(-1.4, 1.4, 0.03).map(u => [P.X(sg * a * Math.cosh(u)), P.Y(b * Math.sinh(u))]);
          g.curve(pts, { c: C.blue, lw: 2.6 });
        });
        const f1 = -c, f2 = c;
        g.dot(P.X(f1), P.Y(0), 4.4 * g.k, C.red, true);
        g.dot(P.X(f2), P.Y(0), 4.4 * g.k, C.red, true);
        g.txt('F₁', P.X(f1) - 6 * g.k, P.Y(0) + 18 * g.k, { c: C.red, fs: 11 * g.k, align: 'right' });
        g.txt('F₂', P.X(f2) + 6 * g.k, P.Y(0) + 18 * g.k, { c: C.red, fs: 11 * g.k });

        const u = Math.sin(t * 0.55) * 1.15;
        const px = a * Math.cosh(u), py = b * Math.sinh(u);
        const d1 = Math.hypot(px - f1, py), d2 = Math.hypot(px - f2, py);
        g.seg(P.X(f1), P.Y(0), P.X(px), P.Y(py), { c: C.amber, lw: 2 });
        g.seg(P.X(f2), P.Y(0), P.X(px), P.Y(py), { c: C.yellow, lw: 2 });
        g.dot(P.X(px), P.Y(py), 5 * g.k, C.green, true);
        g.txt('P', P.X(px) + 7 * g.k, P.Y(py) - 6 * g.k, { c: C.green, fs: 12 * g.k });

        // 「差」用两根并排短棒表示：长棒减短棒 = 2a
        const bx = g.w - 30, yTop = 74, yBot = g.h - 62, tot = yBot - yTop;
        const big = Math.max(d1, d2), small = Math.min(d1, d2);
        g.vbar(bx, yBot, yTop, [small / big], [C.yellow]);
        g.seg(bx - 12 * g.k, yTop + tot * (1 - small / big), bx + 12 * g.k, yTop + tot * (1 - small / big),
          { c: C.white, lw: 1.4, dash: [3, 3] });
        g.txt('差 = ' + n2(big - small), g.w - 8 * g.k, yTop - 8 * g.k, { c: C.green, fs: 11 * g.k, align: 'right' });

        g.hud([{ s: '| |PF₁| − |PF₂| | = ' + n2(Math.abs(d1 - d2)) + ' = 2a', c: C.green }]);
        g.cap('注意 c² = a² + b²（椭圆是 a² = b² + c²）；虚线与曲线越来越近但永不相交');
      }
    },

    /* 5 ── 抛物线：到焦点 = 到准线 */
    parabola: {
      name: '抛物线：到焦点距离 = 到准线距离',
      formula: '|PF| = d(P, l)，y² = 2px 或 x² = 2py，e = 1',
      tip: '动点到焦点的距离始终等于它到准线的垂距；平行光射入后反射全部汇聚于焦点',
      period: 11,
      draw(g, t) {
        const p = 0.5;
        const P = g.plot({ xmin: -2.15, xmax: 2.15, ymin: -0.78, ymax: 2.5, pad: { l: 46, r: 26, t: 62, b: 50 } });
        const f = (x) => x * x / (2 * p * 2); // = x²/2
        g.axis(P);
        const lineY = -p;
        g.seg(P.region.x - 6, P.Y(lineY), P.region.x + P.region.w + 6, P.Y(lineY), { c: C.amber, lw: 1.6, dash: [6, 5] });
        g.txt('准线 l：y = −p', P.region.x + 4, P.Y(lineY) + 15 * g.k, { c: C.amber, fs: 11 * g.k });
        P.clipRect();
        g.fn(-2.05, 2.05, 0.02, f, P, { c: C.blue, lw: 2.8, glow: 6 });

        // 平行光 → 反射过焦点（抛物线的光学性质）
        [-1.55, -0.95, 0.95, 1.55].forEach(x0 => {
          const y0 = f(x0);
          g.seg(P.X(x0), P.region.y - 4, P.X(x0), P.Y(y0), { c: C.cyan, lw: 1, alpha: 0.28, dash: [4, 4] });
          g.seg(P.X(x0), P.Y(y0), P.X(0), P.Y(p), { c: C.cyan, lw: 1, alpha: 0.28, dash: [4, 4] });
        });

        const x = 1.72 * Math.sin(t * 0.55);
        const y = f(x);
        const dF = Math.hypot(x, y - p), dL = y - lineY;
        g.seg(P.X(0), P.Y(p), P.X(x), P.Y(y), { c: C.red, lw: 2.2 });
        g.seg(P.X(x), P.Y(y), P.X(x), P.Y(lineY), { c: C.green, lw: 2.2 });
        // 等长刻度
        [[P.X(0), P.Y(p), P.X(x), P.Y(y)], [P.X(x), P.Y(y), P.X(x), P.Y(lineY)]].forEach(sg => {
          const mx = (sg[0] + sg[2]) / 2, my = (sg[1] + sg[3]) / 2;
          g.seg(mx - 5 * g.k, my - 5 * g.k, mx + 5 * g.k, my + 5 * g.k, { c: C.white, lw: 1.6 });
        });
        g.dot(P.X(0), P.Y(p), 5 * g.k, C.red, true);
        g.txt('F(0, p)', P.X(0) + 8 * g.k, P.Y(p) + 4 * g.k, { c: C.red, fs: 11 * g.k });
        g.dot(P.X(x), P.Y(y), 5 * g.k, C.yellow, true);
        g.txt('P', P.X(x) + 7 * g.k, P.Y(y) - 7 * g.k, { c: C.yellow, fs: 12 * g.k });
        P.ctx.restore();

        g.hud([
          { s: '|PF| = ' + n2(dF) + '   d(P,l) = ' + n2(dL), c: C.green },
          { s: '两段永远一样长 —— 这就是「抛物线」的等距定义', c: C.dim, fs: 11.5 }
        ]);
        g.cap('白色等长记号：红段与绿段恒等；淡青虚线是光学性质（平行光反射过焦点）');
      }
    },

    /* 6 ── 立体几何：正方体与对角截面 */
    solid: {
      name: '正方体：体对角线与对角截面',
      formula: '体对角线 = √3a；截面 ACC₁A₁ 为矩形，面积 = √2a²',
      tip: '旋转正方体观察隐藏棱与截面；体对角线穿过截面中心，长度 √3a 是棱长的 √3 倍',
      period: 18,
      draw(g, t) {
        const V = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]];
        const NM = ['A', 'B', 'C', 'D', 'A₁', 'B₁', 'C₁', 'D₁'];
        const size = Math.min(g.w * 0.19, g.h * 0.22);
        const cx = g.w * 0.5, cy = g.h * 0.52;
        const ry = t * 0.42, rx = -0.42;
        const rot = (v) => {
          const x1 = v[0] * Math.cos(ry) + v[2] * Math.sin(ry);
          const z1 = -v[0] * Math.sin(ry) + v[2] * Math.cos(ry);
          const y2 = v[1] * Math.cos(rx) - z1 * Math.sin(rx);
          const z2 = v[1] * Math.sin(rx) + z1 * Math.cos(rx);
          return [x1, y2, z2];
        };
        const proj = (v) => {
          const d = 5.4, f = d / (d - v[2] * 0.9);
          return [cx + v[0] * size * f, cy - v[1] * size * f];
        };
        const R = V.map(v => rot(v)), Pp = R.map(proj);
        const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

        // 对角截面 ACC₁A₁
        g.poly([Pp[0], Pp[2], Pp[6], Pp[4]], { fill: 'rgba(245,166,35,0.16)', stroke: 'rgba(245,166,35,0.75)', lw: 1.6 });
        // 体对角线 AC₁
        g.seg(Pp[0][0], Pp[0][1], Pp[6][0], Pp[6][1], { c: C.red, lw: 2, dash: [6, 4], glow: 6 });

        edges.forEach(e => {
          const zm = (R[e[0]][2] + R[e[1]][2]) / 2;
          const back = zm < 0;
          g.seg(Pp[e[0]][0], Pp[e[0]][1], Pp[e[1]][0], Pp[e[1]][1],
            back ? { c: '#3B465C', lw: 1.1, dash: [4, 4] } : { c: C.blue, lw: 1.9 });
        });
        Pp.forEach((p, i) => {
          g.dot(p[0], p[1], 3.2 * g.k, R[i][2] < 0 ? '#54607A' : C.text);
          g.txt(NM[i], p[0] + 6 * g.k, p[1] - 5 * g.k, { c: R[i][2] < 0 ? C.faint : C.text, fs: 10.5 * g.k });
        });

        g.hud([
          { s: '体对角线 AC₁ = √3 a ≈ ' + n1(Math.sqrt(3)) + 'a', c: C.red },
          { s: '截面面积 = √2 a² ≈ ' + n2(Math.SQRT2) + 'a²（矩形，非正方形）', c: C.amber }
        ]);
        g.cap('虚线是背面棱（被挡住）；橙色面是对角截面 ACC₁A₁，红线 AC₁ 穿过它的中心');
      }
    },

    /* 7 ── 均值不等式 */
    mean: {
      name: '均值不等式：算术平均 ≥ 几何平均',
      formula: '(a+b)/2 ≥ √ab，当且仅当 a = b 时取等号',
      tip: '以 AB 为直径作半圆，C 分 AB 为 a、b；半径 OD=(a+b)/2，垂足高 CD=√ab，半径永远不低于高',
      period: 14,
      draw(g, t) {
        const P = g.plot({ xmin: -1.3, xmax: 1.3, ymin: -0.42, ymax: 1.16, pad: { l: 40, r: 26, t: 62, b: 54 } });
        const a = 0.42 + 1.16 * (0.5 - 0.5 * Math.cos(t * 0.45));
        const b = 2 - a, hgt = Math.sqrt(a * b);
        // 半圆
        g.curve(seq(Math.PI, TAU, 0.02).map(u => [P.X(Math.cos(u)), P.Y(Math.sin(u))]), { c: C.axis, lw: 1.8 });
        // 直径
        g.seg(P.X(-1), P.Y(0), P.X(1), P.Y(0), { c: C.blue, lw: 2.4 });
        g.dot(P.X(-1), P.Y(0), 3.6 * g.k, C.blue); g.dot(P.X(1), P.Y(0), 3.6 * g.k, C.blue);
        g.txt('A', P.X(-1) - 12 * g.k, P.Y(0) + 16 * g.k, { c: C.dim, fs: 11 * g.k });
        g.txt('B', P.X(1) + 6 * g.k, P.Y(0) + 16 * g.k, { c: C.dim, fs: 11 * g.k });
        g.txt('a = ' + n2(a), P.X(-1 + a / 2), P.Y(0) + 16 * g.k, { c: C.blue, fs: 11 * g.k, align: 'center' });
        g.txt('b = ' + n2(b), P.X(1 - b / 2), P.Y(0) + 16 * g.k, { c: C.blue, fs: 11 * g.k, align: 'center' });
        // 分点 C 与垂线 CD
        const cxp = -1 + a;
        g.dot(P.X(cxp), P.Y(0), 3.4 * g.k, C.text);
        g.seg(P.X(cxp), P.Y(0), P.X(cxp), P.Y(hgt), { c: C.green, lw: 2.6, glow: 6 });
        g.dot(P.X(cxp), P.Y(hgt), 5 * g.k, C.green, true);
        g.txt('D  CD = √ab = ' + n2(hgt), P.X(cxp) + 8 * g.k, P.Y(hgt) - 8 * g.k, { c: C.green, fs: 11 * g.k });
        // 半径 OD
        g.seg(P.X(0), P.Y(0), P.X(cxp), P.Y(hgt), { c: C.amber, lw: 2.4, glow: 5 });
        g.dot(P.X(0), P.Y(0), 3.4 * g.k, C.amber);
        g.txt('O', P.X(0) - 12 * g.k, P.Y(0) + 16 * g.k, { c: C.amber, fs: 11 * g.k });
        g.txt('OD = (a+b)/2 = ' + n2((a + b) / 2), P.X(0) - 8 * g.k, P.Y(0.28), { c: C.amber, fs: 11 * g.k, align: 'right' });

        const eq = Math.abs(a - b) < 0.02;
        g.hud([{ s: 'OD − CD = ' + n2(1 - hgt) + (eq ? '（a=b，取等号！）' : ' ≥ 0'), c: eq ? C.yellow : C.green }]);
        g.cap('OD 是半径，恒等于 1 = (a+b)/2；CD 是垂足高 √ab，永远不超过半径 ⇒ 均值不等式');
      }
    },

    /* 8 ── 集合韦恩图与充分条件 */
    venn: {
      name: '集合关系：交集 / 并集 / 子集',
      formula: 'A ⊆ B ⇔ A∩B = A ⇔「x∈A ⇒ x∈B」（充分条件）',
      tip: '两圆的位置决定交集：相离时 A∩B=∅，相交有公共部分，A 内含于 B 时子集关系成立',
      period: 15,
      draw(g, t) {
        const cy = g.h * 0.52, r = Math.min(g.h * 0.26, g.w * 0.15);
        const ph = (t % 15) / 15;
        let cxA, cxB, rA = r, rB = r, caption;
        if (ph < 0.34) { cxA = g.w * 0.34; cxB = g.w * 0.66; rA = rB = r; caption = '① 相离：A∩B = ∅，互不包含'; }
        else if (ph < 0.67) { cxA = g.w * 0.44; cxB = g.w * 0.58; rA = rB = r; caption = '② 相交：A∩B 是中间那块公共区域'; }
        else { cxA = g.w * 0.5; cxB = g.w * 0.5; rA = r * 0.6; rB = r * 1.2; caption = '③ A 完全落在 B 内：A ⊆ B，A∩B = A'; }

        g.ctx.save(); g.ctx.globalCompositeOperation = 'source-over';
        [['rgba(110,168,254,0.16)', C.blue, cxA, rA, 'A'], ['rgba(245,166,35,0.16)', C.amber, cxB, rB, 'B']]
          .forEach(([fill, stroke, x, rr, name]) => {
            g.ctx.fillStyle = fill; g.ctx.beginPath(); g.ctx.arc(x, cy, rr, 0, TAU); g.ctx.fill();
            g.arc(x, cy, rr, 0, TAU, { c: stroke, lw: 2.2 });
            g.txt(name, x - rr * 0.72, cy - rr * 0.72, { c: stroke, fs: 14 * g.k, bold: true });
          });
        g.ctx.restore();

        // 动点在平面上游走，实时判定它属于谁
        const ang = t * 0.7;
        const px = g.w * 0.5 + Math.cos(ang) * g.w * 0.28;
        const py = cy + Math.sin(ang * 1.3) * r * 1.25;
        const inA = Math.hypot(px - cxA, py - cy) < rA;
        const inB = Math.hypot(px - cxB, py - cy) < rB;
        g._inA = inA; g._inB = inB;
        g.dot(px, py, 5.4 * g.k, C.yellow, true);
        g.txt('x', px + 8 * g.k, py - 6 * g.k, { c: C.yellow, fs: 12 * g.k });

        // 右上角真值表
        const tx = g.w - 16 * g.k, ty = 24 * g.k, lh = 21 * g.k;
        const rows = [['x ∈ A', inA], ['x ∈ B', inB], ['x ∈ A∩B', inA && inB], ['x ∈ A∪B', inA || inB]];
        rows.forEach((row, i) => {
          g.txt(row[0] + '：' + (row[1] ? '√' : '×'), tx, ty + i * lh,
            { c: row[1] ? C.green : C.faint, fs: 11.5 * g.k, align: 'right' });
        });

        g.cap(caption);
      }
    },

    /* 9 ── 三个二次：抛物线与不等式解集 */
    quadratic: {
      name: '二次不等式：看图象在 x 轴上下',
      formula: 'x² − 3x + 2 < 0 ⇔ 1 < x < 2（两根之间，图象在轴下方）',
      tip: 'f(x) 的符号就是图象相对 x 轴的位置：在轴下为负、轴上为零、轴上为正',
      period: 11,
      draw(g, t) {
        const f = (x) => x * x - 3 * x + 2;
        const P = g.plot({ xmin: -0.4, xmax: 3.4, ymin: -0.82, ymax: 2.35, pad: { l: 44, r: 26, t: 62, b: 66 } });
        g.axis(P);
        // 两根之间的「负区」填色
        const negPts = [[P.X(1), P.Y(0)]].concat(seq(1, 2, 0.02).map(x => [P.X(x), P.Y(f(x))])).concat([[P.X(2), P.Y(0)]]);
        g.poly(negPts, { fill: 'rgba(62,213,152,0.22)' });
        g.fn(-0.3, 3.3, 0.01, f, P, { c: C.blue, lw: 2.8, glow: 5 });
        [[1, '1'], [2, '2']].forEach(([x, s]) => {
          g.dot(P.X(x), P.Y(0), 4.4 * g.k, C.red, true);
          g.txt(s, P.X(x), P.Y(0) - 10 * g.k, { c: C.red, fs: 12 * g.k, align: 'center' });
        });

        const x = 0.05 + (t % 3.4) * 0.95;
        const y = f(x);
        g.seg(P.X(x), P.Y(0), P.X(x), P.Y(y), { c: y < 0 ? C.green : C.amber, lw: 2.4 });
        g.dot(P.X(x), P.Y(y), 5 * g.k, y < 0 ? C.green : C.amber, true);
        g.seg(P.X(x), P.Y(0), P.X(x), P.Y(0) + 6, { c: C.text, lw: 1 });

        // 底部数轴展示解集
        const ny = g.h - 40 * g.k, nx0 = P.region.x, nx1 = P.region.x + P.region.w;
        const NX = (v) => nx0 + (nx1 - nx0) * (v + 0.4) / 3.8;
        g.seg(nx0, ny, nx1, ny, { c: C.axis, lw: 1.4 });
        g.seg(NX(1), ny, NX(2), ny, { c: C.green, lw: 5 });
        [1, 2].forEach(v => {
          g.dot(NX(v), ny, 3.6 * g.k, C.red);
          g.txt(String(v), NX(v), ny + 16 * g.k, { c: C.dim, fs: 10.5 * g.k, align: 'center' });
        });
        g.txt('解集 (1, 2)', NX(1.5), ny - 10 * g.k, { c: C.green, fs: 11 * g.k, align: 'center' });

        g.hud([{ s: 'f(' + n2(x) + ') = ' + n2(y) + (y < 0 ? ' < 0（轴下方）' : y > 0 ? ' > 0（轴上方）' : ' = 0（在轴上）'), c: y < 0 ? C.green : C.amber }]);
        g.cap('图象在 x 轴下方的 x 区间，就是不等式 < 0 的解集');
      }
    },

    /* 10 ── 函数映射（含反例） */
    mapping: {
      name: '函数映射：一个 x 只对应一个 y',
      formula: '对 A 中每个 x，B 中恰有唯一 y 与它对应；一对多不是函数',
      tip: '先看合法映射（每条箭头唯一），再看反例：同一个 x 射出两条箭头就不是函数',
      period: 13,
      draw(g, t) {
        const ax = g.w * 0.24, bx = g.w * 0.76;
        const top = 76, gap = (g.h - 150) / 3, cy = g.h * 0.5;
        const ry = (g.h - 150) / 2 + 22, rx = Math.min(28, g.w * 0.055);
        const A = ['1', '2', '3', '4'], B = ['2', '4', '6', '8'];
        g.ctx.save();
        g.ctx.fillStyle = 'rgba(110,168,254,0.06)'; g.ctx.beginPath(); g.ctx.ellipse(ax, cy, rx, ry, 0, 0, TAU); g.ctx.fill();
        g.ctx.strokeStyle = 'rgba(110,168,254,0.75)'; g.ctx.lineWidth = 1.8; g.ctx.stroke();
        g.ctx.fillStyle = 'rgba(245,166,35,0.06)'; g.ctx.beginPath(); g.ctx.ellipse(bx, cy, rx, ry, 0, 0, TAU); g.ctx.fill();
        g.ctx.strokeStyle = 'rgba(245,166,35,0.75)'; g.ctx.stroke();
        g.ctx.restore();
        g.txt('A（定义域）', ax, 40, { c: C.blue, fs: 12 * g.k, align: 'center' });
        g.txt('B（值域所在集合）', bx, 40, { c: C.amber, fs: 12 * g.k, align: 'center' });

        const yA = i => top + i * gap, yB = i => top + i * gap;
        A.forEach((v, i) => {
          g.dot(ax, yA(i), 4.2 * g.k, C.blue);
          g.txt(v, ax - 14 * g.k, yA(i) + 4 * g.k, { c: C.dim, fs: 11.5 * g.k, align: 'right' });
        });
        B.forEach((v, i) => {
          g.dot(bx, yB(i), 4.2 * g.k, C.amber);
          g.txt(v, bx + 14 * g.k, yB(i) + 4 * g.k, { c: C.dim, fs: 11.5 * g.k });
        });

        const ph = (t % 13) / 13;
        const valid = ph < 0.52;
        const hi = Math.floor((t * 0.8) % 4);
        if (valid) {
          A.forEach((v, i) => {
            const on = i === hi;
            g.arrow(ax + rx * 0.55, yA(i), bx - rx * 0.55, yB(i), { c: on ? C.green : 'rgba(140,152,175,0.32)', lw: on ? 2.4 : 1.2, hl: on ? 9 * g.k : 6 * g.k });
          });
          g.hud([{ s: '√ 函数：每个 x 只射出一条箭头', c: C.green }]);
          g.cap('f(1)=2, f(2)=4 …：A 中每个 x 都有唯一的 y —— 这才叫函数');
        } else {
          g.arrow(ax + rx * 0.55, yA(1), bx - rx * 0.55, yB(0), { c: 'rgba(140,152,175,0.32)', lw: 1.2, hl: 6 * g.k });
          g.arrow(ax + rx * 0.55, yA(1), bx - rx * 0.55, yB(2), { c: C.red, lw: 2.4, hl: 9 * g.k });
          g.arrow(ax + rx * 0.55, yA(3), bx - rx * 0.55, yB(3), { c: 'rgba(140,152,175,0.32)', lw: 1.2, hl: 6 * g.k });
          const mx = (ax + bx) / 2, my = (yA(1) + yB(2)) / 2;
          g.txt('×', mx, my - 6 * g.k, { c: C.red, fs: 22 * g.k, bold: true, align: 'center' });
          g.hud([{ s: '× 不是函数：x=2 同时对应 2 和 6', c: C.red }]);
          g.cap('同一个 x 射出两条箭头（一对多）⇒ 违反「唯一确定」，不是函数');
        }
      }
    },

    /* 11 ── 奇偶性 */
    symmetry: {
      name: '奇偶性：轴对称与中心对称',
      formula: '偶函数 f(−x)=f(x)（关于 y 轴对称）；奇函数 f(−x)=−f(x)（关于原点对称）',
      tip: '把右半支沿 y 轴翻折能和左半支完全重合 → 偶；绕原点转 180° 重合 → 奇',
      period: 14,
      draw(g, t) {
        const ph = (t % 14) / 14;
        if (ph < 0.5) {
          const f = (x) => x * x / 3 - 1.2;
          const P = g.plot({ xmin: -2.4, xmax: 2.4, ymin: -1.55, ymax: 0.95, pad: { l: 44, r: 26, t: 62, b: 52 } });
          g.axis(P);
          const u = clamp((ph / 0.5 - 0.25) / 0.5, 0, 1);
          // 翻折幽灵：右半支 → 左半支
          const ghost = seq(0, 2.3, 0.02).map(x => [P.X(-x * lerp(1, 0.001, 0) - x * 0), P.Y(f(x))]);
          g.fn(-2.3, 2.3, 0.02, f, P, { c: C.blue, lw: 2.8 });
          // 中轴
          g.seg(P.X(0), P.region.y, P.X(0), P.region.y + P.region.h, { c: C.amber, lw: 1.4, dash: [6, 5] });
          g.txt('y 轴（对称轴）', P.X(0) + 6 * g.k, P.region.y + 14 * g.k, { c: C.amber, fs: 11 * g.k });
          const x = 1.15 + 0.9 * Math.abs(Math.sin(t * 0.5));
          [[x, C.green], [-x, C.purple]].forEach(([xx, col]) => {
            g.dot(P.X(xx), P.Y(f(xx)), 5 * g.k, col, true);
            g.seg(P.X(xx), P.Y(0), P.X(xx), P.Y(f(xx)), { c: col, lw: 1.2, dash: [3, 3], alpha: 0.7 });
          });
          g.seg(P.X(-x), P.Y(f(x)), P.X(x), P.Y(f(x)), { c: C.faint, lw: 1, dash: [3, 3] });
          g.hud([
            { s: 'f(' + n2(x) + ') = ' + n2(f(x)) + ' = f(−' + n2(x) + ')', c: C.green },
            { s: '偶函数：图象关于 y 轴对称', c: C.dim, fs: 11.5 }
          ]);
          g.cap('两个对称点永远等高：f(−x) = f(x) —— 这就是偶函数');
        } else {
          const f = (x) => x * x * x / 12;
          const P = g.plot({ xmin: -2.4, xmax: 2.4, ymin: -1.35, ymax: 1.35, pad: { l: 44, r: 26, t: 62, b: 52 } });
          g.axis(P);
          const u = clamp(((ph - 0.5) / 0.5 - 0.15) / 0.7, 0, 1);
          const beta = Math.PI * easeIO(u);
          // 幽灵：把图象绕原点旋转 β
          const pts = seq(-2.3, 2.3, 0.03).map(x => {
            const X0 = x, Y0 = f(x);
            const rx = X0 * Math.cos(beta) - Y0 * Math.sin(beta);
            const ry = X0 * Math.sin(beta) + Y0 * Math.cos(beta);
            return [P.X(rx), P.Y(ry)];
          });
          g.curve(pts, { c: C.purple, lw: 2, dash: [5, 4], alpha: 0.9 });
          g.fn(-2.3, 2.3, 0.02, f, P, { c: C.blue, lw: 2.8 });
          g.dot(P.X(0), P.Y(0), 4 * g.k, C.amber, true);
          const x = 1.7;
          g.dot(P.X(x), P.Y(f(x)), 5 * g.k, C.green, true);
          g.dot(P.X(-x), P.Y(-f(x)), 5 * g.k, C.red, true);
          g.seg(P.X(0), P.Y(0), P.X(x), P.Y(f(x)), { c: C.faint, lw: 1, dash: [3, 3] });
          g.seg(P.X(0), P.Y(0), P.X(-x), P.Y(-f(x)), { c: C.faint, lw: 1, dash: [3, 3] });
          g.hud([
            { s: '旋转 ' + (beta * 180 / Math.PI).toFixed(0) + '°' + (u > 0.99 ? '：完全重合' : ''), c: C.purple },
            { s: '奇函数：f(−x) = −f(x)，关于原点对称', c: C.dim, fs: 11.5 }
          ]);
          g.cap('把图象绕原点转 180°，与自身完全重合 —— 这就是奇函数');
        }
      }
    },

    /* 12 ── 指数与对数互为反函数 */
    explog: {
      name: '指数与对数：关于 y = x 对称',
      formula: 'y = 2ˣ 与 y = log₂x 互为反函数，图象关于 y = x 对称',
      tip: '(x, y) 与 (y, x) 成对出现；把指数曲线沿 y=x 折过去，正好落在对数曲线上',
      period: 13,
      draw(g, t) {
        const P = g.plot({ xmin: -1.7, xmax: 3.5, ymin: -1.7, ymax: 3.5, pad: { l: 46, r: 28, t: 62, b: 50 } });
        g.axis(P);
        g.seg(P.X(-1.4), P.Y(-1.4), P.X(3.3), P.Y(3.3), { c: C.faint, lw: 1.3, dash: [6, 5] });
        g.txt('y = x', P.X(3.0) + 4 * g.k, P.Y(3.0) - 6 * g.k, { c: C.faint, fs: 11 * g.k });

        // 折纸幽灵：把 2^x 沿 y=x 反射，逐步出现，正好压在 log2 上
        const u = clamp(((t % 13) / 13 - 0.1) / 0.45, 0, 1);
        const ghost = seq(-1.6, 1.75, 0.02).map(x => {
          const y = Math.pow(2, x);
          const px = lerp(x, y, easeIO(u)), py = lerp(y, x, easeIO(u));
          return [P.X(px), P.Y(py)];
        });
        g.curve(ghost, { c: C.purple, lw: 2.2, dash: [5, 4], alpha: 0.75 });
        g.fn(-1.65, 1.75, 0.01, x => Math.pow(2, x), P, { c: C.blue, lw: 2.8, glow: 6 });
        g.fn(0.03, 3.4, 0.01, x => Math.log(x) / Math.LN2, P, { c: C.green, lw: 2.8, glow: 6 });
        g.txt('y = 2ˣ', P.X(1.55), P.Y(Math.pow(2, 1.55)) - 10 * g.k, { c: C.blue, fs: 12 * g.k });
        g.txt('y = log₂x', P.X(2.6), P.Y(Math.log(2.6) / Math.LN2) - 10 * g.k, { c: C.green, fs: 12 * g.k });

        // 一对对称点
        const xa = 0.75 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.6));
        const ya = Math.pow(2, xa);
        g.dot(P.X(xa), P.Y(ya), 5 * g.k, C.blue, true);
        g.dot(P.X(ya), P.Y(xa), 5 * g.k, C.green, true);
        g.seg(P.X(xa), P.Y(ya), P.X(ya), P.Y(xa), { c: C.amber, lw: 1.4, dash: [4, 4] });
        g.txt('(x, y)', P.X(xa) - 6 * g.k, P.Y(ya) - 8 * g.k, { c: C.blue, fs: 10.5 * g.k, align: 'right' });
        g.txt('(y, x)', P.X(ya) + 6 * g.k, P.Y(xa) + 14 * g.k, { c: C.green, fs: 10.5 * g.k });
        g.dot(P.X(0), P.Y(1), 3.6 * g.k, C.red);
        g.dot(P.X(1), P.Y(0), 3.6 * g.k, C.red);

        g.hud([
          { s: '2^' + n2(xa) + ' = ' + n2(ya) + '   log₂' + n2(ya) + ' = ' + n2(xa), c: C.yellow },
          { s: '紫虚线 = 指数曲线沿 y=x 折过去的样子', c: C.dim, fs: 11.5 }
        ]);
        g.cap('两图关于 y = x 严格对称：指数把 x 变 y，对数把 y 变回 x（互为反函数）');
      }
    },

    /* 13 ── 五个幂函数 */
    power: {
      name: '幂函数：都过定点 (1, 1)',
      formula: 'y = x, x², x³, √x, 1/x；x > 1 时指数越大增长越快，0 < x < 1 时相反',
      tip: '五条曲线在第一象限的比较；x 从 0 到 1 与从 1 到 ∞，增长速度的排序恰好相反',
      period: 14,
      draw(g, t) {
        const P = g.plot({ xmin: -0.18, xmax: 4.25, ymin: -0.18, ymax: 4.25, pad: { l: 44, r: 26, t: 62, b: 50 } });
        g.axis(P);
        const funcs = [
          { f: x => x, name: 'y = x', c: C.blue, v2: 2 },
          { f: x => x * x, name: 'y = x²', c: C.amber, v2: 4 },
          { f: x => x * x * x, name: 'y = x³', c: C.green, v2: 8 },
          { f: x => Math.sqrt(x), name: 'y = √x', c: C.red, v2: 1.414 },
          { f: x => 1 / x, name: 'y = 1/x', c: C.yellow, v2: 0.5 }
        ];
        const hi = Math.floor((t % 14) / 2.6) % 5;
        funcs.forEach((o, i) => {
          g.fn(o.f === funcs[4].f ? 0.24 : 0, 4.2, 0.02, o.f, P,
            { c: o.c, lw: i === hi ? 3.2 : 1.7, alpha: i === hi ? 1 : 0.45, glow: i === hi ? 8 : 0 });
        });
        // 定点 (1,1)
        g.dot(P.X(1), P.Y(1), 5.4 * g.k, C.white, true);
        g.txt('(1, 1) 公共点', P.X(1) + 9 * g.k, P.Y(1) - 9 * g.k, { c: C.white, fs: 11 * g.k });
        // x = 2 处的比较
        g.seg(P.X(2), P.Y(0), P.X(2), P.Y(4.2), { c: C.faint, lw: 1, dash: [4, 4] });
        funcs.forEach(o => {
          const v = o.f(2);
          if (v <= 4.2) {
            g.dot(P.X(2), P.Y(v), 3.4 * g.k, o.c);
            g.txt(o.v2 === v ? n2(v) : n2(v), P.X(2) + 7 * g.k, P.Y(v) + 4 * g.k,
              { c: o.c, fs: 10.5 * g.k, alpha: i2a(o === funcs[hi]) });
          }
        });
        function i2a(on) { return on ? 1 : 0.5; }
        g.hud([
          { s: funcs[hi].name + '：当 x=2 时 y=' + n2(funcs[hi].v2), c: funcs[hi].c, bold: true },
          { s: '五条曲线都经过 (1,1)；x=1 是「增长快慢」的分界', c: C.dim, fs: 11.5 }
        ]);
        g.cap('x>1：x³ 涨得最猛、1/x 反而下降；0<x<1：次序完全颠倒 —— 这就是指数大小的意义');
      }
    },

    /* 14 ── y = A sin(ωx+φ) */
    sinewave: {
      name: '正弦型函数：振幅 / 周期 / 相位',
      formula: 'y = A sin(ωx + φ)，振幅 |A|，周期 T = 2π/|ω|，初相 φ',
      tip: '三个参数分别控制「高矮、疏密、左右平移」，逐个改变看波形怎么动',
      period: 15,
      draw(g, t) {
        const P = g.plot({ xmin: -0.35, xmax: 12.9, ymin: -1.85, ymax: 1.85, pad: { l: 44, r: 26, t: 64, b: 62 } });
        g.axis(P);
        const ph = (t % 15) / 5;
        let A = 1, om = 1, fi = 0, caption, tag;
        if (ph < 1) {
          A = lerp(0.7, 1.55, easeIO(ph)); tag = '① 改振幅 A：波形「变高变矮」，周期不变'; caption = 'A 越大波峰越高：y = A sin x 的值域是 [−A, A]';
        } else if (ph < 2) {
          A = 1.3; om = lerp(0.7, 2.0, easeIO(ph - 1)); tag = '② 改 ω：波形「变密变疏」，T = 2π/ω'; caption = 'ω 越大，一个周期越短：横轴被「压缩」成 2π/ω';
        } else {
          A = 1.3; om = 1.3; fi = easeIO(ph - 2) * TAU; tag = '③ 改 φ：整条波形「左右平移」，形状不变'; caption = 'φ 只是把波形左右平移 φ/ω —— 这叫初相';
        }
        const f = x => A * Math.sin(om * x + fi);
        g.fn(-0.3, 12.8, 0.02, f, P, { c: C.green, lw: 2.8, glow: 6 });
        // 振幅与周期标注
        const xPeak = (Math.PI / 2 - fi) / om;
        if (xPeak > 0 && xPeak < 12.5) {
          g.seg(P.X(0), P.Y(A), P.X(xPeak), P.Y(A), { c: C.amber, lw: 1.2, dash: [4, 4], alpha: 0.9 });
          g.seg(P.X(xPeak), P.Y(0), P.X(xPeak), P.Y(A), { c: C.amber, lw: 1.6 });
          g.dot(P.X(xPeak), P.Y(A), 4.4 * g.k, C.amber);
          g.txt('A = ' + n2(A), P.X(xPeak) + 7 * g.k, P.Y(A) + 4 * g.k, { c: C.amber, fs: 11 * g.k });
        }
        const T = TAU / om;
        g.seg(P.X(fi / om * 0), P.Y(-1.7), P.X(T), P.Y(-1.7), { c: C.blue, lw: 2 });
        g.seg(P.X(T), P.Y(-1.7), P.X(T), P.Y(-1.5), { c: C.blue, lw: 1.4 });
        g.txt('T = 2π/ω = ' + n2(T), P.X(T / 2), P.Y(-1.7) - 8 * g.k, { c: C.blue, fs: 11 * g.k, align: 'center' });

        g.hud([
          { s: 'A = ' + n2(A) + '    ω = ' + n2(om) + '    φ = ' + n2(fi), c: C.green },
          { s: tag, c: C.dim, fs: 11.5 }
        ]);
        g.cap(caption);
      }
    },

    /* 15 ── 向量加法 */
    vector: {
      name: '向量加法：平行四边形法则',
      formula: 'a + b = b + a；首尾相接（三角形法则）与共起点（平行四边形）结果相同',
      tip: '把 b 平移到 a 的终点，首尾相接也能得到同一条对角线 —— 加法满足交换律',
      period: 12,
      draw(g, t) {
        const P = g.plot({ xmin: -0.6, xmax: 4.4, ymin: -0.6, ymax: 3.7, pad: { l: 46, r: 26, t: 62, b: 50 } });
        g.axis(P);
        const ax = 3.2, ay = 1.0, bx = 1.1, by = 2.6;
        const O = [P.X(0), P.Y(0)], A = [P.X(ax), P.Y(ay)], B = [P.X(bx), P.Y(by)], S = [P.X(ax + bx), P.Y(ay + by)];
        // 平行四边形
        g.poly([O, A, S, B], { fill: 'rgba(110,168,254,0.07)', stroke: 'rgba(140,152,175,0.35)', lw: 1.2, dash: [4, 4] });
        const u = easeIO(clamp(((t % 12) / 12 - 0.3) / 0.45, 0, 1));
        // b 的平移副本：从原点滑到 a 的终点
        const bT = [lerp(B[0], A[0], u), lerp(B[1], A[1], u)];
        const bT2 = [lerp(B[0], A[0], u) + (S[0] - B[0]), lerp(B[1], A[1], u) + (S[1] - B[1])];
        g.arrow(O[0], O[1], A[0], A[1], { c: C.blue, lw: 2.6, hl: 10 * g.k });
        g.arrow(O[0], O[1], B[0], B[1], { c: C.amber, lw: 2.6, hl: 10 * g.k });
        g.arrow(bT[0], bT[1], bT2[0], bT2[1], { c: C.amber, lw: 2.2, hl: 9 * g.k, alpha: 0.55 + 0.45 * u });
        g.arrow(O[0], O[1], S[0], S[1], { c: C.green, lw: 3, hl: 11 * g.k, glow: 8 });
        g.txt('a', A[0] + 8 * g.k, A[1] - 6 * g.k, { c: C.blue, fs: 14 * g.k, bold: true });
        g.txt('b', B[0] - 6 * g.k, B[1] - 8 * g.k, { c: C.amber, fs: 14 * g.k, bold: true, align: 'right' });
        g.txt('a + b', S[0] + 8 * g.k, S[1] - 4 * g.k, { c: C.green, fs: 14 * g.k, bold: true });
        // 四个顶点补上圆点，加法的「终点重合」这件事才看得见
        [[O, C.faint], [A, C.blue], [B, C.amber], [S, C.green]].forEach(([pt, col]) => {
          g.dot(pt[0], pt[1], 4.2 * g.k, col, true);
        });
        g.hud([
          { s: 'a = (' + n1(ax) + ', ' + n1(ay) + ')　b = (' + n1(bx) + ', ' + n1(by) + ')', c: C.amber },
          { s: 'a + b = (' + n1(ax + bx) + ', ' + n1(ay + by) + ')', c: C.green, bold: true },
          { s: u > 0.95 ? 'b 的副本已落在 a 的终点 → 三角形法则' : 'b 的副本正沿平行四边形边滑过去', c: C.dim, fs: 11.5 }
        ]);
        g.cap('共起点画平行四边形，与首尾相接画三角形，终点是同一个点 —— 向量加法与顺序无关');
      }
    },

    /* 16 ── 复平面 */
    complex: {
      name: '复平面：模、辐角与乘 i 的旋转',
      formula: 'z = a + bi，|z| = √(a²+b²)；z·i = 逆时针旋转 90°，模不变',
      tip: '实轴看实部、虚轴看虚部；乘以 i 就是把向量逆时针扳 90°，这正是"虚数=旋转 90°"',
      period: 12,
      draw(g, t) {
        const P = g.plot({ xmin: -2.9, xmax: 2.9, ymin: -2.45, ymax: 2.45, pad: { l: 44, r: 26, t: 62, b: 50 } });
        g.axis(P);
        const R = 2.1;
        g.arc(P.X(0), P.Y(0), R * P.s, 0, TAU, { c: 'rgba(110,168,254,0.3)', lw: 1.4, dash: [5, 5] });
        g.txt('|z| = ' + n1(R), P.X(R) + 6 * g.k, P.Y(1) - 6 * g.k, { c: C.blue, fs: 10.5 * g.k, alpha: 0.8 });
        const th = t * 0.5;
        const zx = R * Math.cos(th), zy = R * Math.sin(th);
        const ix = -zy, iy = zx;
        // 原向量
        g.arrow(P.X(0), P.Y(0), P.X(zx), P.Y(zy), { c: C.green, lw: 2.8, hl: 10 * g.k, glow: 7 });
        // iz
        g.arrow(P.X(0), P.Y(0), P.X(ix), P.Y(iy), { c: C.amber, lw: 2.4, hl: 10 * g.k, alpha: 0.95 });
        // 90° 旋转弧
        g.arc(P.X(0), P.Y(0), R * P.s * 0.45, -th, -(th + Math.PI / 2), { c: C.amber, lw: 2, ccw: true });
        g.txt('90°', P.X(R * 1.28 * Math.cos(th + 0.75)), P.Y(R * 1.28 * Math.sin(th + 0.75)), { c: C.amber, fs: 11 * g.k, align: 'center' });
        // 虚实投影
        g.seg(P.X(zx), P.Y(zy), P.X(zx), P.Y(0), { c: C.blue, lw: 1.2, dash: [3, 3], alpha: 0.75 });
        g.seg(P.X(zx), P.Y(zy), P.X(0), P.Y(zy), { c: C.purple, lw: 1.2, dash: [3, 3], alpha: 0.75 });
        g.dot(P.X(zx), P.Y(zy), 5.4 * g.k, C.green, true);
        g.txt('z = ' + n2(zx) + ' + ' + n2(zy) + 'i', P.X(zx) + 8 * g.k, P.Y(zy) - 8 * g.k, { c: C.green, fs: 11.5 * g.k });
        g.dot(P.X(ix), P.Y(iy), 5 * g.k, C.amber, true);
        g.txt('z·i', P.X(ix) + 8 * g.k, P.Y(iy) - 6 * g.k, { c: C.amber, fs: 11.5 * g.k });
        g.txt('实部 a', P.X(zx), P.Y(0) + 16 * g.k, { c: C.blue, fs: 10.5 * g.k, align: 'center' });
        g.txt('虚部 b', P.X(0) - 8 * g.k, P.Y(zy), { c: C.purple, fs: 10.5 * g.k, align: 'right' });

        g.hud([
          { s: '|z| = ' + n2(R) + '    arg z = ' + (th * 180 / Math.PI % 360).toFixed(0) + '°', c: C.green },
          { s: 'z·i 与 z 始终垂直、等长 —— 乘 i = 逆时针 90°', c: C.dim, fs: 11.5 }
        ]);
        g.cap('复数不是"凭空造的数"：它就是一个平面向量，乘 i 恰好把向量转 90°');
      }
    },

    /* 17 ── 直线与圆的位置关系 */
    circle: {
      name: '直线与圆：比较 d 与 r',
      formula: 'd > r 相离（无交点）；d = r 相切；d < r 相交，弦长 = 2√(r² − d²)',
      tip: '直线向圆心平移，圆心到直线的距离 d 不断变小，跨过 r 的瞬间从相离变相切再变相交',
      period: 10,
      draw(g, t) {
        const P = g.plot({ xmin: -1.85, xmax: 1.85, ymin: -1.65, ymax: 1.65, pad: { l: 44, r: 26, t: 62, b: 56 } });
        g.axis(P);
        g.arc(P.X(0), P.Y(0), P.s, 0, TAU, { c: C.blue, lw: 2.6 });
        g.dot(P.X(0), P.Y(0), 4 * g.k, C.red, true);
        g.txt('O', P.X(0) - 12 * g.k, P.Y(0) + 16 * g.k, { c: C.red, fs: 11 * g.k });

        const c = 1.62 - 1.78 * ((t % 10) / 10);
        g.seg(P.region.x - 6, P.Y(c), P.region.x + P.region.w + 6, P.Y(c), { c: C.amber, lw: 2.4 });
        g.txt('l', P.region.x + P.region.w - 2, P.Y(c) - 8 * g.k, { c: C.amber, fs: 12 * g.k, align: 'right' });
        const d = Math.abs(c);
        // d 的标注
        g.seg(P.X(0), P.Y(0), P.X(0), P.Y(c), { c: C.green, lw: 2, dash: [4, 3] });
        g.dot(P.X(0), P.Y(c), 3.6 * g.k, C.green);
        g.txt('d = ' + n1(d), P.X(0) - 8 * g.k, P.Y(c / 2), { c: C.green, fs: 11 * g.k, align: 'right' });
        g.seg(P.X(0.06), P.Y(0), P.X(-0.94), P.Y(0), { c: 'rgba(110,168,254,0.5)', lw: 1.2 });

        let state, col, chord = 0;
        if (d > 1.02) { state = '相离：d > r，无交点'; col = C.red; }
        else if (d > 0.98) { state = '相切：d = r，1 个交点'; col = C.yellow; }
        else { state = '相交：d < r，2 个交点'; col = C.green; chord = 2 * Math.sqrt(1 - d * d); }
        if (d < 1) {
          const xh = Math.sqrt(1 - d * d);
          g.seg(P.X(-xh), P.Y(c), P.X(xh), P.Y(c), { c: C.green, lw: 5, alpha: 0.85 });
          [-xh, xh].forEach(x => g.dot(P.X(x), P.Y(c), 5 * g.k, C.green, true));
          g.txt('弦长 = 2√(r²−d²) = ' + n2(chord), P.X(0), P.Y(c) + 20 * g.k, { c: C.green, fs: 11 * g.k, align: 'center' });
        } else if (d <= 1.02) {
          g.dot(P.X(0), P.Y(c), 5.4 * g.k, C.yellow, true);
        }
        g.hud([{ s: 'r = 1.00    d = ' + n2(d) + ' → ' + state, c: col }]);
        g.cap('判断位置关系不用联立解方程：只比圆心到直线的距离 d 与半径 r 的大小');
      }
    },

    /* 18 ── 等差与等比数列 */
    sequence: {
      name: '等差 vs 等比：增长方式不同',
      formula: '等差 aₙ = a₁ + (n−1)d（线性）；等比 aₙ = a₁qⁿ⁻¹（指数，q>1）',
      tip: '等差数列每次加同一个数（直线上升）；等比每次乘同一个数，q>1 时后来越来越陡',
      period: 12,
      draw(g, t) {
        const P = g.plot({ xmin: 0, xmax: 9, ymin: 0, ymax: 7.6, pad: { l: 46, r: 26, t: 62, b: 54 } });
        g.axis(P);
        const d = 0.8, q = 1.45;
        const ar = n => 0.55 + (n - 1) * d, ge = n => 0.5 * Math.pow(q, n - 1);
        const N = Math.max(2, Math.min(8, Math.floor(t % 12) + 1));
        for (let n = 1; n <= 8; n++) {
          const on = n <= N;
          g.txt(String(n), P.X(n), P.Y(0) + 16 * g.k, { c: on ? C.dim : C.faint, fs: 10 * g.k, align: 'center' });
        }
        for (let n = 1; n <= N; n++) {
          const ya = ar(n), yg = ge(n);
          g.seg(P.X(n), P.Y(0), P.X(n), P.Y(ya), { c: 'rgba(110,168,254,0.35)', lw: 1, dash: [2, 3] });
          if (yg <= 7.5) g.seg(P.X(n), P.Y(0), P.X(n), P.Y(yg), { c: 'rgba(245,166,35,0.35)', lw: 1, dash: [2, 3] });
          g.dot(P.X(n), P.Y(ya), 4.4 * g.k, C.blue, true);
          if (yg <= 7.5) g.dot(P.X(n), P.Y(yg), 4.4 * g.k, C.amber, true);
        }
        // 折线
        g.curve(seq(1, N, 1).map(n => [P.X(n), P.Y(ar(n))]), { c: C.blue, lw: 1.8, alpha: 0.8 });
        g.curve(seq(1, N, 1).filter(n => ge(n) <= 7.5).map(n => [P.X(n), P.Y(ge(n))]), { c: C.amber, lw: 1.8, alpha: 0.8 });
        g.hud([
          { s: 'a' + N + '(等差) = ' + n2(ar(N)) + '   a' + N + '(等比) = ' + n2(ge(N)), c: C.blue },
          { s: 'd = 0.8（每次 +0.8）    q = 1.45（每次 ×1.45）', c: C.dim, fs: 11.5 }
        ]);
        g.cap('等差是"匀速"往上走，等比是"复利"往上滚；n 越大差距越夸张');
      }
    },

    /* 19 ── 导数与极值 */
    extremum: {
      name: '导数与极值：f′(x) 变号处',
      formula: "f′(x₀)=0 且 f′(x) 左正右负 ⇒ 极大值；左负右正 ⇒ 极小值",
      tip: '切线水平（f′=0）只是必要条件；真正决定极大极小的，是导数在两侧的符号变化',
      period: 12,
      draw(g, t) {
        const f = x => (x * x * x - 3 * x) / 8, d = x => (3 * x * x - 3) / 8;
        const P = g.plot({ xmin: -2.7, xmax: 2.7, ymin: -1.55, ymax: 1.55, pad: { l: 44, r: 26, t: 62, b: 74 } });
        g.axis(P);
        g.fn(-2.6, 2.6, 0.02, f, P, { c: C.blue, lw: 2.8 });
        [[-1, '极大值', C.red], [1, '极小值', C.green]].forEach(([x, s, col]) => {
          g.dot(P.X(x), P.Y(f(x)), 5 * g.k, col, true);
          g.txt(s, P.X(x), P.Y(f(x)) + (x < 0 ? -12 : 20) * g.k, { c: col, fs: 11 * g.k, align: 'center' });
          g.seg(P.X(x), P.Y(0), P.X(x), P.Y(f(x)), { c: col, lw: 1, dash: [3, 3], alpha: 0.55 });
        });
        const x = -2.5 + (t % 5) * 1.0;
        const k = d(x), px = P.X(x), py = P.Y(f(x));
        const dxp = 0.85;
        g.seg(P.X(x - dxp), P.Y(f(x) - k * dxp), P.X(x + dxp), P.Y(f(x) + k * dxp), { c: C.amber, lw: 2.2, glow: 5 });
        g.dot(px, py, 5 * g.k, C.yellow, true);

        // 底部符号表
        const ny = g.h - 46 * g.k, nx0 = P.region.x, nx1 = P.region.x + P.region.w;
        const NX = v => P.X(v);
        g.seg(nx0, ny, nx1, ny, { c: C.axis, lw: 1.3 });
        [[-2.6, -1, '+', C.green], [-1, 1, '−', C.red], [1, 2.6, '+', C.green]].forEach(([a, b, sg, col]) => {
          g.seg(NX(a), ny, NX(b), ny, { c: col, lw: 4, alpha: 0.75 });
          g.txt(sg, (NX(a) + NX(b)) / 2, ny - 9 * g.k, { c: col, fs: 12 * g.k, align: 'center' });
        });
        [-1, 1].forEach(v => { g.dot(NX(v), ny, 3.4 * g.k, C.text); g.txt(String(v), NX(v), ny + 15 * g.k, { c: C.dim, fs: 10 * g.k, align: 'center' }); });
        g.txt("f′(x) 符号表", nx0, ny - 26 * g.k, { c: C.dim, fs: 10.5 * g.k });

        g.hud([{ s: "f′(" + n2(x) + ') = ' + n2(k) + (k > 0.01 ? ' > 0 单调递增 ↗' : k < -0.01 ? ' < 0 单调递减 ↘' : ' = 0 切线水平'), c: C.amber }]);
        g.cap('切线水平的地方（f′=0）不一定是极值，还要看两侧导数是否换号');
      }
    },

    /* 20 ── 计数原理 */
    counttree: {
      name: '分步乘法计数：树状图',
      formula: '分步计数原理：N = m₁ × m₂ × … × mₙ（第一步 2 种，第二步 3 种 ⇒ 6 种）',
      tip: '每一条从根到叶的路径就是一种方案；树状图把所有方案不重不漏地枚举出来',
      period: 10,
      draw(g, t) {
        const rootX = g.w * 0.5, y0 = 58 * g.k, y1 = y0 + (g.h - 150) * 0.42, y2 = y0 + (g.h - 150) * 0.82;
        const dx1 = Math.min(g.w * 0.2, 150);
        const ph = (t % 10) / 10;
        g.dot(rootX, y0, 5 * g.k, C.red, true);
        g.txt('开始', rootX, y0 - 14 * g.k, { c: C.red, fs: 11.5 * g.k, align: 'center' });
        g.txt('第一步：2 种走法', rootX, y0 + 26 * g.k, { c: C.dim, fs: 10.5 * g.k, align: 'center' });

        let leaf = 0;
        [-1, 1].forEach((sg, i) => {
          const x1 = rootX + sg * dx1;
          const show1 = ph > 0.08 + i * 0.1;
          if (!show1) return;
          g.seg(rootX, y0, x1, y1, { c: i === 0 ? C.blue : C.amber, lw: 2 });
          g.dot(x1, y1, 4.4 * g.k, i === 0 ? C.blue : C.amber);
          for (let j = 0; j < 3; j++) {
            const x2 = x1 + (j - 1) * Math.min(g.w * 0.075, 62);
            const show2 = ph > 0.3 + i * 0.12 + j * 0.06;
            if (!show2) continue;
            g.seg(x1, y1, x2, y2, { c: 'rgba(110,168,254,0.5)', lw: 1.4 });
            leaf++;
            g.dot(x2, y2, 3.8 * g.k, C.green);
            g.txt(String(leaf), x2, y2 + 16 * g.k, { c: C.green, fs: 10.5 * g.k, align: 'center' });
          }
        });
        g.txt('第二步：每种走法再各有 3 种', g.w * 0.5, y1 + 24 * g.k, { c: C.dim, fs: 10.5 * g.k, align: 'center' });
        g.hud([{ s: '已枚举方案数：' + leaf + ' / 6', c: C.green }]);
        g.cap('一条完整路径 = 一种方案；2 × 3 = 6，分步相乘就是「树的叶子总数」');
      }
    },

    /* 21 ── 分布列与期望 */
    stats: {
      name: '分布列与数学期望',
      formula: 'Σpᵢ = 1；E(X) = Σ xᵢpᵢ（期望 = 概率加权平均，也是「平衡点」）',
      tip: '概率之和必须为 1；把概率当重量挂在数轴上，期望就是这根轴的平衡支点',
      period: 11,
      draw(g, t) {
        const probs = [0.1, 0.2, 0.3, 0.25, 0.15];
        const cols = [C.blue, C.amber, C.green, C.red, C.yellow];
        const P = g.plot({ xmin: 0.2, xmax: 5.8, ymin: 0, ymax: 0.42, pad: { l: 46, r: 26, t: 62, b: 66 } });
        g.axis(P);
        const grow = clamp(t * 0.8, 0, 1);
        let sum = 0, ex = 0;
        probs.forEach((p, i) => {
          const x = i + 1, bw = P.s * 0.52;
          const hh = p * grow * P.s;
          g.ctx.save();
          g.ctx.fillStyle = cols[i]; g.ctx.globalAlpha = 0.85;
          g.ctx.fillRect(P.X(x) - bw / 2, P.Y(0) - hh, bw, hh);
          g.ctx.restore();
          g.txt(n2(p), P.X(x), P.Y(0) - hh - 8 * g.k, { c: cols[i], fs: 11 * g.k, align: 'center' });
          g.txt('X=' + x, P.X(x), P.Y(0) + 18 * g.k, { c: C.dim, fs: 10.5 * g.k, align: 'center' });
          sum += p; ex += x * p;
        });
        // 期望：数轴上的支点
        g.poly([[P.X(ex), P.Y(0) + 30 * g.k], [P.X(ex) - 7 * g.k, P.Y(0) + 42 * g.k], [P.X(ex) + 7 * g.k, P.Y(0) + 42 * g.k]], { fill: C.yellow });
        g.seg(P.X(ex), P.Y(0), P.X(ex), P.Y(0) + 30 * g.k, { c: C.yellow, lw: 1.6, dash: [3, 3] });
        g.txt('E(X) = ' + n2(ex), P.X(ex), P.Y(0) + 56 * g.k, { c: C.yellow, fs: 11.5 * g.k, align: 'center' });

        g.hud([
          { s: 'Σp = ' + n2(sum) + '（必须等于 1）', c: C.green },
          { s: 'E(X) = ' + probs.map((p, i) => (i + 1) + '×' + n2(p)).join(' + ') + ' = ' + n2(ex), c: C.yellow, fs: 11.5 }
        ]);
        g.cap('期望不是"最可能的值"，而是把概率当重量时的重心位置（这里 E=3.15，概率最大的却是 X=3）');
      }
    },

    /* 22 ── 单调性 */
    monotonic: {
      name: '单调性与导数符号',
      formula: "f′(x) > 0 ⇒ 递增；f′(x) < 0 ⇒ 递减；f′(x) = 0 的点是分界点",
      tip: '动点从左走到右，看它的切线斜率和函数值升降是否同步',
      period: 11,
      draw(g, t) {
        const f = x => x * x / 4 - 1.2, d = x => x / 2;
        const P = g.plot({ xmin: -4.4, xmax: 4.4, ymin: -1.7, ymax: 3.4, pad: { l: 44, r: 26, t: 62, b: 56 } });
        g.axis(P);
        // 递减段 / 递增段分色
        g.fn(-4.2, 0, 0.02, f, P, { c: C.amber, lw: 3, glow: 4 });
        g.fn(0, 4.2, 0.02, f, P, { c: C.green, lw: 3, glow: 4 });
        g.dot(P.X(0), P.Y(f(0)), 4.6 * g.k, C.text);
        g.txt('分界 x = 0', P.X(0) + 8 * g.k, P.Y(f(0)) + 16 * g.k, { c: C.text, fs: 10.5 * g.k });
        g.txt('递减 ↘', P.X(-2.2), P.Y(f(-2.2)) - 14 * g.k, { c: C.amber, fs: 12 * g.k, align: 'center' });
        g.txt('递增 ↗', P.X(2.4), P.Y(f(2.4)) - 14 * g.k, { c: C.green, fs: 12 * g.k, align: 'center' });

        const x = -4 + (t % 8) * 1.0;
        const k = d(x), px = P.X(x), py = P.Y(f(x));
        g.seg(P.X(x - 1.1), P.Y(f(x) - k * 1.1), P.X(x + 1.1), P.Y(f(x) + k * 1.1), { c: C.text, lw: 1.8, dash: [5, 4], alpha: 0.85 });
        g.dot(px, py, 5.4 * g.k, x < 0 ? C.amber : C.green, true);
        g.seg(px, py, px, P.Y(0), { c: x < 0 ? C.amber : C.green, lw: 1.1, dash: [3, 3], alpha: 0.6 });

        g.hud([
          { s: "f′(" + n2(x) + ') = ' + n2(k) + (k < 0 ? ' < 0 ⇒ 递减' : k > 0 ? ' > 0 ⇒ 递增' : ' = 0'), c: x < 0 ? C.amber : C.green },
          { s: 'x 增大时，看 f(x) 是升还是降', c: C.dim, fs: 11.5 }
        ]);
        g.cap('单调区间的分界点就是 f′(x)=0 的点；导数符号决定升降，与函数值大小无关');
      }
    },

    /* 23 ── 直线的斜率 */
    line: {
      name: '直线的斜率与倾斜角',
      formula: 'k = (y₂−y₁)/(x₂−x₁) = tan α，α 是倾斜角（0° ≤ α < 180°）',
      tip: 'k 变正 → 上升、变负 → 下降、为 0 → 水平；斜率就是倾斜角的正切值',
      period: 12,
      draw(g, t) {
        const P = g.plot({ xmin: -4.3, xmax: 4.3, ymin: -3.5, ymax: 3.5, pad: { l: 44, r: 26, t: 62, b: 56 } });
        g.axis(P);
        const cyc = (t % 12) / 12;
        const k = -0.85 + 1.7 * cyc, b = 0.35;
        const col = k > 0.03 ? C.green : k < -0.03 ? C.amber : C.blue;
        g.seg(P.X(-4.2), P.Y(k * -4.2 + b), P.X(4.2), P.Y(k * 4.2 + b), { c: col, lw: 2.8, glow: 6 });
        // 两点 + 斜率三角形
        const x1 = -1.2, x2 = 1.8;
        const y1 = k * x1 + b, y2 = k * x2 + b;
        g.seg(P.X(x1), P.Y(y1), P.X(x2), P.Y(y1), { c: 'rgba(255,255,255,0.32)', lw: 1.2, dash: [4, 4] });
        g.seg(P.X(x2), P.Y(y1), P.X(x2), P.Y(y2), { c: 'rgba(255,255,255,0.32)', lw: 1.2, dash: [4, 4] });
        g.dot(P.X(x1), P.Y(y1), 4.4 * g.k, C.red, true);
        g.dot(P.X(x2), P.Y(y2), 4.4 * g.k, C.red, true);
        g.txt('Δx = ' + n2(x2 - x1), (P.X(x1) + P.X(x2)) / 2, P.Y(y1) + 16 * g.k, { c: C.dim, fs: 11 * g.k, align: 'center' });
        g.txt('Δy = ' + n2(y2 - y1), P.X(x2) + 7 * g.k, (P.Y(y1) + P.Y(y2)) / 2, { c: C.dim, fs: 11 * g.k });
        // 倾斜角
        const xi = Math.abs(k) > 1e-3 ? -b / k : 0;
        const ax0 = P.X(clamp(xi, -4, 4)), ay0 = P.Y(k * clamp(xi, -4, 4) + b);
        const alpha = Math.atan2(k, 1);
        g.arc(ax0, ay0, 34 * g.k, Math.min(0, -alpha), Math.max(0, -alpha), { c: C.cyan, lw: 1.8 });
        g.txt('α = ' + (alpha * 180 / Math.PI).toFixed(0) + '°', ax0 + 42 * g.k, ay0 - 10 * g.k, { c: C.cyan, fs: 11 * g.k });

        g.hud([
          { s: 'k = ' + n2(k) + ' = tan α，α = ' + (alpha * 180 / Math.PI).toFixed(0) + '°', c: col },
          { s: k > 0.03 ? 'k > 0：直线上升' : k < -0.03 ? 'k < 0：直线下降' : 'k = 0：直线水平', c: C.dim, fs: 11.5 }
        ]);
        g.cap('斜率 k 就是「每向右走 1 格，向上走 k 格」；k 的正负决定升降，绝对值决定陡缓');
      }
    },

    /* 24 ── 最小二乘回归 */
    linreg: {
      name: '线性回归：最小二乘法',
      formula: 'ŷ = b̂x + â，使残差平方和 Q = Σ(yᵢ − ŷᵢ)² 最小',
      tip: '直线从一条「瞎猜」的位置开始，转动到让所有竖直残差的平方和最小的位置，就得到回归直线',
      period: 13,
      draw(g, t) {
        const pts = [[0.6, 0.75], [1.2, 1.15], [2.0, 1.55], [2.8, 2.3], [3.5, 2.55], [4.3, 3.2], [5.0, 3.35]];
        const P = g.plot({ xmin: 0, xmax: 5.6, ymin: 0, ymax: 4.0, pad: { l: 46, r: 26, t: 62, b: 54 } });
        g.axis(P);
        const n = pts.length;
        const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
        const sxy = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
        const sxx = pts.reduce((s, p) => s + (p[0] - mx) * (p[0] - mx), 0);
        const bf = sxy / sxx, af = my - bf * mx;
        const u = easeIO(clamp(((t % 13) / 13 - 0.12) / 0.5, 0, 1));
        const a0 = 2.4, b0 = 0.05;
        const aL = lerp(a0, af, u), bL = lerp(b0, bf, u);
        let Q = 0;
        pts.forEach(p => {
          const yh = bL * p[0] + aL, r = p[1] - yh;
          Q += r * r;
          g.seg(P.X(p[0]), P.Y(p[1]), P.X(p[0]), P.Y(yh), { c: C.amber, lw: 1.8, alpha: 0.85 });
          g.DOT = 1;
        });
        g.seg(P.X(0), P.Y(aL), P.X(5.5), P.Y(bL * 5.5 + aL), { c: C.green, lw: 2.8, glow: 6 });
        pts.forEach(p => g.dot(P.X(p[0]), P.Y(p[1]), 4.6 * g.k, C.blue, true));
        g.txt('残差（竖直距离）', P.X(0.15), P.region.y + 16 * g.k, { c: C.amber, fs: 11 * g.k });

        g.hud([
          { s: 'ŷ = ' + n2(bL) + 'x + ' + n2(aL), c: C.green },
          { s: '残差平方和 Q = ' + n2(Q) + (u > 0.99 ? '（已达最小）' : '（还在下降…）'), c: C.amber },
          { s: '最优解 b̂ = ' + n2(bf) + '，â = ' + n2(af) + '（由公式算出）', c: C.dim, fs: 11 }
        ]);
        g.cap('回归直线不穿过每个点，但它让「所有竖直残差的平方和」达到全局最小');
      }
    },

    /* 25 ── 椭圆焦点三角形 */
    focustri: {
      name: '椭圆焦点三角形：周长定值',
      formula: '周长 = 2a + 2c（定值）；面积 S = c·|y_P|，在短轴端点取最大值 bc',
      tip: 'P 在椭圆上跑，焦点三角形周长始终不变；面积则随 P 的高度起伏',
      period: 12,
      draw(g, t) {
        const a = 1, b = 0.63, c = Math.sqrt(a * a - b * b);
        const P = g.plot({ xmin: -1.22, xmax: 1.22, ymin: -0.95, ymax: 0.95, pad: { l: 34, r: 26, t: 68, b: 52 } });
        g.curve(seq(0, TAU, 0.03).map(u => [P.X(a * Math.cos(u)), P.Y(b * Math.sin(u))]), { c: 'rgba(110,168,254,0.55)', lw: 2.2 });
        const th = t * 0.5;
        const px = a * Math.cos(th), py = b * Math.sin(th);
        const f1 = [-c, 0], f2 = [c, 0];
        g.poly([[P.X(f1[0]), P.Y(0)], [P.X(f2[0]), P.Y(0)], [P.X(px), P.Y(py)]], { fill: 'rgba(245,166,35,0.18)', stroke: 'rgba(245,166,35,0.6)', lw: 1.4 });
        g.dot(P.X(f1[0]), P.Y(0), 4.4 * g.k, C.red, true); g.dot(P.X(f2[0]), P.Y(0), 4.4 * g.k, C.red, true);
        g.txt('F₁', P.X(f1[0]) - 6 * g.k, P.Y(0) + 17 * g.k, { c: C.red, fs: 11 * g.k, align: 'right' });
        g.txt('F₂', P.X(f2[0]) + 6 * g.k, P.Y(0) + 17 * g.k, { c: C.red, fs: 11 * g.k });
        g.dot(P.X(px), P.Y(py), 5 * g.k, C.green, true);
        g.txt('P', P.X(px) + 7 * g.k, P.Y(py) - 7 * g.k, { c: C.green, fs: 12 * g.k });
        g.seg(P.X(px), P.Y(py), P.X(px), P.Y(0), { c: C.faint, lw: 1.2, dash: [3, 3] });

        const per = 2 * a + 2 * c, S = c * Math.abs(py), Smax = c * b;
        // 面积条
        const bx = g.w - 26, yTop = 78, yBot = g.h - 66;
        g.vbar(bx, yBot, yTop, [S / Smax], [C.amber]);
        g.txt('S / S_max = ' + n2(S / Smax), g.w - 8 * g.k, yTop - 10 * g.k, { c: C.amber, fs: 10.5 * g.k, align: 'right' });

        g.hud([
          { s: '周长 = |PF₁| + |PF₂| + 2c = 2a + 2c = ' + n2(per) + '（不变）', c: C.green },
          { s: '面积 S = c·|y_P| = ' + n2(S) + '，最大 ' + n2(Smax) + '（P 在短轴端点）', c: C.amber, fs: 11.5 }
        ]);
        g.cap('周长恒定源于 |PF₁|+|PF₂|=2a；面积只跟 P 到长轴的高度有关，所以短轴端点最大');
      }
    },

    /* 26 ── 通径与焦点弦 */
    latus: {
      name: '焦点弦与通径：最短的焦点弦',
      formula: '通径（垂直长轴）= 2b²/a，是所有过焦点的弦中最短的一条',
      tip: '过焦点的弦转动时会变长变短，转到垂直于长轴时最短，长度恰好 2b²/a',
      period: 13,
      draw(g, t) {
        const a = 1, b = 0.63, c = Math.sqrt(a * a - b * b);
        const P = g.plot({ xmin: -1.22, xmax: 1.22, ymin: -1.0, ymax: 1.0, pad: { l: 34, r: 26, t: 68, b: 52 } });
        g.curve(seq(0, TAU, 0.03).map(u => [P.X(a * Math.cos(u)), P.Y(b * Math.sin(u))]), { c: C.blue, lw: 2.4 });
        const F = [c, 0];
        g.dot(P.X(F[0]), P.Y(0), 4.8 * g.k, C.red, true);
        g.txt('F', P.X(F[0]) + 7 * g.k, P.Y(0) - 8 * g.k, { c: C.red, fs: 11.5 * g.k });
        // 通径参考
        const lat = b * b / a;
        g.seg(P.X(F[0]), P.Y(lat), P.X(F[0]), P.Y(-lat), { c: C.green, lw: 2.6, alpha: 0.9 });
        g.txt('通径 2b²/a = ' + n2(2 * lat), P.X(F[0]) + 9 * g.k, P.Y(lat) - 6 * g.k, { c: C.green, fs: 10.5 * g.k });

        const ang = (Math.PI / 2) * (0.42 + 0.58 * (0.5 - 0.5 * Math.cos(t * 0.55)));
        // 用方向向量 (cosθ, sinθ) 参数化过焦点的直线，不用斜率 m = tanθ：
        // θ→90° 时 m→∞，代进方程会丢精度（弦长算成 0 或乱跳），参数化则始终稳定
        const cs = Math.cos(ang), sn = Math.sin(ang);
        // 代入 x = c + s·cosθ, y = s·sinθ 得 A₂s² + B₂s + C₂ = 0
        const A2 = cs * cs / (a * a) + sn * sn / (b * b);
        const B2 = 2 * c * cs / (a * a);
        const C2 = c * c / (a * a) - 1;
        const disc = B2 * B2 - 4 * A2 * C2;
        let len = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        if (disc > 0) {
          const sq = Math.sqrt(disc);
          const s1 = (-B2 - sq) / (2 * A2), s2 = (-B2 + sq) / (2 * A2);
          len = Math.abs(s1 - s2);            // 弦长 = |s₁ − s₂|
          x1 = c + s1 * cs; y1 = s1 * sn;
          x2 = c + s2 * cs; y2 = s2 * sn;
          g.seg(P.X(x1), P.Y(y1), P.X(x2), P.Y(y2), { c: C.amber, lw: 2.6, glow: 5 });
          g.dot(P.X(x1), P.Y(y1), 4.6 * g.k, C.amber);
          g.dot(P.X(x2), P.Y(y2), 4.6 * g.k, C.amber);
          g.txt('弦长 = ' + n2(len), P.X(x1) - 8 * g.k, P.Y(y1) - 8 * g.k, { c: C.amber, fs: 11.5 * g.k, align: 'right' });
        }
        g.hud([
          { s: '倾斜角 ' + (ang * 180 / Math.PI).toFixed(0) + '°   弦长 ' + n2(len) + ' / 通径 ' + n2(2 * lat), c: C.amber },
          { s: len <= 2 * lat + 0.02 ? '此刻正是最短（≈ 通径）' : '弦比通径长', c: C.dim, fs: 11.5 }
        ]);
        g.cap('焦点弦转到与长轴垂直时最短；这道「最短值」在解题里经常直接拿来用');
      }
    },

    /* 27 ── 点差法：中点弦 */
    midpoint: {
      name: '点差法：中点弦斜率之积',
      formula: 'k_AB · k_OM = −b²/a²（椭圆）；双曲线为 +b²/a²',
      tip: '把 A、B 两点的方程相减（点差），中点坐标与弦斜率的关系立刻浮出来',
      period: 14,
      draw(g, t) {
        const a = 1, b = 0.63;
        const P = g.plot({ xmin: -1.2, xmax: 1.2, ymin: -0.92, ymax: 0.92, pad: { l: 34, r: 26, t: 68, b: 52 } });
        g.curve(seq(0, TAU, 0.03).map(u => [P.X(a * Math.cos(u)), P.Y(b * Math.sin(u))]), { c: C.blue, lw: 2.4 });
        g.seg(P.X(0), P.Y(-b - 0.08), P.X(0), P.Y(b + 0.08), { c: C.faint, lw: 1, dash: [3, 3] });
        g.seg(P.X(-a - 0.08), P.Y(0), P.X(a + 0.08), P.Y(0), { c: C.faint, lw: 1, dash: [3, 3] });

        const phi = t * 0.62;
        const x0 = 0.46 * Math.cos(phi), y0 = 0.30 * Math.sin(phi);
        // 以 M 为中点的弦：方向垂直于椭圆在该点的「法向」(x0/a², y0/b²)
        let dx = y0 / (b * b), dy = -x0 / (a * a);
        const nrm = Math.hypot(dx, dy) || 1; dx /= nrm; dy /= nrm;
        const lam2 = (1 - x0 * x0 / (a * a) - y0 * y0 / (b * b)) / (dx * dx / (a * a) + dy * dy / (b * b));
        const lam = Math.sqrt(Math.max(0, lam2));
        const Ax = x0 - lam * dx, Ay = y0 - lam * dy, Bx = x0 + lam * dx, By = y0 + lam * dy;
        g.seg(P.X(Ax), P.Y(Ay), P.X(Bx), P.Y(By), { c: C.amber, lw: 2.6, glow: 5 });
        g.dot(P.X(Ax), P.Y(Ay), 4.4 * g.k, C.amber); g.dot(P.X(Bx), P.Y(By), 4.4 * g.k, C.amber);
        g.txt('A', P.X(Ax) - 8 * g.k, P.Y(Ay) - 6 * g.k, { c: C.amber, fs: 11 * g.k, align: 'right' });
        g.txt('B', P.X(Bx) + 8 * g.k, P.Y(By) - 6 * g.k, { c: C.amber, fs: 11 * g.k });
        g.seg(P.X(0), P.Y(0), P.X(x0), P.Y(y0), { c: C.blue, lw: 2, dash: [5, 4] });
        g.dot(P.X(0), P.Y(0), 3.6 * g.k, C.red, true);
        g.txt('O', P.X(0) - 12 * g.k, P.Y(0) + 16 * g.k, { c: C.red, fs: 10.5 * g.k });
        g.dot(P.X(x0), P.Y(y0), 5 * g.k, C.green, true);
        g.txt('M', P.X(x0) + 7 * g.k, P.Y(y0) - 7 * g.k, { c: C.green, fs: 11.5 * g.k });

        // 弦竖直 / OM 竖直时斜率是无穷，直接除会得到 Infinity·0 = NaN，
        // 这两种位置属于「极限情形」，读数按极限值显示，不伪造数字
        const vert = Math.abs(dx) < 1e-4;
        const kAB = vert ? Infinity : dy / dx;
        const kOM = Math.abs(x0) < 1e-4 ? Infinity : y0 / x0;
        const num = kAB * kOM;
        const prod = -(b * b) / (a * a);
        g.hud([
          { s: 'k_AB = ' + (isFinite(kAB) ? n2(kAB) : '∞（弦竖直）') + '    k_OM = ' + (isFinite(kOM) ? n2(kOM) : '∞'), c: C.blue },
          { s: 'k_AB·k_OM = ' + (isFinite(num) ? n2(num) : '取极限 ' + n2(prod)) + '     恒等于 −b²/a² = ' + n2(prod), c: C.green, bold: true },
          { s: '点差：x₁²/a²+y₁²/b² 与 x₂²/a²+y₂²/b² 相减', c: C.dim, fs: 11 }
        ]);
        g.cap('不管 M 在椭圆内怎么走，这两个斜率的乘积始终是同一个常数 —— 这就是点差法的威力');
      }
    },

    /* 28 ── 圆锥曲线第二定义（含离心率变形） */
    seconddef: {
      name: '第二定义：到焦点与准线距离之比 = e',
      formula: '|PF| / d(P, l) = e；e<1 椭圆，e=1 抛物线，e>1 双曲线',
      tip: '同一个「焦点—准线」比值定义，只改 e 一个数，就依次长出椭圆、抛物线、双曲线',
      period: 16,
      draw(g, t) {
        const p = 0.9;
        const P = g.plot({ xmin: -1.35, xmax: 3.0, ymin: -2.3, ymax: 2.3, pad: { l: 34, r: 30, t: 62, b: 50 } });
        const ph = (t % 16) / 16;
        // e：0.45 → 1.55 往返
        const e = 0.45 + 1.1 * (0.5 - 0.5 * Math.cos(ph * TAU));
        g.seg(P.X(-p), P.region.y, P.X(-p), P.region.y + P.region.h, { c: C.amber, lw: 1.8, dash: [6, 5] });
        g.txt('准线 l', P.X(-p) - 6 * g.k, P.region.y + 14 * g.k, { c: C.amber, fs: 10.5 * g.k, align: 'right' });

        // 极坐标 r = e·p / (1 − e·cosθ)，焦点在原点
        const pts = [];
        const thMax = e < 1 ? Math.PI : Math.acos(clamp(1 / e, -1, 1)) - 0.02;
        for (let th = -thMax; th <= thMax; th += 0.012) {
          const den = 1 - e * Math.cos(th);
          if (den < 0.02) continue;
          const r = e * p / den;
          if (r > 12) continue;
          pts.push([P.X(r * Math.cos(th)), P.Y(r * Math.sin(th))]);
        }
        g.curve(pts, { c: C.blue, lw: 2.8, glow: 6 });
        g.dot(P.X(0), P.Y(0), 5 * g.k, C.red, true);
        g.txt('F', P.X(0) - 12 * g.k, P.Y(0) - 8 * g.k, { c: C.red, fs: 11.5 * g.k });

        // 固定方向上的动点 P
        const thP = 1.02;
        const den = 1 - e * Math.cos(thP);
        if (den > 0.05) {
          const r = e * p / den;
          const px = r * Math.cos(thP), py = r * Math.sin(thP);
          // e 变大时 P 会被推到画布外，标签跟着飞出画面就只剩半截字，超出绘图区干脆不画
          const RG = P.region;
          const inside = P.X(px) > RG.x + 8 && P.X(px) < RG.x + RG.w - 8 &&
                         P.Y(py) > RG.y + 14 && P.Y(py) < RG.y + RG.h - 8;
          if (r < 12 && inside) {
            g.seg(P.X(0), P.Y(0), P.X(px), P.Y(py), { c: C.yellow, lw: 2.4 });
            g.seg(P.X(px), P.Y(py), P.X(-p), P.Y(py), { c: C.green, lw: 2.4, dash: [5, 4] });
            g.dot(P.X(px), P.Y(py), 5 * g.k, C.yellow, true);
            g.txt('P', P.X(px) + 7 * g.k, P.Y(py) - 7 * g.k, { c: C.yellow, fs: 11.5 * g.k });
            const dF = r, dL = px + p;
            g.txt('|PF| = ' + n2(dF), P.X(px / 2) - 6 * g.k, P.Y(py / 2) - 6 * g.k, { c: C.yellow, fs: 10 * g.k });
            g.txt('d = ' + n2(dL), P.X((px - p) / 2), P.Y(py) + 15 * g.k, { c: C.green, fs: 10 * g.k, align: 'center' });
          }
        }
        const kind = e < 0.985 ? '椭圆（e < 1）' : e > 1.015 ? '双曲线（e > 1）' : '抛物线（e = 1）';
        g.hud([
          { s: 'e = ' + n2(e) + ' → ' + kind, c: e < 0.985 ? C.blue : e > 1.015 ? C.purple : C.green, bold: true },
          { s: '比值 |PF| : d(P,l) 始终等于这个 e', c: C.dim, fs: 11.5 }
        ]);
        g.cap('第二定义用一个比值统一三种曲线：e 小于 1 是闭合的椭圆，等于 1 开始「张不住」，大于 1 分成两支');
      }
    },

    /* 29 ── 直线与圆锥曲线：判别式 */
    lineconic: {
      name: '直线与椭圆：判别式 Δ 定位置关系',
      formula: '联立后看 Δ：Δ>0 相交（2 交点）、Δ=0 相切、Δ<0 相离',
      tip: '直线平移穿过椭圆，两个交点先合拢成一个（相切）再消失（相离）',
      period: 11,
      draw(g, t) {
        const a = 1, b = 0.62;
        const P = g.plot({ xmin: -1.5, xmax: 1.5, ymin: -1.35, ymax: 1.35, pad: { l: 40, r: 26, t: 62, b: 54 } });
        g.axis(P);
        g.curve(seq(0, TAU, 0.03).map(u => [P.X(a * Math.cos(u)), P.Y(b * Math.sin(u))]), { c: C.blue, lw: 2.6 });
        const c = 1.5 - 1.72 * ((t % 11) / 11);
        g.seg(P.region.x - 8, P.Y(c), P.region.x + P.region.w + 8, P.Y(c), { c: C.amber, lw: 2.6 });
        let state, col, xh = 0;
        if (Math.abs(c) > b + 0.01) { state = '相离：Δ < 0，无交点'; col = C.red; }
        else if (Math.abs(Math.abs(c) - b) < 0.02) { state = '相切：Δ = 0，1 个公共点'; col = C.yellow; xh = 0; }
        else { state = '相交：Δ > 0，2 个交点'; col = C.green; xh = a * Math.sqrt(1 - c * c / (b * b)); }
        if (Math.abs(c) <= b) {
          if (xh > 0.02) {
            [-xh, xh].forEach(x => g.dot(P.X(x), P.Y(c), 5.2 * g.k, col, true));
            g.seg(P.X(-xh), P.Y(c), P.X(xh), P.Y(c), { c: col, lw: 5, alpha: 0.8 });
          } else g.dot(P.X(0), P.Y(c), 5.4 * g.k, col, true);
        }
        g.txt('y = ' + n2(c), P.region.x + P.region.w, P.Y(c) - 9 * g.k, { c: C.amber, fs: 10.5 * g.k, align: 'right' });
        const dlt = b * b - c * c; // 与 Δ 同号
        g.hud([
          { s: 'Δ 的符号 = (b² − c²) 的符号 = ' + (dlt > 0.004 ? '+' : dlt < -0.004 ? '−' : '0'), c: col },
          { s: state, c: col, fs: 11.5 }
        ]);
        g.cap('把直线代入椭圆得一元二次方程：交点个数 = 根的个数 = 判别式 Δ 的符号说了算');
      }
    }
  };

  /* ================= 渲染 ================= */
  function render(canvas, type, t, w, h) {
    if (!canvas) return;
    const sc = SCENES[type] || SCENES.secant;
    const dpr = window.devicePixelRatio || 1;
    w = Math.max(220, Math.round(w || 320));
    h = Math.max(160, Math.round(h || 220));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = makeG(ctx, w, h);
    g.clear();
    try { sc.draw(g, t || 0); } catch (err) {
      g.txt('动画渲染异常：' + err.message, 16, 30, { c: '#FF6B6B', fs: 12 });
    }
  }

  /* ================= 播放器（内嵌 / 全屏共用） ================= */
  function createPlayer(canvas, type, opts) {
    opts = opts || {};
    const sc = SCENES[type] || SCENES.secant;
    let t = opts.t || 0, playing = opts.playing !== false, speed = 1;
    let raf = null, last = 0, cw = 0, ch = 0, visible = true;

    function measure() {
      const box = canvas.parentElement;
      // 容器可用宽度要扣掉左右内边距，否则画布比容器宽、被 overflow 裁掉两侧
      let inner;
      if (box) {
        const cs = window.getComputedStyle ? window.getComputedStyle(box) : null;
        const pad = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0;
        inner = Math.floor(box.clientWidth - pad);
      } else inner = canvas.clientWidth || 320;
      const availW = Math.max(240, inner);
      let availH = window.innerHeight * 0.72;
      const ratio = 0.60;
      let w = Math.min(availW, 1180);
      let h = Math.round(w * ratio);
      if (h > availH) { h = Math.round(availH); w = Math.round(h / ratio); }
      h = Math.max(h, 190);
      cw = w; ch = h;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      return [w, h];
    }
    function draw() {
      if (!cw) measure();
      render(canvas, type, t, cw, ch);
    }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      // 滚出可视区域时不再逐帧重绘：省电、省 CPU，滚回来接着播
      if (!visible) { raf = requestAnimationFrame(frame); return; }
      if (playing) t = (t + dt * speed) % sc.period;
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }

    const onResize = () => { measure(); draw(); };
    window.addEventListener('resize', onResize);
    let io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver((es) => {
        es.forEach(en => { visible = en.isIntersecting; if (visible) draw(); });
      }, { threshold: 0.01 });
      io.observe(canvas);
    }
    let ro = null;
    if (window.ResizeObserver && canvas.parentElement) {
      ro = new ResizeObserver(() => { const [w, h] = measure(); if (w !== cw || h !== ch) draw(); });
      ro.observe(canvas.parentElement);
    }
    measure(); draw(); start();

    return {
      scene: sc,
      get t() { return t; },
      set t(v) { t = ((v % sc.period) + sc.period) % sc.period; draw(); },
      get playing() { return playing; },
      play() { playing = true; },
      pause() { playing = false; },
      toggle() { playing = !playing; return playing; },
      speed(v) { speed = v; },
      resize: onResize,
      destroy() {
        stop();
        window.removeEventListener('resize', onResize);
        if (ro) ro.disconnect();
        if (io) { io.disconnect(); io = null; }
      }
    };
  }

  /* ================= 全屏 ================= */
  /* openFullscreen(type, title, list)
     - list 传入一组动画类型时自动变成「连播」模式，带上一集/下一集 */
  function openFullscreen(type, title, list) {
    const playlist = Array.isArray(list) && list.length > 1 ? list.slice() : null;
    let cur = SCENES[type] ? type : 'secant';
    let idx = playlist ? Math.max(0, playlist.indexOf(cur)) : -1;
    let sc = SCENES[cur];
    let t = 0, playing = true, speed = 1, raf = null, last = 0;

    const ov = document.createElement('div');
    ov.className = 'anim-fs';
    ov.innerHTML =
      '<div class="anim-fs-head">' +
        '<div class="anim-fs-title"><b></b><span></span></div>' +
        '<button class="anim-fs-close" title="退出全屏（Esc）">✕</button>' +
      '</div>' +
      '<div class="anim-fs-stage"><canvas></canvas></div>' +
      '<div class="anim-fs-foot">' +
        (playlist ? '<button class="anim-fs-btn" data-act="prev" title="上一个（←）">⏮ 上一个</button>' : '') +
        '<button class="anim-fs-btn" data-act="play">⏸ 暂停</button>' +
        '<input class="anim-fs-range" type="range" min="0" max="1000" value="0">' +
        '<span class="anim-fs-time">0.0s</span>' +
        '<button class="anim-fs-btn" data-act="speed">1×</button>' +
        '<button class="anim-fs-btn" data-act="reset">↺ 重播</button>' +
        (playlist ? '<button class="anim-fs-btn" data-act="next" title="下一个（→）">下一个 ⏭</button>' : '') +
        '<span class="anim-fs-tip"></span>' +
      '</div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';

    const titleEl = ov.querySelector('.anim-fs-title b');
    const descEl = ov.querySelector('.anim-fs-title span');
    const canvas = ov.querySelector('canvas');
    const range = ov.querySelector('.anim-fs-range');
    const timeEl = ov.querySelector('.anim-fs-time');
    const tipEl = ov.querySelector('.anim-fs-tip');
    const playBtn = ov.querySelector('[data-act="play"]');
    const spdBtn = ov.querySelector('[data-act="speed"]');

    function syncHead() {
      const prefix = playlist ? '(' + (idx + 1) + '/' + playlist.length + ') ' : '';
      titleEl.textContent = prefix + ((!playlist && title) ? title : sc.name);
      descEl.textContent = sc.formula;
      if (tipEl) tipEl.textContent = sc.tip + (playlist ? '　·　← → 切换动画，空格暂停' : '　·　空格暂停');
    }

    function fit() {
      const stage = ov.querySelector('.anim-fs-stage');
      const availW = Math.max(200, stage.clientWidth);
      const availH = Math.max(140, stage.clientHeight);
      const ratio = 1.62;
      let w = availW, h = Math.round(w / ratio);
      if (h > availH) { h = availH; w = Math.round(h * ratio); }
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      canvas._w = w; canvas._h = h;
      render(canvas, cur, t, w, h);
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (playing) t = (t + dt * speed) % sc.period;
      render(canvas, cur, t, canvas._w || 800, canvas._h || 500);
      if (document.activeElement !== range) range.value = String(Math.round(t / sc.period * 1000));
      timeEl.textContent = t.toFixed(1) + 's / ' + sc.period.toFixed(1) + 's';
      raf = requestAnimationFrame(loop);
    }

    function go(delta) {
      if (!playlist) return;
      idx = (idx + delta + playlist.length) % playlist.length;
      cur = playlist[idx];
      sc = SCENES[cur] || SCENES.secant;
      t = 0;
      syncHead();
    }
    function togglePlay() {
      playing = !playing;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    }
    function close() {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      document.removeEventListener('keydown', onKey);
      ov.remove();
      if (!document.querySelector('.anim-fs')) document.body.style.overflow = '';
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    }

    playBtn.addEventListener('click', togglePlay);
    spdBtn.addEventListener('click', () => {
      speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1;
      spdBtn.textContent = speed + '×';
    });
    const prevB = ov.querySelector('[data-act="prev"]');
    const nextB = ov.querySelector('[data-act="next"]');
    if (prevB) prevB.addEventListener('click', () => go(-1));
    if (nextB) nextB.addEventListener('click', () => go(1));
    ov.querySelector('[data-act="reset"]').addEventListener('click', () => { t = 0; });
    ov.querySelector('.anim-fs-close').addEventListener('click', close);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    range.addEventListener('input', () => { t = (+range.value / 1000) * sc.period; });
    window.addEventListener('resize', fit);
    document.addEventListener('keydown', onKey);

    syncHead();
    requestAnimationFrame(() => { fit(); last = performance.now(); raf = requestAnimationFrame(loop); });
    return { close, next: () => go(1), prev: () => go(-1) };
  }

  return {
    render,
    mount: createPlayer,
    openFullscreen,
    tip: (t) => (SCENES[t] || {}).tip || '',
    name: (t) => (SCENES[t] || {}).name || '',
    formula: (t) => (SCENES[t] || {}).formula || '',
    period: (t) => (SCENES[t] || {}).period || 10,
    types: () => Object.keys(SCENES)
  };
})();
