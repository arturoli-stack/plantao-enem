// Lente convergente delgada: 1/f = 1/p + 1/p'. A posição do objeto decide o tipo de imagem.
import { criarLab, num, limitar, passo, linha, texto, seta } from "./base.js";

export function imagem(p, f) {
  if (Math.abs(p - f) < 1e-9) return { pl: Infinity, aumento: Infinity, tipo: "impropria" };
  const pl = (p * f) / (p - f);
  return { pl, aumento: -pl / p, tipo: pl > 0 ? "real" : "virtual" };
}

const PMIN = 2, PMAX = 40;

export function montar(elemento) {
  let p = 30, f = 10;
  let geo = { x0: 0, k: 1, y0: 0, H: 1 };

  const lab = criarLab(elemento, {
    rotulo: "Objeto, lente convergente, raios de luz e imagem",
    altura: (w) => (w < 480 ? 280 : 380),
    desenhar(w, h) {
      const k = (w - 20) / 76, x0 = 14 + PMAX * k, y0 = h * 0.47, H = w < 480 ? 40 : 58;
      geo = { x0, k, y0, H };
      const X = (c) => x0 + c * k, im = imagem(p, f), alto = h * 0.4;
      let s = linha(0, y0, w, y0, "l-tinta2");
      // lente
      const b = w < 480 ? 9 : 13;
      s += `<path class="f-lente" d="M${x0} ${y0 - alto}Q${x0 + b * 2} ${y0} ${x0} ${y0 + alto}Q${x0 - b * 2} ${y0} ${x0} ${y0 - alto}Z"/>`;
      // focos
      const focos = [[-f, "F"], [f, "F′"], [-2 * f, "2F"], [2 * f, "2F′"]];
      for (const [c] of focos) {
        s += linha(X(c), y0 - 4, X(c), y0 + 4, "l-tinta");
      }
      // raios que saem da ponta do objeto
      const xo = X(-p), yo = y0 - H, inclF = H / (f * k), inclC = H / (p * k), xfim = w;
      s += `<path class="l-cor" d="M${xo} ${yo}H${x0}L${xfim} ${yo + inclF * (xfim - x0)}M${xo} ${yo}L${xfim} ${y0 + inclC * (xfim - x0)}"/>`;
      if (im.tipo === "virtual") {
        const xi = X(im.pl), yi = y0 - H * im.aumento;
        s += `<path class="l-cor tracejada" d="M${x0} ${yo}L${xi} ${yi}L${xo} ${yo}"/>`;
      }
      // objeto e imagem
      s += seta(xo, y0, xo, yo, "l-tinta grosso", 10);
      if (Number.isFinite(im.pl)) {
        const xi = X(im.pl), yi = y0 - H * im.aumento;
        if (xi > -5 && xi < w + 5) {
          s += im.tipo === "real" ? seta(xi, y0, xi, yi, "l-cor grosso", 10) : linha(xi, y0, xi, yi, "l-cor grosso tracejada") + `<path class="l-cor grosso" d="M${xi - 5} ${yi + 10}L${xi} ${yi}L${xi + 5} ${yi + 10}"/>`;
          // acima do eixo fica livre depois de F′, então a imagem real é nomeada ali
          if (im.tipo === "real") s += texto(xi > w - 54 ? Math.min(xi + 4, w - 2) : xi - 4, y0 - 10, "imagem", xi > w - 54 ? "end" : "start", "t-cor t-halo");
          else if (yi > 22) s += texto(limitar(xi, 28, w - 28), yi - 9, "imagem", "middle", "t-cor t-halo");
        }
      }
      for (const [c, r] of focos) s += texto(X(c), y0 + 32, r, "middle", "t-halo");
      return s;
    },
  });

  lab.alca({
    rotulo: "Distância do objeto à lente, em centímetros",
    estado: () => ({ x: geo.x0 - p * geo.k, y: geo.y0, agora: p, min: PMIN, max: PMAX, texto: num(p, 1) + " cm" }),
    mover(x) {
      let v = (geo.x0 - x) / geo.k;
      for (const alvo of [f, 2 * f]) if (Math.abs(v - alvo) < 0.7) v = alvo;
      fixar(v);
    },
    tecla(dx, dy) { fixar(p - (dx + dy) * 0.5); },
    extremo(e) { fixar(e < 0 ? PMAX : PMIN); },
    dica: [0, 52, "middle"],
  });
  function fixar(v) { p = limitar(passo(v, 0.5), PMIN, PMAX); mudou(); }

  lab.valores([["p", "Objeto, p"], ["pl", "Imagem, p′"], ["a", "Aumento, A"], ["tipo", "Imagem"]]);

  function mudou() {
    const im = imagem(p, f);
    lab.valor("p", num(p, 1) + " cm");
    lab.valor("pl", im.tipo === "impropria" ? "no infinito" : num(im.pl, 1) + " cm");
    lab.valor("a", im.tipo === "impropria" ? "não há" : num(im.aumento, 2) + "×");
    lab.valor("tipo", { real: "real, invertida", virtual: "virtual, direita", impropria: "imprópria" }[im.tipo]);
    lab.frase(p > 2 * f ? "Além de 2F: imagem invertida e menor. É o que a câmera e o olho fazem."
      : p === 2 * f ? "Em cima de 2F: imagem invertida, do mesmo tamanho e à mesma distância."
      : p > f ? "Entre F e 2F: imagem invertida e maior. É assim que o projetor funciona."
      : p === f ? "Em cima de F: os raios saem paralelos e não se cruzam. Não há imagem."
      : "Entre F e a lente: os raios se abrem e só os prolongamentos se cruzam. É a lupa.");
    lab.pintar();
  }

  lab.deslizador({
    nome: "Distância focal f", min: 6, max: 16, passo: 1, valor: f, formato: (x) => num(x, 0) + " cm",
    aoMudar(x) { f = x; mudou(); },
  });

  mudou();
  return () => lab.destruir();
}
