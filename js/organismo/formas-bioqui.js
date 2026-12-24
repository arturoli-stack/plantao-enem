// Formas de Biologia e Química. Cada uma nasce do conceito do assunto.
// Convenção interna: x para a direita, y para cima, z na direção de quem olha.
// A pose é calculada aqui (Placa.pose) para que contornos e esferas fiquem sempre
// de frente; por isso `giro` é zero e o motor só soma o giro do toque. `acima` avisa
// o motor de que y cresce para cima. A ordem das linhas é sempre de trás para a frente.

const { PI, sin, cos, sqrt, abs, min, max, floor, hypot, atan2, pow, exp } = Math;
const TAU = PI * 2;
const AUREO = PI * (3 - sqrt(5));

const mix = (a, b, k) => a + (b - a) * k;
const lim = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const suave = (k) => { k = lim(k); return k * k * (3 - 2 * k); };
const frac = (v) => v - floor(v);

class Placa {
  constructor() {
    this.linhas = [];
    this.pontos = [];
    this.giro = { x: 0, y: 0, z: 0 };
    this.saida = { linhas: this.linhas, pontos: this.pontos };
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    this.o = [0, 0, 0];
  }

  // `opaca` apaga o que já foi desenhado dentro do contorno: a ordem das linhas é de trás para a frente.
  linha(n, peso, tom, { fechada = false, cheia = 0, opaca = false } = {}) {
    const l = { p: new Float32Array(n * 3), fechada, peso, tom, n };
    if (cheia) l.cheia = cheia;
    if (opaca) l.oculta = 1e-6;
    this.linhas.push(l);
    return l;
  }

  ponto(r, tom) {
    const p = { x: 0, y: 0, z: 0, r, tom };
    this.pontos.push(p);
    return p;
  }

  // Gira z, depois y, depois x.
  pose(rx, ry, rz, k = 1) {
    const a = cos(rx) * k, b = sin(rx) * k, c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz);
    this.cr = a; this.sr = b;
    const m = this.m;
    m[0] = c * e * k; m[1] = -c * f * k; m[2] = d * k;
    m[3] = b * d * e + a * f; m[4] = -b * d * f + a * e; m[5] = -b * c;
    m[6] = -a * d * e + b * f; m[7] = a * d * f + b * e; m[8] = a * c;
  }

  // Leva um ponto do objeto para a vista, em this.o.
  ver(x, y, z) {
    const m = this.m, o = this.o;
    o[0] = m[0] * x + m[1] * y + m[2] * z;
    o[1] = m[3] * x + m[4] * y + m[5] * z;
    o[2] = m[6] * x + m[7] * y + m[8] * z;
    return o;
  }

  // Grava um vértice já em coordenadas de vista.
  crua(l, i, x, y, z) {
    i *= 3;
    l.p[i] = x; l.p[i + 1] = y; l.p[i + 2] = z;
  }

  v(l, i, x, y, z) {
    const o = this.ver(x, y, z);
    this.crua(l, i, o[0], o[1], o[2]);
  }

  pt(p, x, y, z) {
    const o = this.ver(x, y, z);
    p.x = o[0]; p.y = o[1]; p.z = o[2];
  }

  // Ponto de um anel horizontal pelo ângulo na tela (sem giro em z): PI..2PI é a beira da frente.
  aba(l, i, cx, cy, cz, r, a) {
    const s = sin(a) * r;
    this.crua(l, i, cx + cos(a) * r, cy + s * this.sr, cz - s * this.cr);
  }

  // Circunferência no plano xy, xz ou yz do objeto.
  anel(l, cx, cy, cz, r, plano = 'xz', fase = 0) {
    const passo = TAU / l.n;
    for (let i = 0; i < l.n; i++) {
      const a = i * passo + fase, u = cos(a) * r, w = sin(a) * r;
      if (plano === 'xz') this.v(l, i, cx + u, cy, cz + w);
      else if (plano === 'xy') this.v(l, i, cx + u, cy + w, cz);
      else this.v(l, i, cx, cy + u, cz + w);
    }
  }

  // Esfera gravada a buril: contorno de frente e arcos de sombra.
  bola(r, tom, { n = 18, arcos = 1, na = 6, peso = 1, cheia = 0.12 } = {}) {
    const b = { r, c: this.linha(n, peso, tom, { fechada: true, cheia, opaca: true }), a: [] };
    for (let k = 0; k < arcos; k++) b.a.push(this.linha(na, peso * 0.6, tom * 0.75));
    return b;
  }

  porBola(b, x, y, z, r = b.r) {
    const o = this.ver(x, y, z), ox = o[0], oy = o[1], oz = o[2];
    const n = b.c.n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.crua(b.c, i, ox + cos(a) * r, oy + sin(a) * r, oz);
    }
    for (let k = 0; k < b.a.length; k++) {
      const l = b.a[k], q = r * (0.76 - k * 0.22), abre = 0.95 - k * 0.2;
      for (let i = 0; i < l.n; i++) {
        const a = -PI / 4 + mix(-abre, abre, i / (l.n - 1));
        this.crua(l, i, ox + cos(a) * q, oy + sin(a) * q, oz + r * 0.4);
      }
    }
  }

  // Tubo em torno de uma linha central: ida por uma margem, volta pela outra, aberto na raiz.
  tuboU(l, eixo, n, raio) {
    const px = this.px || (this.px = new Float32Array(300));
    for (let i = 0; i < n; i++) {
      const o = this.ver(eixo[i * 3], eixo[i * 3 + 1], eixo[i * 3 + 2]);
      px[i * 3] = o[0]; px[i * 3 + 1] = o[1]; px[i * 3 + 2] = o[2];
    }
    let ax = 0, ay = 0;
    for (let i = 0; i < n; i++) {
      const h = max(0, i - 1) * 3, j = min(n - 1, i + 1) * 3, bx = px[j] - px[h], by = px[j + 1] - px[h + 1], m = hypot(bx, by);
      if (m > 1e-5) { ax = -by / m; ay = bx / m; }
      const r = typeof raio === 'function' ? raio(i / (n - 1)) : raio, x = px[i * 3], y = px[i * 3 + 1], z = px[i * 3 + 2];
      this.crua(l, i, x + ax * r, y + ay * r, z);
      this.crua(l, 2 * n - 1 - i, x - ax * r, y - ay * r, z);
    }
  }
}

// Curva de Catmull-Rom por pontos de controle, gravada em `destino` com n vértices.
function curva(ctrl, n, destino = new Float32Array(n * 3)) {
  const m = ctrl.length;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * (m - 1), k = min(m - 2, floor(u)), s = u - k;
    const a = ctrl[max(0, k - 1)], b = ctrl[k], c = ctrl[k + 1], d = ctrl[min(m - 1, k + 2)];
    for (let e = 0; e < 3; e++) {
      destino[i * 3 + e] = 0.5 * (2 * b[e] + (c[e] - a[e]) * s
        + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * s * s
        + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * s * s * s);
    }
  }
  return destino;
}

const forma = (g, quadro) => ({ quadro(t) { quadro(t); return g.saida; }, giro: g.giro, acima: true });

/* ---------------------------------------------------------------- Biologia */

// Célula cortada ao meio: bicamada ondulante, núcleo com poros, retículo, Golgi.
function citologia(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const f1 = rng() * TAU, f2 = rng() * TAU, RM = 0.92, PROF = 0.8;

  // Parede externa da metade que sobrou, vista por baixo da borda
  const casco = g.linha(D ? 44 : 20, D ? 1.6 : 1.7, 0.9, { cheia: 0.12 });
  const nervuras = Array.from({ length: D ? 3 : 0 }, () => g.linha(30, 0.6, 0.4));
  const nM = D ? 110 : 50;
  const fora = g.linha(nM, D ? 1.9 : 1.9, 1, { fechada: true, cheia: 0.05, opaca: true });
  const fundo = (D ? [0.4, 0.62, 0.84, 1.04, 1.22] : [0.6, 1.05]).map((a) => ({ a, l: g.linha(D ? 30 : 18, 0.6, 0.32, { fechada: true }) }));
  const dentro = g.linha(D ? 100 : 40, 0.9, 0.8, { fechada: true });
  const nL = D ? 80 : 0;
  const caudas = Array.from({ length: nL }, () => g.linha(2, 0.6, 0.55));
  const canais = Array.from({ length: D ? 7 : 0 }, (_, i) => ({ a: (i / 7) * TAU + rng() * 0.5, l: g.linha(9, 1, 1, { fechada: true, cheia: 0.5, opaca: true }) }));

  const nx = -0.17, ny = 0.15, nz = 0;
  // Retículo: cisternas concêntricas ao redor do núcleo
  const nR = D ? 4 : 2, mR = D ? 18 : 9;
  const reticulo = Array.from({ length: nR }, () => g.linha(mR * 2, 0.9, 0.9, { fechada: true, cheia: 0.14, opaca: true }));
  const ribossomos = Array.from({ length: D ? 26 : 0 }, () => g.ponto(0.011, 1));

  // Núcleo com poros
  const nPoros = D ? 11 : 6;
  const nucleo = g.linha(D ? 36 : 16, 0.6, 0.6, { fechada: true, cheia: 0.12, opaca: true });
  const envoltorio = Array.from({ length: nPoros }, () => g.linha(D ? 12 : 6, 1.1, 1, { fechada: true, cheia: 0.35, opaca: true }));
  const cromatina = D ? g.linha(76, 0.7, 0.75) : null;
  const nucleolo = g.bola(0.085, 1, { n: D ? 22 : 10, arcos: D ? 2 : 0, cheia: 0.6 });

  const nG = D ? 5 : 3;
  const golgi = Array.from({ length: nG }, () => g.linha(D ? 20 : 8, D ? 0.9 : 1, 0.95, { fechada: true, cheia: 0.2, opaca: true }));
  const vesiculas = Array.from({ length: D ? 6 : 0 }, (_, i) => ({ f: i / 6, d: rng() - 0.5, l: g.linha(10, 0.8, 0.8, { fechada: true, cheia: 0.25, opaca: true }) }));

  const mitos = (D ? [[0.5, -0.32, 0.7, 0.2], [-0.42, -0.5, -0.5, 0.19], [-0.65, 0.42, 1.0, 0.14], [0.13, 0.7, 0.1, 0.15]] : [[0.48, -0.32, 0.7, 0.23], [-0.42, -0.5, -0.5, 0.21]])
    .map(([x, y, a, s]) => ({ x, y, a, s, f: rng() * TAU, c: g.linha(D ? 24 : 12, 1.2, 1, { fechada: true, cheia: 0.14, opaca: true }), d: g.linha(D ? 40 : 8, 0.7, 0.85) }));

  const raio = (a, t) => RM * (1 + 0.02 * sin(3 * a + t * 0.45 + f1) + 0.014 * sin(5 * a - t * 0.6 + f2) + 0.006 * sin(9 * a + t * 0.8));

  return forma(g, (t) => {
    g.pose(-0.62 + 0.09 * sin(t * 0.23), 0.28 * sin(t * 0.31), 0.06 * sin(t * 0.17));
    const m = g.m, baixo = atan2(-m[5], -m[2]);
    const parede = (l, k) => {
      for (let i = 0; i < l.n; i++) {
        const b = baixo + mix(-PI / 2, PI / 2, i / (l.n - 1)), c = cos(b), s = sin(b);
        const X = RM * RM * (m[0] * c + m[3] * s), Y = RM * RM * (m[1] * c + m[4] * s), Z = PROF * PROF * (m[2] * c + m[5] * s) * k;
        const h = sqrt((X * X + Y * Y) / (RM * RM) + (Z * Z) / (PROF * PROF)), r = raio(atan2(Y, X), t) / RM;
        g.v(l, i, (X / h) * r, (Y / h) * r, Z / h);
      }
    };
    parede(casco, 1);
    nervuras.forEach((l, i) => parede(l, 0.78 - i * 0.24));
    for (const { a, l } of fundo) for (let i = 0; i < l.n; i++) {
      const b = (i / l.n) * TAU, r = raio(b, t) * cos(a) * 0.93;
      g.v(l, i, cos(b) * r, sin(b) * r, -PROF * 0.9 * sin(a));
    }
    for (const [l, k] of [[fora, 1], [dentro, 0.915]]) for (let i = 0; i < l.n; i++) {
      const b = (i / l.n) * TAU, r = raio(b, t) * k;
      g.v(l, i, cos(b) * r, sin(b) * r, 0);
    }
    for (let i = 0; i < nL; i++) {
      const b = (i / nL) * TAU, r = raio(b, t), j = 0.012 * sin(i * 2.4 + t * 1.3);
      g.v(caudas[i], 0, cos(b) * r, sin(b) * r, 0);
      g.v(caudas[i], 1, cos(b + j) * r * 0.915, sin(b + j) * r * 0.915, 0);
    }
    for (const { a, l } of canais) {
      const b = a + 0.05 * sin(t * 0.4 + a * 3), r = raio(b, t) * 0.957;
      for (let i = 0; i < l.n; i++) {
        const q = (i / l.n) * TAU, u = cos(q) * 0.066, w = sin(q) * 0.034 * (1 - 0.35 * sin(q) * sin(q) * cos(q));
        g.v(l, i, cos(b) * (r + u) - sin(b) * w, sin(b) * (r + u) + cos(b) * w, 0.01);
      }
    }

    const rn = 0.32 * (1 + 0.012 * sin(t * 0.7));
    for (let k = 0; k < nPoros; k++) {
      const l = envoltorio[k], q = l.n / 2, a0 = (k / nPoros) * TAU + t * 0.05, a1 = a0 + (TAU / nPoros) * 0.78;
      for (let i = 0; i < q; i++) {
        const a = mix(a0, a1, i / (q - 1));
        g.v(l, i, nx + cos(a) * rn, ny + sin(a) * rn, nz);
        g.v(l, l.n - 1 - i, nx + cos(a) * rn * 0.9, ny + sin(a) * rn * 0.9, nz);
      }
    }
    g.anel(nucleo, nx, ny, nz, rn * 0.86, 'xy');
    g.porBola(nucleolo, nx + 0.06 + 0.012 * sin(t * 0.5), ny - 0.05, nz + 0.05);
    if (cromatina) for (let i = 0; i < 76; i++) {
      const s = i / 75, a = s * 21 + t * 0.12, r = rn * 0.76 * (0.45 + 0.55 * abs(sin(s * 8.3 + 0.7)));
      g.v(cromatina, i, nx + cos(a) * r, ny + sin(a) * r, nz + 0.03 * sin(s * 17 + t * 0.4));
    }

    for (let k = 0; k < nR; k++) {
      const l = reticulo[k], r0 = 0.395 + k * (D ? 0.066 : 0.1), ab = 1.05 - k * 0.1;
      for (let i = 0; i < mR; i++) {
        const s = i / (mR - 1), a = -0.72 + mix(-ab, ab, s), o = 0.012 * sin(s * 11 + k + t * 0.6), e = 0.019 * (0.3 + 0.7 * sqrt(sin(PI * s)));
        g.v(l, i, nx + cos(a) * (r0 + o + e), ny + sin(a) * (r0 + o + e), nz);
        g.v(l, l.n - 1 - i, nx + cos(a) * (r0 + o - e), ny + sin(a) * (r0 + o - e), nz);
      }
    }
    for (let i = 0; i < ribossomos.length; i++) {
      const k = i % 2 ? 3 : 1, s = i / (ribossomos.length - 1), a = -0.72 + mix(-1, 1, s) * (1.05 - k * 0.1);
      const r = 0.395 + k * 0.066 + 0.034 + 0.012 * sin(s * 11 + k + t * 0.6);
      g.pt(ribossomos[i], nx + cos(a) * r, ny + sin(a) * r, nz);
    }

    const cg = cos(-0.85), sg = sin(-0.85);
    for (let k = 0; k < nG; k++) {
      const l = golgi[k], q = l.n / 2, w = 0.2 - abs(k - (nG - 1) / 2) * 0.02;
      for (let i = 0; i < l.n; i++) {
        const lado = i < q ? 1 : -1, s = (i < q ? i / (q - 1) : 1 - (i - q) / (q - 1)) * 2 - 1, u = s * w;
        const e = lado * (0.009 + 0.011 * s * s);
        const d = (k - (nG - 1) / 2) * (D ? 0.05 : 0.075) - 1.5 * u * u + e + 0.005 * sin(t * 0.8 + k + s * 2);
        g.v(l, i, 0.47 + u * cg - d * sg, 0.31 + u * sg + d * cg, 0);
      }
    }
    for (const v of vesiculas) {
      const s = frac(v.f + t * 0.03), a = 0.72 + v.d * 1.5 * s, r = mix(0.14, 0.38, s), tam = 0.032 * sin(PI * s) + 0.002;
      const cx = 0.47 + cos(a) * r * 0.8, cy = 0.31 + sin(a) * r * 0.8;
      for (let i = 0; i < 10; i++) g.v(v.l, i, cx + cos((i / 10) * TAU) * tam, cy + sin((i / 10) * TAU) * tam, 0);
    }
    for (const o of mitos) {
      const a = o.a + 0.18 * sin(t * 0.3 + o.f), c = cos(a), q = sin(a), x = o.x + 0.015 * sin(t * 0.4 + o.f), y = o.y + 0.015 * cos(t * 0.35 + o.f);
      for (let i = 0; i < o.c.n; i++) {
        const b = (i / o.c.n) * TAU, u = cos(b) * o.s, w = sin(b) * o.s * 0.52;
        g.v(o.c, i, x + u * c - w * q, y + u * q + w * c, 0);
      }
      for (let i = 0; i < o.d.n; i++) {
        const s = (i / (o.d.n - 1)) * 2 - 1, u = s * o.s * 0.82, k = D ? sin(s * 19) : (i % 2 ? 1 : -1);
        const w = Math.sign(k) * pow(abs(k), 0.6) * o.s * 0.36 * sqrt(1 - s * s * 0.8);
        g.v(o.d, i, x + u * c - w * q, y + u * q + w * c, 0);
      }
    }
  });
}

