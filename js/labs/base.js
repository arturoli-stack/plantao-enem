// Peças comuns dos laboratórios: estrutura, controles, alças arrastáveis e animação.
// A figura é redesenhada em pixels reais (viewBox = tamanho na tela), então o texto nunca encolhe.

const NS = "http://www.w3.org/2000/svg";
let serie = 0;

export function limitar(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function passo(v, p) {
  return Math.round(Math.round(v / p) * p * 1e6) / 1e6;
}

// Número em português: vírgula, sinal de menos tipográfico e sem "−0".
export function num(v, casas = 2, fixo = false) {
  if (!Number.isFinite(v)) return "∞";
  let t = Math.abs(v).toFixed(casas);
  if (!fixo && t.includes(".")) t = t.replace(/\.?0+$/, "");
  return (v < 0 && Number(t) !== 0 ? "−" : "") + t.replace(".", ",");
}

export function sorteador(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- fragmentos de SVG ----------
const n1 = (v) => Math.round(v * 10) / 10;

export function linha(x1, y1, x2, y2, classe = "l-tinta") {
  return `<path class="${classe}" d="M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}"/>`;
}

export function texto(x, y, t, ancora = "start", classe = "") {
  return `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${ancora}" class="${classe}">${t}</text>`;
}

export function seta(x1, y1, x2, y2, classe = "l-tinta", ponta = 7) {
  const c = Math.hypot(x2 - x1, y2 - y1);
  if (c < 1) return "";
  const t = Math.min(ponta, c * 0.6);
  const ux = (x2 - x1) / c, uy = (y2 - y1) / c;
  const bx = x2 - ux * t, by = y2 - uy * t, m = t * 0.5;
  return `<path class="${classe}" d="M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}M${n1(bx - uy * m)} ${n1(by + ux * m)}L${n1(x2)} ${n1(y2)}L${n1(bx + uy * m)} ${n1(by - ux * m)}"/>`;
}

export function caminho(pontos) {
  let d = "";
  for (let i = 0; i < pontos.length; i++) d += (i ? "L" : "M") + n1(pontos[i][0]) + " " + n1(pontos[i][1]);
  return d;
}

// Muitos pontos num único path (traço de comprimento zero com ponta redonda).
export function pontos(lista, classe) {
  let d = "";
  for (const [x, y] of lista) d += `M${n1(x)} ${n1(y)}h0`;
  return `<path class="${classe}" d="${d}"/>`;
}

function no(tag, classe, conteudo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (conteudo != null) e.textContent = conteudo;
  return e;
}

// ---------- laboratório ----------
export function criarLab(elemento, { rotulo, altura, desenhar }) {
  const aborto = new AbortController();
  const signal = aborto.signal;
  const jaTinha = elemento.classList.contains("lab");
  elemento.classList.add("lab");

  const corpo = no("div", "lab-corpo");
  const figura = no("div", "lab-figura");
  const painel = no("div", "lab-painel");
  const frase = no("p", "lab-frase");
  const dl = no("dl", "lab-valores");
  const controles = no("div", "lab-controles");
  frase.setAttribute("aria-live", "polite");
  painel.append(frase, dl, controles);
  corpo.append(figura, painel);

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", rotulo);
  const cena = document.createElementNS(NS, "g");
  const alcas = document.createElementNS(NS, "g");
  svg.append(cena, alcas);
  figura.append(svg);
  elemento.append(corpo);

  const mapa = {};
  const listaAlcas = [];
  let w = 0, h = 0, morto = false;

  function medir() {
    const novo = Math.round(figura.clientWidth);
    if (!novo || novo === w) return false;
    w = novo;
    h = Math.round(altura(w));
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    return true;
  }

  function pintar() {
    if (morto || (!w && !medir())) return;
    cena.innerHTML = desenhar(w, h);
    for (const a of listaAlcas) a.atualizar();
  }

  const obs = new ResizeObserver(() => { if (medir()) pintar(); });
  obs.observe(figura);

  // ---------- animação: só roda visível, com movimento permitido e enquanto houver o que mexer ----------
  const consulta = matchMedia("(prefers-reduced-motion: reduce)");
  let quadro = 0, visivel = true, passoAnimado = null, antes = 0;

  function rodar(agora) {
    quadro = 0;
    if (morto) return;
    const dt = antes ? Math.min(0.033, (agora - antes) / 1000) : 0.016;
    antes = agora;
    const segue = passoAnimado(dt);
    pintar();
    if (segue) acordar(); else antes = 0;
  }
  function acordar() {
    if (morto || quadro || !passoAnimado || !visivel || consulta.matches) return;
    quadro = requestAnimationFrame(rodar);
  }
  const inter = new IntersectionObserver((es) => {
    visivel = es[es.length - 1].isIntersecting;
    if (visivel) { antes = 0; acordar(); }
    else if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
  });
  inter.observe(figura);

  return {
    signal,
    pintar,
    acordar,
    get parado() { return consulta.matches; },
    animar(fn, aoMudar) {
      passoAnimado = fn;
      consulta.addEventListener("change", () => { aoMudar?.(); pintar(); acordar(); }, { signal });
      acordar();
    },
    frase(t) { if (frase.textContent !== t) frase.textContent = t; },
    valores(pares) {
      for (const [id, nome] of pares) {
        const cx = no("div");
        const dd = no("dd");
        cx.append(no("dt", "", nome), dd);
        dl.append(cx);
        mapa[id] = { dd, dt: cx.firstChild };
      }
    },
    valor(id, t, nome) {
      if (mapa[id].dd.textContent !== t) mapa[id].dd.textContent = t;
      if (nome && mapa[id].dt.textContent !== nome) mapa[id].dt.textContent = nome;
    },
    legenda(html) {
      const l = no("p", "lab-legenda");
      l.innerHTML = html;
      figura.append(l);
    },

    deslizador({ nome, min, max, passo: p, valor, formato, aoMudar }) {
      const id = "lab-c" + ++serie;
      const cx = no("div", "lab-deslizador");
      const rot = no("label", "", nome);
      const saida = no("output");
      const inp = no("input");
      rot.htmlFor = id;
      saida.htmlFor = id;
      Object.assign(inp, { type: "range", id, min, max, step: p });
      const mostrar = () => {
        const v = Number(inp.value);
        saida.textContent = formato(v);
        inp.setAttribute("aria-valuetext", formato(v));
        inp.style.setProperty("--p", ((v - min) / (max - min)) * 100 + "%");
      };
      inp.value = valor;
      mostrar();
      inp.addEventListener("input", () => { mostrar(); aoMudar(Number(inp.value)); }, { signal });
      cx.append(rot, saida, inp);
      controles.append(cx);
      return { definir(v) { inp.value = v; mostrar(); } };
    },

    opcoes({ nome, itens, valor, aoMudar }) {
      const grupo = "lab-o" + ++serie;
      const fs = no("fieldset", "lab-opcoes");
      fs.append(no("legend", "", nome));
      const faixa = no("div");
      for (const [v, t] of itens) {
        const rot = no("label");
        const inp = no("input");
        Object.assign(inp, { type: "radio", name: grupo, value: v, checked: v === valor });
        inp.addEventListener("change", () => aoMudar(v), { signal });
        rot.append(inp, no("span", "", t));
        faixa.append(rot);
      }
      fs.append(faixa);
      controles.append(fs);
    },

    botao({ nome, aoClicar }) {
      const b = no("button", "lab-botao", nome);
      b.type = "button";
      b.addEventListener("click", aoClicar, { signal });
      controles.append(b);
      return b;
    },

    // Botão desenhado dentro da figura. `estado()` devolve {x, y, conteudo, rotulo}.
    botaoFigura({ estado, aoClicar }) {
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "lab-toque");
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.innerHTML = `<circle class="lab-aro" r="21"/><g></g><circle class="lab-alvo" r="22"/>`;
      g.addEventListener("click", aoClicar, { signal });
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aoClicar(); }
      }, { signal });
      alcas.append(g);
      listaAlcas.push({
        atualizar() {
          const s = estado();
          g.setAttribute("transform", `translate(${n1(s.x)} ${n1(s.y)})`);
          g.setAttribute("aria-label", s.rotulo);
          g.children[1].innerHTML = s.conteudo;
        },
      });
    },

    // Alça arrastável. `estado()` devolve {x, y, agora, min, max, texto}; `mover(x, y)` recebe pixels da figura;
    // `tecla(dx, dy)` recebe a direção das setas (×10 com Page Up/Down ou Shift); `extremo(-1|1)` é Home/End.
    alca({ rotulo: nome, estado, mover, tecla, extremo, dica }) {
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "lab-alca");
      g.setAttribute("role", "slider");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", nome);
      g.innerHTML = `<circle class="lab-alvo" r="22"/><circle class="lab-aro" r="15"/><circle class="lab-ponto" r="8"/>` +
        (dica ? `<text class="lab-dica" x="${dica[0]}" y="${dica[1]}" text-anchor="${dica[2]}">${dica[3] || "arraste"}</text>` : "");
      alcas.append(g);
      let desvio = null, pos = { x: 0, y: 0 };
      const usada = () => g.querySelector(".lab-dica")?.remove();
      const local = (e) => {
        const r = svg.getBoundingClientRect();
        return [((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height];
      };
      g.addEventListener("pointerdown", (e) => {
        if (e.button) return;
        const [x, y] = local(e);
        desvio = [pos.x - x, pos.y - y];
        try { g.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
        g.classList.add("ativa");
        usada();
      }, { signal });
      g.addEventListener("pointermove", (e) => {
        if (!desvio) return;
        const [x, y] = local(e);
        mover(x + desvio[0], y + desvio[1]);
      }, { signal });
      const soltar = () => { desvio = null; g.classList.remove("ativa"); };
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) g.addEventListener(ev, soltar, { signal });
      // Safari ignora touch-action em elementos internos do SVG.
      g.addEventListener("touchstart", (e) => e.preventDefault(), { signal, passive: false });
      g.addEventListener("keydown", (e) => {
        const m = e.shiftKey ? 10 : 1;
        const d = { ArrowLeft: [-m, 0], ArrowRight: [m, 0], ArrowUp: [0, m], ArrowDown: [0, -m], PageUp: [0, 10], PageDown: [0, -10] }[e.key];
        if (d) tecla(d[0], d[1]);
        else if (extremo && (e.key === "Home" || e.key === "End")) extremo(e.key === "Home" ? -1 : 1);
        else return;
        e.preventDefault();
        usada();
      }, { signal });
      listaAlcas.push({
        atualizar() {
          const s = estado();
          pos = s;
          g.setAttribute("transform", `translate(${n1(s.x)} ${n1(s.y)})`);
          // Perto da borda o aviso recua, para não sair cortado.
          const d = dica && g.querySelector(".lab-dica");
          if (d) {
            const largura = d.getComputedTextLength(), antes = { start: 0, middle: 0.5, end: 1 }[dica[2]] * largura;
            d.setAttribute("x", n1(limitar(s.x + dica[0], 4 + antes, w - 4 - largura + antes) - s.x));
          }
          g.setAttribute("aria-valuemin", s.min);
          g.setAttribute("aria-valuemax", s.max);
          g.setAttribute("aria-valuenow", s.agora);
          g.setAttribute("aria-valuetext", s.texto);
        },
      });
    },

    destruir() {
      if (morto) return;
      morto = true;
      aborto.abort();
      obs.disconnect();
      inter.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
      corpo.remove();
      if (!jaTinha) elemento.classList.remove("lab");
    },
  };
}
