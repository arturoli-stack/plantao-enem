// Formas de Física e Matemática. Cada uma nasce do conceito do assunto.
// Eixos: x à direita, y para cima, z para quem olha. Ver motor.js para giro, pose e vaivem.

const TAU = Math.PI * 2;
const { sin, cos, sqrt, exp, abs, PI } = Math;
const limitar = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const frac = (v) => v - Math.floor(v);

/** Linha com espaço para n vértices. */
const linha = (n, peso, tom, extra) => ({
  p: new Float32Array(n * 3), fechada: false, peso, tom, ...extra,
});
const anel = (n, peso, tom, extra) => linha(n, peso, tom, { fechada: true, ...extra });
const comTons = (l) => { l.tons = new Float32Array(l.p.length / 3); return l; };
const por = (l, j, x, y, z) => { const p = l.p; j *= 3; p[j] = x; p[j + 1] = y; p[j + 2] = z; };
const reta = (peso, tom, a, b) => {
  const l = linha(2, peso, tom);
  por(l, 0, ...a); por(l, 1, ...b);
  return l;
};
/** Circunferência horizontal. */
const horizontal = (l, r, y) => {
  const n = l.p.length / 3;
  for (let j = 0; j < n; j++) por(l, j, r * cos((j / n) * TAU), y, r * sin((j / n) * TAU));
  return l;
};
const ponto = (r, tom, x = 0, y = 0, z = 0) => ({ x, y, z, r, tom });
const lista = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/* ================= FÍSICA ================= */

// Leque de lançamentos com a mesma velocidade. Num mesmo instante, todos os
// projéteis estão sobre uma circunferência que cresce e cai.
function cinematica(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const h = 0.35, topo = 0.38, chao = -0.32;       // h = v²/2g
  const g = 1, v = sqrt(2 * g * h);
  const planos = cheio ? 6 : 1;
  const tiros = cheio ? 15 : 11, n = cheio ? 26 : 17;
  const frentes = cheio ? 4 : 3, nf = cheio ? 40 : 17;
  const linhas = [], pontos = [];
  const base = topo - 0.3;
  const queda = (a) => (v * sin(a) + sqrt(v * v * sin(a) ** 2 + 2 * g * (base - chao))) / g;
  const angulo = (i, q) => (0.06 + 0.88 * (i / (q - 1))) * PI;
  for (let k = 0; k < planos; k++) {
    const az = (k / planos) * PI, ca = cos(az), sa = sin(az);
    const q = k ? 7 : tiros, nn = k ? 14 : n;
    for (let i = 0; i < q; i++) {
      const a = angulo(i, q), T = queda(a);
      const l = linha(nn, k ? 0.65 : i % 2 ? 0.9 : 1.6, k ? 0.3 : i % 2 ? 0.6 : 1);
      for (let j = 0; j < nn; j++) {
        const t = (j / (nn - 1)) * T;
        const x = v * cos(a) * t;
        por(l, j, x * ca, base + v * sin(a) * t - g * t * t / 2, x * sa);
      }
      linhas.push(l);
    }
  }
  // parábola de segurança: a fronteira que nenhum lançamento ultrapassa
  const seg = linha(cheio ? 48 : 21, 0.6, 0.15);
  const larg = sqrt(4 * h * (base + h - chao));
  const ns = seg.p.length / 3;
  for (let j = 0; j < ns; j++) {
    const x = larg * (2 * j / (ns - 1) - 1);
    por(seg, j, x, base + h - x * x / (4 * h), 0);
  }
  linhas.push(seg);
  linhas.push(horizontal(anel(cheio ? 72 : 30, 0.7, 0.2, { cheia: 0.05 }), larg, chao));
  if (cheio) for (const r of [0.33, 0.66]) linhas.push(horizontal(anel(48, 0.5, 0.05), larg * r, chao));
  const arcos = lista(frentes, () => linha(nf, 0.7, 0.5));
  linhas.push(...arcos);
  for (let i = 0; i < tiros * frentes; i++) pontos.push(ponto(0.02, 1));
  pontos.push(ponto(0.036, 1, 0, base, 0));
  const Tmax = queda(PI / 2);
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.36, y: 0.1, z: 0 }, vaivem: { y: 0.55, x: 0.07 },
    quadro(t) {
      for (let k = 0; k < frentes; k++) {
        const u = frac(t * 0.075 + k / frentes);
        const tt = u * Tmax;
        const pos = (a) => {
          const s = Math.min(tt, queda(a));
          return [v * cos(a) * s, base + v * sin(a) * s - g * s * s / 2];
        };
        const brilho = limitar(u * 6) * limitar((1 - u) * 5);
        arcos[k].tom = 0.55 * brilho;
        for (let j = 0; j < nf; j++) {
          const [x, y] = pos(angulo(j, nf));
          por(arcos[k], j, x, y, 0);
        }
        for (let i = 0; i < tiros; i++) {
          const p = pontos[k * tiros + i];
          [p.x, p.y] = pos(angulo(i, tiros));
          p.r = (cheio ? 0.017 : 0.026) * brilho;
        }
      }
      return { linhas, pontos };
    },
  };
}

// Pêndulo de Foucault: peso e tração, e a roseta que o plano de oscilação desenha.
function dinamica(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const pernas = cheio ? 13 : 7, n = cheio ? 620 : 182, fios = cheio ? 46 : 16;
  const alto = 0.92, C = 1.68, R = 0.8, abre = 0.14;
  const onde = (tau, s) => {
    const f = tau / pernas;
    const a = R * cos(tau), b = R * abre * sin(tau);
    s.x = a * cos(f) - b * sin(f);
    s.z = a * sin(f) + b * cos(f);
    s.y = alto - sqrt(C * C - s.x * s.x - s.z * s.z);
    return s;
  };
  const s = {};
  const linhas = [];
  const roseta = comTons(anel(n, cheio ? 0.8 : 0.9, 0.5));
  for (let j = 0; j < n; j++) { onde((j / n) * pernas * TAU, s); por(roseta, j, s.x, s.y, s.z); }
  linhas.push(horizontal(anel(cheio ? 90 : 34, 0.8, 0.25, { cheia: 0.06 }), 0.97, -0.62));
  linhas.push(roseta);
  if (cheio) {
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, r = i % 6 ? 0.93 : 0.88;
      linhas.push(reta(i % 6 ? 0.5 : 0.9, i % 6 ? 0.1 : 0.5,
        [r * cos(a), -0.62, r * sin(a)], [0.97 * cos(a), -0.62, 0.97 * sin(a)]));
    }
  }
  const cordas = lista(fios, (i) => reta(0.5, 0, [0, alto, 0], [0, 0, 0]));
  linhas.push(...cordas);
  const fio = reta(1.7, 1, [0, alto, 0], [0, 0, 0]);
  linhas.push(fio);
  const peso = linha(5, 1.2, 0.8);
  linhas.push(peso);
  const massa = ponto(0.085, 1), pivo = ponto(0.028, 0.6, 0, alto, 0);
  const pontos = [pivo, massa];
  return {
    giro: { x: 0, y: 0.03, z: 0 }, pose: { x: 0.42, y: rng() * 6, z: 0 },
    quadro(t) {
      const tau = t * 0.95;
      onde(tau, s);
      massa.x = s.x; massa.y = s.y; massa.z = s.z;
      por(fio, 1, s.x, s.y, s.z);
      const b = s.y - 0.34;
      por(peso, 0, s.x, s.y, s.z);
      por(peso, 1, s.x, b, s.z); por(peso, 2, s.x - 0.035, b + 0.06, s.z);
      por(peso, 3, s.x, b, s.z); por(peso, 4, s.x + 0.035, b + 0.06, s.z);
      for (let i = 0; i < fios; i++) {
        onde(tau - (i + 1) * (cheio ? 0.085 : 0.2), s);
        por(cordas[i], 1, s.x, s.y, s.z);
        cordas[i].tom = 0.75 * (1 - i / fios) ** 1.4;
      }
      const volta = pernas * TAU;
      const aqui = frac(tau / volta);
      for (let j = 0; j < n; j++) {
        const atras = frac(aqui - j / n);
        roseta.tons[j] = 0.12 + 0.88 * exp(-atras * 5);
      }
      return { linhas, pontos };
    },
  };
}

