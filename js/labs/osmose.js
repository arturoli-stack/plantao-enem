// Osmose: a água atravessa a membrana até igualar as concentrações (ou até a parede segurar).
import { criarLab, num, sorteador, limitar, pontos, seta, caminho } from "./base.js";

export const C_CELULA = 0.3;    // mol de partículas por litro, dentro da célula no início
export const FIXO = 0.2;        // fração do volume que não é água livre
export const V_ROMPE = 1.6;     // volume relativo em que a membrana animal rompe
const RT = 24.5;                // L·atm/mol a 25 °C
const RIGIDEZ = 80;             // atm por unidade de aumento relativo de volume da parede

export const concentracaoInterna = (v) => (C_CELULA * (1 - FIXO)) / (v - FIXO);
export const turgor = (v, tipo) => (tipo === "vegetal" ? Math.max(0, RIGIDEZ * (v - 1)) : 0);
// Positivo: a água entra. Unidade: mol/L equivalente.
export const forcaDaAgua = (v, meio, tipo) => concentracaoInterna(v) - turgor(v, tipo) / RT - meio;

export function equilibrio(meio, tipo) {
  let a = FIXO + 0.01, b = 50;
  if (forcaDaAgua(b, meio, tipo) > 0) return { volume: Infinity, rompe: tipo === "animal", turgor: 0 };
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (forcaDaAgua(m, meio, tipo) > 0) a = m; else b = m;
  }
  return { volume: a, rompe: tipo === "animal" && a > V_ROMPE, turgor: turgor(a, tipo) };
}

const RAZAO = 1.25; // largura/altura da célula vegetal

function areaSuper(n) {
  let s = 0;
  const N = 90;
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) / N) * (Math.PI / 2);
    s += raioSuper(t, n) ** 2;
  }
  return (s / N) * Math.PI; // área com semieixos RAZAO e 1
}
function raioSuper(t, n) {
  return (Math.abs(Math.cos(t) / RAZAO) ** n + Math.abs(Math.sin(t)) ** n) ** (-1 / n);
}