// Mitocôndria aberta: membrana interna contínua dobrada em cristas, prótons em fluxo.
function energia(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const E = 2.5, A = 0.98, B = 0.52;
  const borda = (x, a, b) => b * pow(max(0, 1 - pow(abs(x / a), E)), 1 / E);
  const topo = D ? [-0.66, -0.36, -0.06, 0.24, 0.54] : [-0.52, -0.06, 0.42];
  const base = D ? [0.69, 0.39, 0.09, -0.21, -0.51] : [0.66, 0.18, -0.29];
  const perfil = D ? [0, 0.045, 0.12, 0.35, 0.65, 0.83, 0.92, 0.975] : [0, 0.1, 0.7, 0.92];
  const f = rng() * TAU;

  // Roteiro da membrana interna: cada vértice guarda onde nasce e quanto entra.
  const rota = [];
  const w = D ? 0.052 : 0.07;
  const larg = (q) => w * (q > 0.8 ? sqrt(max(0, 1 - pow((q - 0.8) / 0.2, 2))) : 0.72 + 0.28 * suave(q / 0.5)) + (q < 0.12 ? w * 0.7 * pow(1 - q / 0.12, 2) : 0);
  const dobra = (x0, s) => {
    for (const q of perfil) rota.push([x0 - s * larg(q), s, q, x0]);
    rota.push([x0, s, 1, x0]);
    for (let i = perfil.length - 1; i >= 0; i--) rota.push([x0 + s * larg(perfil[i]), s, perfil[i], x0]);
  };
  const ponta = (s) => { const m = D ? 11 : 5; for (let i = 0; i <= m; i++) rota.push([s, 0, i / m, 0]); };
  topo.forEach((x) => dobra(x, 1)); ponta(1); base.forEach((x) => dobra(x, -1)); ponta(-1);
  const nI = rota.length, xy = new Float32Array(nI * 2);

  // Metade de trás da casca, aparecendo por baixo do corte
  const mC = D ? 40 : 20;
  const casca = g.linha(mC, D ? 1.7 : 1.7, 0.95, { cheia: 0.14 });
  const casco = Array.from({ length: D ? 11 : 4 }, (_, i, a) => ({ x: mix(-0.84, 0.84, i / ((D ? 11 : 4) - 1)), l: g.linha(D ? 9 : 5, 0.6, 0.45) }));
  const fora = g.linha(D ? 72 : 36, 2, 1, { fechada: true, opaca: true, cheia: 0.1 });
  const fora2 = D ? g.linha(72, 0.7, 0.8, { fechada: true }) : null;
  const planos = (D ? [[-0.17, 0.6, 0.35], [-0.085, 0.7, 0.55]] : [[-0.13, 0.6, 0.4]]).map(([z, p, tom]) => ({ z, l: g.linha(nI, p, tom, { fechada: true, opaca: true, cheia: 0.36 }) }));
  const interna = g.linha(nI, 1.6, 1, { fechada: true, cheia: 0.2, opaca: true });
  const sintases = Array.from({ length: D ? 60 : 0 }, () => g.ponto(0.0095, 0.8));
  const protons = Array.from({ length: D ? 16 : 6 }, (_, i) => ({ f: i / (D ? 16 : 6), p: g.ponto(D ? 0.018 : 0.028, 1) }));

  const ae = A * 0.925, be = B * 0.86;
  return forma(g, (t) => {
    g.pose(-0.6 + 0.1 * sin(t * 0.27), 0.24 * sin(t * 0.21 + 0.6), 0.42 + 0.03 * sin(t * 0.19));
    const infl = 1 + 0.012 * sin(t * 0.8), m = g.m;
    for (const [l, k] of [[fora, 1], [fora2, 0.965]]) {
      if (!l) continue;
      for (let i = 0; i < l.n; i++) {
        const a = (i / l.n) * TAU, c = cos(a), s = sin(a);
        g.v(l, i, Math.sign(c) * pow(abs(c), 2 / E) * A * k * infl, Math.sign(s) * pow(abs(s), 2 / E) * (B - A * (1 - k)) * infl, 0);
      }
    }
    // Ponto mais baixo de cada seção da casca, perpendicular ao eixo na tela
    const h0 = hypot(m[0], m[3]), px = m[3] / h0, py = -m[0] / h0;
    const dy = m[1] * px + m[4] * py, dz = -(m[2] * px + m[5] * py), limite = atan2(dz, dy);
    for (let i = 0; i < mC; i++) {
      const x = -cos((i / (mC - 1)) * PI) * A, h = borda(x, A, B);
      g.v(casca, i, x * infl, cos(limite) * h * infl, -sin(limite) * h * infl);
    }
    for (const { x, l } of casco) {
      const h = borda(x, A, B);
      for (let i = 0; i < l.n; i++) { const a = mix(PI, limite, i / (l.n - 1)); g.v(l, i, x * infl, cos(a) * h * infl, -sin(a) * h * infl); }
    }

    // A membrana interna respira: as cristas ondulam com a profundidade da dobra.
    for (let i = 0; i < nI; i++) {
      const [x, s, q, x0] = rota[i];
      let X, Y;
      if (s) {
        const e = borda(x0, ae, be), alcance = e * (1.52 + 0.09 * sin(t * 0.6 + x0 * 5 + f));
        X = x + 0.035 * q * q * sin(t * 0.7 + x0 * 4 + q * 2);
        Y = s * (borda(x, ae, be) * (1 - q) + (e - alcance) * q);
      } else {
        // fecha a extremidade acompanhando a mesma curva da borda
        const x1 = 0.79, y1 = borda(x1, ae, be) / be, a0 = Math.asin(min(1, pow(y1, E / 2))), a = mix(a0, -a0, q), c = cos(a), v = sin(a);
        X = x * ae * pow(c, 2 / E); Y = x * Math.sign(v) * pow(abs(v), 2 / E) * be;
      }
      xy[i * 2] = X * infl; xy[i * 2 + 1] = Y * infl;
      g.v(interna, i, xy[i * 2], xy[i * 2 + 1], 0);
      for (const p of planos) g.v(p.l, i, xy[i * 2], xy[i * 2 + 1], p.z);
    }
    for (let k = 0; k < sintases.length; k++) {
      const i = floor((k + 0.5) * nI / sintases.length), h = (i + nI - 1) % nI, j = (i + 1) % nI;
      const dx = xy[j * 2] - xy[h * 2], dyy = xy[j * 2 + 1] - xy[h * 2 + 1], n = hypot(dx, dyy) || 1;
      g.pt(sintases[k], xy[i * 2] + (dyy / n) * 0.026, xy[i * 2 + 1] - (dx / n) * 0.026, 0);
    }
    for (const { f: o, p } of protons) {
      const u = frac(o + t * 0.012) * nI, i = floor(u), j = (i + 1) % nI, s = u - i;
      const dx = xy[j * 2] - xy[i * 2], dyy = xy[j * 2 + 1] - xy[i * 2 + 1], n = hypot(dx, dyy) || 1;
      g.pt(p, mix(xy[i * 2], xy[j * 2], s) - (dyy / n) * 0.03, mix(xy[i * 2 + 1], xy[j * 2 + 1], s) + (dx / n) * 0.03, 0);
    }
  });
}

// Dupla hélice: fitas gravadas, pares de bases em dois tons.
function genetica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const R = 0.35, H = 1, DEF = 2.35, W = D ? 0.08 : 0.09, T = 2 * TAU;
  const nB = D ? 30 : 15, nF = D ? 84 : 30;
  // Cada peça mora num ângulo fixo e sobe em parafuso: a hélice gira sem trocar a ordem de desenho.
  const pecas = [];
  for (let k = 0; k < nF; k++) for (const fase of [0, DEF]) pecas.push({ k, fase, z: sin(((k + 0.5) / nF) * T + fase) });
  for (let k = 0; k < nB; k++) {
    const a = ((k + 0.5) / nB) * T, troca = rng() > 0.5;
    for (const lado of [0, 1]) pecas.push({ k, base: true, lado, tom: troca === !!lado ? 1 : 0.45, z: 0.72 * sin(a + (lado ? DEF : 0)) + 0.28 * sin(a + (lado ? 0 : DEF)) });
  }
  pecas.sort((a, b) => a.z - b.z);
  for (const p of pecas) {
    if (p.base) p.l = g.linha(2, D ? 3 : 2.2, p.tom);
    else {
      p.l = g.linha(4, D ? 0.6 : 0.8, 0.35 + 0.65 * suave(p.z * 0.5 + 0.5), { fechada: true, cheia: 0.1 + 0.42 * suave(p.z * 0.5 + 0.5), opaca: p.z > -0.1 });
    }
  }

  return forma(g, (t) => {
    g.pose(0.18 + 0.05 * sin(t * 0.2), 0, -0.52 + 0.04 * sin(t * 0.23));
    const gira = t * 0.3;
    const ang = (s) => (2 * s - 1) * TAU + gira;
    const raio = (s) => R * (1 + 0.03 * sin(t * 0.6 + s * 6));
    const boca = (s) => W * min(1, 7 * min(s, 1 - s));
    for (const p of pecas) {
      const l = p.l;
      if (p.base) {
        const s = frac((p.k + 0.5) / nB - gira / T), a = ang(s), r = raio(s), y = mix(-H, H, s), e = lim(min(s, 1 - s) * 30);
        const a0 = a + (p.lado ? DEF : 0), a1 = a + (p.lado ? 0 : DEF), k = 0.465 * e;
        const x0 = cos(a0) * r, z0 = sin(a0) * r;
        g.v(l, 0, x0, y, z0); g.v(l, 1, mix(x0, cos(a1) * r, k), y, mix(z0, sin(a1) * r, k));
        continue;
      }
      const s0 = frac(p.k / nF - gira / T), s1 = min(1, s0 + 1 / nF);
      const a0 = ang(s0) + p.fase, a1 = ang(s1) + p.fase, r0 = raio(s0), r1 = raio(s1), w0 = boca(s0), w1 = boca(s1), y0 = mix(-H, H, s0), y1 = mix(-H, H, s1);
      g.v(l, 0, cos(a0) * r0, y0 - w0, sin(a0) * r0);
      g.v(l, 1, cos(a0) * r0, y0 + w0, sin(a0) * r0);
      g.v(l, 2, cos(a1) * r1, y1 + w1, sin(a1) * r1);
      g.v(l, 3, cos(a1) * r1, y1 - w1, sin(a1) * r1);
    }
  });
}

