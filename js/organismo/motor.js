// Motor dos organismos: projeção, profundidade, cor e degradação por vida.
//
// Eixos: x para a direita, y para baixo (como na tela), z na direção de quem olha.
// criar(rng, detalhe) devolve { quadro(t), giro, pose?, vaivem?, acima? }
//   acima   true quando a forma usa y para cima
//   giro    velocidade angular em rad/s      { x, y, z }
//   pose    ângulo inicial em radianos       { x, y, z }  (x positivo = visto de cima)
//   vaivem  amplitude de um balanço lento    { x, y, z }
// Linha: { p, fechada, peso, tom, cheia?, tons?, oculta? }
//   tons    Float32Array com um tom por vértice, no lugar de `tom`
//   oculta  altura (em unidades da forma) da faixa que a linha apaga abaixo de si
//   peso 0  só preenchimento, sem traço
// O número de linhas e de vértices de cada linha deve ficar igual entre quadros.

import { FORMAS as BIOQUI } from './formas-bioqui.js';
import { FORMAS as FISMAT } from './formas-fismat.js';

const TAU = Math.PI * 2;
const DISTANCIA = 4.2;
const DURACAO = 900;
const DURACAO_PULSO = 1000;
const FAIXA = 0.3;          // quanto de vida um pedaço leva para se recompor
const NIVEIS_Z = 8;
const NIVEIS_TOM = 7;
const NIVEIS_PESO = 14;

const limitar = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const suave = (v) => v * v * (3 - 2 * v);
const degrau = (a, b, v) => suave(limitar((v - a) / (b - a)));

/* ---------- acaso com semente ---------- */