// Poço de potencial: o corpo troca altura por velocidade e a órbita gira aos poucos.
function energia(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const aneis = cheio ? 15 : 8, na = cheio ? 52 : 24;
  const raios = cheio ? 24 : 10, nr = cheio ? 13 : 8;
  const altura = (r) => 0.52 - 1.45 / (1 + (r / 0.3) ** 2);
  const linhas = [];
  for (let i = 0; i < aneis; i++) {
    const u = i / (aneis - 1);
    const r = 0.055 + 0.94 * u ** 1.35;
    linhas.push(horizontal(
      anel(i ? na : Math.min(na, 16), i === aneis - 1 ? 1.5 : 0.75, i === aneis - 1 ? 0.75 : 0.5 - 0.35 * u),
      r, altura(r)));
  }
  for (let i = 0; i < raios; i++) {
    const a = (i / raios) * TAU, l = linha(nr, 0.55, 0.12);
    for (let j = 0; j < nr; j++) {
      const r = 0.055 + 0.94 * (j / (nr - 1)) ** 1.35;
      por(l, j, r * cos(a), altura(r), r * sin(a));
    }
    linhas.push(l);
  }
  // órbita com momento angular constante: mais rápida no fundo
  const N = 480, ciclos = 7, voltas = 5;
  const raio = (k) => 0.47 + 0.31 * cos((k / N) * ciclos * TAU);
  const fi = new Float32Array(N + 1);
  for (let k = 0; k < N; k++) fi[k + 1] = fi[k] + 1 / (raio(k + 0.5) ** 2 + 0.05);
  const ajuste = (voltas * TAU) / fi[N];
  const s = {};
  const onde = (u) => {
    const x = frac(u) * N, k = x | 0;
    const f = (fi[k] + (fi[k + 1] - fi[k]) * (x - k)) * ajuste, r = raio(x);
    s.x = r * cos(f); s.y = altura(r) + 0.025; s.z = r * sin(f);
    return s;
  };
  if (cheio) {
    const orbita = anel(280, 0.6, 0.35);
    for (let j = 0; j < 280; j++) { onde(j / 280); por(orbita, j, s.x, s.y, s.z); }
    linhas.push(orbita);
  }
  const nt = cheio ? 130 : 56;
  const rastro = comTons(linha(nt, 2.1, 1));
  linhas.push(rastro);
  const bola = ponto(0.062, 1);
  return {
    giro: { x: 0, y: 0.05, z: 0 }, pose: { x: 0.62, y: rng() * 6, z: 0 },
    quadro(t) {
      const u = t * 0.019;
      for (let j = 0; j < nt; j++) {
        const k = j / (nt - 1);
        onde(u - (1 - k) * 0.24);
        por(rastro, j, s.x, s.y, s.z);
        rastro.tons[j] = k * k;
      }
      bola.x = s.x; bola.y = s.y + 0.02; bola.z = s.z;
      return { linhas, pontos: [bola] };
    },
  };
}

// Corpo que boia: camadas mais juntas no fundo e setas de pressão que crescem com a profundidade.
function hidrostatica(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const nivel = 0.26, R = 0.86, Re = 0.34;
  const camadas = cheio ? 9 : 5, nc = cheio ? 56 : 26;
  const ondas = cheio ? 5 : 2;
  const linhas = [];
  for (let i = camadas; i >= 1; i--) {
    const u = i / camadas;
    linhas.push(horizontal(anel(nc, 0.6 + 1 * u, 0.15 + 0.7 * u, { cheia: 0.035 + 0.03 * u }),
      R, nivel - 0.88 * u ** 0.72));
  }
  const paredes = cheio ? 12 : 4;
  for (let i = 0; i < paredes; i++) {
    const a = ((i + 0.5) / paredes) * TAU;
    linhas.push(reta(0.5, 0.1, [R * cos(a), nivel, R * sin(a)], [R * cos(a), nivel - 0.88, R * sin(a)]));
  }
  const superficie = lista(ondas + 1, (i) => anel(nc, i === ondas ? 1.5 : 0.8, i === ondas ? 0.9 : 0.55,
    i === ondas ? { cheia: 0.05 } : {}));
  linhas.push(...superficie);
  // esfera: paralelos e meridianos
  const par = cheio ? 7 : 3, mer = cheio ? 8 : 3, ne = cheio ? 28 : 18;
  const esfera = [];
  for (let i = 1; i <= par; i++) {
    const a = (i / (par + 1)) * PI, l = anel(ne, i === (par + 1) / 2 ? 1.4 : 0.7, 1);
    esfera.push([l, (j) => [sin(a) * cos((j / ne) * TAU), cos(a), sin(a) * sin((j / ne) * TAU)]]);
  }
  for (let i = 0; i < mer; i++) {
    const b = (i / mer) * PI, l = anel(ne, 0.8, 0.85);
    esfera.push([l, (j) => [sin((j / ne) * TAU) * cos(b), cos((j / ne) * TAU), sin((j / ne) * TAU) * sin(b)]]);
  }
  linhas.push(...esfera.map((e) => e[0]));
  const seta = [];
  const andares = cheio ? 3 : 2, volta = cheio ? 14 : 7;
  for (let i = 0; i < andares; i++) for (let j = 0; j < volta; j++) {
    const a = PI * (0.6 + 0.27 * (i / Math.max(1, andares - 1)));
    const b = ((j + (i % 2) * 0.5) / volta) * TAU;
    const l = linha(2, 1, 0.9);
    seta.push([l, sin(a) * cos(b), cos(a), sin(a) * sin(b)]);
    linhas.push(l);
  }
  const fundo = linha(2, 1.6, 1);
  seta.push([fundo, 0, -1, 0]);
  linhas.push(fundo);
  return {
    giro: { x: 0, y: 0.07, z: 0 }, pose: { x: 0.36, y: rng() * 6, z: 0 },
    quadro(t) {
      const cy = nivel + 0.04 + 0.05 * sin(t * 0.8);
      const ix = 0.16 * sin(t * 0.53), iz = 0.13 * cos(t * 0.47);
      const co = cos(ix), si = sin(ix), c2 = cos(iz), s2 = sin(iz);
      for (const [l, f] of esfera) {
        for (let j = 0; j < ne; j++) {
          const [x, y, z] = f(j);
          const y1 = y * co - z * si, z1 = y * si + z * co;
          por(l, j, Re * (x * c2 - y1 * s2), cy + Re * (x * s2 + y1 * c2), Re * z1);
        }
      }
      for (const [l, x, y, z] of seta) {
        const prof = limitar(nivel - (cy + Re * y), 0, 1);
        const a = Re + 0.045, b = a + 0.62 * prof;
        por(l, 0, x * a, cy + y * a, z * a);
        por(l, 1, x * b, cy + y * b, z * b);
      }
      for (let i = 0; i <= ondas; i++) {
        const u = i / ondas;
        const r = i === ondas ? R : Re + 0.05 + (R - Re - 0.08) * frac(u + t * 0.05);
        const amp = 0.03 * (1 - (r - Re) / (R - Re)) + 0.006;
        const l = superficie[i];
        if (i < ondas) l.tom = 0.6 * limitar((R - r) * 6) * limitar((r - Re) * 9);
        for (let j = 0; j < nc; j++) {
          const a = (j / nc) * TAU;
          por(l, j, r * cos(a), nivel + amp * sin(a * 3 + t * 0.9 + i), r * sin(a));
        }
      }
      return { linhas, pontos: [] };
    },
  };
}