// Árvore da vida em leque: um ancestral no centro, ramos extintos que não chegam à borda.
function evolucao(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const N = D ? 60 : 19, nE = D ? 11 : 7, ramos = [], folhas = [];
  const eras = (D ? [0.36, 0.63, 0.9] : [0.9]).map((r) => ({ r, l: g.linha(D ? 60 : 32, 0.5, 0.22, { fechada: true }) }));

  const abrir = (i0, i1, pai) => {
    const n = i1 - i0, a = ((i0 + i1) / 2 / N) * TAU;
    let r = 0.97 * (1 - pow(Math.log(n) / Math.log(N), 0.92));
    if (n > 1) r = lim(r * mix(0.88, 1.1, rng()), pai.r + 0.05, 0.86);
    const extinto = n === 1 && rng() < 0.2;
    if (extinto) r = mix(pai.r, 0.97, 0.35 + rng() * 0.35);
    const no = { a, r, pai };
    no.l = g.linha(nE, 0.8 + 3.6 * sqrt(n / N), extinto ? 0.35 : mix(0.75, 1, n / N));
    ramos.push(no);
    if (n === 1) { folhas.push({ no, extinto, p: g.ponto(extinto ? 0.011 : (D ? 0.017 : 0.027), extinto ? 0.3 : 1) }); return; }
    const c = i0 + max(1, min(n - 1, Math.round(n * mix(0.3, 0.7, rng()))));
    abrir(i0, c, no); abrir(c, i1, no);
  };
  const raiz = { a: 0, r: 0, pai: null };
  const c1 = Math.round(N * 0.3), c2 = Math.round(N * 0.64);
  abrir(0, c1, raiz); abrir(c1, c2, raiz); abrir(c2, N, raiz);
  const vivos = folhas.filter((f) => !f.extinto);
  const seiva = Array.from({ length: D ? 16 : 5 }, (_, i) => ({ f: rng(), alvo: vivos[floor(((i + 0.5) / (D ? 16 : 5)) * vivos.length)].no, p: g.ponto(D ? 0.014 : 0.024, 1) }));
  const semente = g.bola(0.05, 1, { n: 14, arcos: 0, cheia: 0.8, peso: 1.2 });

  const por = (t, a, r, fn, alvo, i) => {
    const b = a + t * 0.045 + 0.09 * sin(t * 0.38 - r * 2.6), rr = r * (1 + 0.012 * sin(t * 0.5 + a * 2));
    const z = 0.46 * (1 - r * r) - 0.2 + 0.05 * r * sin(a * 3 + t * 0.45);
    if (fn) g.v(alvo, i, cos(b) * rr, sin(b) * rr, z); else g.pt(alvo, cos(b) * rr, sin(b) * rr, z);
  };
  const noRamo = (no, s, saida) => {
    const p = no.pai;
    saida[0] = p.r === 0 ? no.a : p.a + (no.a - p.a) * suave(s * 1.12);
    saida[1] = mix(p.r, no.r, s);
  };
  const q = [0, 0];
  return forma(g, (t) => {
    g.pose(-0.52 + 0.1 * sin(t * 0.21), 0.3 * sin(t * 0.27), 0);
    for (const { r, l } of eras) for (let i = 0; i < l.n; i++) por(t, (i / l.n) * TAU, r, true, l, i);
    for (const no of ramos) for (let i = 0; i < nE; i++) { noRamo(no, i / (nE - 1), q); por(t, q[0], q[1], true, no.l, i); }
    for (const { no, p } of folhas) por(t, no.a, no.r, false, p);
    for (const s of seiva) {
      const r = frac(s.f + t * 0.05) * s.alvo.r;
      let no = s.alvo;
      while (no.pai.r > r) no = no.pai;
      noRamo(no, (r - no.pai.r) / max(1e-4, no.r - no.pai.r), q);
      por(t, q[0], q[1], false, s.p);
    }
    g.porBola(semente, 0, 0, 0.27);
  });
}

// Pirâmide trófica em anéis: folhas na base, energia que sobe e rareia.
function ecologia(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const niveis = [
    { y: -0.6, r: 0.92, n: D ? 18 : 9 }, { y: -0.12, r: 0.62, n: D ? 9 : 5 }, { y: 0.34, r: 0.33, n: D ? 4 : 3 }, { y: 0.8, r: 0, n: 1 },
  ];
  const solo = (D ? [0.74, 0.52, 0.3] : []).map((r) => ({ r, l: g.linha(36, 0.5, 0.3, { fechada: true }) }));
  niveis.forEach((v, k) => {
    v.nos = Array.from({ length: v.n }, (_, i) => ({ a: (i / v.n) * TAU + k * 0.35 + (rng() - 0.5) * 0.08, x: 0, y: 0, z: 0 }));
    if (v.r) {
      v.l = g.linha(D ? 60 : [30, 22, 14][k], D ? 1.2 : 1.1, 0.8, { fechada: true, cheia: k ? 0.05 : 0.08 });
      if (D) v.l2 = g.linha(48, 0.5, 0.45, { fechada: true });
    }
  });
  // Cada ser é comido por um ou dois do andar de cima, sempre os mais próximos.
  const elos = [], nE = D ? 8 : 6;
  for (let k = 0; k < 3; k++) {
    const de = niveis[k], para = niveis[k + 1];
    de.nos.forEach((a, i) => {
      const perto = para.nos.map((b) => ({ b, d: abs(frac((a.a - b.a) / TAU + 0.5) - 0.5) })).sort((p, q) => p.d - q.d);
      elos.push({ a, b: perto[0].b, k });
      if (D && k < 2 && i % 2 === 0) elos.push({ a, b: perto[1].b, k });
    });
  }
  elos.forEach((e) => { e.l = g.linha(nE, D ? 0.8 : 0.9, 0.55); });
  const volta = D ? g.linha(60, 0.9, 0.6) : null; // retorno da matéria ao solo, pelo eixo
  const folhas = niveis[0].nos.map((no) => ({ no, l: g.linha(D ? 14 : 8, 1.1, 1, { fechada: true, cheia: 0.4, opaca: true }), n: D ? g.linha(4, 0.6, 0.8) : null }));
  const bichos = [];
  niveis.slice(1).forEach((v, k) => v.nos.forEach((no) => bichos.push({ no, b: g.bola([0.055, 0.078, 0.115][k], 1, { n: (D ? [16, 20, 28] : [9, 10, 14])[k], arcos: D ? 1 + k : 0, peso: 1.3, cheia: [0.18, 0.35, 0.7][k] }) })));
  const energia = Array.from({ length: D ? 22 : 7 }, (_, i) => ({ e: elos[floor(((i + 0.5) / (D ? 22 : 7)) * elos.length)], f: rng(), p: g.ponto(0.015, 1) }));
  const restos = Array.from({ length: D ? 6 : 0 }, (_, i) => ({ f: i / 6, p: g.ponto(0.012, 0.7) }));
  const q = [0, 0, 0];
  const noElo = (e, s) => {
    const k = 1 + 0.3 * s * (1 - s);
    q[0] = mix(e.a.x, e.b.x, s) * k; q[1] = mix(e.a.y, e.b.y, s) + 0.14 * s * (1 - s); q[2] = mix(e.a.z, e.b.z, s) * k;
  };
  const espiral = (s, t) => { const a = s * 17 - t * 0.25, r = 0.02 + 0.24 * s * s; q[0] = cos(a) * r; q[1] = mix(0.68, -0.6, pow(s, 0.85)); q[2] = sin(a) * r; };

  return forma(g, (t) => {
    g.pose(0.4 + 0.05 * sin(t * 0.23), t * 0.1, 0.04 * sin(t * 0.17));
    for (const { r, l } of solo) g.anel(l, 0, -0.6, 0, r);
    niveis.forEach((v, k) => {
      const y = v.y + 0.012 * sin(t * 0.55 - k * 0.9), gir = 0.08 * sin(t * 0.25 + k * 1.3);
      if (v.l) g.anel(v.l, 0, y, 0, v.r);
      if (v.l2) g.anel(v.l2, 0, y, 0, v.r * 0.945);
      for (const no of v.nos) { no.x = cos(no.a + gir) * v.r; no.y = y; no.z = sin(no.a + gir) * v.r; }
    });
    for (const e of elos) for (let i = 0; i < nE; i++) { noElo(e, i / (nE - 1)); g.v(e.l, i, q[0], q[1], q[2]); }
    for (const { no, l, n } of folhas) {
      const o = g.ver(no.x, no.y, no.z), ox = o[0], oy = o[1], oz = o[2], h = (D ? 0.18 : 0.22) * (1 + 0.25 * oz), m = l.n / 2;
      const inc = 0.35 * sin(no.a * 5) + 0.18 * sin(t * 0.6 + no.a * 3);
      for (let i = 0; i < l.n; i++) {
        const s = i <= m ? i / m : 2 - i / m, w = (i <= m ? 1 : -1) * sin(PI * pow(s, 0.75)) * (1 - 0.25 * s) * h * 0.3, y = s * h;
        g.crua(l, i, ox + w + inc * h * s * s, oy + y, oz);
      }
      if (n) for (let i = 0; i < 4; i++) { const s = i / 3 * 1.0 - 0.18; g.crua(n, i, ox + inc * h * s * abs(s), oy + s * h, oz); }
    }
    for (const { no, b } of bichos) g.porBola(b, no.x, no.y + 0.02, no.z);
    for (const { e, f, p } of energia) { const s = frac(f + t * 0.08); noElo(e, s); p.r = [0.019, 0.015, 0.012][e.k] * (D ? 1 : 1.5); g.pt(p, q[0], q[1], q[2]); }
    if (volta) for (let i = 0; i < volta.n; i++) { espiral(i / (volta.n - 1), t); g.v(volta, i, q[0], q[1], q[2]); }
    for (const { f, p } of restos) { espiral(frac(f + t * 0.04), t); g.pt(p, q[0], q[1], q[2]); }
  });
}

