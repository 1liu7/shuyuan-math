// 立体切割引擎（纯函数，可独立测试）
// 用平面 ax+by+cz=d 切割凸多面体：对每个面做 Sutherland-Hodgman 裁剪，
// 收集截交点连成截面多边形。"补足"= 仅保留平面的另一侧。
//
// 坐标系：立体顶点在 [-1.5,1.5] 范围；平面参数由 UI 滑块给出。

const EPS = 1e-9;

// 点到平面的有符号距离（正 = 在法向量一侧）
function signedDist(p, plane) {
  return plane.a * p[0] + plane.b * p[1] + plane.c * p[2] - plane.d;
}

// 线段与平面求交：p1->p2，返回交点或 null
function segPlaneIntersect(p1, p2, plane) {
  const d1 = signedDist(p1, plane), d2 = signedDist(p2, plane);
  if (Math.abs(d1) < EPS) return p1.slice();
  if (Math.abs(d2) < EPS) return p2.slice();
  if ((d1 < 0 && d2 > 0) || (d1 > 0 && d2 < 0)) {
    const t = d1 / (d1 - d2);
    return [
      p1[0] + t * (p2[0] - p1[0]),
      p1[1] + t * (p2[1] - p1[1]),
      p1[2] + t * (p2[2] - p1[2])
    ];
  }
  return null;
}

// Sutherland-Hodgman 裁剪一个多边形（顶点数组）：保留 signedDist>=0 的一侧
// keepSign: +1 保留正侧，-1 保留负侧
function clipPolygon(poly, plane, keepSign) {
  const out = [];
  const n = poly.length;
  if (!n) return out;
  const inside = p => keepSign > 0 ? signedDist(p, plane) >= -EPS : signedDist(p, plane) <= EPS;
  for (let i = 0; i < n; i++) {
    const cur = poly[i], nxt = poly[(i + 1) % n];
    const curIn = inside(cur), nxtIn = inside(nxt);
    if (curIn) out.push(cur);
    if (curIn !== nxtIn) {
      const ip = segPlaneIntersect(cur, nxt, plane);
      if (ip) out.push(ip);
    }
  }
  return out;
}

// 切割立体：返回 { faces:[[3D点]...], section:[3D点]... }
// 每个面被裁剪后的多边形（保留 keepSign 侧）+ 截面多边形
function cutSolid(solid, plane, keepSign) {
  keepSign = keepSign === undefined ? 1 : keepSign;
  const clippedFaces = [];
  const sectionPts = [];
  solid.faces.forEach(face => {
    const poly = face.map(i => solid.vertices[i]);
    const cp = clipPolygon(poly, plane, keepSign);
    if (cp.length >= 3) clippedFaces.push(cp);
    // 收集截交点：面跨越平面时，裁剪多边形中原先不存在的交点
    // 用棱与平面求交更可靠（见下）
  });
  // 截面：所有棱与平面的交点，去重后按平面内角度排序
  const seen = new Set();
  solid.edges.forEach(([a, b]) => {
    const ip = segPlaneIntersect(solid.vertices[a], solid.vertices[b], plane);
    if (ip) {
      const key = ip.map(v => v.toFixed(4)).join(',');
      if (!seen.has(key)) { seen.add(key); sectionPts.push(ip); }
    }
  });
  // 按平面内的角度排序（围绕截面中心）
  const section = sortPlanar(sectionPts, plane);
  return { faces: clippedFaces, section };
}

// 把平面上的点按绕中心的角度排序，形成简单多边形
function sortPlanar(pts, plane) {
  if (pts.length < 3) return pts;
  // 截面中心
  const c = [0, 0, 0];
  pts.forEach(p => { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; });
  c[0] /= pts.length; c[1] /= pts.length; c[2] /= pts.length;
  // 平面内两个正交基向量
  const n = [plane.a, plane.b, plane.c];
  const len = Math.hypot(...n) || 1;
  n[0] /= len; n[1] /= len; n[2] /= len;
  // 取一个不与 n 平行的向量做叉积得 u
  let helper = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  let u = cross(n, helper); const ul = Math.hypot(...u) || 1; u = u.map(x => x / ul);
  const v = cross(n, u);
  return pts.slice().sort((p, q) => {
    const rp = [p[0]-c[0], p[1]-c[1], p[2]-c[2]];
    const rq = [q[0]-c[0], q[1]-c[1], q[2]-c[2]];
    return Math.atan2(dot(rp, v), dot(rp, u)) - Math.atan2(dot(rq, v), dot(rq, u));
  });
}

// 由 UI 参数生成平面：axis ∈ {'x','y','z','diag'}，pos ∈ [-1.2,1.2]
// diag 为 x+y=d 的斜切面
function makePlane(axis, pos) {
  if (axis === 'x') return { a: 1, b: 0, c: 0, d: pos, label: 'x = ' + pos.toFixed(2) };
  if (axis === 'y') return { a: 0, b: 1, c: 0, d: pos, label: 'y = ' + pos.toFixed(2) };
  if (axis === 'z') return { a: 0, b: 0, c: 1, d: pos, label: 'z = ' + pos.toFixed(2) };
  if (axis === 'diag') return { a: 1, b: 1, c: 0, d: pos * 1.4, label: 'x+y = ' + (pos * 1.4).toFixed(2) };
  return { a: 0, b: 1, c: 0, d: pos, label: 'y = ' + pos.toFixed(2) };
}

// 计算截面面积（平面内多边形面积，用叉积和）
function sectionArea(section, plane) {
  if (section.length < 3) return 0;
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const n = [plane.a, plane.b, plane.c];
  const len = Math.hypot(...n) || 1;
  const un = n.map(x => x / len);
  let sum = [0, 0, 0];
  for (let i = 0; i < section.length; i++) {
    const a = section[i], b = section[(i + 1) % section.length];
    const cr = cross(a, b);
    sum[0] += cr[0]; sum[1] += cr[1]; sum[2] += cr[2];
  }
  return Math.abs(dot(sum, un)) / 2;
}

window.Cut = { signedDist, segPlaneIntersect, clipPolygon, cutSolid, sortPlanar, makePlane, sectionArea };