function numeroDaSemente(semente) {
  const s = String(semente ?? 'plantao');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sorteador(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- forma dos pacientes próprios: um nó tórico ---------- */

function formaPadrao(rng, detalhe) {
  const cheio = detalhe === 'cheio';
  const nos = [[2, 3], [3, 2], [2, 5], [3, 4], [3, 5], [4, 3], [5, 2], [5, 3]];
  const [p, q] = nos[Math.floor(rng() * nos.length)];
  const fitas = cheio ? 7 : 3;
  const n = cheio ? 200 : 104;
  const tubo = 0.27 + rng() * 0.08;
  const linhas = Array.from({ length: fitas }, (_, i) => {
    const centro = Math.abs(i / (fitas - 1) - 0.5) * 2;
    return {
      p: new Float32Array(n * 3), fechada: true,
      peso: 1.9 - centro * 1.2, tom: 1 - centro * 0.65,
    };
  });
  return {
    acima: true,
    giro: { x: 0, y: 0.16, z: 0 },
    pose: { x: 0.95 + rng() * 0.35, y: rng() * 6, z: 0 }, vaivem: { x: 0.12 },
    quadro(t) {
      for (let i = 0; i < fitas; i++) {
        const desvio = (i / (fitas - 1) - 0.5) * (0.62 + 0.12 * Math.sin(t * 0.3));
        const v = linhas[i].p;
        for (let j = 0; j < n; j++) {
          const a = (j / n) * TAU;
          const b = q * a + desvio + t * 0.12;
          const r = 0.64 + tubo * Math.cos(b);
          v[j * 3] = r * Math.cos(p * a);
          v[j * 3 + 1] = tubo * 1.25 * Math.sin(b);
          v[j * 3 + 2] = r * Math.sin(p * a);
        }
      }
      return { linhas, pontos: [] };
    },
  };
}

const criarForma = (id) => FISMAT?.[id] || BIOQUI?.[id] || formaPadrao;

/* ---------- cor ---------- */

const memoriaDeCor = new Map();
let amostra;

function lerCor(cor, canvas) {
  let texto = String(cor || '#777').trim();
  if (texto.includes('var(')) {
    // resolve variáveis no próprio canvas, sem deixar rastro no estilo
    const antes = canvas.style.color;
    canvas.style.color = texto;
    texto = getComputedStyle(canvas).color || '#777';
    canvas.style.color = antes;
  }
  if (memoriaDeCor.has(texto)) return memoriaDeCor.get(texto);
  if (!amostra) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    amostra = c.getContext('2d', { willReadFrequently: true });
  }
  amostra.fillStyle = '#777';
  amostra.fillStyle = texto;
  amostra.fillRect(0, 0, 1, 1);
  const d = amostra.getImageData(0, 0, 1, 1).data;
  const rgb = [d[0], d[1], d[2]];
  memoriaDeCor.set(texto, rgb);
  return rgb;
}

const misturar = (a, b, k) => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const emTexto = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/* ---------- caneta: junta segmentos iguais num só traço ---------- */

const baldes = Array.from(
  { length: NIVEIS_Z * NIVEIS_TOM * NIVEIS_PESO + 1 },
  () => ({ n: 0, v: [] }),
);
const usados = [];
// balde à parte: a marca pálida que fica onde a linha já se desfez
const MARCA = NIVEIS_Z * NIVEIS_TOM * NIVEIS_PESO;
const caneta = { x: 0, y: 0, z: 0, tom: 0, balde: -1, peso: 0, novo: true };

function pousar(x, y, z, tom) {
  caneta.x = x; caneta.y = y; caneta.z = z; caneta.tom = tom;
  caneta.balde = -1;
}

function riscar(x, y, z, tom) {
  const nz = limitar(((z + caneta.z) * 0.25 + 0.5) * NIVEIS_Z, 0, NIVEIS_Z - 1) | 0;
  const nt = (limitar((tom + caneta.tom) * 0.5) * (NIVEIS_TOM - 1) + 0.5) | 0;
  const id = (nz * NIVEIS_TOM + nt) * NIVEIS_PESO + caneta.peso;
  const b = baldes[id];
  if (id !== caneta.balde) {
    if (b.n === 0) usados.push(id);
    b.v[b.n++] = 0; b.v[b.n++] = caneta.x; b.v[b.n++] = caneta.y;
    caneta.balde = id;
  }
  b.v[b.n++] = 1; b.v[b.n++] = x; b.v[b.n++] = y;
  caneta.x = x; caneta.y = y; caneta.z = z; caneta.tom = tom;
}

function marcar(n, fechada) {
  const b = baldes[MARCA];
  if (b.n === 0) usados.push(MARCA);
  const v = b.v;
  for (let j = 0; j < n; j++) { v[b.n++] = j ? 1 : 0; v[b.n++] = TX[j]; v[b.n++] = TY[j]; }
  if (fechada) { v[b.n++] = 1; v[b.n++] = TX[0]; v[b.n++] = TY[0]; }
}

const crescente = (a, b) => a - b;

function despejar(ctx, tintas, base) {
  if (!usados.length) return;
  usados.sort(crescente);
  for (const id of usados) {
    const b = baldes[id];
    const peso = ((id % NIVEIS_PESO) + 1) * 0.25;
    const resto = (id / NIVEIS_PESO) | 0;
    const tom = (resto % NIVEIS_TOM) / (NIVEIS_TOM - 1);
    const perto = (((resto / NIVEIS_TOM) | 0) + 0.5) / NIVEIS_Z;
    ctx.beginPath();
    const v = b.v;
    for (let i = 0; i < b.n; i += 3) {
      if (v[i]) ctx.lineTo(v[i + 1], v[i + 2]);
      else ctx.moveTo(v[i + 1], v[i + 2]);
    }
    b.n = 0;
    if (id === MARCA) {
      ctx.strokeStyle = tintas[0];
      ctx.lineWidth = 0.6 * base.dpr;
      ctx.globalAlpha = base.marca;
      ctx.stroke();
      continue;
    }
    ctx.strokeStyle = tintas[resto % NIVEIS_TOM];
    ctx.lineWidth = Math.max(0.55 * base.dpr, peso * base.traco * (0.55 + 0.75 * perto));
    ctx.globalAlpha = (0.3 + 0.7 * perto) * (base.piso + (1 - base.piso) * tom) * base.opacidade;
    ctx.stroke();
  }
  usados.length = 0;
}

/* ---------- pedaços: onde cada linha se parte e como se solta ---------- */

const semear = (o, i) => sorteador((o.semente ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0);

function partir(o, i, p, n, fechada) {
  const rng = semear(o, i);
  const fim = fechada ? n : n - 1;
  const acum = new Float32Array(fim + 1);
  for (let j = 0; j < fim; j++) {
    const a = j * 3, b = ((j + 1) % n) * 3;
    acum[j + 1] = acum[j] + Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
  }
  const total = acum[fim];
  const uDe = (s) => {
    let j = 0;
    while (j < fim - 1 && acum[j + 1] < s) j++;
    const d = acum[j + 1] - acum[j];
    return j + (d > 1e-6 ? limitar((s - acum[j]) / d) : 0);
  };
  const quantos = total > 1e-3 ? limitar(Math.round(total / 0.36), 1, 26) : 1;
  const cortes = [0];
  let soma = 0;
  const larguras = Array.from({ length: quantos }, () => 0.45 + rng());
  const inteiro = larguras.reduce((a, b) => a + b, 0);
  const pedacos = [];
  for (let k = 0; k < quantos; k++) {
    soma += larguras[k];
    cortes.push(k === quantos - 1 ? fim : uDe((soma / inteiro) * total));
    const de = cortes[k], ate = cortes[k + 1];
    const angulo = rng() * TAU;
    pedacos.push({
      de, ate,
      ancora: de + (ate - de) * (0.2 + 0.6 * rng()),
      limiar: -0.2 + 0.88 * rng(),
      dx: Math.cos(angulo), dy: Math.sin(angulo) * 0.8 + 0.35,
      gira: (rng() - 0.5) * 1.5,
      fase: rng() * TAU, ritmo: 0.7 + rng() * 0.9,
    });
  }
  return { n, pedacos, fase: rng() * TAU, passo: total / Math.max(1, fim) };
}

/* ---------- desenho de um quadro ---------- */

let TX = new Float32Array(512), TY = new Float32Array(512), TZ = new Float32Array(512);
const m = new Float64Array(9);

function matriz(f, t, o) {
  const g = f.giro || {}, s = f.pose || {}, v = f.vaivem || {};
  const ax = (s.x || 0) + (g.x || 0) * t + (v.x || 0) * Math.sin(t * 0.23 + 1);
  const ay = (s.y || 0) + (g.y || 0) * t + (v.y || 0) * Math.sin(t * 0.29);
  const az = (s.z || 0) + (g.z || 0) * t + (v.z || 0) * Math.sin(t * 0.19 + 2);
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const cz = Math.cos(az), sz = Math.sin(az);
  // Rz * Rx * Ry
  const a = [
    cz * cy - sz * sx * sy, -sz * cx, cz * sy + sz * sx * cy,
    sz * cy + cz * sx * sy, cz * cx, sz * sy - cz * sx * cy,
    -cx * sy, sx, cx * cy,
  ];
  // formas com y para baixo entram aqui já viradas
  if (!f.acima) { a[1] = -a[1]; a[4] = -a[4]; a[7] = -a[7]; }
  // giro do dedo, sempre no referencial de quem olha
  const c1 = Math.cos(o.dedoY), s1 = Math.sin(o.dedoY);
  const c2 = Math.cos(o.dedoX), s2 = Math.sin(o.dedoX);
  for (let c = 0; c < 3; c++) {
    const x = c1 * a[c] + s1 * a[6 + c];
    const z = -s1 * a[c] + c1 * a[6 + c];
    m[c] = x;
    m[3 + c] = c2 * a[3 + c] - s2 * z;
    m[6 + c] = s2 * a[3 + c] + c2 * z;
  }
}

function desenhar(o, agora) {
  const { ctx } = o;
  const L = o.canvas.width, A = o.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, L, A);
  if (L < 4 || A < 4) return;

  const e = estadoEm(o, agora);
  let vida = e.vida;
  let onda = -1, abalo = 0, forcaOnda = 0;
  if (o.pulso) {
    const k = (agora - o.pulso.inicio) / DURACAO_PULSO;
    if (k >= 1) o.pulso = null;
    else if (k >= 0) {
      if (o.pulso.tom === 'certo') {
        onda = k * 1.7;
        forcaOnda = 0.075 * Math.sin(Math.PI * Math.min(1, k * 1.15));
      } else {
        abalo = Math.sin(k * 26) * (1 - k) * (1 - k) * 0.045;
        vida = Math.max(0, vida - 0.2 * Math.sin(Math.PI * Math.sqrt(k)));
      }
    }
  }

  const f = (o.forma ??= criarForma(o.idForma)(sorteador(o.semente), o.detalhe));
  const t = o.tempo;
  const q = f.quadro(t);
  matriz(f, t, o);

  const falta = 1 - vida;
  const integro = falta < 0.004;
  const lado = Math.min(L, A);
  const escala = lado * 0.415;
  const meioX = L / 2 + abalo * escala, meioY = A / 2;
  const dpr = o.dpr;
  const css = lado / dpr;
  const base = { dpr, traco: dpr * (0.72 + 0.62 * limitar((css - 60) / 500)) };
  const croma = degrau(0.12, 1, vida);
  const opacidade = 0.86 + 0.14 * degrau(0, 0.7, vida);
  base.opacidade = opacidade;
  base.piso = 0.52 + 0.3 * falta;               // sem cor, os tons se aproximam
  base.marca = 0.3 * degrau(0, 0.85, falta) * (0.55 + 0.45 * vida);
  const tintas = o.tintas;
  for (let i = 0; i < NIVEIS_TOM; i++) {
    tintas[i] = emTexto(misturar(e.inerte, e.cor, croma * (0.2 + 0.8 * i / (NIVEIS_TOM - 1))));
  }

  const torcer = 0.17 * Math.pow(falta, 1.7);
  const tremer = escala * 0.017 * Math.pow(falta, 1.3);
  const f1 = o.fases[0], f2 = o.fases[1], f3 = o.fases[2];
  const queda = f.acima ? 0.35 : -0.35;
  const w1 = t * 0.31, w2 = t * 0.24;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';

  const { linhas, pontos } = q;
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const p = l.p;
    const n = (p.length / 3) | 0;
    if (n < 2) continue;
    if (n > TX.length) {
      TX = new Float32Array(n * 2); TY = new Float32Array(n * 2); TZ = new Float32Array(n * 2);
    }

    let info = null;
    if (!integro) {
      info = o.partes[i];
      if (!info || info.n !== n) info = o.partes[i] = partir(o, i, p, n, l.fechada);
    }

    for (let j = 0, k = 0; j < n; j++, k += 3) {
      let x = p[k], y = p[k + 1], z = p[k + 2];
      if (!integro) {
        // a forma toda perde o prumo aos poucos
        const ox = x, oy = y;
        x += torcer * Math.sin(2.3 * oy + 1.1 * z + f1 + w1);
        y += torcer * (Math.sin(1.9 * ox - 1.4 * z + f2 + w2) - queda);
        z += torcer * Math.sin(2.1 * ox + 1.7 * oy + f3);
      }
      if (onda >= 0) {
        const r = Math.sqrt(x * x + y * y + z * z);
        const d = (r - onda) * 4.5;
        const g = 1 + forcaOnda * Math.exp(-d * d) / (r + 0.25);
        x *= g; y *= g; z *= g;
      }
      const zz = m[6] * x + m[7] * y + m[8] * z;
      const s = (escala * DISTANCIA) / (DISTANCIA - zz);
      let px = meioX + (m[0] * x + m[1] * y + m[2] * z) * s;
      let py = meioY - (m[3] * x + m[4] * y + m[5] * z) * s;
      if (!integro) {
        const a = j * info.passo * 7 + info.fase;
        px += tremer * Math.sin(a + t * 1.7);
        py += tremer * Math.sin(a * 1.27 - t * 1.4 + 1.3);
      }
      TX[j] = px; TY[j] = py; TZ[j] = zz;
    }

    if (l.oculta) {
      despejar(ctx, tintas, base);
      const h = l.oculta * escala;
      ctx.beginPath();
      ctx.moveTo(TX[0], TY[0]);
      for (let j = 1; j < n; j++) ctx.lineTo(TX[j], TY[j]);
      ctx.lineTo(TX[n - 1], TY[n - 1] + h);
      ctx.lineTo(TX[0], TY[0] + h);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = degrau(0.1, 0.8, vida);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    if (l.cheia > 0) {
      const cobre = l.cheia * degrau(0.25, 1, vida);
      if (cobre > 0.004) {
        ctx.beginPath();
        ctx.moveTo(TX[0], TY[0]);
        for (let j = 1; j < n; j++) ctx.lineTo(TX[j], TY[j]);
        ctx.closePath();
        ctx.fillStyle = tintas[(limitar(l.tom) * (NIVEIS_TOM - 1) + 0.5) | 0];
        ctx.globalAlpha = Math.min(1, cobre);
        ctx.fill();
      }
    }

    if (!(l.peso > 0)) continue;
    const tons = l.tons;
    const tom = l.tom;

    if (integro) {
      caneta.peso = limitar(Math.round(l.peso * 4) - 1, 0, NIVEIS_PESO - 1);
      pousar(TX[0], TY[0], TZ[0], tons ? tons[0] : tom);
      for (let j = 1; j < n; j++) riscar(TX[j], TY[j], TZ[j], tons ? tons[j] : tom);
      if (l.fechada) riscar(TX[0], TY[0], TZ[0], tons ? tons[0] : tom);
      continue;
    }

    marcar(n, l.fechada);
    let emenda = false;
    for (const c of info.pedacos) {
      const bruto = limitar((vida - c.limiar) / FAIXA);
      if (bruto <= 0) { emenda = false; continue; }
      const w = suave(bruto);
      const solto = 1 - w;
      const de = c.ancora - (c.ancora - c.de) * w;
      const ate = c.ancora + (c.ate - c.ancora) * w;
      caneta.peso = limitar(Math.round(l.peso * 4 * (0.6 + 0.4 * w)) - 1, 0, NIVEIS_PESO - 1);

      const ja = Math.min(c.ancora | 0, l.fechada ? n - 1 : n - 2);
      const jb = (ja + 1) % n, fa = c.ancora - ja;
      const cx = TX[ja] + (TX[jb] - TX[ja]) * fa;
      const cy = TY[ja] + (TY[jb] - TY[ja]) * fa;
      const longe = Math.pow(solto, 1.4) * escala * 0.15;
      const vai = Math.sin(t * c.ritmo + c.fase);
      const mx = cx + longe * (c.dx + 0.22 * vai);
      const my = cy + longe * (c.dy + 0.22 * Math.cos(t * c.ritmo * 0.8 + c.fase));
      const ang = Math.pow(solto, 1.3) * (c.gira + 0.16 * vai);
      const co = Math.cos(ang), si = Math.sin(ang);

      const lugar = (u, primeiro) => {
        let j = u | 0;
        if (j >= n) j = l.fechada ? 0 : n - 1;
        const fr = u - (u | 0);
        const j2 = fr > 0 ? (j + 1) % n : j;
        const dx = TX[j] + (TX[j2] - TX[j]) * fr - cx;
        const dy = TY[j] + (TY[j2] - TY[j]) * fr - cy;
        const z = TZ[j] + (TZ[j2] - TZ[j]) * fr;
        const tt = tons ? tons[j] + (tons[j2] - tons[j]) * fr : tom;
        const x = mx + dx * co - dy * si, y = my + dx * si + dy * co;
        if (primeiro) pousar(x, y, z, tt); else riscar(x, y, z, tt);
      };

      if (!(emenda && w >= 1)) lugar(de, true);
      for (let u = Math.floor(de) + 1; u < ate; u++) lugar(u, false);
      lugar(ate, false);
      emenda = w >= 1;
    }
  }
  despejar(ctx, tintas, base);

  if (pontos && pontos.length) {
    const ordem = o.ordem;
    ordem.length = 0;
    for (let i = 0; i < pontos.length; i++) {
      const p = pontos[i];
      let c = o.nucleos[i];
      if (!c) c = o.nucleos[i] = {};
      if (c.limiar === undefined) {
        const rng = semear(o, 5000 + i);
        const a = rng() * TAU;
        c.limiar = -0.2 + 0.88 * rng();
        c.dx = Math.cos(a); c.dy = Math.sin(a) * 0.8 + 0.45;
        c.fase = rng() * TAU;
      }
      const w = integro ? 1 : suave(limitar((vida - c.limiar) / FAIXA));
      if (w <= 0.001 || !(p.r > 0)) continue;
      let { x, y, z } = p;
      if (!integro) {
        const ox = x, oy = y;
        x += torcer * Math.sin(2.3 * oy + 1.1 * z + f1 + w1);
        y += torcer * (Math.sin(1.9 * ox - 1.4 * z + f2 + w2) - queda);
        z += torcer * Math.sin(2.1 * ox + 1.7 * oy + f3);
      }
      if (onda >= 0) {
        const r = Math.sqrt(x * x + y * y + z * z);
        const d = (r - onda) * 4.5;
        const g = 1 + forcaOnda * Math.exp(-d * d) / (r + 0.25);
        x *= g; y *= g; z *= g;
      }
      const zz = m[6] * x + m[7] * y + m[8] * z;
      const s = (escala * DISTANCIA) / (DISTANCIA - zz);
      const longe = Math.pow(1 - w, 1.4) * escala * 0.17;
      c.x = meioX + (m[0] * x + m[1] * y + m[2] * z) * s + longe * (c.dx + 0.2 * Math.sin(t + c.fase));
      c.y = meioY - (m[3] * x + m[4] * y + m[5] * z) * s + longe * (c.dy + 0.2 * Math.cos(t * 0.8 + c.fase));
      c.z = zz;
      c.r = p.r * s * (0.35 + 0.65 * w);
      c.tom = limitar(p.tom);
      c.w = w;
      ordem.push(c);
    }
    ordem.sort((a, b) => a.z - b.z);
    for (const c of ordem) {
      const perto = limitar(c.z * 0.5 + 0.5);
      const r = Math.max(c.r, Math.min(0.7 * dpr, c.r * 3));
      if (r > 2.2 * dpr) {
        // respiro em volta do ponto, como em gravura
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = c.w;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r + 1.1 * base.traco, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = opacidade * (0.45 + 0.55 * perto) * (0.55 + 0.45 * c.tom) * Math.min(1, c.w * 3);
      ctx.fillStyle = tintas[(c.tom * (NIVEIS_TOM - 1) + 0.5) | 0];
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------- transições ---------- */

const saida = { vida: 0, cor: null, inerte: null };

function estadoEm(o, agora) {
  const tr = o.transicao;
  if (!tr) {
    saida.vida = o.vida; saida.cor = o.cor; saida.inerte = o.inerte;
    return saida;
  }
  const k = limitar((agora - tr.inicio) / tr.dura);
  const s = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  if (tr.forma) {
    // troca de forma: a antiga se desfaz e a nova se junta
    if (k < 0.42) saida.vida = tr.vida * (1 - suave(k / 0.42));
    else {
      if (tr.forma !== o.idForma) trocarForma(o, tr.forma);
      saida.vida = o.vida * suave((k - 0.42) / 0.58);
    }
  } else saida.vida = tr.vida + (o.vida - tr.vida) * s;
  saida.cor = misturar(tr.cor, o.cor, s);
  saida.inerte = misturar(tr.inerte, o.inerte, s);
  if (k >= 1) o.transicao = null;
  return saida;
}

function trocarForma(o, id) {
  o.idForma = id;
  o.forma = null; // nasce no primeiro desenho: quem ainda não apareceu não custa nada
  o.partes = [];
  o.nucleos = [];
}

/* ---------- um relógio para todos ---------- */

const vivos = new Set();
const atrasados = new Set(); // já medidos, mas fora da tela: desenham-se nos quadros seguintes
let pedido = 0;
let custo = 0;
let folga = 1;

const movimento = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const parado = () => movimento.matches;
movimento.addEventListener?.('change', () => {
  for (const o of vivos) { if (parado()) { o.transicao = null; o.pulso = null; } o.sujo = true; }
  acordar();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { for (const o of vivos) o.ultimo = 0; acordar(); }
});

function acordar() {
  if (!pedido && !document.hidden) pedido = requestAnimationFrame(volta);
}

function volta(agora) {
  pedido = 0;
  let continua = false;
  const inicio = performance.now();
  for (const o of vivos) {
    if (!o.visivel) continue;
    if (parado()) {
      if (o.sujo) { o.sujo = false; desenhar(o, agora); }
      continue;
    }
    continua = true;
    const passou = agora - o.ultimo;
    if (!o.sujo && passou < o.intervalo * folga) continue;
    const dt = o.ultimo ? Math.min(passou, 100) / 1000 : 0;
    // o primeiro quadro reveza os minis entre quadros vizinhos da tela
    o.ultimo = o.ultimo ? agora : agora - o.atraso;
    o.sujo = false;
    avancar(o, dt, agora);
    desenhar(o, agora);
  }
  if (continua) {
    custo += (performance.now() - inicio - custo) * 0.05;
    // aparelho no limite: menos quadros por segundo, nunca travar a página
    if (custo > 11 && folga < 2) { folga += 0.25; custo = 6; }
    else if (custo < 2.5 && folga > 1) folga -= 0.005;
    acordar();
  }
  // Um pouco por quadro: quem rolar a página não encontra ninguém vazio, e a abertura não espera por eles.
  const limite = performance.now() + 5;
  for (const o of atrasados) {
    if (performance.now() > limite) break;
    atrasados.delete(o);
    desenhar(o, agora);
  }
  if (atrasados.size) acordar();
}

function avancar(o, dt, agora) {
  const v = estadoEm(o, agora).vida;
  o.tempo += dt * (0.16 + 0.84 * degrau(0, 0.95, v));
  if (!o.segurando) {
    o.dedoY += o.embaloY * dt;
    o.dedoX += o.embaloX * dt;
    const freio = Math.exp(-dt * 1.6);
    o.embaloY *= freio; o.embaloX *= freio;
    // volta devagar para a pose de origem
    const mola = 1 - Math.exp(-dt * 0.5);
    o.dedoY += (Math.round(o.dedoY / TAU) * TAU + o.alvoY - o.dedoY) * mola;
    o.dedoX += (o.alvoX - o.dedoX) * mola;
  }
}

/* ---------- tamanho e presença na tela, um observador para todos ---------- */

const MARGEM = 40; // começa a se mover um pouco antes de entrar na tela
const donos = new WeakMap();

// Todas as leituras antes de qualquer escrita: medir e mudar um canvas por vez
// fazia o navegador refazer o layout da página inteira a cada organismo.
function medir(lista) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const alto = innerHeight, largo = innerWidth;
  const medidas = lista.map((o) => ({ o, l: o.canvas.clientWidth, a: o.canvas.clientHeight, r: o.canvas.getBoundingClientRect() }));
  const agora = performance.now();
  for (const { o, l, a, r } of medidas) {
    if (!l || !a) continue;
    o.dpr = dpr;
    const w = Math.round(l * dpr), h = Math.round(a * dpr);
    if (o.canvas.width === w && o.canvas.height === h) continue;
    o.canvas.width = w; o.canvas.height = h;
    const perto = r.bottom > -MARGEM && r.top < alto + MARGEM && r.right > -MARGEM && r.left < largo + MARGEM;
    if (perto) { atrasados.delete(o); desenhar(o, agora); } else atrasados.add(o);
  }
  if (atrasados.size) acordar();
}

// A primeira medida chega depois do layout e antes da pintura do mesmo quadro: nada pisca.
const tamanhos = typeof ResizeObserver === 'function'
  ? new ResizeObserver((lista) => medir(lista.map((e) => donos.get(e.target)).filter(Boolean))) : null;
const presencas = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((lista) => {
    for (const e of lista) {
      const o = donos.get(e.target);
      if (!o) continue;
      const antes = o.visivel;
      o.visivel = e.isIntersecting;
      if (o.visivel && !antes) { o.ultimo = 0; o.sujo = true; acordar(); }
    }
  }, { rootMargin: `${MARGEM}px` }) : null;

/* ---------- entrada pública ---------- */

export function montar(canvas, opcoes = {}) {
  const {
    forma = '', cor = '#555', corInerte = '#9a9a9a', vida = 1,
    semente = forma || 'plantao', detalhe = 'mini', interativo = false,
  } = opcoes;
  const numero = numeroDaSemente(semente);
  const rng = sorteador(numero ^ 0x5bd1e995);
  const o = {
    canvas, ctx: canvas.getContext('2d'), detalhe, semente: numero,
    vida: limitar(+vida || 0),
    cor: lerCor(cor, canvas), inerte: lerCor(corInerte, canvas),
    fases: [rng() * TAU, rng() * TAU, rng() * TAU],
    tempo: 4 + rng() * 14,
    intervalo: detalhe === 'cheio' ? 15 : 31,
    atraso: rng() * 30,
    ultimo: 0, dpr: 1, visivel: typeof IntersectionObserver !== 'function', sujo: true,
    partes: [], nucleos: [], ordem: [], tintas: new Array(NIVEIS_TOM),
    transicao: null, pulso: null,
    dedoX: 0, dedoY: 0, alvoX: 0, alvoY: 0, embaloX: 0, embaloY: 0, segurando: false,
  };
  trocarForma(o, forma);

  const ouvintes = new AbortController();
  if (interativo) {
    const op = { signal: ouvintes.signal };
    canvas.style.touchAction = 'pan-y';
    let px = 0, py = 0, quando = 0;
    canvas.addEventListener('pointerdown', (ev) => {
      if (parado()) return;
      o.segurando = true; px = ev.clientX; py = ev.clientY; quando = ev.timeStamp;
      o.embaloX = o.embaloY = 0;
      try { canvas.setPointerCapture(ev.pointerId); } catch { /* ponteiro já solto */ }
    }, op);
    canvas.addEventListener('pointermove', (ev) => {
      const lado = Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
      if (!o.segurando) {
        if (ev.pointerType !== 'mouse') return;
        const r = canvas.getBoundingClientRect();
        o.alvoY = ((ev.clientX - r.left) / r.width - 0.5) * 0.5;
        o.alvoX = ((ev.clientY - r.top) / r.height - 0.5) * 0.35;
        return;
      }
      const dy = ((ev.clientX - px) / lado) * 2.6, dx = ((ev.clientY - py) / lado) * 2.2;
      const dt = Math.max(8, ev.timeStamp - quando) / 1000;
      o.dedoY += dy;
      o.dedoX = limitar(o.dedoX + dx, -1.3, 1.3);
      o.embaloY = o.embaloY * 0.6 + limitar(dy / dt, -7, 7) * 0.4;
      o.embaloX = o.embaloX * 0.6 + limitar(dx / dt, -4, 4) * 0.25;
      px = ev.clientX; py = ev.clientY; quando = ev.timeStamp;
    }, op);
    const soltar = (ev) => {
      if (o.segurando && ev.timeStamp - quando > 90) o.embaloX = o.embaloY = 0;
      o.segurando = false;
    };
    for (const nome of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(nome, soltar, op);
    }
    canvas.addEventListener('pointerleave', () => { o.alvoX = o.alvoY = 0; }, op);
  }

  vivos.add(o);
  donos.set(canvas, o);
  if (tamanhos) tamanhos.observe(canvas); else medir([o]);
  presencas?.observe(canvas);
  acordar();

  return {
    definir(novo = {}) {
      const agora = performance.now();
      const e = estadoEm(o, agora);
      const de = { vida: e.vida, cor: e.cor, inerte: e.inerte };
      const pendente = o.transicao?.forma;
      const alvo = novo.forma !== undefined ? novo.forma : pendente;
      if (novo.vida !== undefined) o.vida = limitar(+novo.vida || 0);
      if (novo.cor) o.cor = lerCor(novo.cor, canvas);
      if (novo.corInerte) o.inerte = lerCor(novo.corInerte, canvas);
      const muda = alvo !== undefined && alvo !== o.idForma;
      if (parado()) {
        if (muda) trocarForma(o, alvo);
        o.transicao = null;
      } else {
        o.transicao = { inicio: agora, dura: muda ? DURACAO * 1.5 : DURACAO, ...de, forma: muda ? alvo : null };
      }
      o.sujo = true;
      acordar();
    },
    pulsar(tom) {
      if (parado()) return;
      o.pulso = { tom: tom === 'errado' ? 'errado' : 'certo', inicio: performance.now() };
      acordar();
    },
    destruir() {
      vivos.delete(o);
      atrasados.delete(o);
      donos.delete(canvas);
      tamanhos?.unobserve(canvas);
      presencas?.unobserve(canvas);
      ouvintes.abort();
      if (!vivos.size && pedido) { cancelAnimationFrame(pedido); pedido = 0; }
    },
    // só para testes: desenha na hora, com o tempo da forma em segundos
    desenhar(t) {
      if (t !== undefined) o.tempo = t;
      medir([o]);
      desenhar(o, performance.now());
    },
  };
}