// Coração: fibras em espiral até o ápice, grandes vasos e coronárias; bate de verdade.
function fisiologia(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  // Eixo da base ao ápice
  const bx = -0.05, by = 0.14, ax = 0.34, ay = -0.96;
  const L = hypot(ax - bx, ay - by), ux = (ax - bx) / L, uy = (ay - by) / L, px = -uy, py = ux;
  const perfil = (s) => pow(max(0, 1 - pow(s, 2.1)), 0.6) * (0.84 + 0.16 * sin(PI * min(1, s * 1.7 + 0.12)));
  let pulso = 0, torce = 0;
  const q = [0, 0, 0];
  const pele = (s, f) => {
    const r = perfil(s) * (1 - 0.075 * pulso * (0.4 + 0.6 * s)), c = cos(f), e = L * s * (1 - 0.035 * pulso);
    const h = c * r * (c > 0 ? 0.5 : 0.55);
    q[0] = bx + ux * e + px * h; q[1] = by + uy * e + py * h; q[2] = sin(f) * r * 0.42 + 0.12 * s;
  };

  // Vaso: contorno em U aberto na raiz, boca elíptica no corte e anéis de relevo.
  const vaso = (ctrl, r, n, { peso = 1.6, tom = 1, aneis = 0, boca = true, cheia = 0.1 } = {}) => ({
    e: curva(ctrl, n), r, n, l: g.linha(n * 2, peso, tom, { opaca: true, cheia }),
    k: Array.from({ length: D ? aneis : 0 }, (_, i) => ({ s: (i + 1) / (aneis + 1), l: g.linha(7, 0.6, 0.55) })),
    b: boca ? g.linha(D ? 16 : 8, peso * 0.8, tom, { fechada: true, cheia: 0.4, opaca: true }) : null,
  });
  const N = (a, b) => (D ? a : b);
  const vasos = [];
  // Ordem de trás para a frente
  vasos.push(vaso([[-0.3, -0.05, -0.05], [-0.36, -0.36, -0.08], [-0.37, -0.62, -0.08]], 0.075, N(8, 4), { peso: 1.3, tom: 0.8, aneis: 3 }));
  vasos.push(vaso([[-0.43, 0.2, 0], [-0.44, 0.5, 0], [-0.45, 0.86, 0]], 0.085, N(10, 4), { aneis: 5 }));
  if (D) {
    vasos.push(vaso([[-0.02, 0.72, 0], [-0.09, 0.88, 0], [-0.17, 1.0, 0]], 0.038, 7, { peso: 1.2 }));
    vasos.push(vaso([[0.1, 0.8, 0], [0.09, 0.92, 0], [0.08, 1.04, 0]], 0.034, 7, { peso: 1.2 }));
    vasos.push(vaso([[0.22, 0.76, 0], [0.26, 0.9, 0], [0.3, 1.0, 0]], 0.034, 7, { peso: 1.2 }));
  }
  const aorta = vaso([[0.38, 0.1, -0.2], [0.4, 0.45, -0.18], [0.33, 0.68, -0.12], [0.14, 0.79, -0.03], [-0.06, 0.68, 0.02], [-0.12, 0.42, 0.06], [-0.06, 0.1, 0.06]].reverse(), (s) => 0.12 - 0.035 * s, N(28, 13), { peso: 1.8, aneis: 13, boca: false });
  const corpo = g.linha(D ? 74 : 38, 2.1, 1, { fechada: true, opaca: true, cheia: 0.16 });
  const nF = D ? 23 : 8, mF = D ? 18 : 9;
  const fibras = Array.from({ length: nF }, (_, i) => ({ f: mix(-0.5, PI + 0.75, (i + 0.5) / nF), l: g.linha(mF, D ? 0.6 : 0.65, D ? 0.5 : 0.4) }));
  const tronco = vaso([[0.17, -0.02, 0.3], [0.13, 0.18, 0.27], [0.16, 0.38, 0.2], [0.3, 0.52, 0.12], [0.52, 0.57, 0.04], [0.76, 0.57, -0.04]], (s) => 0.135 - 0.055 * s, N(24, 10), { peso: 1.6, aneis: 10, cheia: 0.16 });
  vasos.push(aorta, tronco);
  const auriculas = [[-0.42, 0.13, 0.19, 0.27, 0.12, 0], [0.4, 0.17, 0.17, 0.11, -0.5, 1.4]].map(([x, y, rx, ry, a, f]) => ({ x, y, rx, ry, a, f, l: g.linha(D ? 34 : 16, 1.6, 1, { fechada: true, cheia: 0.24, opaca: true }), r: D ? [0.76, 0.52].map((k) => ({ k, l: g.linha(14, 0.6, 0.55) })) : [] }));

  // Coronárias: caminhos sobre a pele (s, ângulo)
  const ramo = (c, n, peso) => ({ c, l: g.linha(n, peso, 1) });
  const coron = D ? [
    ramo([[0.1, 0.92], [0.25, 1.1], [0.55, 1.35], [0.93, 1.5]], 26, 2.4),
    ramo([[0.22, 1.07], [0.33, 0.85], [0.5, 0.65], [0.66, 0.55]], 14, 1.5), ramo([[0.42, 1.25], [0.55, 1.0], [0.7, 0.9]], 11, 1.3),
    ramo([[0.32, 1.17], [0.45, 1.5], [0.62, 1.75]], 11, 1.3), ramo([[0.36, 0.81], [0.42, 0.55], [0.52, 0.38]], 9, 1),
    ramo([[0.06, 2.0], [0.1, 2.35], [0.28, 2.7], [0.5, 2.75], [0.72, 2.5]], 24, 2.1), ramo([[0.2, 2.55], [0.36, 2.35], [0.52, 2.15]], 11, 1.3),
    ramo([[0.42, 2.75], [0.55, 2.5], [0.68, 2.25]], 9, 1), ramo([[0.6, 1.38], [0.72, 1.65], [0.82, 1.8]], 8, 1),
  ] : [ramo([[0.12, 0.95], [0.4, 1.25], [0.9, 1.5]], 9, 1.7), ramo([[0.28, 1.15], [0.42, 0.9], [0.6, 0.7]], 6, 1.2), ramo([[0.08, 2.1], [0.25, 2.6], [0.55, 2.65]], 7, 1.4)];
  const fluxo = [[aorta, 1], [vasos[1], -1], [tronco, 1], [aorta, 1]];
  const nH = D ? 16 : 4;
  const sangue = Array.from({ length: nH }, (_, i) => ({ v: fluxo[i % 4][0], s: fluxo[i % 4][1], f: rng(), d: rng() - 0.5, p: g.ponto(D ? 0.015 : 0.024, 1) }));

  return forma(g, (t) => {
    // Batida dupla: átrio, depois ventrículo.
    const c = frac(t / 2.6), sino = (x, m, w) => exp(-pow((x - m) / w, 2));
    const atrio = sino(c, 0.12, 0.055), jato = sino(c, 0.4, 0.09);
    pulso = sino(c, 0.3, 0.085) * 1.15; torce = 0.16 * pulso;
    const ry = 0.3 * sin(t * 0.26);
    g.pose(0.04 + 0.05 * sin(t * 0.21), ry, 0.02 * sin(t * 0.3));

    // Ângulos em que a pele vira para trás, dos dois lados: silhueta verdadeira do volume.
    const fd = atan2(0.42 * sin(ry), 0.5 * cos(ry)), fe = PI + atan2(0.42 * sin(ry), 0.55 * cos(ry));
    const nb = D ? 14 : 8, m = corpo.n - nb;
    for (let i = 0; i < m; i++) {
      const u = (i / (m - 1)) * 2 - 1, s = 0.985 * (1 - pow(abs(u), 1.7)) + 0.015;
      pele(s, u < 0 ? fd : fe); g.v(corpo, i, q[0], q[1], q[2]);
    }
    for (let i = 0; i < nb; i++) { // base abaulada
      const u = (i + 1) / (nb + 1), a = PI * (1 - u), r = perfil(0.015), h = cos(a) * r * (cos(a) > 0 ? 0.5 : 0.55), e = 0.17 * sin(a);
      g.v(corpo, m + i, bx + px * h - ux * e, by + py * h - uy * e, 0);
    }
    const f0 = fd + 0.06, f1 = fe - 0.06;
    for (const { f, l } of fibras) for (let i = 0; i < l.n; i++) {
      const s = mix(0.015, 0.965, i / (l.n - 1)); pele(s, lim(f + (0.95 + torce) * (s - 0.4) * 1.3, f0, f1)); g.v(l, i, q[0], q[1], q[2]);
    }
    for (const { c: k, l } of coron) for (let i = 0; i < l.n; i++) {
      const u = (i / (l.n - 1)) * (k.length - 1), j = min(k.length - 2, floor(u)), e = u - j;
      const p0 = k[max(0, j - 1)], p1 = k[j], p2 = k[j + 1], p3 = k[min(k.length - 1, j + 2)];
      const cr = (z) => 0.5 * (2 * p1[z] + (p2[z] - p0[z]) * e + (2 * p0[z] - 5 * p1[z] + 4 * p2[z] - p3[z]) * e * e + (3 * p1[z] - p0[z] - 3 * p2[z] + p3[z]) * e * e * e);
      const s = cr(0); pele(s, lim(cr(1) + torce * s + 0.02 * sin(i * 1.3), f0, f1)); g.v(l, i, q[0], q[1], q[2] + 0.01);
    }
    for (const v of vasos) {
      const r0 = v.r, r = (s) => (typeof r0 === 'function' ? r0(s) : r0) * (1 + 0.09 * jato), n = v.n;
      g.tuboU(v.l, v.e, n, r);
      const P = v.l.p;
      for (const { s, l } of v.k) {
        const i = Math.round(s * (n - 1)), a = i * 3, b = (2 * n - 1 - i) * 3, tx = P[b + 1] - P[a + 1], ty = P[a] - P[b];
        for (let j = 0; j < 7; j++) {
          const w = j / 6, k = -sin(PI * w) * 0.2;
          l.p[j * 3] = mix(P[a], P[b], w) + tx * k; l.p[j * 3 + 1] = mix(P[a + 1], P[b + 1], w) + ty * k; l.p[j * 3 + 2] = P[a + 2];
        }
      }
      if (v.b) {
        const a = (n - 1) * 3, b = n * 3, cx = (P[a] + P[b]) / 2, cy = (P[a + 1] + P[b + 1]) / 2, ex = (P[a] - P[b]) / 2, ey = (P[a + 1] - P[b + 1]) / 2;
        for (let j = 0; j < v.b.n; j++) { const w = (j / v.b.n) * TAU, co = cos(w), si = sin(w) * 0.36; const o = j * 3; v.b.p[o] = cx + ex * co - ey * si; v.b.p[o + 1] = cy + ey * co + ex * si; v.b.p[o + 2] = P[a + 2]; }
      }
    }
    for (const o of auriculas) {
      const k = 1 - 0.09 * atrio + 0.03 * pulso, co = cos(o.a), si = sin(o.a);
      const por = (l, i, b, e) => {
        const r = 1 + 0.045 * sin(b * 4 + o.f) + 0.03 * sin(b * 7), x = cos(b) * o.rx * r * k * e, y = sin(b) * o.ry * r * k * e;
        g.v(l, i, o.x + x * co - y * si, o.y + x * si + y * co, 0.16);
      };
      for (let i = 0; i < o.l.n; i++) por(o.l, i, (i / o.l.n) * TAU, 1);
      for (const { k: e, l } of o.r) for (let i = 0; i < l.n; i++) por(l, i, mix(o.f ? -1.6 : 1.5, o.f ? 1.2 : 4.6, i / (l.n - 1)), e);
    }
    for (const { v, s: sentido, f, d, p } of sangue) {
      const s0 = frac(f + sentido * (t * 0.11 + 0.03 * jato)), n = v.n, s = s0 * (n - 1), i = min(n - 2, floor(s)), e = s - i, w = 0.5 + d, P = v.l.p;
      const a = i * 3, b = (2 * n - 1 - i) * 3, le = (z) => mix(mix(P[a + z], P[a + 3 + z], e), mix(P[b + z], P[b - 3 + z], e), w);
      p.x = le(0); p.y = le(1); p.z = le(2);
      p.r = (D ? 0.015 : 0.024) * lim((v === aorta ? s0 - 0.22 : 1) * 8) * lim((v === aorta ? 0.8 - s0 : 1 - s0) * 8) * lim(s0 * 6);
    }
  });
}

// Capítulo de girassol: filotaxia que cresce do centro e pétalas que respiram.
function botanica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const nP = D ? 34 : 13, mP = D ? 20 : 10, nS = D ? 190 : 62, RD = 0.4;
  const petalas = Array.from({ length: nP }, (_, k) => {
    const v = D ? (k < 13 ? 0 : 1) : 0;
    return { k, v, a: D ? (v ? ((k - 13) / 21) * TAU : ((k + 0.5) / 13) * TAU) : (k / 13) * TAU, j: (rng() - 0.5) * 0.09, c: 1 + (rng() - 0.5) * 0.1 };
  }).sort((a, b) => b.v - a.v);
  for (const p of petalas) {
    p.l = g.linha(mP, p.v ? 0.9 : 1.2, p.v ? 0.6 : 1, { fechada: true, opaca: true, cheia: p.v ? 0.08 : 0.2 });
    p.n = D ? [0, 1, -1].slice(0, p.v ? 1 : 3).map((s) => ({ s, l: g.linha(5, 0.6, 0.6) })) : [];
  }
  const aro = g.linha(D ? 48 : 24, 1.2, 0.9, { fechada: true, opaca: true, cheia: 0.16 });
  const sementes = Array.from({ length: nS }, () => g.ponto(0.01, 1));
  const parastica = D ? Array.from({ length: 13 }, () => g.linha(9, 0.5, 0.4)) : [];

  return forma(g, (t) => {
    g.pose(-0.5 + 0.12 * sin(t * 0.24), 0.36 * sin(t * 0.19), t * 0.035);
    for (const p of petalas) {
      const comp = (p.v ? 0.6 : 0.52) * p.c, larg = p.v ? 0.1 : (D ? 0.115 : 0.13), abre = (p.v ? 0.02 : 0.3) + 0.13 * sin(t * 0.5 - p.a * 2 + p.v);
      const a = p.a + p.j, ca = cos(a), sa = sin(a), r0 = RD * 0.94;
      const em = (l, i, s, w) => {
        const e = abre * (1 - 0.9 * s), r = r0 + comp * s * cos(e), z = comp * s * sin(abre) * (1 - 0.55 * s) - 0.05 * p.v - w * w * 3 * (1 - s);
        g.v(l, i, ca * r - sa * w, sa * r + ca * w, z);
      };
      const m = mP / 2;
      for (let i = 0; i < mP; i++) {
        const s = i <= m ? i / m : 2 - i / m, w = larg * pow(sin(PI * pow(s, 0.8)), 0.72) + (s === 0 ? 0.02 : 0);
        em(p.l, i, s, (i <= m ? 1 : -1) * w);
      }
      for (const { s: k, l } of p.n) for (let i = 0; i < 5; i++) { const s = mix(0.03, k ? 0.72 : 0.88, i / 4); em(l, i, s, k * larg * 0.45 * sin(PI * pow(s, 0.72))); }
    }
    const cupula = (r) => 0.16 * (1 - pow(r / RD, 2)) + 0.03;
    g.anel(aro, 0, 0, 0.02, RD, 'xy');
    // Cada semente nasce no centro, gira pelo ângulo áureo e empurra as demais.
    const cresce = t * 0.55, k0 = floor(cresce), fr = cresce - k0;
    const pos = (i) => RD * 0.97 * sqrt(i / nS);
    for (let i = 0; i < nS; i++) {
      const u = i + fr, r = pos(u), a = (i - k0) * AUREO, p = sementes[i];
      p.r = (D ? 0.0125 : 0.021) * (0.55 + 0.45 * (u / nS)) * min(1, u * 0.7, (nS - u) * 0.5);
      p.tom = 0.55 + 0.45 * (u / nS);
      g.pt(p, cos(a) * r, sin(a) * r, cupula(r));
    }
    for (let k = 0; k < parastica.length; k++) {
      const l = parastica[k];
      // Espiral visível: sementes vizinhas distam 13 posições.
      let base = nS - 1 - k - (((k0 % 13) + 13) % 13);
      base = nS - 1 - ((((nS - 1 - base) % 13) + 13) % 13);
      for (let i = 0; i < 9; i++) {
        const j = base - i * 13, r = pos(j + fr), a = (j - k0) * AUREO;
        g.v(l, i, cos(a) * r, sin(a) * r, cupula(r) - 0.004);
      }
    }
  });
}

