// Plano inclinado: o bloco só desliza quando mg·sen θ passa do atrito máximo μ·N. A massa não decide.
import { criarLab, num, limitar, linha, texto, seta } from "./base.js";

export const G = 10;

// Mesmo μ para o atrito estático máximo e o cinético. Forças em newtons, ângulo em graus.
// Em movimento o atrito é sempre μ·N, mesmo abaixo do ângulo limite: aí a aceleração sai negativa.
export function forcas(graus, mu, massa, emMovimento = false) {
  const t = (graus * Math.PI) / 180, peso = massa * G;
  const px = peso * Math.sin(t), normal = peso * Math.cos(t), atritoMax = mu * normal;
  const parado = !emMovimento && px <= atritoMax + 1e-9;
  return {
    peso, px, normal, atritoMax, parado,
    atrito: parado ? px : atritoMax,
    aceleracao: parado ? 0 : (px - atritoMax) / massa,
    limite: (Math.atan(mu) * 180) / Math.PI,
  };
}

const TOPO = 1.85, FIM = 0.95, COMPRIMENTO = 2.6; // metros ao longo da rampa
const AMAX = 50;

export function montar(elemento) {
  let ang = 20, mu = 0.5, massa = 5, s = TOPO, vel = 0;
  let geo = { ox: 0, oy: 0, L: 1 };

  const lab = criarLab(elemento, {
    rotulo: "Bloco sobre um plano inclinado com as forças desenhadas",
    altura: (w) => (w < 480 ? Math.min(w, 380) + 14 : 490),
    desenhar(w, h) {
      const ox = 14, oy = h - (w < 480 ? 96 : 150), L = Math.min(w - 44, (oy - 34) / Math.sin((AMAX * Math.PI) / 180));
      geo = { ox, oy, L };
      const t = (ang * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t), m = L / COMPRIMENTO;
      const f = forcas(ang, mu, massa, vel > 0);
      const at = (d, alto = 0) => [ox + d * c - alto * sn, oy - d * sn - alto * c]; // d ao longo, alto perpendicular
      const [tx, ty] = at(L);

      let o = `<path class="f-celula" d="M${ox} ${oy}L${tx} ${ty}V${oy}Z"/>`;
      o += linha(ox, oy, Math.max(ox + L * 0.62, tx), oy, "l-tinta2") + linha(tx, ty, tx, oy, "l-tinta2");
      // ângulo limite
      if (f.limite <= AMAX) {
        const l = (f.limite * Math.PI) / 180, a = L * 1.0;
        o += linha(ox + a * 0.3 * Math.cos(l), oy - a * 0.3 * Math.sin(l), ox + a * Math.cos(l), oy - a * Math.sin(l), "l-tinta2 tracejada");
      }
      o += linha(ox, oy, tx, ty, "l-tinta grosso");
      const ra = 44;
      if (ang > 0) o += `<path class="l-tinta" d="M${ox + ra} ${oy}A${ra} ${ra} 0 0 0 ${ox + ra * c} ${oy - ra * sn}"/>`;
      o += texto(tx, oy + 34, `θ = ${num(ang, 0)}°`, "end");

      // bloco
      const B = w < 480 ? 40 : 52, d = s * m;
      // batente onde o bloco para
      const pe0 = FIM * m - B / 2 - 2;
      o += linha(...at(pe0), ...at(pe0, 13), "l-tinta grosso");
      const cantos = [at(d - B / 2), at(d + B / 2), at(d + B / 2, B * 0.7), at(d - B / 2, B * 0.7)];
      o += `<path class="f-bloco" d="M${cantos.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}Z"/>`;

      // forças em escala única
      const k = (w < 480 ? 104 : 165) / 80, cg = at(d, B * 0.35);
      const fx = (n, sinal) => [cg[0] + sinal * n * k * c, cg[1] - sinal * n * k * sn];
      const fora = ([x, y]) => [x - sn * (B * 0.35 + 9), y - c * (B * 0.35 + 9) + 3 * sn];
      const pe = [cg[0], cg[1] + f.peso * k];
      const no = [cg[0] - f.normal * k * sn, cg[1] - f.normal * k * c];
      o += seta(...cg, ...pe, "l-tinta") + texto(pe[0] + 9, Math.min(pe[1] + 2, h - 6), "P", "start", "t-halo");
      o += seta(...cg, ...no, "l-tinta") + texto(no[0] + 8, no[1] - 1, "N", "start", "t-halo");
      if (f.px > 0.5) {
        const p = fx(f.px, -1);
        o += seta(...cg, ...p, "l-cor grosso") + texto(Math.max(54, fora(p)[0]), fora(p)[1], "P·sen θ", "end", "t-cor t-halo");
      }
      if (f.atrito > 0.5) {
        const a = fx(f.atrito, 1);
        const [ax, ay] = fora(a); // com o plano bem inclinado, a ponta encosta no alto da figura
        o += seta(...cg, ...a, "l-tinta grosso") + texto(ax, Math.max(14, ay), "atrito", "start", "t-forte t-halo");
      }
      o += `<circle class="f-tinta" cx="${cg[0].toFixed(1)}" cy="${cg[1].toFixed(1)}" r="2.5"/>`;
      return o;
    },
  });

  lab.alca({
    rotulo: "Inclinação do plano, em graus",
    estado() {
      const t = (ang * Math.PI) / 180;
      return { x: geo.ox + geo.L * Math.cos(t), y: geo.oy - geo.L * Math.sin(t), agora: ang, min: 0, max: AMAX, texto: num(ang, 0) + (ang === 1 ? " grau" : " graus") };
    },
    mover(x, y) { fixar((Math.atan2(geo.oy - y, x - geo.ox) * 180) / Math.PI); },
    tecla(dx, dy) { fixar(ang + dx + dy); },
    extremo(e) { fixar(e < 0 ? 0 : AMAX); },
    dica: [14, -46, "end"],
  });
  function fixar(a) { ang = limitar(Math.round(a), 0, AMAX); mudou(); }

  lab.legenda(`<svg width="26" height="10" aria-hidden="true"><path class="l-tinta2 tracejada" d="M1 5H25"/></svg>ângulo limite, em que tg θ = μ`);
  lab.valores([["px", "P·sen θ"], ["max", "Atrito máximo"], ["a", "Aceleração"], ["lim", "Ângulo limite"]]);

  const noFim = () => s <= FIM + 1e-6;
  const andando = () => !noFim() && (vel > 0 || !forcas(ang, mu, massa).parado);

  function relatar() {
    const f = forcas(ang, mu, massa, vel > 0);
    lab.valor("px", num(f.px, 1, true) + " N");
    lab.valor("max", num(f.atritoMax, 1, true) + " N");
    lab.valor("a", num(f.aceleracao, 1, true) + " m/s²");
    lab.valor("lim", num(f.limite, 0) + "°");
    lab.frase(ang === 0 && !vel ? "No plano horizontal nada puxa o bloco para o lado: o atrito é zero."
      : f.parado ? "Parado: o atrito cresce até igualar P·sen θ, sem passar do máximo."
      : f.aceleracao < -1e-9 ? "Freando: o atrito passou de P·sen θ."
      : mu === 0 ? "Sem atrito, desliza com g·sen θ. Troque a massa: a aceleração não muda."
      : "Desliza: P·sen θ passou do atrito máximo. Troque a massa: a aceleração é a mesma.");
  }
  function mudou() {
    if (noFim()) { s = TOPO; vel = 0; }
    relatar();
    lab.pintar();
    lab.acordar();
  }

  lab.deslizador({
    nome: "Coeficiente de atrito μ", min: 0, max: 1, passo: 0.05, valor: mu, formato: (x) => num(x, 2, true),
    aoMudar(x) { mu = x; mudou(); },
  });
  lab.deslizador({
    nome: "Massa", min: 2, max: 8, passo: 0.5, valor: massa, formato: (x) => num(x, 1, true) + " kg",
    aoMudar(x) { massa = x; mudou(); },
  });
  lab.botao({ nome: "Soltar do alto", aoClicar() { s = TOPO; vel = 0; mudou(); } });

  lab.animar((dt) => {
    if (!andando()) { vel = 0; return false; }
    const t = (ang * Math.PI) / 180;
    // se θ cair abaixo do limite, o bloco freia até parar
    vel = Math.max(0, vel + G * (Math.sin(t) - mu * Math.cos(t)) * dt);
    s = Math.max(FIM, s - vel * dt);
    if (noFim()) vel = 0;
    const segue = andando();
    if (!segue) relatar(); // parou: o painel deixa de dizer que freia
    return segue;
  });

  mudou();
  return () => lab.destruir();
}