// Rede cristalina: o calor atravessa o sólido e os átomos vibram mais por onde ele passa.
function termologia(rng, detalhe) {
  const n = detalhe === 'cheio' ? 5 : 3;
  const lado = 1.22, passo = lado / (n - 1);
  const N = n * n * n;
  const base = new Float32Array(N * 3), atual = new Float32Array(N * 3), calor = new Float32Array(N);
  const fase = lista(N * 3, () => rng() * TAU), ritmo = lista(N * 3, () => 2 + rng() * 1.8);
  const id = (i, j, k) => (i * n + j) * n + k;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const q = id(i, j, k) * 3;
    base[q] = i * passo - lado / 2; base[q + 1] = j * passo - lado / 2; base[q + 2] = k * passo - lado / 2;
  }
  const filas = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const borda = (a === 0 || a === n - 1) && (b === 0 || b === n - 1);
    for (let eixo = 0; eixo < 3; eixo++) {
      const l = comTons(linha(n, borda ? 1.3 : 0.7, 0.5));
      l.ids = lista(n, (c) => (eixo === 0 ? id(c, a, b) : eixo === 1 ? id(a, c, b) : id(a, b, c)));
      filas.push(l);
    }
  }
  const pontos = lista(N, () => ponto(0.05, 1));
  return {
    giro: { x: 0, y: 0.11, z: 0 }, pose: { x: 0.5, y: rng() * 6, z: 0 },
    quadro(t) {
      for (let q = 0; q < N; q++) {
        const x = base[q * 3], y = base[q * 3 + 1], z = base[q * 3 + 2];
        const c = 0.5 + 0.5 * sin(1.9 * x + 1.3 * y + 0.7 * z - t * 0.55);
        const quente = c * c * (3 - 2 * c);
        calor[q] = quente;
        const amp = 0.008 + 0.06 * quente;
        for (let e = 0; e < 3; e++) {
          atual[q * 3 + e] = base[q * 3 + e] + amp * sin(t * ritmo[q * 3 + e] + fase[q * 3 + e]);
        }
        const p = pontos[q];
        p.x = atual[q * 3]; p.y = atual[q * 3 + 1]; p.z = atual[q * 3 + 2];
        p.r = (n === 5 ? 0.02 : 0.04) + (n === 5 ? 0.03 : 0.04) * quente;
        p.tom = 0.15 + 0.85 * quente;
      }
      for (const l of filas) for (let c = 0; c < n; c++) {
        const q = l.ids[c];
        por(l, c, atual[q * 3], atual[q * 3 + 1], atual[q * 3 + 2]);
        l.tons[c] = 0.05 + 0.85 * calor[q];
      }
      return { linhas: filas, pontos };
    },
  };
}

// Lente convergente: feixe paralelo, frentes de onda que se fecham no foco e a imagem invertida além dele.
function optica(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const xl = -0.2, foco = 0.42, a = 0.66, grossura = 0.17;
  const linhas = [], pontos = [];
  const coroas = cheio ? [[0.2, 6], [0.4, 12], [0.58, 18]] : [[0.27, 5], [0.56, 9]];
  const xs = [-0.95, -0.7, -0.45, xl, xl + 0.31, foco, 0.67, 0.92];
  const raioEm = (x, r) => (x <= xl ? r : r * (foco - x) / (foco - xl));
  const raioDeLuz = (r, b, peso, tom) => {
    const l = linha(xs.length, peso, tom);
    xs.forEach((x, j) => { const y = raioEm(x, r); por(l, j, x, y * cos(b), y * sin(b)); });
    return l;
  };
  coroas.forEach(([r, q], c) => {
    const fora = c === coroas.length - 1;
    for (let i = 0; i < q; i++) {
      linhas.push(raioDeLuz(r, ((i + c * 0.5) / q) * TAU, fora ? 0.9 : 0.6, fora ? 0.8 : 0.35));
    }
  });
  linhas.push(reta(0.5, 0.1, [-1, 0, 0], [1, 0, 0]));
  // corpo da lente
  const nm = cheio ? 40 : 18, mer = cheio ? 6 : 3;
  for (let i = 0; i < mer; i++) {
    const b = (i / mer) * PI, l = anel(nm, 1, 0.8, { cheia: 0.035 });
    for (let j = 0; j < nm; j++) {
      const s = (j / nm) * 4;                      // sobe por uma face e desce pela outra
      const r = s < 2 ? s - 1 : 3 - s;
      const x = grossura * (1 - r * r) * (s < 2 ? 1 : -1);
      por(l, j, xl + x, a * r * cos(b), a * r * sin(b));
    }
    linhas.push(l);
  }
  const roda = (n, r, x, peso, tom, extra) => {
    const l = anel(n, peso, tom, extra);
    for (let j = 0; j < n; j++) por(l, j, x, r * cos((j / n) * TAU), r * sin((j / n) * TAU));
    return l;
  };
  linhas.push(roda(cheio ? 72 : 30, a, xl, 2, 1, { cheia: 0.08 }));
  if (cheio) for (const k of [0.36, 0.7]) for (const s of [1, -1]) {
    linhas.push(roda(48, a * k, xl + s * grossura * (1 - k * k), 0.6, 0.5));
  }
  // frentes de onda: mesma distância até o foco em todos os raios
  const frentes = cheio ? 6 : 4, nf = cheio ? 44 : 18;
  const raios = cheio ? [0.58, 0.3] : [0.56];
  const ondas = [];
  for (let k = 0; k < frentes; k++) for (const r of raios) {
    const l = anel(nf, 1.2, 1);
    ondas.push([l, k, r]);
    linhas.push(l);
  }
  const L = (r) => sqrt(r * r + (foco - xl) ** 2);
  const Lmax = L(0.58), curso = Lmax + 0.8 + 0.62;
  pontos.push(ponto(0.034, 1, foco, 0, 0));
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.2, y: -0.5, z: 0.06 }, vaivem: { y: 0.3, x: 0.1 },
    quadro(t) {
      for (const [l, k, r] of ondas) {
        const u = frac(t * 0.055 + k / frentes);
        const d = Lmax + 0.8 - u * curso;          // caminho que falta até o foco
        const Lr = L(r);
        const x = d > Lr ? xl - Math.max(0, d - Lmax) : foco - (d / Lr) * (foco - xl);
        const y = raioEm(x, r);
        l.tom = limitar(u * 7) * limitar((1 - u) * 7) * (r > 0.5 ? 1 : 0.6);
        for (let j = 0; j < nf; j++) por(l, j, x, y * cos((j / nf) * TAU), y * sin((j / nf) * TAU));
      }
      return { linhas, pontos };
    },
  };
}