// Capsídeo icosaédrico de pentâmeros e hexâmeros, com espículas, genoma e anticorpos.
function doencas(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const F = (1 + sqrt(5)) / 2, freq = D ? 3 : 2, R = 0.58;
  const V = [[-1, F, 0], [1, F, 0], [-1, -F, 0], [1, -F, 0], [0, -1, F], [0, 1, F], [0, -1, -F], [0, 1, -F], [F, 0, -1], [F, 0, 1], [-F, 0, -1], [-F, 0, 1]].map((v) => v.map((c) => c / sqrt(1 + F * F)));
  const T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const nos = new Map();
  const no = (p) => {
    const m = hypot(p[0], p[1], p[2]), v = p.map((c) => c / m), ch = v.map((c) => Math.round(c * 1e3) + 0).join();
    if (!nos.has(ch)) nos.set(ch, { v, tri: [] });
    return nos.get(ch);
  };
  for (const [a, b, c] of T) {
    const p = (i, j) => { const k = freq - i - j; return no([0, 1, 2].map((e) => (V[a][e] * k + V[b][e] * i + V[c][e] * j) / freq)); };
    for (let i = 0; i < freq; i++) for (let j = 0; j < freq - i; j++) {
      const tr = [[p(i, j), p(i + 1, j), p(i, j + 1)]];
      if (i + j < freq - 1) tr.push([p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]);
      for (const x of tr) {
        const m = [0, 1, 2].map((e) => x[0].v[e] + x[1].v[e] + x[2].v[e]), h = hypot(...m), cen = m.map((e) => e / h);
        x.forEach((n) => n.tri.push(cen));
      }
    }
  }
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const caps = [];
  for (const { v, tri } of nos.values()) {
    const e = abs(v[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const a = [v[1] * e[2] - v[2] * e[1], v[2] * e[0] - v[0] * e[2], v[0] * e[1] - v[1] * e[0]], h = hypot(...a), u = a.map((c) => c / h);
    const w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
    const cantos = tri.slice().sort((p, q) => atan2(dot(p, w), dot(p, u)) - atan2(dot(q, w), dot(q, u)));
    caps.push({ v, cantos, penta: cantos.length === 5, f: rng() * TAU });
  }
  // Cada espícula existe duas vezes: uma atrás do capsídeo, outra na frente.
  const espinho = (v) => ({ v, h: g.linha(2, 1.7, 1), b: g.bola(0.052, 1, { n: 14, arcos: 0, peso: 1.3, cheia: 0.65 }) });
  const pentas = caps.filter((c) => c.penta).map((c) => c.v);
    const tras = D ? pentas.map((v) => espinho(v)) : [];
  const disco = g.linha(D ? 40 : 20, D ? 1.2 : 1.3, 0.9, { fechada: true, opaca: true, cheia: 0.16 });
  for (const c of caps) {
    c.l = g.linha(c.cantos.length, 1, 1, { fechada: true, cheia: 0.1 });
    if (D) c.i = g.linha(c.cantos.length, 0.6, 0.7, { fechada: true });
  }
  const frente = D ? pentas.map((v) => espinho(v)) : [];
  const simples = D ? [] : pentas.map((v) => ({ v, h: g.linha(2, 1.4, 1), p: g.ponto(0.055, 1) }));
  // Anticorpos em Y, com os dois braços voltados para o vírus
  const nY = D ? 5 : 3;
  const Y = D
    ? [[0.024, -0.18], [0.024, -0.005], [0.075, 0.05], [0.082, 0.045], [0.125, 0.1], [0.09, 0.135], [0.047, 0.085], [0.052, 0.078], [0, 0.035], [-0.052, 0.078], [-0.047, 0.085], [-0.09, 0.135], [-0.125, 0.1], [-0.082, 0.045], [-0.075, 0.05], [-0.024, -0.005], [-0.024, -0.18]]
    : [[0.026, -0.17], [0.026, 0.0], [0.105, 0.105], [0.07, 0.135], [0, 0.055], [-0.07, 0.135], [-0.105, 0.105], [-0.026, 0.0], [-0.026, -0.17]];
  const anti = Array.from({ length: nY }, (_, i) => ({ a: (i / nY) * TAU + 0.5 + rng() * 0.3, f: i / nY, l: g.linha(Y.length, 1.3, 0.9, { fechada: true, cheia: 0.28, opaca: true }), c: D ? g.linha(2, 0.7, 0.7) : null }));

  return forma(g, (t) => {
    g.pose(0.35 + 0.15 * sin(t * 0.17), t * 0.15, 0.2);
    const inf = 1 + 0.012 * sin(t * 0.7);
    for (let i = 0; i < disco.n; i++) { const a = (i / disco.n) * TAU; g.crua(disco, i, cos(a) * R * inf, sin(a) * R * inf, 0); }
    for (const c of caps) {
      const r = R * inf * (1 + 0.008 * sin(t * 0.9 + c.f)), k = c.penta ? 0.82 : 0.88, vis = suave((g.ver(c.v[0], c.v[1], c.v[2])[2] - 0.1) / 0.28);
      // Face virada para trás: sem traço e sem cor.
      c.l.peso = vis > 0.01 ? (c.penta ? 1.7 : 1.1) * (0.4 + 0.6 * vis) : 0; c.l.tom = 0.3 + 0.7 * vis; c.l.cheia = (c.penta ? 0.55 : 0.1) * vis;
      if (c.i) { c.i.peso = vis > 0.45 ? 0.7 : 0; c.i.tom = c.penta ? 0.9 : 0.2 + 0.5 * vis; }
      for (let i = 0; i < c.cantos.length; i++) {
        const p = c.cantos[i];
        g.v(c.l, i, mix(c.v[0], p[0], k) * r, mix(c.v[1], p[1], k) * r, mix(c.v[2], p[2], k) * r);
        if (c.i) { const q = 0.46, h = r * 1.02; g.v(c.i, i, mix(c.v[0], p[0], q) * h, mix(c.v[1], p[1], q) * h, mix(c.v[2], p[2], q) * h); }
      }
    }
    const por = (e, liga) => {
      const v = e.v, r1 = R * 1.3 + 0.01 * sin(t * 1.1 + v[0] * 5), q = r1 + e.b.r * 0.6;
      e.h.peso = liga ? 1.7 : 0; e.b.c.peso = liga ? 1.3 : 0; e.b.c.cheia = liga ? 0.65 : 0; e.b.c.oculta = liga ? 1e-6 : 0;
      g.v(e.h, 0, v[0] * R * 1.01, v[1] * R * 1.01, v[2] * R * 1.01); g.v(e.h, 1, v[0] * r1, v[1] * r1, v[2] * r1);
      g.porBola(e.b, v[0] * q, v[1] * q, v[2] * q);
    };
    for (const e of tras) por(e, g.ver(e.v[0], e.v[1], e.v[2])[2] <= 0);
    for (const e of frente) por(e, g.ver(e.v[0], e.v[1], e.v[2])[2] > 0);
    for (const e of simples) {
      const v = e.v, z = g.ver(v[0], v[1], v[2])[2], vis = suave((z + 0.25) / 0.35), r1 = R * 1.32;
      e.h.peso = vis > 0.05 ? 1.4 : 0; e.p.r = 0.055 * vis;
      g.v(e.h, 0, v[0] * R, v[1] * R, v[2] * R); g.v(e.h, 1, v[0] * r1, v[1] * r1, v[2] * r1); g.pt(e.p, v[0] * r1, v[1] * r1, v[2] * r1);
    }
    for (const y of anti) {
      const a = y.a - t * 0.06, d = 0.85 - 0.05 * sin(t * 0.45 + y.f * TAU), b = a + PI / 2 + 0.22 * sin(t * 0.5 + y.f * 9), c = cos(b), s = sin(b), z = 0.3;
      const cx = cos(a) * d, cy = sin(a) * d;
      for (let i = 0; i < Y.length; i++) { const [u, w] = Y[i]; g.crua(y.l, i, cx + u * c - w * s, cy + u * s + w * c, z); }
      if (y.c) for (const [i, u] of [[0, 0.024], [1, -0.024]]) g.crua(y.c, i, cx + u * c + 0.05 * s, cy + u * s - 0.05 * c, z);
    }
  });
}

/* ----------------------------------------------------------------- Química */

// Cátion e ânion hidratados: a água vira o oxigênio para um e o hidrogênio para o outro.
function solucoes(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const oct = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const agua = (e, f) => {
    const a = { f, e, h: [0, 1].map(() => (D ? g.bola(0.052 * e, 0.8, { n: 14, arcos: 0, peso: 1, cheia: 0.1 }) : g.ponto(0.038 * e, 0.45))) };
    a.o = g.bola(0.088 * e, 1, { n: D ? 20 : 10, arcos: D ? 1 : 0, peso: 1.3, cheia: 0.45 });
    return a;
  };
  // Orientação da coroa de seis águas: balança, sem trocar quem está na frente.
  const orientar = (c, t) => {
    const u = 0.6 + (0.3 * sin(t * 0.23 + c.f)) * (c.anion ? -1 : 1), k = 0.5 + 0.12 * sin(t * 0.2 + c.f);
    const cu = cos(u), su = sin(u), ck = cos(k), sk = sin(k), cr = cos(c.rz + 0.12 * sin(t * 0.17)), sr = sin(c.rz + 0.12 * sin(t * 0.17));
    return (v, d) => {
      const x = v[0] * cu + v[2] * su, z0 = -v[0] * su + v[2] * cu, y = v[1] * ck - z0 * sk;
      d[0] = x * cr - y * sr; d[1] = x * sr + y * cr; d[2] = v[1] * sk + z0 * ck; return d;
    };
  };
  const soltas = (D ? [[0.52, 0.66, -0.3], [0.88, 0.3, -0.2], [0.16, 0.9, -0.3], [-0.5, -0.66, -0.1], [-0.88, -0.32, -0.2], [-0.14, -0.9, -0.3]] : [[0.6, 0.6, 0], [-0.6, -0.6, 0]]).map((p) => ({ p, a: agua(0.8, rng() * TAU) }));
  const grupos = [[0.42, -0.33, 0.21, 0.42, 1, -0.3], [-0.42, 0.36, 0.145, 0.355, 0, 0.35]].map(([x, y, r, d, anion, rz]) => {
    const c = { x, y, r, d, anion, rz, f: rng() * 2, casca: g.linha(D ? 52 : 22, 0.6, 0.4, { fechada: true, cheia: 0.07 }) };
    const gira = orientar(c, 0), ordem = oct.map((v, i) => ({ i, z: gira(v, [0, 0, 0])[2] })).sort((a, b) => a.z - b.z);
    c.aguas = [];
    const cria = ({ i }) => { const e = D ? g.linha(2, 0.8, 0.6) : null; c.aguas.push({ i, elo: e, a: agua(1, rng() * TAU) }); };
    ordem.filter((o) => o.z < 0).forEach(cria);
    c.ion = g.bola(r, 1, { n: D ? 36 : 18, arcos: D ? 3 : 1, na: D ? 10 : 5, peso: 1.9, cheia: anion ? 0.16 : 0.75 });
    c.sinal = Array.from({ length: anion ? 1 : 2 }, () => g.linha(2, 2.2, 1));
    ordem.filter((o) => o.z >= 0).forEach(cria);
    return c;
  });
  // Dois hidrogênios a 104,5° em torno de uma direção n, no plano (n, w)
  const porAgua = (a, x, y, z, n, w, inv) => {
    const abre = 0.912, lig = 0.105 * a.e;
    for (let i = 0; i < 2; i++) {
      const an = inv ? (i ? 0 : 2 * abre) : (i ? abre : -abre), c = cos(an) * lig, q = sin(an) * lig;
      const hx = x + n[0] * c + w[0] * q, hy = y + n[1] * c + w[1] * q, hz = z + n[2] * c + w[2] * q;
      if (D) g.porBola(a.h[i], hx, hy, hz); else g.pt(a.h[i], hx, hy, hz);
    }
    g.porBola(a.o, x, y, z);
  };
  const n = [0, 0, 0], w = [0, 0, 0], v = [0, 0, 0];
  return forma(g, (t) => {
    g.pose(0.1 * sin(t * 0.21), 0.3 * sin(t * 0.18), 0.08 * sin(t * 0.13));
    for (const c of grupos) {
      const cx = c.x + 0.02 * sin(t * 0.4 + c.f), cy = c.y + 0.02 * cos(t * 0.33 + c.f), cz = c.anion ? -0.05 : 0.05;
      const o = g.ver(cx, cy, cz), ox = o[0], oy = o[1], oz = o[2], gira = orientar(c, t);
      for (let i = 0; i < c.casca.n; i++) { const a = (i / c.casca.n) * TAU, r = c.d * (1.02 + 0.015 * sin(3 * a + t * 0.6)); g.crua(c.casca, i, ox + cos(a) * r, oy + sin(a) * r, oz); }
      for (const { i, elo, a } of c.aguas) {
        gira(oct[i], n);
        const p = oct[(i + 2) % 6], q = oct[(i + 4) % 6], b = a.f + 0.35 * sin(t * 0.5 + a.f), cb = cos(b), sb = sin(b);
        v[0] = p[0] * cb + q[0] * sb; v[1] = p[1] * cb + q[1] * sb; v[2] = p[2] * cb + q[2] * sb; gira(v, w);
        const d = c.d * (1 + 0.025 * sin(t * 0.8 + a.f)), px = cx + n[0] * d, py = cy + n[1] * d, pz = cz + n[2] * d;
        if (elo) { const e0 = c.r * 1.08, e1 = max(e0, d - (c.anion ? 0.16 : 0.09)); g.v(elo, 0, cx + n[0] * e0, cy + n[1] * e0, cz + n[2] * e0); g.v(elo, 1, cx + n[0] * e1, cy + n[1] * e1, cz + n[2] * e1); }
        if (c.anion) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
        porAgua(a, px, py, pz, n, w, c.anion);
      }
      g.porBola(c.ion, cx, cy, cz);
      const s = c.anion ? 0.06 : 0.055;
      g.crua(c.sinal[0], 0, ox - s, oy, oz + 0.1); g.crua(c.sinal[0], 1, ox + s, oy, oz + 0.1);
      if (c.sinal[1]) { g.crua(c.sinal[1], 0, ox, oy - s, oz + 0.1); g.crua(c.sinal[1], 1, ox, oy + s, oz + 0.1); }
    }
    for (const { a, p } of soltas) {
      const b = a.f + t * 0.22, x = p[0] + 0.03 * sin(t * 0.3 + a.f), y = p[1] + 0.03 * cos(t * 0.27 + a.f * 2);
      n[0] = cos(b); n[1] = sin(b); n[2] = 0; w[0] = -sin(b) * 0.95; w[1] = cos(b) * 0.95; w[2] = 0.3;
      porAgua(a, x, y, p[2], n, w, false);
    }
  });
}

// Balança de 2 H2 + O2 e 2 H2O: os átomos são os mesmos, e o travessão volta ao nível.
function estequiometria(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const f = rng() * TAU, BR = 0.66, Y0 = 0.66, RP = 0.31, HF = 0.8, YP = -0.84;
  const pes = (D ? [[YP, 0.36, 0.05], [YP + 0.05, 0.31, 0.04], [YP + 0.09, 0.2, 0.03]] : [[YP, 0.34, 0.06]]).map(([y, r, h]) => ({ y, r, h, l: g.linha(D ? 44 : 24, 1.4, 1, { fechada: true, cheia: 0.22, opaca: true }), a: g.linha(D ? 34 : 16, D ? 0.8 : 1, 0.8, { fechada: true, cheia: 0.05 }) }));
  const coluna = g.linha(D ? 104 : 30, 1.5, 1, { fechada: true, cheia: 0.22, opaca: true });
  const friso = D ? g.linha(30, 0.6, 0.6) : null;
  const escala = D ? { a: g.linha(17, 1, 0.8), m: Array.from({ length: 9 }, () => g.linha(2, 0.8, 0.8)) } : null;
  const agulha = g.linha(2, 1.5, 1);
  const viga = g.linha(D ? 44 : 20, 1.7, 1, { fechada: true, cheia: 0.3, opaca: true });
  const eixo = g.bola(0.06, 1, { n: D ? 24 : 12, arcos: D ? 1 : 0, peso: 1.7, cheia: 0.6 });
  const miolo = D ? g.bola(0.026, 1, { n: 14, arcos: 0, peso: 1, cheia: 0.8 }) : null;
  const rH = 0.066, rO = 0.105;
  const at = (o) => (o ? g.bola(rO, 1, { n: D ? 26 : 12, arcos: D ? 2 : 0, na: 7, peso: 1.4, cheia: 0.55 }) : g.bola(rH, 0.9, { n: D ? 18 : 9, arcos: D ? 1 : 0, peso: 1.2, cheia: 0.1 }));
  // Esquerda: dois H2 e um O2. Direita: duas águas. Os mesmos seis átomos.
  const reag = [[-0.07, 0.17, -0.12, 0], [0.04, 0.2, -0.12, 0], [-0.09, 0.05, 0.02, 1], [0.08, 0.05, 0.02, 1], [-0.22, 0.09, 0.04, 0], [0.23, 0.09, 0.04, 0]];
  // O segundo H2 fica em pé na beira, para as duas moléculas se distinguirem.
  reag[4] = [0.205, 0.045, 0.06, 0]; reag[5] = [0.215, 0.165, 0.06, 0];
  const prod = [[-0.2, 0.16, -0.02, 0], [-0.045, 0.16, -0.02, 0], [0.05, 0.17, -0.04, 0], [0.205, 0.17, -0.04, 0], [-0.123, 0.05, 0.02, 1], [0.128, 0.05, 0.02, 1]];
  const pratos = [-1, 1].map((s, k) => {
    const p = { s, aro: g.linha(D ? 40 : 18, 1.3, 1, { fechada: true, cheia: 0.08 }), fios: [] };
    for (let i = 0; i < 3; i++) p.fios.push(g.linha(2, 0.8, 0.8));
    p.at = (k ? prod : reag).map((a) => ({ a, b: at(a[3]) }));
    p.bojo = g.linha(D ? 48 : 22, 1.6, 1, { fechada: true, opaca: true, cheia: 0.26 });
    p.frisos = D ? [0.3, 0.6].map((q) => ({ q, l: g.linha(18, 0.6, 0.6) })) : [];
    p.gancho = g.ponto(0.022, 1);
    return p;
  });
  // Balaústre torneado
  const torno = (h) => 0.021 + 0.05 * exp(-h * 14) + 0.02 * exp(-pow((h - 0.47) / 0.035, 2)) + 0.012 * exp(-pow((h - 0.4) / 0.012, 2)) + 0.012 * exp(-pow((h - 0.54) / 0.012, 2)) + 0.016 * exp(-pow((h - 0.93) / 0.025, 2)) + 0.008 * sin(PI * h);

  return forma(g, (t) => {
    const inc = 0.05 * sin(t * 0.55 + f) * (0.65 + 0.35 * sin(t * 0.13));
    g.pose(0.3 + 0.03 * sin(t * 0.2), 0.38 * sin(t * 0.17 + 0.8), 0);
    const ci = cos(inc), si = sin(inc);
    for (const { y, r, h, l, a } of pes) {
      // cilindro baixo: contorno da silhueta e face de cima
      const o = g.ver(0, y, 0), ox = o[0], oy = o[1], oz = o[2], hh = h * g.m[4], m = l.n / 2;
      for (let i = 0; i < l.n; i++) {
        const cima = i < m, b = cima ? PI * (i / (m - 1)) : PI + PI * ((i - m) / (m - 1));
        g.aba(l, i, ox, oy + (cima ? hh : 0), oz, r, b);
      }
      g.anel(a, 0, y + h, 0, r * 0.97);
    }
    const mc = coluna.n / 2, yb = pes[pes.length - 1].y + 0.02;
    for (let i = 0; i < coluna.n; i++) {
      const s = i < mc ? 1 : -1, h = i < mc ? i / (mc - 1) : 1 - (i - mc) / (mc - 1), o = g.ver(0, mix(yb, Y0 - 0.02, h), 0);
      g.crua(coluna, i, o[0] + s * torno(h), o[1], o[2] + 0.02);
    }
    if (friso) for (let i = 0; i < friso.n; i++) { const h = mix(0.06, 0.9, i / (friso.n - 1)), o = g.ver(0, mix(yb, Y0 - 0.02, h), 0); g.crua(friso, i, o[0] + torno(h) * 0.4, o[1], o[2] + 0.05); }
    const m = viga.n / 2;
    for (let i = 0; i < viga.n; i++) {
      const s = i < m ? mix(-1, 1, i / (m - 1)) : mix(1, -1, (i - m) / (m - 1)), q = abs(s);
      const e = 0.013 + 0.038 * pow(1 - q, 1.4) + 0.012 * exp(-pow((q - 0.97) / 0.03, 2)), x = s * BR * 1.02, y = (i < m ? 1 : -1) * e + 0.05 * (0.5 + 0.5 * cos(PI * q)) - 0.012 * sin(PI * q);
      g.v(viga, i, x * ci - y * si, Y0 + x * si + y * ci, 0.02);
    }
    g.porBola(eixo, 0, Y0 + 0.04, 0.05); if (miolo) g.porBola(miolo, 0, Y0 + 0.04, 0.06);
    const an = inc * 4; g.v(agulha, 0, 0, Y0 - 0.03, 0.05); g.v(agulha, 1, sin(an) * 0.36, Y0 - 0.36 * cos(an), 0.05);
    if (escala) {
      for (let i = 0; i < 17; i++) { const a = mix(-0.42, 0.42, i / 16); g.v(escala.a, i, sin(a) * 0.38, Y0 - cos(a) * 0.38, 0.04); }
      escala.m.forEach((l, i) => { const a = mix(-0.4, 0.4, i / 8), r = i === 4 ? 0.44 : 0.41; g.v(l, 0, sin(a) * 0.38, Y0 - cos(a) * 0.38, 0.04); g.v(l, 1, sin(a) * r, Y0 - cos(a) * r, 0.04); });
    }
    pratos.forEach((p, k) => {
      const hx = p.s * BR * ci, hy = Y0 + p.s * BR * si, X = hx + 0.015 * sin(t * 0.7 + k * 2), Yp = hy - HF;
      g.pt(p.gancho, hx, hy, 0.02);
      p.fios.forEach((l, i) => { const a = (i / 3) * TAU + PI / 2 + PI; g.v(l, 0, hx, hy, 0); g.v(l, 1, X + cos(a) * RP, Yp, sin(a) * RP); });
      g.anel(p.aro, X, Yp, 0, RP);
      const o = g.ver(X, Yp, 0), ox = o[0], oy = o[1], oz = o[2], q = p.bojo.n / 2, fundo = 0.17;
      // Frente do prato: da beira da frente até o fundo; cobre o pé dos átomos.
      for (let i = 0; i < p.bojo.n; i++) {
        const cima = i < q, b = cima ? PI + PI * (i / (q - 1)) : TAU - PI * ((i - q) / (q - 1));
        if (cima) g.aba(p.bojo, i, ox, oy, oz, RP, b); else g.crua(p.bojo, i, ox + cos(b) * RP, oy + sin(b) * fundo, oz - sin(b) * RP * 0.8);
      }
      for (const { q: e, l } of p.frisos) for (let i = 0; i < l.n; i++) {
        const b = PI + PI * mix(0.05, 0.95, i / (l.n - 1)); g.crua(l, i, ox + cos(b) * RP * (1 - 0.12 * e), oy + sin(b) * mix(RP * g.sr, fundo, e), oz - sin(b) * RP * 0.9);
      }
      const gi = 0.12 * sin(t * 0.3 + k), c = cos(gi), s = sin(gi);
      for (const { a, b } of p.at) g.porBola(b, X + a[0] * c + a[2] * s, Yp + a[1] + 0.005 * sin(t * 1.4 + a[0] * 30), -a[0] * s + a[2] * c);
    });
  });
}

// Equilíbrio dinâmico: dois polos e um feixe em oito, ida e volta na mesma taxa.
function equilibrio(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const nF = D ? 11 : 5, mF = D ? 96 : 40;
  const feixe = Array.from({ length: nF }, (_, k) => g.linha(mF, k === 0 ? 1.8 : (D ? 0.7 : 0.9), k === 0 ? 1 : 0.6, { fechada: true }));
  // Dois enxames do mesmo tamanho: cheios de um lado, vazados do outro.
  const nN = D ? 9 : 4;
  const enxames = [-1, 1].map((s) => Array.from({ length: nN }, (_, i) => ({
    s, y: 1 - (2 * i + 1) / nN, a: i * AUREO + (s > 0 ? 1 : 0), f: rng() * TAU, b: g.bola(D ? 0.05 : 0.06, 1, { n: D ? 14 : 8, arcos: D ? 1 : 0, na: 4, peso: 1.3, cheia: s < 0 ? 0.75 : 0.02 }),
  }))).flat();
  const nV = D ? 40 : 12;
  const viaj = Array.from({ length: nV }, (_, i) => ({ f: i / nV, k: (i * 5) % nF, p: g.ponto(0.02, 1) }));
  const q = [0, 0, 0], A = 0.9;
  const fio = (k, u, t) => {
    const s = sin(u), c = cos(u), d = 1 + s * s, x = A * c / d, y = 1.6 * A * s * c / d, z = 0.3 * s;
    const s2 = sin(u + 0.02), c2 = cos(u + 0.02), d2 = 1 + s2 * s2, tx = A * c2 / d2 - x, ty = 1.6 * A * s2 * c2 / d2 - y, m = hypot(tx, ty) || 1;
    const r = k === 0 ? 0 : (0.02 + 0.085 * pow(abs(c), 1.3)) * (0.78 + 0.22 * (k % 2)), a = (k / max(1, nF - 1)) * TAU + 2 * u + t * 0.28, n = cos(a) * r;
    q[0] = x - (ty / m) * n; q[1] = y + (tx / m) * n; q[2] = z + sin(a) * r;
  };
  return forma(g, (t) => {
    g.pose(-0.38 + 0.14 * sin(t * 0.22), 0.34 * sin(t * 0.17), -0.12 + 0.05 * sin(t * 0.15));
    for (let k = 0; k < nF; k++) for (let i = 0; i < mF; i++) { fio(k, (i / mF) * TAU, t); g.v(feixe[k], i, q[0], q[1], q[2]); }
    for (const { f, k, p } of viaj) {
      fio(k, (f + t * 0.03) * TAU, t);
      const lado = suave((q[0] + 0.25) / 0.5);
      p.tom = mix(1, 0.4, lado); p.r = mix(0.021, 0.016, lado) * (D ? 1 : 1.5);
      g.pt(p, q[0], q[1], q[2]);
    }
    for (const o of enxames) {
      const r = (D ? 0.16 : 0.14) * (1 + 0.1 * sin(t * 0.6 + o.f)), a = o.a + t * 0.24 * o.s, h = sqrt(1 - o.y * o.y);
      g.porBola(o.b, o.s * 0.57 + cos(a) * h * r, o.y * r * 1.05, sin(a) * h * r);
    }
  });
}

// Superfície de energia: ao fundo a barreira alta, na frente o caminho do catalisador.
function cinetica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const nL = D ? 17 : 7, mL = D ? 50 : 24, ZZ = 0.62, XX = 0.94, CH = -0.7;
  const alt = (x, z, t) => {
    const c = suave((z / ZZ + 1) / 2), H = mix(1.12, 0.46, c), w = mix(0.26, 0.33, c);
    const vale = mix(-0.2, -0.5, suave((x + 0.55) / 1.1));
    return 0.04 + vale + H * exp(-pow((x + 0.02) / w, 2)) * (1 + 0.02 * sin(t * 0.5 + z * 3)) + 0.01 * sin(x * 5 + z * 4 + t * 0.7);
  };
  const zDe = (k) => mix(-ZZ, ZZ, k / (nL - 1));
  // z do caminho, velocidade, fase, se tem energia para cruzar
  const pares = (D ? [[-0.5, 0.045, 0.7, false], [-0.2, 0.06, 0.2, false], [0.2, 0.05, 0.42, true], [0.5, 0.055, 0, true]] : [[-0.32, 0.06, 0.3, false], [0.42, 0.055, 0.1, true]])
    .map(([z, v, f, passa]) => ({ z, v, f, passa }));
  const malhaX = D ? [-0.8, -0.5, -0.24, 0.24, 0.5, 0.8] : [];
  const linhas = [], cruz = [];
  // De trás para a frente: cada curva apaga o que ficou atrás do morro.
  for (let k = 0; k < nL; k++) {
    const b = k === 0 || k === nL - 1, z = zDe(k), l = g.linha(mL, b ? 1.9 : (D ? 0.75 : 0.9), b ? 1 : 0.6);
    l.oculta = 0.5; linhas.push({ z, l });
    if (k) for (const x of [-0.02, ...malhaX]) cruz.push({ x, z0: zDe(k - 1), z1: z, l: g.linha(2, x === -0.02 ? 1.4 : 0.6, x === -0.02 ? 1 : 0.4) });
    for (const p of pares) if (p.z <= z && p.z > z - (2 * ZZ) / (nL - 1)) {
      const bola = (r, ch) => g.bola(r, 1, { n: D ? 22 : 11, arcos: D ? 1 : 0, peso: 1.4, cheia: ch });
      p.a = bola(D ? 0.066 : 0.08, 0.75); p.b = bola(D ? 0.044 : 0.055, 0.08);
    }
  }
  const lateral = g.linha(D ? 16 : 8, 1.5, 0.95, { fechada: true, opaca: true, cheia: 0.2 });
  const frente = g.linha(mL + 2, 1.9, 1, { fechada: true, opaca: true, cheia: 0.12 });
  const estratos = (D ? [0.33, 0.66] : []).map((k) => ({ k, l: g.linha(26, 0.6, 0.4) }));
  const xDe = (i, n) => { const u = (i / (n - 1)) * 2 - 1; return XX * (0.55 * u + 0.45 * u * u * u); };

  return forma(g, (t) => {
    g.pose(0.42 + 0.05 * sin(t * 0.21), -0.52 + 0.24 * sin(t * 0.16), 0, 0.89);
    for (const { z, l } of linhas) for (let i = 0; i < mL; i++) { const x = xDe(i, mL); g.v(l, i, x, alt(x, z, t), z); }
    for (const { x, z0, z1, l } of cruz) { g.v(l, 0, x, alt(x, z0, t), z0); g.v(l, 1, x, alt(x, z1, t), z1); }
    for (let i = 0; i < mL; i++) { const x = xDe(i, mL); g.v(frente, i, x, alt(x, ZZ, t), ZZ); }
    g.v(frente, mL, XX, CH, ZZ); g.v(frente, mL + 1, -XX, CH, ZZ);
    const nl = lateral.n - 2;
    for (let i = 0; i < nl; i++) { const z = mix(ZZ, -ZZ, i / (nl - 1)); g.v(lateral, i, XX, alt(XX, z, t), z); }
    g.v(lateral, nl, XX, CH, -ZZ); g.v(lateral, nl + 1, XX, CH, ZZ);
    for (const { k, l } of estratos) for (let i = 0; i < l.n; i++) { const x = xDe(i, l.n); g.v(l, i, x, mix(alt(x, ZZ, t), CH, k), ZZ); }
    for (const p of pares) {
      const s = frac(p.f + t * p.v), e = s * 2 - 1;
      const x = p.passa ? 0.88 * (0.7 * e + 0.3 * e * e * e) : mix(-0.86, -0.2, pow(sin(PI * s), 0.8));
      const junta = exp(-pow((x + 0.02) / 0.22, 2)), sep = mix(0.1, 0.05, junta), gi = t * 0.9 + p.f * 9, y = alt(x, p.z, t) + 0.07;
      // Quem cruza some e reaparece nas pontas, sem salto.
      const k = p.passa ? lim(min(s, 1 - s) * 18, 0.02) : 1;
      g.porBola(p.a, x + cos(gi) * sep * 0.6, y, p.z + sin(gi) * sep * 0.3, p.a.r * k);
      g.porBola(p.b, x - cos(gi) * sep * 0.95, y + 0.012, p.z - sin(gi) * sep * 0.3, p.b.r * k);
    }
  });
}

// Rede cristalina de NaCl: cátions pequenos e ânions grandes se alternam e vibram.
function ligacoes(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const P = 0.52, ions = [], id = (i, j, k) => i * 9 + j * 3 + k, itens = [];
  // Balanço dentro de um mesmo octante: a ordem de trás para a frente nunca muda.
  const RX = 0.42, RY = 0.68;
  g.pose(RX, RY, 0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
    const o = { x: (i - 1) * P, y: (j - 1) * P, z: (k - 1) * P, an: (i + j + k) % 2 === 0, f: rng() * TAU, o: [0, 0, 0] };
    ions.push(o); itens.push({ o, z: g.ver(o.x, o.y, o.z)[2] });
  }
  const barras = [];
  const liga = (a, b) => { const e = { a: ions[a], b: ions[b] }; barras.push(e); itens.push({ e, z: g.ver((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, (e.a.z + e.b.z) / 2)[2] }); };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
    if (i < 2) liga(id(i, j, k), id(i + 1, j, k));
    if (j < 2) liga(id(i, j, k), id(i, j + 1, k));
    if (k < 2) liga(id(i, j, k), id(i, j, k + 1));
  }
  itens.sort((a, b) => a.z - b.z);
  for (const { o, e, z } of itens) {
    const vis = lim(z / 1.5 + 0.5);
    if (e) e.l = g.linha(2, D ? 2 : 1.3, 0.25 + 0.55 * vis);
    else o.b = g.bola(o.an ? 0.15 : 0.08, 0.4 + 0.6 * vis, { n: o.an ? (D ? 26 : 10) : (D ? 16 : 6), arcos: D ? (o.an ? 3 : 1) : 0, na: 7, peso: o.an ? 1.5 : 1.3, cheia: o.an ? 0.08 + 0.14 * vis : 0.5 + 0.4 * vis });
  }
  return forma(g, (t) => {
    g.pose(RX + 0.1 * sin(t * 0.23), RY + 0.42 * sin(t * 0.19), 0);
    // Uma onda de vibração atravessa o cristal.
    for (const o of ions) {
      const w = 1 + 0.035 * sin(t * 0.6 - (o.x + o.y + o.z) * 1.8);
      o.o[0] = o.x * w + 0.013 * sin(t * 1.1 + o.f); o.o[1] = o.y * w + 0.013 * sin(t * 0.9 + o.f * 2); o.o[2] = o.z * w + 0.013 * cos(t + o.f);
      g.porBola(o.b, o.o[0], o.o[1], o.o[2]);
    }
    for (const { a, b, l } of barras) {
      const ka = (a.an ? 0.15 : 0.08) / P, kb = 1 - (b.an ? 0.15 : 0.08) / P, p = a.o, q = b.o;
      g.v(l, 0, mix(p[0], q[0], ka), mix(p[1], q[1], ka), mix(p[2], q[2], ka));
      g.v(l, 1, mix(p[0], q[0], kb), mix(p[1], q[1], kb), mix(p[2], q[2], kb));
    }
  });
}

// Dopamina: anel aromático com nuvem pi e a cadeia lateral girando.
function organica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const RA = 0.4, CX = -0.27, atomos = [], lig = [];
  const at = (x, y, z, tipo) => { atomos.push({ x, y, z, tipo, o: [0, 0, 0] }); return atomos.length - 1; };
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; at(CX + cos(a) * RA, sin(a) * RA, 0, 'C'); }
  for (let i = 0; i < 6; i++) lig.push([i, (i + 1) % 6, i % 2 ? 1 : 2]);
  const fora = (i, d, tipo) => { const a = (i / 6) * TAU, k = at(CX + cos(a) * (RA + d), sin(a) * (RA + d), 0, tipo); lig.push([i, k, 1]); return k; };
  const o1 = fora(3, 0.33, 'O'), o2 = fora(2, 0.33, 'O');
  for (const i of D ? [1, 4, 5] : []) fora(i, 0.24, 'H');
  const c7 = at(CX + RA + 0.29, 0.13, 0.1, 'C'); lig.push([0, c7, 1]);
  const c8 = at(CX + RA + 0.56, -0.08, 0.0, 'C'); lig.push([c7, c8, 1]);
  const n9 = at(CX + RA + 0.86, 0.1, 0.1, 'N'); lig.push([c8, n9, 1]);
  if (D) {
    const h = (de, x, y, z) => { const p = atomos[de]; lig.push([de, at(p.x + x, p.y + y, p.z + z, 'H'), 1]); };
    h(o1, -0.1, 0.14, 0.05); h(o2, -0.17, 0.02, 0.05); h(c7, -0.02, 0.17, 0.12); h(c7, 0.02, 0.12, -0.17);
    h(c8, -0.02, -0.15, 0.14); h(c8, 0.03, -0.17, -0.12); h(n9, 0.13, -0.1, 0.05); h(n9, 0.03, 0.18, 0.02);
  }
  const RX = -0.78;
  g.pose(RX, 0, 0.2);
  const T = { C: [0.08, 1, 0.6], O: [0.108, 1, 0.9], N: [0.104, 1, 0.3], H: [0.05, 0.85, 0.06] };
  const nuvem = (s) => ({ s, l: (D ? [0.72, 1, 1.28] : [1]).map((k) => ({ k, l: g.linha(D ? 48 : 24, k === 1 ? 1.4 : 0.7, k === 1 ? 0.9 : 0.55, { fechada: true, cheia: k === 1 ? 0 : 0.045 }) })) });
  const nuvens = [nuvem(-1)];
  const itens = atomos.map((a) => ({ a, z: g.ver(a.x, a.y, a.z)[2] })).concat(lig.map((b) => ({ b, z: (g.ver(atomos[b[0]].x, atomos[b[0]].y, atomos[b[0]].z)[2] + g.ver(atomos[b[1]].x, atomos[b[1]].y, atomos[b[1]].z)[2]) / 2 }))).sort((p, q) => p.z - q.z);
  for (const { a, b } of itens) {
    if (a) a.b = g.bola(T[a.tipo][0], T[a.tipo][1], { n: D ? (a.tipo === 'H' ? 14 : 24) : 10, arcos: D && a.tipo !== 'H' ? 2 : 0, peso: 1.4, cheia: T[a.tipo][2] });
    else b.t = Array.from({ length: b[2] }, () => g.linha(2, b[2] === 2 ? 1.7 : 2.4, 1));
  }
  nuvens.push(nuvem(1));
  const eletrons = Array.from({ length: 6 }, (_, i) => ({ s: i % 2 ? 1 : -1, f: i / 6, p: g.ponto(D ? 0.02 : 0.028, 1) }));

  return forma(g, (t) => {
    g.pose(RX + 0.16 * sin(t * 0.21), 0.42 * sin(t * 0.17), 0.2 + 0.1 * sin(t * 0.13), 0.95);
    const tor = 0.7 * sin(t * 0.25), c = cos(tor), s = sin(tor), rx = CX + RA;
    for (const a of atomos) {
      const k = suave((a.x - rx) / 0.2); // a cadeia torce em torno da ligação simples
      a.o[0] = a.x; a.o[1] = mix(a.y, a.y * c - a.z * s, k); a.o[2] = mix(a.z, a.y * s + a.z * c, k) + 0.01 * sin(t * 0.9 + a.x * 6);
      g.porBola(a.b, a.o[0], a.o[1], a.o[2]);
    }
    for (const b of lig) {
      const p = atomos[b[0]], q = atomos[b[1]], o = g.ver(p.o[0], p.o[1], p.o[2]), x0 = o[0], y0 = o[1], z0 = o[2], e = g.ver(q.o[0], q.o[1], q.o[2]);
      const dx = e[0] - x0, dy = e[1] - y0, dz = e[2] - z0, m = hypot(dx, dy) || 1, k0 = min(0.5, p.b.r / m), k1 = max(0.5, 1 - q.b.r / m);
      b.t.forEach((l, i) => {
        const u = b[2] === 2 ? (i ? 0.024 : -0.024) : 0, nx = (-dy / m) * u, ny = (dx / m) * u;
        g.crua(l, 0, x0 + dx * k0 + nx, y0 + dy * k0 + ny, z0 + dz * k0); g.crua(l, 1, x0 + dx * k1 + nx, y0 + dy * k1 + ny, z0 + dz * k1);
      });
    }
    // Nuvem pi: um disco anelar acima e outro abaixo do plano do anel
    const alt = 0.23 + 0.012 * sin(t * 0.8);
    for (const { s: d, l: ls } of nuvens) for (const { k, l } of ls) for (let i = 0; i < l.n; i++) {
      const a = (i / l.n) * TAU, r = RA * k;
      g.v(l, i, CX + cos(a) * r, sin(a) * r, d * (alt + 0.014 * sin(3 * a + t * 0.7)));
    }
    for (const { s: d, f, p } of eletrons) { const a = f * TAU + d * t * 0.5; g.pt(p, CX + cos(a) * RA, sin(a) * RA, d * (alt + 0.014 * sin(3 * a + t * 0.7))); }
  });
}

