/**
 * 安全的数学表达式解析器（递归下降法）—— 不使用 eval
 * 支持：数字、变量 x、+ - * / ^、括号、一元负号
 * 函数：sin cos tan asin acos atan sqrt abs ln log exp floor ceil round sign
 * 常数：pi e
 * 用法：const f = compile('sin(x)+x^2'); f(1.5) => 数值 或 NaN
 */
function compile(src) {
  if (!src || typeof src !== 'string') return function () { return NaN; };
  let s = src.trim().toLowerCase()
    .replace(/π/g, 'pi')
    .replace(/×/g, '*').replace(/÷/g, '/')
    .replace(/（/g, '(').replace(/）/g, ')')
    .replace(/\s+/g, '');
  // 隐式乘法：2x -> 2*x, )x -> )*x, )( -> )*(, 2pi -> 2*pi
  s = s.replace(/(\d)(x)/g, '$1*$2')
       .replace(/(\d)(sin|cos|tan|sqrt|abs|ln|log|exp|asin|acos|atan|pi|e)/g, '$1*$2')
       .replace(/\)(x|\d|sin|cos|tan|sqrt|abs|ln|log|exp|pi|e)/g, ')*$1');

  const funcs = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, abs: Math.abs, ln: Math.log,
    log: Math.log10, exp: Math.exp,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign
  };
  const funcNames = Object.keys(funcs).sort((a, b) => b.length - a.length); // 长名优先匹配

  let pos = 0;
  let curX = 0; // 当前自变量值（闭包变量，因解析链不传参）

  function peek() { return s[pos]; }
  function eat(ch) { if (s[pos] === ch) { pos++; return true; } return false; }

  // expr := term (('+'|'-') term)*
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = s[pos++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  // term := factor (('*'|'/') factor)*
  function term() {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = s[pos++];
      const r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  // factor := atom ('^' factor)?   右结合
  function factor() {
    const base = atom();
    if (eat('^')) return Math.pow(base, factor());
    return base;
  }
  // atom := number | 'x' | func '(' expr ')' | '(' expr ')' | '-' atom
  function atom() {
    if (eat('-')) return -atom();
    if (eat('+')) return atom();
    if (peek() === '(') {
      pos++;
      const v = expr();
      eat(')');
      return v;
    }
    for (const name of funcNames) {
      if (s.substr(pos, name.length) === name && s[pos + name.length] === '(') {
        pos += name.length + 1;
        const v = expr();
        eat(')');
        return funcs[name](v);
      }
    }
    if (peek() === 'x') { pos++; return curX; }
    if (s.substr(pos, 2) === 'pi') { pos += 2; return Math.PI; }
    if (peek() === 'e') { pos++; return Math.E; }
    const m = /^\d+(\.\d+)?/.exec(s.substr(pos));
    if (m) { pos += m[0].length; return parseFloat(m[0]); }
    pos++; // 未知字符跳过，避免死循环
    return NaN;
  }

  return function (x) {
    pos = 0;
    curX = x;
    try {
      const v = expr();
      // 必须完整解析（无剩余非法字符）且数值有限
      if (pos < s.length) return NaN;
      return isFinite(v) ? v : NaN;
    } catch (e) {
      return NaN;
    }
  };
}

/** 判断表达式是否合法（编译后试算多个点，至少 2 个点有定义） */
function validate(src) {
  const f = compile(src);
  const pts = [0.5, 1, 2, -1];
  const okCount = pts.filter(x => !isNaN(f(x))).length;
  return okCount >= 2;
}

window.Expr = { compile, validate };