// Interferência de duas fontes, em relevo.
function ondas(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const filas = cheio ? 25 : 12, n = cheio ? 62 : 25;
  const k = cheio ? 14 : 11, sep = 0.4;
  const linhas = lista(filas, () => comTons(linha(n, cheio ? 1 : 1.2, 0.5, { oculta: 0.3 })));
  const hastes = [-1, 1].map((s) => reta(0.8, 0.7, [s * sep, 0, 0], [s * sep, 0.5, 0]));
  const pontos = [ponto(0.04, 1), ponto(0.04, 1)];
  // a beira do disco: metade de trás antes das ondas, metade da frente por cima
  const nb = cheio ? 40 : 14;
  const beira = [PI, 0].map((a) => {
    const l = linha(nb, 1.3, 0.55);
    for (let j = 0; j < nb; j++) {
      const b = a + (j / (nb - 1)) * PI;
      por(l, j, 1.02 * cos(b), -0.05, 1.02 * sin(b));
    }
    return l;
  });
  const tudo = [beira[0], ...linhas, beira[1], ...hastes];
  const altura = (x, z, t) => {
    const r2 = x * x + z * z;
    const d1 = sqrt((x + sep) ** 2 + z * z + 0.004), d2 = sqrt((x - sep) ** 2 + z * z + 0.004);
    const borda = limitar((1 - r2) * 1.7);
    return 0.19 * borda * (cos(k * d1 - t) / (1 + 0.9 * d1) + cos(k * d2 - t) / (1 + 0.9 * d2));
  };
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.72, y: 0.12, z: 0 }, vaivem: { y: 0.24, x: 0.05 },
    quadro(t) {
      const w = t * 1.25;
      for (let i = 0; i < filas; i++) {
        const z = -0.94 + (1.88 * i) / (filas - 1);
        const meia = sqrt(1 - z * z);
        const l = linhas[i];
        for (let j = 0; j < n; j++) {
          const x = meia * ((2 * j) / (n - 1) - 1);
          const y = altura(x, z, w);
          por(l, j, x, y - 0.05, z);
          l.tons[j] = limitar(0.45 + y * 4.2, 0.2, 1);
        }
      }
      for (let i = 0; i < 2; i++) {
        const x = i ? sep : -sep, y = altura(x, 0, w) - 0.05;
        por(hastes[i], 0, x, y, 0); por(hastes[i], 1, x, 0.46 + y * 0.35, 0);
        pontos[i].x = x; pontos[i].y = 0.46 + y * 0.35;
      }
      return { linhas: tudo, pontos };
    },
  };
}

// Dipolo: linhas de campo traçadas de verdade, da carga positiva à negativa.
function eletricidade(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const c = 0.44, rc = 0.1;
  const planos = cheio ? 8 : 6, n = cheio ? 30 : 15;
  const tracar = (graus, limite) => {
    const a = (graus * PI) / 180;
    let x = -c + rc * cos(a), y = rc * sin(a);
    const pts = [[x, y]];
    for (let i = 0; i < 900; i++) {
      const campo = (X, Y) => {
        const a1 = ((X + c) ** 2 + Y * Y) ** -1.5, a2 = ((X - c) ** 2 + Y * Y) ** -1.5;
        const ex = (X + c) * a1 - (X - c) * a2, ey = Y * (a1 - a2);
        const m = Math.hypot(ex, ey);
        return [ex / m, ey / m];
      };
      const h = 0.012;
      const [ux, uy] = campo(x, y);
      const [vx, vy] = campo(x + ux * h / 2, y + uy * h / 2);
      x += vx * h; y += vy * h;
      pts.push([x, y]);
      if (Math.hypot(x - c, y) < rc || Math.hypot(x, y) > limite) break;
    }
    return lista(n, (j) => pts[Math.round((j / (n - 1)) * (pts.length - 1))]);
  };
  const angulos = cheio ? [16, 38, 60, 80, 99] : [28, 64, 97];
  const linhas = [], campo = [];
  const perfis = angulos.map((g) => [tracar(g, 2), 1]);
  if (cheio) perfis.push([tracar(142, 1.02), 0]);
  for (let i = 0; i < planos; i++) {
    const b = (i / planos) * TAU, cb = cos(b), sb = sin(b);
    perfis.forEach(([pf, fecha], q) => {
      if (!fecha && i % 2) return;
      for (const lado of fecha ? [1] : [1, -1]) {
        const l = comTons(linha(n, q === 0 ? 1.5 : 1 - 0.07 * q, 1));
        pf.forEach(([x, y], j) => por(l, j, x * lado, y * cb, y * sb));
        l.fase = q * 0.37; l.lado = lado; l.fecha = fecha;
        campo.push(l); linhas.push(l);
      }
    });
  }
  // as cargas, como pequenas gaiolas
  const nr = cheio ? 28 : 14;
  for (const s of [-1, 1]) for (let e = 0; e < (cheio ? 3 : 2); e++) {
    const l = anel(nr, 1.4, 1, { cheia: 0.1 });
    for (let j = 0; j < nr; j++) {
      const u = rc * cos((j / nr) * TAU), v = rc * sin((j / nr) * TAU);
      if (e === 0) por(l, j, s * c + u, v, 0);
      else if (e === 1) por(l, j, s * c, u, v);
      else por(l, j, s * c + u, 0, v);
    }
    linhas.push(l);
  }
  const pontos = [ponto(0.055, 1, -c, 0, 0), ponto(0.028, 0.35, c, 0, 0)];
  return {
    giro: { x: 0.13, y: 0, z: 0 }, pose: { x: rng() * 6, y: 0, z: 0.42 }, vaivem: { z: 0.12 },
    quadro(t) {
      for (const l of campo) for (let j = 0; j < n; j++) {
        const s = j / (n - 1);
        const w = 0.5 + 0.5 * cos((s * l.lado * 1.6 - t * 0.16 + l.fase) * TAU);
        l.tons[j] = l.fecha ? 0.22 + 0.78 * w * w : (0.1 + 0.6 * w * w) * (1 - s);
      }
      return { linhas, pontos };
    },
  };
}

/* ================= MATEMÁTICA ================= */