// Chama em patamares: cada anel é um nível de entalpia, com o eixo de energia ao lado.
function termoquimica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const YB = -0.62, HT = 1.6, f = rng() * TAU, X = 0.14;
  const raio = (h) => 0.13 * pow(max(0, 1 - h), 4) + 1.52 * pow(max(0, h), 0.72) * pow(max(0, 1 - h), 1.75);
  // Chama principal e duas línguas laterais: deslocamento, altura, largura, fase
  const chamas = [{ x: -0.2, h: 0.74, k: 0.58, f: 0.9, c: -0.03 }, { x: 0.2, h: 0.6, k: 0.56, f: 5.6, c: 0.05 }, { x: 0, h: 1, k: 1, f: 0, c: 0.08 }];
  const desvio = (c, h, t) => c.x * suave(h * 6) + c.c * h * h + 0.13 * pow(h, 1.4) * sin(t * 0.95 - h * 3.6 + f + c.f);
  const contorno = (c, n, peso, op) => { c.l = g.linha(n, peso, 1, op); };
  chamas.forEach((c, i) => {
    contorno(c, i === 2 ? (D ? 84 : 44) : (D ? 52 : 24), i === 2 ? 2 : 1.4, { fechada: true, opaca: true, cheia: i === 2 ? 0.1 : 0.16 });
    c.veios = Array.from({ length: D ? (i === 2 ? 0 : 2) : 0 }, (_, j) => ({ u: j ? 0.35 : -0.35, l: g.linha(14, 0.6, 0.6) }));
  });
  const P = chamas[2];
  const veios = Array.from({ length: D ? 8 : 3 }, (_, i, a) => ({ a: ((i + 0.5) / (D ? 8 : 3)) * PI, l: g.linha(D ? 26 : 12, 0.65, 0.5) }));
  const aneis = (D ? [0.1, 0.18, 0.27, 0.36, 0.46, 0.56, 0.67, 0.78] : [0.18, 0.42]).map((h, i) => {
    const forte = D ? i === 1 || i === 4 || i === 6 : true;
    return { h, forte, l: g.linha(D ? 34 : 16, forte ? 1.5 : 0.6, forte ? 1 : 0.5, { fechada: true, cheia: forte ? 0.2 : 0 }) };
  });
  const nucleo = g.linha(D ? 44 : 20, 1.4, 1, { fechada: true, cheia: 0.42 });
  // Bico do queimador
  const bico = g.linha(D ? 40 : 18, 1.7, 1, { fechada: true, opaca: true, cheia: 0.24 });
  const labios = (D ? [0, 0.075] : [0]).map((d) => ({ d, l: g.linha(D ? 24 : 12, d ? 0.8 : 1.3, 0.9, d ? {} : { fechada: true, opaca: true, cheia: 0.3 }) }));
  const furos = D ? [-0.5, 0, 0.5].map((a) => ({ a, l: g.linha(10, 0.9, 0.9, { fechada: true, cheia: 0.5 }) })) : [];
  const eixo = g.linha(2, 1.3, 0.9), seta = g.linha(3, 1.3, 0.9);
  const niveis = aneis.filter((a) => a.forte).map((a) => ({ a, l: g.linha(2, 0.8, 0.6), b: g.linha(2, 2, 1), p: g.ponto(0.018, 1) }));
  const fagulhas = Array.from({ length: D ? 22 : 6 }, () => ({ f: rng(), a: rng() * TAU, k: 0.25 + rng() * 0.75, p: g.ponto(0.015, 1) }));

  return forma(g, (t) => {
    g.pose(0.36 + 0.05 * sin(t * 0.19), 0.3 * sin(t * 0.15), 0);
    const borda = (l, c, r0, h1) => {
      const m = l.n / 2;
      for (let i = 0; i < l.n; i++) {
        const lado = i < m ? -1 : 1, u = i < m ? i / (m - 1) : 1 - (i - m) / (m - 1), h = pow(u, 1.9), hh = h * h1;
        const o = g.ver(X + desvio(c, hh, t), YB + HT * c.h * hh, 0);
        g.crua(l, i, o[0] + lado * raio(h) * r0 * (1 + 0.05 * sin(t * 1.1 - h * 8 + lado + c.f)), o[1], o[2]);
      }
    };
    for (const c of chamas) {
      borda(c.l, c, c.k, 1);
      for (const { u, l } of c.veios) for (let i = 0; i < l.n; i++) { const h = mix(0.06, 0.9, i / (l.n - 1)), o = g.ver(X + desvio(c, h, t), YB + HT * c.h * h, 0); g.crua(l, i, o[0] + u * raio(h) * c.k, o[1], o[2]); }
    }
    borda(nucleo, P, 0.4, 0.42);
    for (const { a, l } of veios) for (let i = 0; i < l.n; i++) {
      const h = mix(0.02, 0.97, i / (l.n - 1)), b = a + 0.5 * sin(t * 0.3 + h * 4), r = raio(h) * 0.97, o = g.ver(X + desvio(P, h, t), YB + HT * h, 0);
      g.crua(l, i, o[0] + cos(b) * r, o[1] - sin(b) * r * 0.3, o[2] + sin(b) * r);
    }
    for (const { h, l } of aneis) for (let i = 0; i < l.n; i++) {
      const a = (i / l.n) * TAU, r = raio(h) * (1 + 0.03 * sin(3 * a - t * 0.8 + h * 5));
      g.v(l, i, X + desvio(P, h, t) + cos(a) * r, YB + HT * h, sin(a) * r);
    }
    const RB = 0.15, bx = g.ver(X, YB, 0), x0 = bx[0], y0 = bx[1], z0 = bx[2], ac = g.sr, m = bico.n / 2;
    for (let i = 0; i < bico.n; i++) { const cima = i < m, a = cima ? PI * (i / (m - 1)) : PI + PI * ((i - m) / (m - 1)); g.aba(bico, i, x0, y0 - (cima ? 0 : 0.3), z0, RB, a); }
    for (const { d, l } of labios) for (let i = 0; i < l.n; i++) { const a = d ? PI + PI * (i / (l.n - 1)) : (i / l.n) * TAU; g.aba(l, i, x0, y0 - d, z0, RB, a); }
    for (const { a, l } of furos) for (let i = 0; i < l.n; i++) { const b = (i / l.n) * TAU; g.crua(l, i, x0 + sin(a) * RB + cos(b) * 0.02 * cos(a), y0 - 0.19 - cos(a) * RB * ac + sin(b) * 0.034, z0 + 0.1); }

    // Eixo de entalpia, sempre à esquerda da chama
    const xe = -0.78, pe = y0 - 0.12, topo = 0.86;
    g.crua(eixo, 0, xe, pe, 0); g.crua(eixo, 1, xe, topo, 0);
    g.crua(seta, 0, xe - 0.035, topo - 0.065, 0); g.crua(seta, 1, xe, topo, 0); g.crua(seta, 2, xe + 0.035, topo - 0.065, 0);
    for (const { a, l, b, p } of niveis) {
      const o = g.ver(X + desvio(P, a.h, t), YB + HT * a.h, 0), y = o[1], x = o[0] - raio(a.h);
      g.crua(b, 0, xe - 0.07, y, 0); g.crua(b, 1, xe + 0.07, y, 0);
      g.crua(l, 0, xe + 0.11, y, 0); g.crua(l, 1, x - 0.03, y, 0);
      const s = frac(t * 0.1 + a.h * 2); p.x = mix(x - 0.03, xe + 0.11, s); p.y = y; p.z = 0; p.r = 0.018 * (D ? 1 : 1.4) * lim(min(s, 1 - s) * 10);
    }
    for (const q of fagulhas) {
      const h = frac(q.f + t * 0.06), a = q.a + h * 3 + t * 0.2, r = raio(h) * q.k * 0.9;
      q.p.r = (D ? 0.016 : 0.026) * (1 - 0.65 * h) * min(1, h * 12);
      g.pt(q.p, X + desvio(P, h, t) + cos(a) * r, YB + HT * h, sin(a) * r);
    }
  });
}

