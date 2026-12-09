import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { AgendaLembretes } from '../src/domain/AgendaLembretes';
import { Biblioteca } from '../src/domain/Biblioteca';
import { CodigoErro, ErroSalvo } from '../src/domain/ErroSalvo';
import { FabricaConteudo } from '../src/domain/conteudo/FabricaConteudo';
import { Plano, TipoPlano } from '../src/domain/planos/Plano';
import { ProvedorIA } from '../src/domain/portas/ProvedorIA';
import { ServicoAnalise } from '../src/domain/ServicoAnalise';
import { Usuario } from '../src/domain/Usuario';
import { ExtratorYtDlp } from './ExtratorYtDlp';
import { ProvedorGemini } from './ProvedorGemini';
import { ProvedorSimulado } from './ProvedorSimulado';
import { RepositorioJson } from './RepositorioJson';
import { Repositorio } from '../src/domain/portas/Repositorio';

const raiz = process.cwd();
const arquivoJson = path.join(raiz, 'dados', 'estado.json');

const repo: Repositorio = new RepositorioJson(arquivoJson);
const agenda = new AgendaLembretes(
  process.env.LEMBRETE_UNIDADE === 'minuto'
    ? AgendaLembretes.MINUTO_MS
    : AgendaLembretes.DIA_MS,
);

// Monta a lista de provedores (ordem = preferência). Injeção de dependência.
const provedores: ProvedorIA[] = [];
if (process.env.GEMINI_API_KEY) {
  // GEMINI_MODEL aceita vários modelos separados por vírgula: se um estiver lotado, tenta o próximo
  for (const modelo of (process.env.GEMINI_MODEL || 'gemini-4-hydrogen')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean)) {
    provedores.push(new ProvedorGemini(process.env.GEMINI_API_KEY, modelo));
  }
}

// O simulado não pode mascarar falhas: só entra como modo demonstração explícito
// (sem chave) ou se SIMULADO_COMO_RESERVA=1 estiver no .env
if (provedores.length === 0 || process.env.SIMULADO_COMO_RESERVA === '1') {
  provedores.push(new ProvedorSimulado());
}

const servico = new ServicoAnalise(
  new ExtratorYtDlp(path.join(raiz, 'tmp'), process.env.COOKIES_FILE || undefined),
  provedores,
);

let usuario = new Usuario();
const biblioteca = new Biblioteca();

const estado = await repo.carregar();

if (estado) {
  usuario = Usuario.deJSON(estado.usuario);
  estado.conteudos.forEach((c) => biblioteca.adicionar(FabricaConteudo.deJSON(c)));
}

const salvar = () =>
  repo.salvar({
    usuario: usuario.toJSON(),
    conteudos: biblioteca.listar().map((c) => c.toJSON()),
  });

const visao = () => ({
  usuario: {
    plano: usuario.plano.tipo,
    nomePlano: usuario.plano.nome,
    uso: usuario.usoNoMes(),
    limite: Number.isFinite(usuario.plano.limiteMensal)
      ? usuario.plano.limiteMensal
      : null,
  },
  provedores: provedores.map((p) => p.nome),
  conteudos: biblioteca.listar().map((c) => ({
    ...c.toJSON(),
    selos: c.selos(),
    tempoEstimadoSeg: c.tempoEstimadoSeg(),
  })),
});

const app = express();
app.use(express.json());

// O domínio não sabe nada de HTTP: a tradução de código de erro para status fica aqui
const STATUS_HTTP: Record<CodigoErro, number> = {
  LINK_INVALIDO: 400,
  ACAO_INVALIDA: 400,
  COTA_EXCEDIDA: 403,
  NAO_ENCONTRADO: 404,
  CONTEUDO_INDISPONIVEL: 404,
  LINK_DUPLICADO: 409,
  ANALISE_EM_ANDAMENTO: 409,
  CONTA_PRIVADA: 422,
  INSTAGRAM_BLOQUEADO: 502,
  SEM_CONEXAO: 502,
  IA_INDISPONIVEL: 503,
  TIMEOUT: 504,
  ERRO_INTERNO: 500,
};

const rota =
  (fn: (req: express.Request) => Promise<unknown> | unknown) =>
  async (req: express.Request, res: express.Response) => {
    try {
      res.json(await fn(req));
    } catch (e) {
      if (e instanceof ErroSalvo) {
        res.status(STATUS_HTTP[e.codigo]).json(e.toJSON());
        return;
      }

      // Erro inesperado: registra no terminal com um código para achar depois
      const rastreio = 'ERR-' + Math.floor(1000 + Math.random() * 9000);
      console.error(`[${rastreio}]`, e);
      const interno = new ErroSalvo(
        'ERRO_INTERNO',
        `Ocorreu um erro interno (#${rastreio}). Sua cota não foi descontada.`,
        'servidor',
      );
      res.status(500).json(interno.toJSON());
    }
  };

app.get(
  '/api/estado',
  rota(() => visao()),
);

app.post(
  '/api/conteudos',
  rota(async (req) => {
    const c = await servico.analisar(String(req.body.url ?? ''), usuario, biblioteca);
    await salvar();
    return { id: c.id, ...visao() };
  }),
);

app.post(
  '/api/conteudos/:id/lido',
  rota(async (req) => {
    biblioteca.buscar(String(req.params.id)).marcarLido(agenda);
    await salvar();
    return visao();
  }),
);

app.post(
  '/api/conteudos/:id/aplicado',
  rota(async (req) => {
    biblioteca.buscar(String(req.params.id)).marcarAplicado();
    await salvar();
    return visao();
  }),
);

app.post(
  '/api/plano',
  rota(async (req) => {
    usuario.trocarPlano(Plano.de(req.body.tipo as TipoPlano));
    await salvar();
    return visao();
  }),
);

app.listen(3001, () =>
  console.log(
    `Salvô API em http://localhost:3001 | provedores: ${provedores.map((p) => p.nome).join(' → ')}`,
  ),
);