// Cadeia de Steiner: círculos tangentes entre dois círculos, dentro de outra cadeia.
function plana(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const niveis = cheio
    ? [{ n: 7, v: 60 }, { n: 6, v: 40 }, { n: 5, v: 26 }]
    : [{ n: 6, v: 24 }, { n: 5, v: 14 }];
  const linhas = [], pontos = [];
  niveis.forEach((g, k) => {
    const s = sin(PI / g.n);
    g.dentro = (1 - s) / (1 + s);
    g.fora = anel(k ? g.v : Math.max(g.v, 42), k ? 1.2 : 2, 1, { cheia: 0.05 });
    linhas.push(g.fora);
    g.roda = lista(g.n, (i) => anel(g.v, 1.1 - 0.15 * k, 0.75, { cheia: 0.1 + 0.05 * (i % 2) }));
    linhas.push(...g.roda);
    g.poli = anel(g.n, 0.7, 0.2);
    linhas.push(g.poli);
    g.estrela = cheio || !k ? lista(g.n, () => linha(2, 0.5, 0.1)) : [];
    linhas.push(...g.estrela);
    g.toque = lista(g.n, () => ponto(cheio ? 0.012 : 0.02, 1));
    pontos.push(...g.toque);
    g.centros = lista(g.n, () => [0, 0]);
  });
  const ultimo = anel(niveis.at(-1).v, 1.4, 1, { cheia: 0.22 });
  linhas.push(ultimo);
  // transformação de Möbius que leva o disco nele mesmo
  let ax = 0, ay = 0;
  const w = [0, 0];
  const mobius = (x, y) => {
    const nx = x + ax, ny = y + ay;
    const dx = 1 + ax * x + ay * y, dy = ax * y - ay * x;
    const m = dx * dx + dy * dy;
    w[0] = (nx * dx + ny * dy) / m; w[1] = (ny * dx - nx * dy) / m;
    return w;
  };
  const circulo = (cx, cy, r) => {
    const p = [];
    for (let i = 0; i < 3; i++) p.push(...mobius(cx + r * cos(i * 2.1), cy + r * sin(i * 2.1)));
    const [x1, y1, x2, y2, x3, y3] = p;
    const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    const a = x1 * x1 + y1 * y1, b = x2 * x2 + y2 * y2, c = x3 * x3 + y3 * y3;
    const ux = (a * (y2 - y3) + b * (y3 - y1) + c * (y1 - y2)) / d;
    const uy = (a * (x3 - x2) + b * (x1 - x3) + c * (x2 - x1)) / d;
    return [ux, uy, Math.hypot(x1 - ux, y1 - uy)];
  };
  const riscar = (l, X, Y, R, z) => {
    const n = l.p.length / 3;
    for (let j = 0; j < n; j++) por(l, j, X + R * cos((j / n) * TAU), Y + R * sin((j / n) * TAU), z);
  };
  const semente = rng() * TAU;
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.12, y: 0, z: 0 }, vaivem: { x: 0.3, y: 0.42 },
    quadro(t) {
      let X = 0, Y = 0, E = 0.98;
      niveis.forEach((g, k) => {
        const lado = k % 2 ? -1 : 1, z = 0.1 - 0.13 * k;
        const dir = semente + lado * t * 0.11 + k * 2, forca = 0.36 + 0.06 * sin(t * 0.2 + k);
        ax = forca * cos(dir); ay = forca * sin(dir);
        riscar(g.fora, X, Y, E, z);
        const meio = (1 + g.dentro) / 2, rr = (1 - g.dentro) / 2;
        const gira = lado * t * 0.17;
        for (let i = 0; i < g.n; i++) {
          const a = gira + (i / g.n) * TAU;
          const [ux, uy, r] = circulo(meio * cos(a), meio * sin(a), rr);
          const c = g.centros[i];
          c[0] = X + ux * E; c[1] = Y + uy * E;
          riscar(g.roda[i], c[0], c[1], r * E, z);
          por(g.poli, i, c[0], c[1], z);
          const b = a + PI / g.n;
          const toque = mobius(meio * cos(PI / g.n) * cos(b), meio * cos(PI / g.n) * sin(b));
          g.toque[i].x = X + toque[0] * E; g.toque[i].y = Y + toque[1] * E; g.toque[i].z = z;
        }
        g.estrela.forEach((l, i) => {
          const a = g.centros[i], b = g.centros[(i + 2) % g.n];
          por(l, 0, a[0], a[1], z); por(l, 1, b[0], b[1], z);
        });
        const [ux, uy, r] = circulo(0, 0, g.dentro);
        X += ux * E; Y += uy * E; E *= r;
      });
      riscar(ultimo, X, Y, E, 0.1 - 0.13 * niveis.length);
      return { linhas, pontos };
    },
  };
}

// Icosaedro, com o dual (dodecaedro) e um octaedro girando por dentro.
function espacial(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const F = (1 + sqrt(5)) / 2;
  const ciclico = (a, b, c) => [[a, b, c], [b, c, a], [c, a, b]];
  const sinais = (v) => {
    let r = [[]];
    for (const x of v) r = r.flatMap((s) => (x ? [[...s, x], [...s, -x]] : [[...s, 0]]));
    return r;
  };
  const ico = ciclico(0, 1, F).flatMap(sinais);
  const dode = [...sinais([1, 1, 1]), ...ciclico(0, 1 / F, F).flatMap(sinais)];
  const octa = ciclico(1, 0, 0).flatMap(sinais);
  const corpo = (vs, raio, peso, tom, bolinha) => {
    const m = Math.hypot(...vs[0]);
    const v = vs.map((p) => p.map((x) => (x / m) * raio));
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let menor = 9;
    for (const a of v) for (const b of v) if (a !== b) menor = Math.min(menor, dist(a, b));
    const arestas = [];
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
      if (dist(v[i], v[j]) < menor * 1.01) arestas.push([i, j]);
    }
    return {
      v, arestas, atual: v.map(() => [0, 0, 0]),
      linhas: arestas.map(() => linha(2, peso, tom)),
      pontos: v.map(() => ponto(bolinha, tom)),
      faces: [],
    };
  };
  const fora = corpo(ico, 0.99, 1.5, 0.85, cheio ? 0.024 : 0.032);
  const meio = corpo(dode, 0.62, 1, 0.55, cheio ? 0.014 : 0);
  const nucleo = corpo(octa, 0.3, 1.4, 1, 0.02);
  // faces do icosaedro, só preenchimento, para dar corpo
  const n = fora.v.length, viz = (a, b) => fora.arestas.some(([i, j]) => i === a && j === b);
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    if (viz(a, b) && viz(b, c) && viz(a, c)) {
      fora.faces.push({ ids: [a, b, c], l: anel(3, 0, 1, { cheia: 0.028 }) });
    }
  }
  const oc = [];
  for (const a of [0, 1]) for (const b of [2, 3]) for (const c of [4, 5]) oc.push([a, b, c]);
  nucleo.faces = oc.map((ids) => ({ ids, l: anel(3, 0, 1, { cheia: 0.1 }) }));
  const corpos = [fora, meio, nucleo];
  const linhas = corpos.flatMap((c) => [...c.faces.map((f) => f.l), ...c.linhas]);
  const pontos = corpos.flatMap((c) => c.pontos);
  if (cheio) {
    for (let i = 0; i < 3; i++) {
      const l = anel(72, 0.5, 0.08);
      for (let j = 0; j < 72; j++) {
        const a = (j / 72) * TAU, u = 0.99 * cos(a), v = 0.99 * sin(a);
        por(l, j, ...(i === 0 ? [u, v, 0] : i === 1 ? [0, u, v] : [v, 0, u]));
      }
      linhas.push(l);
    }
  }
  const girar = (c, ax, ay) => {
    const cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay);
    c.v.forEach(([x, y, z], i) => {
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      const p = c.atual[i];
      p[0] = x * cy + z1 * sy; p[1] = y1; p[2] = -x * sy + z1 * cy;
      const b = c.pontos[i];
      b.x = p[0]; b.y = p[1]; b.z = p[2];
    });
    c.arestas.forEach(([a, b], i) => { por(c.linhas[i], 0, ...c.atual[a]); por(c.linhas[i], 1, ...c.atual[b]); });
    c.faces.forEach((f) => f.ids.forEach((q, j) => por(f.l, j, ...c.atual[q])));
  };
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.35, y: rng() * 6, z: 0.15 },
    quadro(t) {
      girar(fora, t * 0.05, t * 0.13);
      girar(meio, -t * 0.09, -t * 0.17);
      girar(nucleo, t * 0.21, t * 0.26);
      return { linhas, pontos };
    },
  };
}