// Pilha de Daniell: elétrons pelo fio, íons pela ponte, um polo se gasta e o outro cresce.
function eletroquimica(rng, detalhe) {
  const g = new Placa(), D = detalhe === 'cheio';
  const RB = 0.4, Y0 = -0.88, Y1 = -0.06, YL = -0.24, CX = 0.5, mA = D ? 44 : 18, W = 0.115, E = 0.03, PT = 0.46, PB = -0.7;
  const nW = D ? 22 : 8, nU = D ? 26 : 12;
  const ponte = { e: curva([[-0.24, -0.46, 0], [-0.24, -0.1, 0], [-0.22, 0.13, 0], [0, 0.2, 0], [0.22, 0.13, 0], [0.24, -0.1, 0], [0.24, -0.46, 0]], nU), n: nU };
  const copos = [-1, 1].map((s) => ({
    s, x: s * CX,
    fundo: g.linha(mA, 1.4, 0.9, { fechada: true, cheia: 0.05 }), boca: g.linha(mA, 1.3, 0.9, { fechada: true }),
    corpo: g.linha(D ? 48 : 22, 0, 1, { fechada: true, cheia: s > 0 ? 0.2 : 0.07 }),
    liq: g.linha(D ? 40 : 18, 1, 0.8, { fechada: true, cheia: s > 0 ? 0.2 : 0.08 }),
  }));
  ponte.l = g.linha(nU * 2, 1.3, 0.95, { fechada: true, opaca: true, cheia: 0.12 });
  const meio = Array.from({ length: D ? 20 : 0 }, () => g.linha(2, 0.6, 0.45));
  const nP = D ? 44 : 14;
  for (const c of copos) {
    const cheia = c.s > 0 ? 0.7 : 0.2;
    c.placa = [g.linha(nP, 1.2, 0.9, { fechada: true, cheia, opaca: true }), g.linha(nP, 1.6, 1, { fechada: true, cheia, opaca: true })];
    c.veios = Array.from({ length: D ? 3 : 0 }, () => g.linha(2, 0.6, c.s > 0 ? 1 : 0.6));
    c.frente = g.linha(D ? 24 : 10, 1.3, 1); c.lados = [0, 1].map(() => g.linha(2, 1.6, 1)); c.menisco = g.linha(D ? 24 : 10, 1, 0.9);
    c.faixas = (D ? [0.25, 0.5, 0.75] : []).map((k) => ({ k, l: g.linha(8, 0.7, 0.6) }));
    c.ions = Array.from({ length: D ? 16 : 4 }, () => ({ a: rng() * TAU, f: rng(), p: g.ponto(0.016, 0.9) }));
    const bruto = Array.from({ length: nP }, () => rng());
    c.ruido = bruto.map((v, i) => 0.5 * v + 0.25 * (bruto[(i + 1) % nP] + bruto[(i + nP - 1) % nP]));
  }
  const fio = [0, 1].map(() => ({ e: new Float32Array(nW * 3), l: D ? g.linha(nW * 2, 1.3, 1, { opaca: true, cheia: 0.1 }) : g.linha(nW, 1.6, 1) }));
  const visor = g.bola(0.135, 1, { n: D ? 36 : 18, arcos: 0, peso: 2, cheia: 0.12 });
  const marcas = Array.from({ length: D ? 9 : 0 }, () => g.linha(2, 0.8, 0.9));
  const ponteiro = g.linha(2, 1.7, 1);
  const naPonte = Array.from({ length: D ? 10 : 3 }, (_, i) => ({ f: i / (D ? 10 : 3), s: i % 2 ? 1 : -1, p: g.ponto(0.014, i % 2 ? 1 : 0.5) }));
  const eletrons = Array.from({ length: D ? 16 : 6 }, (_, i) => ({ f: i / (D ? 16 : 6), p: g.ponto(D ? 0.022 : 0.032, 1) }));
  fio.forEach((w, k) => { const s = k ? 1 : -1; curva([[s * CX, PT, 0], [s * CX, 0.66, 0], [s * 0.43, 0.8, 0], [s * 0.28, 0.83, 0], [s * 0.13, 0.83, 0]], nW, w.e); });
  // Contorno da lâmina: poucos pontos no ar, muitos dentro do líquido.
  const mP = nP / 2, yP = (i) => (i === 0 ? PT : mix(YL + 0.04, PB, (i - 1) / (mP - 2)));

  return forma(g, (t) => {
    g.pose(0.27 + 0.04 * sin(t * 0.2), 0.38 * sin(t * 0.17 + 0.5), 0);
    copos.forEach((c, k) => {
      const b = g.ver(c.x, Y0, 0), bx = b[0], by = b[1], bz = b[2], q = g.ver(c.x, YL, 0), lx = q[0], ly = q[1], lz = q[2], r = g.ver(c.x, Y1, 0), tx = r[0], ty = r[1], tz = r[2];
      g.anel(c.fundo, c.x, Y0, 0, RB); g.anel(c.boca, c.x, Y1, 0, RB * 1.03);
      for (let i = 0; i < c.liq.n; i++) { const a = (i / c.liq.n) * TAU; g.v(c.liq, i, c.x + cos(a) * RB, YL + 0.006 * sin(2 * a + t * 1.1 + k), sin(a) * RB); }
      const h = c.corpo.n / 2;
      for (let i = 0; i < c.corpo.n; i++) { const cima = i < h, a = cima ? PI + PI * (i / (h - 1)) : TAU - PI * ((i - h) / (h - 1)); if (cima) g.aba(c.corpo, i, lx, ly, lz, RB, a); else g.aba(c.corpo, i, bx, by, bz, RB, a); }
      for (const { k: e, l } of c.faixas) for (let i = 0; i < l.n; i++) { const a = PI * mix(1.06, 1.3, i / (l.n - 1)); g.aba(l, i, mix(bx, tx, e), mix(by, ty, e), mix(bz, tz, e), RB, a); }
      for (let i = 0; i < c.frente.n; i++) { const a = PI + PI * (i / (c.frente.n - 1)); g.aba(c.frente, i, tx, ty, tz, RB * 1.03, a); g.aba(c.menisco, i, lx, ly, lz, RB, a); }
      c.lados.forEach((l, i) => { const s = i ? 1 : -1; g.crua(l, 0, bx + s * RB, by, bz); g.crua(l, 1, tx + s * RB * 1.03, ty, tz); });
      // Ânodo corroído à esquerda; depósito no cátodo à direita.
      c.placa.forEach((l, fr) => {
        for (let i = 0; i < nP; i++) {
          const lado = i < mP ? 1 : -1, j = i < mP ? i : nP - 1 - i, y = yP(j), im = suave((YL - y) / 0.1), rr = c.ruido[i];
          const e = c.s < 0 ? -im * (0.018 + 0.035 * rr + 0.022 * sin(y * 13 + lado)) : im * (0.012 + 0.028 * rr);
          g.v(l, i, c.x + lado * (W + e * (1 + 0.12 * sin(t * 0.35 + i))), y, fr ? E : -E);
        }
      });
      c.veios.forEach((l, i) => { const x = c.x + (i - 1) * W * 0.5; g.v(l, 0, x, PT - 0.05, E); g.v(l, 1, x, mix(PB, YL, 0.12 + 0.2 * (i % 2)), E); });
      // Zinco sai da lâmina; cobre chega até ela.
      for (const o of c.ions) {
        const s = frac(o.f + t * 0.045), rr = mix(0.13, 0.35, c.s < 0 ? s : 1 - s), a = o.a + 0.3 * sin(t * 0.3 + o.f * 9);
        o.p.r = (D ? 0.017 : 0.028) * lim(6 * min(s, 1 - s));
        g.pt(o.p, c.x + cos(a) * rr, mix(-0.78, -0.32, frac(o.f * 7.3)) + 0.02 * sin(t * 0.6 + o.a), sin(a) * rr * 0.9);
      }
    });
    for (const w of fio) { if (D) g.tuboU(w.l, w.e, nW, 0.013); else for (let i = 0; i < nW; i++) g.v(w.l, i, w.e[i * 3], w.e[i * 3 + 1], w.e[i * 3 + 2]); }
    g.tuboU(ponte.l, ponte.e, nU, 0.055);
    meio.forEach((l, i) => { const j = Math.round(((i + 0.5) / meio.length) * (nU - 1)), P = ponte.l.p, a = j * 3, b = (2 * nU - 1 - j) * 3, k = i % 2 ? 0.12 : 0.55; for (let e = 0; e < 3; e++) { l.p[e] = mix(P[a + e], P[b + e], k); l.p[3 + e] = mix(P[a + e], P[b + e], k + 0.3); } });
    g.porBola(visor, 0, 0.83, 0);
    const o = g.ver(0, 0.83, 0), ox = o[0], oy = o[1], oz = o[2] + 0.1;
    marcas.forEach((l, i) => { const a = mix(2.6, 0.54, i / 8), r0 = i % 4 ? 0.098 : 0.086; g.crua(l, 0, ox + cos(a) * r0, oy - 0.02 + sin(a) * r0, oz); g.crua(l, 1, ox + cos(a) * 0.112, oy - 0.02 + sin(a) * 0.112, oz); });
    const a = 0.95 + 0.07 * sin(t * 1.2); g.crua(ponteiro, 0, ox - cos(a) * 0.02, oy - 0.07, oz); g.crua(ponteiro, 1, ox + cos(a) * 0.1, oy - 0.05 + sin(a) * 0.12, oz);
    const no = (e, n, s, p) => { const u = lim(s) * (n - 1), i = min(n - 2, floor(u)), r = u - i; g.pt(p, mix(e[i * 3], e[i * 3 + 3], r), mix(e[i * 3 + 1], e[i * 3 + 4], r), mix(e[i * 3 + 2], e[i * 3 + 5], r)); };
    for (const { f, p } of eletrons) { const s = frac(f + t * 0.06); if (s < 0.5) no(fio[0].e, nW, s * 2, p); else no(fio[1].e, nW, 2 - s * 2, p); }
    for (const { f, s, p } of naPonte) { const k = frac(f + t * 0.03); p.r = (D ? 0.015 : 0.024) * lim(min(k, 1 - k) * 12); no(ponte.e, nU, s > 0 ? k : 1 - k, p); }
  });
}

export const FORMAS = {
  'bio-citologia': citologia,
  'bio-energia': energia,
  'bio-genetica': genetica,
  'bio-evolucao': evolucao,
  'bio-ecologia': ecologia,
  'bio-fisiologia': fisiologia,
  'bio-botanica': botanica,
  'bio-doencas': doencas,
  'qui-solucoes': solucoes,
  'qui-estequiometria': estequiometria,
  'qui-equilibrio': equilibrio,
  'qui-cinetica': cinetica,
  'qui-ligacoes': ligacoes,
  'qui-organica': organica,
  'qui-termoquimica': termoquimica,
  'qui-eletroquimica': eletroquimica,
};
