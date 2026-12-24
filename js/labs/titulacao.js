// Titulação de 25 mL de ácido 0,10 mol/L com NaOH 0,10 mol/L, a 25 °C.
import { criarLab, num, limitar, passo, linha, texto, caminho } from "./base.js";

export const VA = 25, CONC = 0.1, KW = 1e-14, KA = 1.8e-5; // Ka do ácido acético

// Balanço de cargas exato: [H+] + [Na+] = [OH−] + [A−]. Resolvido por bisseção no pH.
export function pH(vb, acido) {
  const vt = VA + vb, na = (CONC * vb) / vt, ca = (CONC * VA) / vt;
  let a = 0, b = 14;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2, H = 10 ** -m;
    const anion = acido === "forte" ? ca : (ca * KA) / (KA + H);
    if (H + na - KW / H - anion > 0) a = m; else b = m;
  }
  return (a + b) / 2;
}

const VMAX = 50;
// Fenolftaleína: incolor abaixo de 8,2 e rosa cheio a partir de 10.
export const corDoIndicador = (p) => limitar((p - 8.2) / 1.8, 0, 1);

export function montar(elemento) {
  let vb = 0, acido = "forte", ds;
  let geo = { gx: 0, gd: 1, gt: 0, gb: 1 };
  const X = (v) => geo.gx + (v / VMAX) * (geo.gd - geo.gx);
  const Y = (p) => geo.gb - (p / 14) * (geo.gb - geo.gt);

  const lab = criarLab(elemento, {
    rotulo: "Bureta, frasco e curva de pH pelo volume de base",
    altura: (w) => (w < 480 ? 310 : 390),
    desenhar(w, h) {
      const largo = w >= 480;
      const cg = largo ? 150 : 84, bx = cg / 2 - (largo ? 14 : 4);
      geo = { gx: cg + 26, gd: w - 14, gt: 26, gb: h - 40 };
      const { gx, gd, gt, gb } = geo, p = pH(vb, acido);

      // bureta
      const b1 = 10, b2 = h * 0.47, meia = largo ? 8 : 7;
      const nivel = b1 + 8 + (vb / VMAX) * (b2 - b1 - 26);
      let s = `<rect class="f-cor claro" x="${bx - meia}" y="${nivel}" width="${meia * 2}" height="${b2 - nivel}"/>`;
      s += `<path class="l-tinta" d="M${bx - meia} ${b1}V${b2}L${bx - 2} ${b2 + 9}V${b2 + 26}M${bx + meia} ${b1}V${b2}L${bx + 2} ${b2 + 9}V${b2 + 26}M${bx - 9} ${b2 + 14}H${bx + 9}"/>`;
      s += linha(bx - meia, nivel, bx + meia, nivel, "l-cor");
      for (let i = 0; i <= 5; i++) s += linha(bx + meia - 5, b1 + 8 + (i / 5) * (b2 - b1 - 26), bx + meia, b1 + 8 + (i / 5) * (b2 - b1 - 26), "l-tinta2");
      // erlenmeyer
      const f1 = b2 + 38, f2 = h - 12, R = largo ? 46 : 33, g = 9;
      const corte = f2 - (f2 - f1) * (0.34 + 0.24 * (vb / VMAX));
      const ombro = f1 + (f2 - f1) * 0.24;
      const larg = (y) => g + (R - g) * limitar((y - ombro) / (f2 - ombro), 0, 1);
      const liq = `M${bx - larg(corte)} ${corte}L${bx - R + 1} ${f2 - 5}Q${bx - R} ${f2} ${bx - R + 7} ${f2}H${bx + R - 7}Q${bx + R} ${f2} ${bx + R - 1} ${f2 - 5}L${bx + larg(corte)} ${corte}Z`;
      s += `<path class="f-agua" d="${liq}"/><path class="f-indicador" style="opacity:${(corDoIndicador(p) * 0.75).toFixed(3)}" d="${liq}"/>`;
      s += linha(bx - larg(corte), corte, bx + larg(corte), corte, "l-tinta2");
      s += `<path class="l-tinta" d="M${bx - g - 3} ${f1}H${bx + g + 3}M${bx - g} ${f1}V${ombro}L${bx - R + 1} ${f2 - 5}Q${bx - R} ${f2} ${bx - R + 7} ${f2}H${bx + R - 7}Q${bx + R} ${f2} ${bx + R - 1} ${f2 - 5}L${bx + g} ${ombro}V${f1}"/>`;

      // eixos
      s += `<path class="l-tinta2" d="M${gx} ${gt - 8}V${gb}H${gd + 6}"/>`;
      for (const v of [0, 7, 14]) s += linha(gx - 4, Y(v), gx, Y(v), "l-tinta2") + texto(gx - 8, Y(v) + 5, v, "end");
      s += linha(gx, Y(7), gd, Y(7), "l-traco") + texto(gx + 8, gt - 8, "pH");
      s += texto(X(25), gb + 20, "25", "middle") + texto(gd + 6, gb + 20, largo ? "NaOH (mL)" : "mL", "end") + linha(X(25), gb, X(25), gb + 4, "l-tinta2");
      // equivalência
      s += linha(X(25), gt, X(25), gb, "l-tinta2 tracejada");
      // Ao lado da linha; onde não cabe, acima dela, para nem a linha nem a curva riscarem a palavra.
      s += X(25) + 100 < w ? texto(X(25) + 8, Y(3), "equivalência", "start", "t-halo") : texto(w - 2, gt - 12, "equivalência", "end");
      // curva inteira apagada e a parte já percorrida em cor
      const vs = [];
      for (let v = 0; v <= VMAX + 1e-9; v += Math.abs(v - 25) < 1.99 ? 0.05 : 0.5) vs.push(v);
      const ponto = (v) => [X(v), Y(pH(v, acido))];
      s += `<path class="l-traco grosso" d="${caminho(vs.map(ponto))}"/>`;
      if (vb > 0) s += `<path class="l-cor grosso" d="${caminho([...vs.filter((v) => v < vb), vb].map(ponto))}"/>`;
      return s;
    },
  });

  function fixar(v, ima) {
    v = limitar(passo(v, 0.1), 0, VMAX);
    if (ima && Math.abs(v - VA) < 0.35) v = VA;
    vb = v;
    ds.definir(vb);
    mudou();
  }
  lab.alca({
    rotulo: "Volume de base, em mililitros",
    estado: () => ({ x: X(vb), y: Y(pH(vb, acido)), agora: vb, min: 0, max: VMAX, texto: `${num(vb, 1)} mL, pH ${num(pH(vb, acido), 1)}` }),
    mover(x) { fixar(((x - geo.gx) / (geo.gd - geo.gx)) * VMAX, true); },
    tecla(dx, dy) { fixar(vb + (dx + dy) * 0.5); },
    extremo(e) { fixar(e < 0 ? 0 : VMAX); },
  });

  lab.valores([["ph", "pH"], ["resta", "Sobra"], ["ind", "Fenolftaleína"]]);

  function mudou() {
    const p = pH(vb, acido), dif = (VA - vb) * CONC; // mmol
    lab.valor("ph", num(p, 1, true));
    lab.valor("resta", Math.abs(dif) < 1e-9 ? "só sal e água" : `${num(Math.abs(dif))} mmol`, Math.abs(dif) < 1e-9 ? "Sobra" : dif > 0 ? "Ácido que sobra" : "Base em excesso");
    const c = corDoIndicador(p);
    lab.valor("ind", c === 0 ? "incolor" : c < 1 ? "rosa claro" : "rosa");
    let t;
    if (vb === 0) t = acido === "forte" ? "Só o ácido: todo ionizado, pH 1." : "Só o ácido: pouco ionizado, por isso o pH não chega a 1.";
    else if (Math.abs(dif) < 1e-9) t = acido === "forte" ? "Equivalência: mols iguais e pH 7, porque o sal não hidrolisa." : "Equivalência: mols iguais, mas pH acima de 7, porque o acetato é uma base fraca.";
    else if (acido === "fraco" && Math.abs(vb - 12.5) < 0.05) t = "Metade neutralizada: pH igual ao pKa. É aqui que o tampão funciona melhor.";
    else if (Math.abs(vb - VA) <= 1) t = "Uma gota aqui muda muito o pH: quase não sobra ácido nem base.";
    else if (vb < VA) t = acido === "forte" ? "Ainda sobra ácido. O pH sobe devagar." : "Ácido e acetato juntos formam um tampão: o pH quase não anda.";
    else t = "A base está em excesso. A curva é quase a mesma para os dois ácidos.";
    lab.frase(t);
    lab.pintar();
  }

  ds = lab.deslizador({
    nome: "NaOH 0,10 mol/L", min: 0, max: VMAX, passo: 0.1, valor: vb, formato: (x) => num(x, 1, true) + " mL",
    aoMudar(x) { vb = passo(x, 0.1); mudou(); },
  });
  lab.opcoes({
    nome: "25 mL de ácido 0,10 mol/L", itens: [["forte", "HCl, forte"], ["fraco", "Acético, fraco"]], valor: acido,
    aoMudar(a) { acido = a; mudou(); },
  });

  vb = 15;
  ds.definir(vb);
  mudou();
  return () => lab.destruir();
}