export function montar(elemento) {
  let tipo = "animal", meio = C_CELULA, v = 1, rompida = false, q = 0, tempo = 0;
  const sorte = sorteador(7);
  const N_DENTRO = 22;
  const dentro = Array.from({ length: N_DENTRO }, (_, i) => ({
    u: (i + 0.5) / N_DENTRO, a: i * 2.39996, f: sorte() * 6.28, g: sorte() * 6.28,
  }));
  const fora = Array.from({ length: 900 }, (_, i) => ({ x: (0.5 + (i + 1) * 0.7548776662) % 1, y: (0.5 + (i + 1) * 0.569840291) % 1, f: sorte() * 6.28, g: sorte() * 6.28 }));

  function raio(t, r0) {
    if (tipo === "animal") {
      const r = r0 * Math.sqrt(Math.min(v, V_ROMPE + 0.02));
      const amp = limitar((0.97 - v) * 0.16, 0, 0.085);
      return r * (1 + amp * Math.cos(13 * t)) / Math.sqrt(1 + amp * amp / 2);
    }
    const n = 7 - 4.6 * limitar((1 - v) / 0.35, 0, 1);
    return r0 * Math.sqrt((Math.PI * v) / areaSuper(n)) * raioSuper(t, n);
  }

  const lab = criarLab(elemento, {
    rotulo: "Célula mergulhada em uma solução",
    altura: (w) => (w < 480 ? 290 : 400),
    desenhar(w, h) {
      const cx = w / 2, cy = h / 2;
      const r0 = Math.min(w * 0.225, h * 0.29);
      const passos = 156, borda = [];
      const cacheR = [];
      for (let i = 0; i < passos; i++) {
        const t = (i / passos) * Math.PI * 2, r = raio(t, r0);
        cacheR.push(r);
        borda.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
      const rEm = (t) => cacheR[((Math.round((t / (Math.PI * 2)) * passos) % passos) + passos) % passos];
      const treme = lab.parado ? 0 : 2.2;

      // soluto do meio: densidade proporcional à concentração, na mesma escala do interior
      const k = N_DENTRO / (C_CELULA * (1 - FIXO) * Math.PI * r0 * r0);
      const total = Math.min(fora.length, Math.round(k * meio * w * h));
      const pf = [];
      for (let i = 0; i < total; i++) {
        const p = fora[i];
        const x = 5 + p.x * (w - 10) + treme * Math.sin(tempo * 0.9 + p.f), y = 5 + p.y * (h - 10) + treme * Math.cos(tempo * 0.8 + p.g);
        const d = Math.hypot(x - cx, y - cy);
        if (q > 0.5 || d > rEm(Math.atan2(y - cy, x - cx)) + 7) pf.push([x, y]);
      }

      const rn = r0 * Math.sqrt(FIXO);
      const pd = dentro.map((p) => {
        const t = p.a + (treme ? 0.05 * Math.sin(tempo * 0.5 + p.f) : 0);
        const rm = rEm(t) - 5;
        let r = Math.sqrt((rn + 5) ** 2 + p.u * Math.max(0, rm * rm - (rn + 5) ** 2));
        r *= 1 + q * (0.25 + 0.75 * p.u);
        return [cx + r * Math.cos(t) + treme * Math.sin(tempo + p.g), cy + r * Math.sin(t) + treme * Math.cos(tempo * 1.1 + p.f)];
      });

      let s = pontos(pf, "p-soluto-fora");
      if (tipo === "vegetal") {
        const n = 7, esc = Math.sqrt((Math.PI * Math.max(1, v)) / areaSuper(n)), parede = [];
        for (let i = 0; i < passos; i++) {
          const t = (i / passos) * Math.PI * 2, r = r0 * esc * raioSuper(t, n) + 6;
          parede.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
        }
        s += `<path class="l-parede" d="${caminho(parede)}Z"/>`;
      }
      if (!rompida) {
        s += `<path class="f-celula" d="${caminho(borda)}Z"/><path class="l-cor grosso" d="${caminho(borda)}Z"/>`;
      } else {
        // três pedaços de membrana que se afastam
        for (let j = 0; j < 3; j++) {
          const ini = Math.round((j / 3) * passos) + 4 + Math.round(q * 9), fim = Math.round(((j + 1) / 3) * passos) - 4 - Math.round(q * 9);
          const meioA = ((ini + fim) / 2 / passos) * Math.PI * 2, d = q * 10;
          s += `<path class="l-cor grosso" d="${caminho(borda.slice(ini, fim).map(([x, y]) => [x + d * Math.cos(meioA), y + d * Math.sin(meioA)]))}"/>`;
        }
      }
      s += `<circle class="f-nucleo" cx="${cx}" cy="${cy}" r="${rn.toFixed(1)}"/>`;
      s += pontos(pd, "p-soluto-dentro");

      if (!rompida) {
        const f = forcaDaAgua(v, meio, tipo), forte = Math.abs(f) > 0.012;
        const L = forte ? limitar(14 + Math.abs(f) * 75, 18, 42) : 22;
        for (let i = 0; i < 8; i++) {
          const t = ((i + 0.5) / 8) * Math.PI * 2;
          const uma = (sentido, desl) => {
            const r = rEm(t), tx = -Math.sin(t) * desl, ty = Math.cos(t) * desl;
            const a = r - (sentido * L) / 2, b = r + (sentido * L) / 2;
            s += seta(cx + a * Math.cos(t) + tx, cy + a * Math.sin(t) + ty, cx + b * Math.cos(t) + tx, cy + b * Math.sin(t) + ty, "l-tinta agua", 6);
          };
          if (forte) uma(f > 0 ? -1 : 1, 0);
          else { uma(1, 5.5); uma(-1, -5.5); }
        }
      }
      return s;
    },
  });

  lab.legenda(`<svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="2.5" class="f-cor"/></svg>soluto <svg width="22" height="10" aria-hidden="true"><path class="l-tinta agua" d="M1 5H20M15 2L20 5L15 8"/></svg>água`);
  lab.valores([["dentro", "Dentro"], ["fora", "Fora"], ["volume", "Volume"], ["quarto", "Meio"]]);

  function relatar() {
    const f = forcaDaAgua(v, meio, tipo);
    lab.valor("fora", num(meio, 2, true) + " mol/L");
    lab.valor("dentro", rompida ? "vazou" : num(concentracaoInterna(v), 2, true) + " mol/L");
    lab.valor("volume", rompida ? "rompeu" : num(v * 100, 0) + "%");
    if (tipo === "vegetal") lab.valor("quarto", num(turgor(v, tipo), 1, true) + " atm", "Turgor");
    else {
      // O termo compara o meio com a célula como ela está agora, não com a do começo.
      const dif = meio - (rompida ? C_CELULA : concentracaoInterna(v));
      lab.valor("quarto", dif < -0.012 ? "hipotônico" : dif > 0.012 ? "hipertônico" : "isotônico", "Meio");
    }

    let t;
    if (rompida) t = "Entrou água demais e a membrana rompeu: sem parede, nada segura o volume.";
    else if (f > 0.012) t = "A água entra: há mais soluto dentro do que fora.";
    else if (f < -0.012) t = concentracaoInterna(v) > meio ? "A água sai: a parede aperta mais do que o soluto puxa." : "A água sai: há mais soluto fora do que dentro.";
    else if (tipo === "vegetal" && v > 1.004) t = "Célula túrgida: a parede empurra de volta e a entrada de água para.";
    else if (v > 1.02) t = "Inchou até igualar as concentrações. A água segue passando nos dois sentidos.";
    else if (v < 0.98) t = tipo === "vegetal" ? "Plasmólise: a membrana se soltou da parede, que mantém a forma." : "Murchou até igualar as concentrações.";
    else t = "Concentrações iguais: a água entra e sai na mesma medida.";
    lab.frase(t);
  }

  function assentar() {
    const e = equilibrio(meio, tipo);
    if (rompida || e.rompe) { rompida = true; v = V_ROMPE; q = 1; } else v = e.volume;
  }

  function mudou() {
    if (lab.parado) assentar();
    relatar();
    lab.pintar();
    lab.acordar();
  }

  function nova() { v = 1; rompida = false; q = 0; }

  lab.opcoes({
    nome: "Célula", itens: [["animal", "Animal"], ["vegetal", "Vegetal"]], valor: tipo,
    aoMudar(t) { tipo = t; nova(); mudou(); },
  });
  const ds = lab.deslizador({
    nome: "Concentração do meio", min: 0, max: 0.9, passo: 0.05, valor: meio,
    formato: (x) => num(x, 2, true) + " mol/L",
    aoMudar(x) { meio = x; mudou(); },
  });
  lab.botao({ nome: "Nova célula", aoClicar() { nova(); meio = C_CELULA; ds.definir(meio); mudou(); } });

  lab.animar((dt) => {
    tempo += dt;
    if (rompida) q = Math.min(1, q + dt * 1.1);
    else {
      v = Math.max(FIXO + 0.05, v + 3.3 * dt * forcaDaAgua(v, meio, tipo));
      if (tipo === "animal" && v > V_ROMPE) { v = V_ROMPE; rompida = true; }
    }
    relatar();
    return true;
  }, () => { if (lab.parado) assentar(); relatar(); });

  relatar();
  lab.pintar();
  return () => lab.destruir();
}