// Elipses e hipérboles de mesmos focos, que se cruzam sempre em ângulo reto.
function analitica(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const elipses = cheio ? 9 : 4, ne = cheio ? 84 : 36;
  const ramos = cheio ? 28 : 12, nh = cheio ? 16 : 7;
  const linhas = [];
  const malha = cheio ? 9 : 5;
  for (let i = 0; i < malha; i++) {
    const u = (i / (malha - 1)) * 1.7 - 0.85, w = sqrt(1.02 - u * u);
    const eixo = i === (malha - 1) / 2;
    linhas.push(reta(eixo ? 0.9 : 0.5, eixo ? 0.3 : 0, [u, -w, 0], [u, w, 0]));
    linhas.push(reta(eixo ? 0.9 : 0.5, eixo ? 0.3 : 0, [-w, u, 0], [w, u, 0]));
  }
  const E = lista(elipses, (i) => anel(ne, 0.9, 0.45, i === elipses - 1 ? { cheia: 0.05 } : {}));
  const H = lista(ramos, () => comTons(linha(nh, 0.8, 0.4)));
  const destaque = cheio ? 5 : 2;
  E[destaque].peso = 2.2; E[destaque].tom = 1;
  linhas.push(...H, ...E);
  const r1 = linha(2, 1.3, 0.85), r2 = linha(2, 1.3, 0.85);
  linhas.push(r1, r2);
  const f1 = ponto(0.036, 1), f2 = ponto(0.036, 1), movel = ponto(0.044, 1);
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.35, y: 0, z: 0.1 }, vaivem: { x: 0.18, y: 0.45, z: 0.1 },
    quadro(t) {
      const c = 0.5 + 0.13 * sin(t * 0.21);
      const mu = Math.acosh(0.98 / c);
      for (let i = 0; i < elipses; i++) {
        const u = mu * ((i + 0.9) / (elipses - 0.1));
        const a = c * Math.cosh(u), b = c * Math.sinh(u);
        for (let j = 0; j < ne; j++) por(E[i], j, a * cos((j / ne) * TAU), b * sin((j / ne) * TAU), 0);
        if (i === destaque) {
          const v = t * 0.3, x = a * cos(v), y = b * sin(v);
          movel.x = x; movel.y = y;
          por(r1, 0, -c, 0, 0); por(r1, 1, x, y, 0);
          por(r2, 0, c, 0, 0); por(r2, 1, x, y, 0);
        }
      }
      for (let i = 0; i < ramos; i++) {
        const v = ((i + 0.5) / ramos) * TAU;
        const forte = Math.min(abs(abs(cos(v)) - 0.71) * 3, 1);
        H[i].peso = forte < 0.35 ? 1.5 : 0.8;
        for (let j = 0; j < nh; j++) {
          const u = mu * (j / (nh - 1));
          por(H[i], j, c * Math.cosh(u) * cos(v), c * Math.sinh(u) * sin(v), 0);
          H[i].tons[j] = forte < 0.35 ? 0.9 : 0.4;
        }
      }
      f1.x = -c; f2.x = c;
      return { linhas, pontos: [f1, f2, movel] };
    },
  };
}

// O ciclo vira hélice; a sombra na parede é o seno e a do chão é o cosseno.
function trigonometria(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const x0 = -0.82, x1 = 0.98, r = 0.4, parede = -0.56, chao = -0.6;
  const voltas = 2, n = cheio ? 180 : 58, ns = cheio ? 120 : 40;
  const linhas = [];
  // quadros da parede e do chão
  const q1 = anel(4, 0.5, 0.1, { cheia: 0.03 }), q2 = anel(4, 0.5, 0.1, { cheia: 0.05 });
  [[x0, -r], [x1, -r], [x1, r], [x0, r]].forEach(([x, v], j) => {
    por(q1, j, x, v * 1.12 + 0.02, parede); por(q2, j, x, chao, v * 1.12);
  });
  linhas.push(q1, q2, reta(0.6, 0.2, [x0, 0, parede], [x1, 0, parede]), reta(0.6, 0.2, [x0, chao, 0], [x1, chao, 0]));
  const seno = linha(ns, 1.5, 0.75), cosseno = linha(ns, 1, 0.4);
  linhas.push(cosseno, seno);
  const nervuras = cheio ? 60 : 16;
  const nerv = lista(nervuras, () => linha(2, 0.55, 0.3));
  linhas.push(...nerv);
  const projecao = lista(cheio ? 20 : 0, () => linha(3, 0.5, 0.05));
  linhas.push(...projecao);
  linhas.push(reta(0.8, 0.4, [x0, 0, 0], [x1, 0, 0]));
  const nc = cheio ? 72 : 30;
  const ciclo = anel(nc, 1.8, 1, { cheia: 0.1 });
  for (let j = 0; j < nc; j++) por(ciclo, j, x0, r * sin((j / nc) * TAU), r * cos((j / nc) * TAU));
  linhas.push(ciclo);
  if (cheio) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, d = i % 6 ? 0.035 : 0.075;
    linhas.push(reta(0.7, 0.6, [x0, r * sin(a), r * cos(a)], [x0, (r - d) * sin(a), (r - d) * cos(a)]));
  }
  linhas.push(reta(0.6, 0.3, [x0, -r, 0], [x0, r, 0]), reta(0.6, 0.3, [x0, 0, -r], [x0, 0, r]));
  const helice = linha(n, 2, 1);
  linhas.push(helice);
  const raio = linha(2, 1.7, 1), alturaLinha = linha(2, 1, 0.7);
  linhas.push(raio, alturaLinha);
  const p1 = ponto(0.036, 1), p2 = ponto(0.022, 0.8), p3 = ponto(0.026, 1);
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.3, y: 0.68, z: 0 }, vaivem: { y: 0.18, x: 0.08 },
    quadro(t) {
      const w = t * 0.7;
      const a = (u) => w - u * voltas * TAU;
      const X = (u) => x0 + (x1 - x0) * u;
      for (let j = 0; j < n; j++) {
        const u = j / (n - 1);
        por(helice, j, X(u), r * sin(a(u)), r * cos(a(u)));
      }
      for (let j = 0; j < ns; j++) {
        const u = j / (ns - 1);
        por(seno, j, X(u), r * sin(a(u)), parede); por(cosseno, j, X(u), chao, r * cos(a(u)));
      }
      nerv.forEach((l, i) => {
        const u = (i + 1) / nervuras;
        por(l, 0, X(u), 0, 0); por(l, 1, X(u), r * sin(a(u)), r * cos(a(u)));
      });
      projecao.forEach((l, i) => {
        const u = (i + 1) / projecao.length, s = r * sin(a(u)), c = r * cos(a(u));
        por(l, 0, X(u), s, parede); por(l, 1, X(u), s, c); por(l, 2, X(u), chao, c);
      });
      const s = r * sin(w), c = r * cos(w);
      por(raio, 0, x0, 0, 0); por(raio, 1, x0, s, c);
      por(alturaLinha, 0, x0, 0, c); por(alturaLinha, 1, x0, s, c);
      p1.x = x0; p1.y = s; p1.z = c;
      p2.x = x0;
      p3.x = X(1); p3.y = r * sin(a(1)); p3.z = r * cos(a(1));
      return { linhas, pontos: [p1, p2, p3] };
    },
  };
}

