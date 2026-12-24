// Ciclo trigonométrico: seno e cosseno são as coordenadas do ponto; o gráfico é o ciclo desenrolado.
import { criarLab, num, linha, texto } from "./base.js";

const NOTAVEIS = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360];
const EXATO = { 0: "0", 30: "1/2", 45: "√2/2", 60: "√3/2", 90: "1" };
const EXATO_TG = { 0: "0", 30: "√3/3", 45: "1", 60: "√3" };

export function razoes(g) {
  const t = (g * Math.PI) / 180;
  const limpo = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
  const sen = limpo(Math.sin(t)), cos = limpo(Math.cos(t));
  return { sen, cos, tg: cos === 0 ? NaN : sen / cos };
}

export function quadrante(g) {
  const a = ((g % 360) + 360) % 360;
  return a % 90 === 0 ? 0 : Math.floor(a / 90) + 1;
}

// Valor exato de um ângulo notável, ou null.
export function exato(g, qual) {
  const a = ((g % 360) + 360) % 360, r = razoes(a);
  let ref = a % 180;
  if (ref > 90) ref = 180 - ref; // redução ao 1º quadrante
  const v = r[qual];
  if (qual === "tg" && Number.isNaN(v)) return null;
  const t = qual === "sen" ? EXATO[ref] : qual === "cos" ? EXATO[90 - ref] : EXATO_TG[ref];
  return t === undefined ? null : (v < 0 ? "−" : "") + t;
}

function mdc(a, b) { return b ? mdc(b, a % b) : a; }
export function radianos(g) {
  if (g === 0) return "0 rad";
  const d = mdc(g, 180), n = g / d, m = 180 / d;
  if (m > 12) return num((g * Math.PI) / 180, 2, true) + " rad";
  return (n === 1 ? "" : n) + "π" + (m === 1 ? "" : "/" + m) + " rad";
}

