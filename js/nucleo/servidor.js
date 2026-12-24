// Fala com a API do servidor do Plantão. Tem a mesma forma do banco do claude.ai no que
// dados.js usa, então o depósito não sabe com qual dos dois está conversando.

const API = "api/";
// `inteira`: o servidor não tem limite por consulta, então a lista nunca vem cortada.
const META = { fromCache: false, hasPendingWrites: false, inteira: true };
const SEM_LIGACAO = { code: "unavailable", message: "O servidor não respondeu." };

async function pedir(caminho, opcoes) {
  let resposta;
  try {
    resposta = await fetch(API + caminho, opcoes);
  } catch {
    throw SEM_LIGACAO;
  }
  if (resposta.ok) return resposta.status === 204 ? null : resposta.json();
  // Pedido recusado não melhora se for repetido; falha do servidor pode melhorar.
  // Aparelho que perdeu a entrada também tenta de novo: nada do que ele guardou é deixado de lado.
  throw { code: resposta.status < 500 && resposta.status !== 401 ? "invalid_argument" : "unavailable", message: `O servidor respondeu ${resposta.status}.` };
}

const doc = (id, dados) => ({ id, exists: dados !== null, data: () => dados ?? undefined, metadata: META });
const foto = (registros) => ({ docs: registros.map((r) => doc(r.id, r)), metadata: META });
const comparar = (x, y) => (x < y ? -1 : Number(x > y));

// ---------- avisos de mudança ----------
// Uma conexão só para todas as escutas. Se ela cai, todas recebem a falha, e quem escuta
// decide quando tentar de novo.

const escutas = new Set();
/** @type {EventSource | null} */
let avisos = null;
// O servidor manda uma batida a cada 25 s. Aparelho que dorme ou troca de rede fica com a
// conexão aberta e muda, sem erro nenhum; o silêncio é o único sinal.
const SILENCIO = 60000;
let ouvida = 0; // última batida; zero enquanto não houver nenhuma
/** @type {any} */
let vigia = null;

// O navegador só abre seis conexões por endereço, somando as abas: com uma presa em cada, a
// sétima aba não abriria. Aba escondida solta a sua e, ao voltar à vista, liga e lê tudo de novo.
const escondida = () => globalThis.document?.visibilityState === "hidden";
globalThis.document?.addEventListener("visibilitychange", () => {
  if (escondida()) soltar();
  else if (escutas.size && !avisos) ligar();
});

function soltar() {
  clearInterval(vigia);
  avisos?.close();
  avisos = null;
}

function cair() {
  soltar();
  const todas = [...escutas];
  escutas.clear();
  for (const e of todas) e.falhou(SEM_LIGACAO);
}

function ligar() {
  avisos = new EventSource(`${API}eventos`);
  avisos.onopen = () => { for (const e of escutas) e.ler(); };
  avisos.onmessage = ({ data }) => { for (const e of escutas) if (e.colecao === data) e.ler(); };
  avisos.onerror = cair;
  ouvida = 0;
  avisos.addEventListener("batida", () => { ouvida = Date.now(); });
  clearInterval(vigia);
  vigia = setInterval(() => { if (ouvida && Date.now() - ouvida > SILENCIO) cair(); }, SILENCIO / 4);
}

function escutar(colecao, consultar, chegou, falhou) {
  let pedido = 0;
  const escuta = {
    colecao,
    falhou,
    // Só vale a resposta do último pedido: uma mais velha pode chegar depois.
    async ler() {
      const este = ++pedido;
      const vale = () => este === pedido && escutas.has(escuta);
      try {
        const snap = await consultar();
        if (vale()) chegou(snap);
      } catch (e) {
        if (!vale()) return;
        escutas.delete(escuta);
        falhou(e);
      }
    },
  };
  escutas.add(escuta);
  if (!avisos && !escondida()) ligar();
  else if (!avisos || avisos.readyState === EventSource.OPEN) escuta.ler();
  return () => escutas.delete(escuta);
}

// ---------- banco ----------

// Como no banco do claude.ai, filtro, ordem e limite valem nesta sequência, seja qual for a da chamada.
function consulta(colecao, { filtro, ordem, limite } = /** @type {any} */ ({})) {
  const com = (mais) => consulta(colecao, { filtro, ordem, limite, ...mais });
  const get = async () => {
    const { registros } = await pedir(`registros/${colecao}`);
    const lista = filtro ? registros.filter(filtro) : registros;
    if (ordem) lista.sort(ordem);
    return foto(lista.slice(0, limite));
  };
  return {
    get,
    orderBy: (campo, sentido) => com({ ordem: (x, y) => comparar(x[campo], y[campo]) * (sentido === "desc" ? -1 : 1) }),
    limit: (n) => com({ limite: n }),
    /** dados.js só usa ">", para pedir a página seguinte. */
    where: (campo, _maior, valor) => com({ filtro: (x) => x[campo] > valor }),
    onSnapshot: (chegou, falhou) => escutar(colecao, get, chegou, falhou),
    doc(id) {
      const caminho = `registros/${colecao}/${encodeURIComponent(id)}`;
      return {
        get: async () => doc(id, (await pedir(caminho)).registro),
        set: (dados) => pedir(caminho, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(dados) }),
        delete: () => pedir(caminho, { method: "DELETE" }),
      };
    },
  };
}

/** Devolve null quando a página veio de um lugar que só entrega arquivos, sem a API. */
export async function usarServidor() {
  try {
    if ((await pedir("saude")).app !== "plantao") return null;
  } catch (/** @type {any} */ e) {
    if (e?.code !== "unavailable") return null;
  }
  return { collection: consulta };
}