// Família de parábolas costurada numa superfície que passa de sela a taça.
function funcoes(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const k = cheio ? 17 : 9, n = cheio ? 38 : 16, nb = cheio ? 100 : 40;
  const linhas = [], fam = [];
  for (let eixo = 0; eixo < 2; eixo++) for (let i = 0; i < k; i++) {
    const c = -0.93 + (1.86 * i) / (k - 1);
    const meio = i === (k - 1) / 2;
    const l = comTons(linha(n, meio ? 2.2 : eixo ? 0.65 : 1, 1));
    l.c = c; l.eixo = eixo; l.meio = meio;
    fam.push(l); linhas.push(l);
  }
  const borda = comTons(anel(nb, 1.5, 1));
  linhas.push(borda);
  linhas.push(reta(0.6, 0.1, [0, -0.85, 0], [0, 0.85, 0]));
  const vertice = ponto(0.045, 1);
  return {
    giro: { x: 0, y: 0.1, z: 0 }, pose: { x: 0.42, y: rng() * 6, z: 0 },
    quadro(t) {
      const A = 0.62 + 0.1 * sin(t * 0.27), B = -0.12 + 0.6 * sin(t * 0.17 + 4);
      const base = -(A + B) / 4;
      const f = (x, z) => A * x * x + B * z * z + base;
      const tom = (y) => limitar(0.5 + y * 0.85, 0.08, 1);
      for (const l of fam) {
        const meia = sqrt(1 - l.c * l.c);
        for (let j = 0; j < n; j++) {
          const s = meia * ((2 * j) / (n - 1) - 1);
          const x = l.eixo ? l.c : s, z = l.eixo ? s : l.c;
          const y = f(x, z);
          por(l, j, x, y, z);
          l.tons[j] = l.meio ? 1 : tom(y) * (l.eixo ? 0.6 : 0.85);
        }
      }
      for (let j = 0; j < nb; j++) {
        const a = (j / nb) * TAU, x = cos(a), z = sin(a), y = f(x, z);
        por(borda, j, x, y, z);
        borda.tons[j] = tom(y);
      }
      vertice.y = base;
      return { linhas, pontos: [vertice] };
    },
  };
}

// Concha logarítmica: cada volta multiplica o raio pelo mesmo fator e a cópia encaixa em si mesma.
function exponencial(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const fator = 3, b = Math.log(fator) / TAU;
  const voltas = 3, n = cheio ? 230 : 92;
  const septos = cheio ? 38 : 17, ns = cheio ? 13 : 6, passo = cheio ? PI / 9 : PI / 5;
  const boca = 0.5;                                // direção fixa da abertura
  const linhas = [];
  // enquadramento pelos limites da última volta
  let xa = 9, xb = -9, ya = 9, yb = -9;
  for (let j = 0; j <= 200; j++) {
    const a = (j / 200) * TAU, r = exp(-b * a), x = r * cos(boca - a), y = r * sin(boca - a);
    xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y);
  }
  const E = 1.9 / Math.max(xb - xa, yb - ya), CX = (xa + xb) / 2, CY = (ya + yb) / 2;
  const marcar = (l, j, atras, s, dz) => {
    // atras: ângulo desde a boca; s: 0 na parede interna, 1 na externa
    const fora = exp(-b * atras), dentro = fora / fator;
    const r = dentro + (fora - dentro) * s, a = boca - atras;
    por(l, j, (r * cos(a) - CX) * E, (r * sin(a) - CY) * E, dz * (fora - dentro) * E);
  };
  // bojo da concha: espirais paralelas nas duas faces
  const bojo = cheio ? [0.12, 0.3, 0.5, 0.7, 0.88] : [0.5];
  const nb = cheio ? 66 : 32;
  const lados = [];
  for (const s of bojo) for (const lado of [1, -1]) {
    const l = comTons(linha(nb, 0.6, 0.3));
    for (let j = 0; j < nb; j++) {
      const u = j / (nb - 1);
      marcar(l, j, u * 2.1 * TAU, s, lado * 0.42 * sqrt(1 - (2 * s - 1) ** 2));
      l.tons[j] = 0.42 * (1 - u * 0.8);
    }
    lados.push(l);
  }
  const casca = comTons(linha(n, 2.3, 1));
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1);
    marcar(casca, j, u * voltas * TAU, 1, 0);
    casca.tons[j] = 1 - 0.45 * u;
  }
  const sep = lista(septos, () => linha(ns, 1, 0.8));
  const labio = linha(cheio ? 20 : 10, 1.6, 1);
  const nl = labio.p.length / 3;
  for (let j = 0; j < nl; j++) marcar(labio, j, -0.16 * sin((j / (nl - 1)) * PI), j / (nl - 1), 0);
  linhas.push(...lados.filter((_, i) => i % 2), ...sep, casca, labio, ...lados.filter((_, i) => !(i % 2)));
  const sifao = lista(cheio ? 26 : 0, () => ponto(0.012, 0.9));
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.1, y: 0, z: 0 }, vaivem: { y: 0.5, x: 0.2 },
    quadro(t) {
      const u = frac(t * 0.14);
      for (let i = 0; i < septos; i++) {
        const atras = 0.75 + (i + u) * passo;
        const l = sep[i];
        const nasce = i === 0 ? u : 1, some = i === septos - 1 ? 1 - u : 1;
        l.tom = (0.85 - 0.5 * (i / septos)) * nasce * some;
        l.peso = (1.25 - 0.7 * (i / septos)) * (i === 0 ? 0.4 + 0.6 * u : 1);
        for (let j = 0; j < ns; j++) {
          const s = j / (ns - 1);
          marcar(l, j, atras + 0.42 * sin(s * PI) * (0.8 + 0.2 * s), s, 0);
        }
        if (sifao[i]) {
          const p = sifao[i], q = l.p, m = ((ns - 1) / 2) * 3;
          p.x = q[m]; p.y = q[m + 1]; p.z = q[m + 2];
          p.r = 0.02 * exp(-b * atras) * nasce + 0.003;
        }
      }
      return { linhas, pontos: sifao };
    },
  };
}

// Tabuleiro de Galton: cada desvio é um lançamento, e a soma deles desenha o sino.
function probabilidade(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const N = cheio ? 10 : 7;
  const dx = 1.62 / N, dy = 1.02 / N, topo = 0.93, chao = -0.9;
  const pino = (i, j) => [(j - i / 2) * dx, topo - i * dy];
  const linhas = [], pontos = [];
  // probabilidade de passar por cada pino
  const P = [[1]];
  for (let i = 1; i <= N; i++) {
    P.push(lista(i + 1, (j) => ((P[i - 1][j - 1] || 0) + (P[i - 1][j] || 0)) / 2));
  }
  for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) for (const d of [0, 1]) {
    const f = sqrt(P[i][j] / 2 / Math.max(...P[i]));
    const [x1, y1] = pino(i, j), [x2, y2] = pino(i + 1, j + d);
    linhas.push(reta(0.5 + f * 1.2, f * 1.05, [x1, y1, 0], [x2, y2, 0]));
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= i; j++) {
    const [x, y] = pino(i, j);
    pontos.push(ponto(cheio ? 0.017 : 0.024, 0.35 + 0.65 * P[i][j] / Math.max(...P[i]), x, y, 0));
  }
  const pico = Math.max(...P[N]), alto = 0.62;
  const barras = lista(N + 1, (j) => {
    const x = pino(N, j)[0], w = dx * 0.4, h = (P[N][j] / pico) * alto;
    const l = anel(4, 0.8, 0.6, { cheia: 0.13 });
    por(l, 0, x - w, chao, 0); por(l, 1, x - w, chao + h, 0);
    por(l, 2, x + w, chao + h, 0); por(l, 3, x + w, chao, 0);
    return l;
  });
  linhas.push(...barras);
  // o sino, repetido em profundidade
  const fatias = cheio ? 9 : 3, nc = cheio ? 60 : 26;
  const sinos = lista(fatias, (i) => {
    const l = linha(nc, i === 0 ? 2 : 0.6, i === 0 ? 1 : 0.5 * (1 - i / fatias));
    return l;
  });
  linhas.push(...sinos, reta(1, 0.4, [-0.95, chao, 0], [0.95, chao, 0]));
  const sigma = (dx * sqrt(N)) / 2;
  // bolas: caminho sorteado por ciclo, sempre o mesmo para a mesma semente
  const bolas = cheio ? 13 : 7, S = (rng() * 1e6) | 0;
  const moeda = (b, c, i) => {
    let h = Math.imul(S + b * 7919 + c * 104729 + i * 31, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) & 1;
  };
  const bs = lista(bolas, () => ponto(0.03, 1));
  pontos.push(...bs);
  const percurso = N + 4;
  return {
    giro: { x: 0, y: 0, z: 0 }, pose: { x: 0.1, y: 0, z: 0 }, vaivem: { y: 0.42, x: 0.08 },
    quadro(t) {
      for (let q = 0; q < bolas; q++) {
        const u = t * 0.085 + q / bolas, ciclo = Math.floor(u);
        const s = frac(u) * percurso, i = Math.min(s | 0, N);
        let j = 0;
        for (let k = 0; k < i; k++) j += moeda(q, ciclo, k);
        const b = bs[q];
        const [x1, y1] = pino(i, j);
        const raio = cheio ? 0.026 : 0.034;
        if (i < N) {
          const f = s - i, d = moeda(q, ciclo, i);
          const [x2, y2] = pino(i + 1, j + d);
          b.x = x1 + (x2 - x1) * (1 - (1 - f) ** 2);
          b.y = y1 + (y2 - y1) * f + 0.55 * dy * 4 * f * (1 - f) * 0.5 + 0.035;
          b.r = raio * limitar(s * 3);
        } else {
          const f = (s - N) / (percurso - N);
          const alvo = chao + (P[N][j] / pico) * alto;
          b.x = x1; b.y = y1 + 0.035 + (alvo - y1) * limitar(f * 1.4) ** 2;
          b.r = raio * limitar((1 - f) * 3.5);
        }
        b.z = 0.03;
      }
      sinos.forEach((l, i) => {
        const z = i ? -0.07 * i * (cheio ? 1 : 1.8) : 0.02;
        const amp = alto * (1 + 0.035 * sin(t * 0.5 - i * 0.5));
        for (let j = 0; j < nc; j++) {
          const x = -0.95 + (1.9 * j) / (nc - 1);
          por(l, j, x, chao + amp * exp(-(x * x) / (2 * sigma * sigma)), z);
        }
      });
      return { linhas, pontos };
    },
  };
}