export function montar(elemento) {
  let g = 30, qual = "sen";
  let geo = { cx: 0, cy: 0, R: 1 };

  const lab = criarLab(elemento, {
    rotulo: "Ciclo trigonométrico e gráfico da função escolhida",
    altura: (w) => (w < 480 ? 430 : 360),
    desenhar(w, h) {
      const largo = w >= 480;
      const R = largo ? Math.min(118, w * 0.2) : 104;
      const cx = largo ? R + 26 : w / 2, cy = largo ? h / 2 : R + 28;
      geo = { cx, cy, R };
      const { sen, cos, tg } = razoes(g), px = cx + R * cos, py = cy - R * sen;
      const cl = (q) => (q === qual ? "l-cor forte" : "l-tinta");

      let s = linha(cx - R - 18, cy, cx + R + 18, cy, "l-traco") + linha(cx, cy - R - 18, cx, cy + R + 18, "l-traco");
      s += `<circle class="l-tinta2" cx="${cx}" cy="${cy}" r="${R}"/>`;
      for (const n of NOTAVEIS) {
        const c = Math.cos((n * Math.PI) / 180), d = Math.sin((n * Math.PI) / 180);
        s += linha(cx + (R - 3) * c, cy - (R - 3) * d, cx + (R + 3) * c, cy - (R + 3) * d, "l-tinta2");
      }
      // arco percorrido
      const ra = 22;
      if (g > 0 && g < 360) s += `<path class="l-tinta" d="M${cx + ra} ${cy}A${ra} ${ra} 0 ${g > 180 ? 1 : 0} 0 ${cx + ra * cos} ${cy - ra * sen}"/>`;
      s += linha(cx, cy, px, py, "l-tinta");
      s += linha(px, py, px, cy, "l-tinta2 tracejada") + linha(px, py, cx, py, "l-tinta2 tracejada");
      // seno no eixo vertical, cosseno no horizontal
      s += linha(cx, cy, px, cy, cl("cos")) + linha(cx, cy, cx, py, cl("sen"));
      if (qual === "sen" && Math.abs(sen) > 0.2) s += texto(cx + (cos >= 0 ? -8 : 8), (cy + py) / 2 + 5, "sen", cos >= 0 ? "end" : "start", "t-cor");
      if (qual === "cos" && Math.abs(cos) > 0.2) s += texto((cx + px) / 2, cy + (sen >= 0 ? 19 : -9), "cos", "middle", "t-cor");
      if (qual === "tg") {
        s += linha(cx + R, cy - R - 24, cx + R, cy + R + 24, "l-tinta2");
        if (!Number.isNaN(tg)) {
          const lim = (R + 24) / R, v = Math.max(-lim, Math.min(lim, tg));
          s += linha(cos > 0 ? px : cx, cos > 0 ? py : cy, cx + (R * v) / tg || cx + R, cy - R * v, "l-tinta2 tracejada");
          s += linha(cx + R, cy, cx + R, cy - R * v, "l-cor forte");
          if (Math.abs(tg) > 0.25) s += texto(cx + R + 8, cy - (R * v) / 2 + 5, "tg", "start", "t-cor");
        }
      }

      // gráfico
      const gx = largo ? cx + R + 62 : 30, gd = w - 12, gy = largo ? cy : cy + R + 100, A = largo ? R : 52;
      const topo = qual === "tg" ? 2.5 : 1, X = (a) => gx + (a / 360) * (gd - gx), Y = (v) => gy - (v / topo) * A;
      s += linha(gx, gy, gd, gy, "l-tinta2") + linha(gx, gy - A - 8, gx, gy + A + 8, "l-tinta2");
      for (const a of [90, 180, 270, 360]) s += linha(X(a), gy - 3, X(a), gy + 3, "l-tinta2");
      for (const a of [180, 360]) s += texto(X(a) + (a === 360 ? 0 : 6), qual === "tg" && a === 180 ? gy + 19 : gy - 8, a + "°", a === 360 ? "end" : "start", "t-halo");
      s += texto(gx - 6, Y(1) + 5, "1", "end") + texto(gx - 6, Y(-1) + 5, "−1", "end");
      const trechos = (ate) => {
        let d = "", solto = true;
        for (let a = 0; a <= ate; a += 1) {
          const v = razoes(a)[qual];
          if (Number.isNaN(v) || Math.abs(v) > topo * 1.08) { solto = true; continue; }
          d += (solto ? "M" : "L") + X(a).toFixed(1) + " " + Y(v).toFixed(1);
          solto = false;
        }
        return d;
      };
      s += `<path class="l-traco grosso" d="${trechos(360)}"/>`;
      if (g > 0) s += `<path class="l-cor grosso" d="${trechos(g)}"/>`;
      const v = razoes(g)[qual];
      if (!Number.isNaN(v) && Math.abs(v) <= topo * 1.08) {
        s += linha(X(g), gy, X(g), Y(v), "l-cor") + `<circle class="f-cor" cx="${X(g)}" cy="${Y(v)}" r="4.5"/>`;
        if (largo && qual === "sen") s += linha(px, py, X(g), Y(v), "l-tinta2 tracejada");
      }
      return s;
    },
  });

  lab.alca({
    rotulo: "Ângulo no ciclo, em graus",
    estado() {
      const r = razoes(g);
      return { x: geo.cx + geo.R * r.cos, y: geo.cy - geo.R * r.sen, agora: g, min: 0, max: 360, texto: `${g} ${g === 1 ? "grau" : "graus"}` };
    },
    mover(x, y) {
      let a = (Math.atan2(geo.cy - y, x - geo.cx) * 180) / Math.PI;
      if (a < 0) a += 360;
      const perto = NOTAVEIS.find((n) => Math.abs(n - a) <= 2.5);
      a = perto ?? Math.round(a);
      if ((a === 0 || a === 360)) a = g > 180 ? 360 : 0;
      g = a;
      mudou();
    },
    tecla(dx, dy) { g = (((g + dx + dy) % 360) + 360) % 360; mudou(); },
    extremo(e) { g = e < 0 ? 0 : 360; mudou(); },
    dica: [14, -22, "start"],
  });

  lab.valores([["ang", "Ângulo"], ["sen", "Seno"], ["cos", "Cosseno"], ["tg", "Tangente"]]);

  const escrever = (q) => {
    const v = razoes(g)[q], e = exato(g, q);
    if (Number.isNaN(v)) return "não existe";
    if (!e) return num(v, 2, true);
    return /[√/]/.test(e) ? `${e} ≈ ${num(v, 2, true)}` : e;
  };

  function mudou() {
    const r = razoes(g), q = quadrante(g);
    lab.valor("ang", `${g}° = ${radianos(g)}`);
    for (const k of ["sen", "cos", "tg"]) lab.valor(k, escrever(k));
    const sinal = (v) => (v > 0 ? "positivo" : "negativo");
    let t;
    if (q) {
      const ref = q === 1 ? g : q === 2 ? 180 - g : q === 3 ? g - 180 : 360 - g;
      t = q === 1 ? "1º quadrante: seno, cosseno e tangente positivos."
        : `${q}º quadrante: seno ${sinal(r.sen)}, cosseno ${sinal(r.cos)}. São os valores de ${ref}°, com esses sinais.`;
    } else if (r.cos === 0) t = "Ponto no eixo vertical: cosseno zero, e a tangente não existe.";
    else t = "Ponto no eixo horizontal: seno zero, tangente zero.";
    lab.frase(t);
    lab.pintar();
  }

  lab.opcoes({
    nome: "Função", itens: [["sen", "Seno"], ["cos", "Cosseno"], ["tg", "Tangente"]], valor: qual,
    aoMudar(q) { qual = q; mudou(); },
  });

  mudou();
  return () => lab.destruir();
}
