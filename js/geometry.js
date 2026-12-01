// 3D 立体几何构造器 —— 纯几何引擎（不依赖 wx，可独立测试）
// 生成各立体的顶点/棱/面，绕 X/Y 轴旋转后透视投影到 2D，按面深度排序绘制。

// 生成立体：返回 { vertices:[[x,y,z]...], edges:[[i,j]...], faces:[[顶点下标]...], name }
function makeSolid(kind) {
  const V = [], E = [], F = [];
  const addV = (x, y, z) => { V.push([x, y, z]); return V.length - 1; };
  const addE = (a, b) => E.push([a, b]);
  const addF = arr => F.push(arr);

  if (kind === 'cube' || kind === 'cuboid') {
    const sx = kind === 'cube' ? 1 : 1.5, sy = 1, sz = kind === 'cube' ? 1 : 0.7;
    // 8 顶点
    [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
      .forEach(v => addV(v[0] * sx, v[1] * sy, v[2] * sz));
    [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]].forEach(e => addE(e[0], e[1]));
    [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].forEach(f => addF(f));
  } else if (kind === 'triPrism') {
    const h = 1.2;
    // 下底三角（z=-h/2），上底三角（z=h/2）
    [[-1,-0.6,-h/2],[1,-0.6,-h/2],[0,0.9,-h/2],[-1,-0.6,h/2],[1,-0.6,h/2],[0,0.9,h/2]]
      .forEach(v => addV(v[0], v[1], v[2]));
    [[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]].forEach(e => addE(e[0], e[1]));
    [[0,1,2],[3,4,5],[0,1,4,3],[1,2,5,4],[2,0,3,5]].forEach(f => addF(f));
  } else if (kind === 'pyramid4') {
    // 四棱锥：底面 4 点 + 顶点
    [[-1,-0.8,-1],[1,-0.8,-1],[1,-0.8,1],[-1,-0.8,1],[0,1.1,0]]
      .forEach(v => addV(v[0], v[1], v[2]));
    [[0,1],[1,2],[2,3],[3,0],[0,4],[1,4],[2,4],[3,4]].forEach(e => addE(e[0], e[1]));
    [[0,1,2,3],[0,1,4],[1,2,4],[2,3,4],[3,0,4]].forEach(f => addF(f));
  } else if (kind === 'tetra') {
    // 正四面体
    [[-1,-0.6,-0.8],[1,-0.6,-0.8],[0,-0.6,0.95],[0,1.0,0]]
      .forEach(v => addV(v[0], v[1], v[2]));
    [[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]].forEach(e => addE(e[0], e[1]));
    [[0,1,2],[0,1,3],[1,2,3],[2,0,3]].forEach(f => addF(f));
  } else if (kind === 'cylinder') {
    const N = 16, r = 1, h = 1.4;
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N;
      addV(r * Math.cos(a), -h / 2, r * Math.sin(a));
    }
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N;
      addV(r * Math.cos(a), h / 2, r * Math.sin(a));
    }
    for (let i = 0; i < N; i++) {
      addE(i, (i + 1) % N);
      addE(N + i, N + (i + 1) % N);
      addE(i, N + i);
    }
    // 上下底 + N 个侧面矩形（补上侧面才满足欧拉公式 V-E+F=2）
    addF(Array.from({ length: N }, (_, i) => i));
    addF(Array.from({ length: N }, (_, i) => N + i).reverse());
    for (let i = 0; i < N; i++) addF([i, (i + 1) % N, N + (i + 1) % N, N + i]);
  } else if (kind === 'cone') {
    const N = 16, r = 1, h = 1.6;
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N;
      addV(r * Math.cos(a), -h / 2, r * Math.sin(a));
    }
    const apex = addV(0, h / 2, 0);
    for (let i = 0; i < N; i++) {
      addE(i, (i + 1) % N);
      addE(i, apex);
      addF([i, (i + 1) % N, apex]);
    }
    addF(Array.from({ length: N }, (_, i) => i));
  }
  return { vertices: V, edges: E, faces: F, name: kind };
}

// 旋转 + 透视投影：rotX/rotY 为弧度，返回屏幕点数组 + 每点深度
function project(solid, rotX, rotY, cx, cy, scale) {
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const pts = solid.vertices.map(v => {
    let [x, y, z] = v;
    // 绕 Y 轴
    let x1 = x * cosY - z * sinY;
    let z1 = x * sinY + z * cosY;
    // 绕 X 轴
    let y2 = y * cosX - z1 * sinX;
    let z2 = y * sinX + z1 * cosX;
    // 透视投影：近大远小
    const d = 4.5;
    const persp = d / (d + z2);
    return { x: cx + x1 * scale * persp, y: cy - y2 * scale * persp, depth: z2 };
  });
  return pts;
}

// 判断面是否朝向观察者（背面剔除）：用屏幕投影的有向面积符号
function faceNormal(pts, face) {
  const a = pts[face[0]], b = pts[face[1]], c = pts[face[2]];
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

window.Geometry = { makeSolid, project, faceNormal };