// Retângulo áureo: tirado o quadrado, sobra outro retângulo de mesma razão.
// Cada sobra é um degrau apoiado no anterior, e a escada sobe em caracol.
function razao(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const F = (1 + sqrt(5)) / 2;
  const K = cheio ? 10 : 7, na = cheio ? 20 : 8;
  const E = 1.05, sobe = 0.17;
  const polo = [(F * F * F) / (F * F + 1) - F / 2, 0.5 - 1 / (F * F + 1)];   // olho da espiral
  const linhas = [], blocos = [];
  let x = -F / 2, z = -0.5, w = F, h = 1, nivel = 0;
  const X = (v) => (v - polo[0] * 0.3) * E, Z = (v) => (v + polo[1] * 0.3) * E;
  for (let k = 0; k < K; k++) {
    const l = Math.min(w, h);
    let qx = x, qz = z, cx, cz, a0;
    const antes = [x, z, w, h];
    if (k % 4 === 0) { cx = x + l; cz = z + l; a0 = PI; x += l; w -= l; }
    else if (k % 4 === 1) { cx = x; cz = z + l; a0 = 1.5 * PI; z += l; h -= l; }
    else if (k % 4 === 2) { qx = x + w - l; cx = qx; cz = z; a0 = 0; w -= l; }
    else { qz = z + h - l; cx = x + l; cz = qz; a0 = 0.5 * PI; h -= l; }
    const u = k / (K - 1);
    const quantos = cheio && k < 4 ? 4 - (k >> 1) : 1;
    const b = {
      k, l, qx, qz, cx, cz, a0, antes, y0: nivel, y1: nivel + l * sobe,
      // o retângulo que ainda resta dividir, no pé de cada degrau
      chao: anel(4, 0.8, 0.25, { cheia: 0.03 }),
      topo: anel(4, 1.6 - 0.5 * u, 0.7 + 0.3 * u, { cheia: 0.1 + 0.16 * u }),
      quinas: lista(4, () => linha(2, 0.9, 0.5)),
      degraus: lista(quantos, () => anel(4, 0.5, 0.2)),
      grade: k < (cheio ? 5 : 1) ? lista(cheio ? 8 : 4, () => linha(2, 0.5, 0.15)) : [],
      arco: linha(na, 2.3 - 0.9 * u, 1),
    };
    nivel = b.y1;
    blocos.push(b);
    linhas.push(b.chao, ...b.degraus, ...b.quinas, b.topo, ...b.grade);
  }
  linhas.push(...blocos.map((b) => b.arco));
  const alto = nivel;
  return {
    giro: { x: 0, y: 0.09, z: 0 }, pose: { x: 0.86, y: rng() * 6, z: 0 },
    quadro(t) {
      const folego = 1 + 0.12 * sin(t * 0.45);
      const Y = (v) => (v * folego - alto * 0.5) * E;
      for (const b of blocos) {
        const { l, qx, qz, antes: [ax, az, aw, ah] } = b;
        const y0 = Y(b.y0), y1 = Y(b.y1);
        for (let i = 0; i < 4; i++) {
          const mx = i === 1 || i === 2, mz = i > 1;
          const px = X(ax + (mx ? aw : 0)), pz = Z(az + (mz ? ah : 0));
          por(b.chao, i, px, y0, pz);
          por(b.topo, i, X(qx + (mx ? l : 0)), y1, Z(qz + (mz ? l : 0)));
          por(b.quinas[i], 0, px, y0, pz); por(b.quinas[i], 1, px, y1, pz);
          for (let q = 0; q < b.degraus.length; q++) {
            por(b.degraus[q], i, px, y0 + (y1 - y0) * ((q + 1) / b.degraus.length), pz);
          }
        }
        const g = b.grade.length / 2;
        b.grade.forEach((r, i) => {
          const u = ((i % g) + 1) / (g + 1);
          if (i < g) { por(r, 0, X(qx + l * u), y1, Z(qz)); por(r, 1, X(qx + l * u), y1, Z(qz + l)); }
          else { por(r, 0, X(qx), y1, Z(qz + l * u)); por(r, 1, X(qx + l), y1, Z(qz + l * u)); }
        });
        for (let j = 0; j < na; j++) {
          const v = j / (na - 1), a = b.a0 + v * PI / 2;
          por(b.arco, j, X(b.cx + l * cos(a)), y1 + 0.012, Z(b.cz + l * sin(a)));
        }
      }
      return { linhas, pontos: [] };
    },
  };
}
const TODAS = {
  'fis-cinematica': cinematica,
  'fis-dinamica': dinamica,
  'fis-energia': energia,
  'fis-hidrostatica': hidrostatica,
  'fis-termologia': termologia,
  'fis-optica': optica,
  'fis-ondas': ondas,
  'fis-eletricidade': eletricidade,
  'mat-plana': plana,
  'mat-espacial': espacial,
  'mat-analitica': analitica,
  'mat-trigonometria': trigonometria,
  'mat-funcoes': funcoes,
  'mat-exponencial': exponencial,
  'mat-probabilidade': probabilidade,
  'mat-razao': razao,
};

// avisa ao motor que aqui o y aponta para cima
export const FORMAS = Object.fromEntries(Object.entries(TODAS).map(([id, criar]) => [
  id, (rng, detalhe) => Object.assign(criar(rng, detalhe), { acima: true }),
]));
