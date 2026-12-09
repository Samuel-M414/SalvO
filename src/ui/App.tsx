import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import type { ConteudoJSON, TipoConteudo } from '../domain/conteudo/Conteudo';
import type { Selo } from '../domain/Dossie';
import {
  IconeAlerta,
  IconeCarrossel,
  IconeCheck,
  IconeChevron,
  IconeColar,
  IconeEnviar,
  IconeExterno,
  IconeFala,
  IconeFechar,
  IconeInfo,
  IconeLegenda,
  IconeMais,
  IconeMenu,
  IconeMudo,
  IconePainelFechar,
  IconePassos,
  IconePost,
  IconeReel,
  IconeRelogio,
  IconeSino,
  IconeWifiOff,
} from './Icones';

type ConteudoVisao = ConteudoJSON & { selos: Selo[]; tempoEstimadoSeg: number };
interface Visao {
  usuario: {
    plano: 'gratis' | 'premium';
    nomePlano: string;
    uso: number;
    limite: number | null;
  };
  provedores: string[];
  conteudos: ConteudoVisao[];
}

const ROTULO_STATUS = {
  novo: 'Novo',
  lido: 'Lido',
  aplicado: 'Concluído',
} as const;

function IconeTipo({ tipo, size = 15 }: { tipo: TipoConteudo; size?: number }) {
  if (tipo === 'reel') return <IconeReel size={size} />;
  if (tipo === 'carrossel') return <IconeCarrossel size={size} />;
  return <IconePost size={size} />;
}

function limparPrefixoCena(texto: string): string {
  return texto
    .replace(/^(?:Imagem|Slide)\s*\d+\s*[:.-]\s*/i, '')
    .replace(/^Cena\s*\d+\s*:\s*/i, '')
    .replace(/^Cena\s*\d+\s+(?=\()/i, '');
}

function tempoLeituraMs(c: ConteudoVisao): number {
  const texto = [c.dossie.resumo, c.dossie.transcricao, ...c.dossie.cenasVisuais].join(
    ' ',
  );
  const palavras = texto.trim().split(/\s+/).filter(Boolean).length;
  const estimado = Math.round((palavras / 200) * 60_000 * 0.2);
  return Math.min(45_000, Math.max(15_000, estimado));
}

function ConteudoSelo({ selo }: { selo: Selo }) {
  switch (selo) {
    case 'acao-pendente':
      return (
        <>
          <span className="ponto-selo" aria-hidden="true" /> Interação pendente
        </>
      );
    case 'prazo':
      return (
        <>
          <IconeRelogio size={13} /> Tem prazo
        </>
      );
    case 'expirado':
      return (
        <>
          <IconeAlerta size={13} /> Pode ter expirado
        </>
      );
    case 'sem-fala':
      return (
        <>
          <IconeMudo size={13} /> Sem fala
        </>
      );
    case 'simulado':
      return <>Modo exemplo</>;
  }
}

/** Erro vindo da API, com o código do domínio (ErroSalvo) quando houver. */
class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly codigo?: string,
    readonly dossieExistenteId?: string,
  ) {
    super(mensagem);
  }
}

async function api(caminho: string, corpo?: unknown): Promise<Visao & { id?: string }> {
  let r: Response;
  try {
    r = await fetch(
      '/api' + caminho,
      corpo === undefined
        ? undefined
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo),
          },
    );
  } catch {
    throw new Error(
      'Sem conexão com o servidor. Verifique sua rede ou se a API está ativa.',
    );
  }

  const texto = await r.text();
  let j:
    | (Visao & {
        id?: string;
        erro?: string;
        codigo?: string;
        dossieExistenteId?: string;
      })
    | null = null;
  try {
    j = texto ? JSON.parse(texto) : null;
  } catch {
    throw new Error('O servidor retornou uma resposta inesperada. Tente novamente.');
  }

  if (!r.ok || !j) {
    throw new ErroApi(
      j?.erro ?? 'Não foi possível concluir a solicitação.',
      j?.codigo,
      j?.dossieExistenteId,
    );
  }
  return j;
}

export function App() {
  const [visao, setVisao] = useState<Visao | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [analisando, setAnalisando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const [tituloNoTopo, setTituloNoTopo] = useState(false);
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [agora, setAgora] = useState(Date.now());

  const conteudoRef = useRef<HTMLElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const autoLidoRef = useRef(new Set<string>());

  function carregarEstado() {
    setErro(null);
    api('/estado')
      .then(setVisao)
      .catch((e) => setErro((e as Error).message));
  }

  useEffect(() => {
    carregarEstado();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const vencidos = useMemo(
    () =>
      (visao?.conteudos ?? []).filter((c) =>
        c.lembretes.some((d) => new Date(d).getTime() <= agora),
      ),
    [visao, agora],
  );

  useEffect(() => {
    const avisados: string[] = JSON.parse(localStorage.getItem('avisados') ?? '[]');
    for (const c of vencidos) {
      const d = c.lembretes.filter((x) => new Date(x).getTime() <= agora).at(-1)!;
      const chave = c.id + d;
      if (avisados.includes(chave)) continue;
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Salvô: hora de revisar', { body: c.dossie.titulo });
      }
      avisados.push(chave);
    }
    localStorage.setItem('avisados', JSON.stringify(avisados));
  }, [vencidos, agora]);

  const atual = visao?.conteudos.find((c) => c.id === selecionado) ?? null;

  useEffect(() => {
    setTituloNoTopo(false);
    if (!atual || analisando || !conteudoRef.current || !tituloRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setTituloNoTopo(!entry.isIntersecting);
      },
      { root: conteudoRef.current, threshold: 0 },
    );
    observer.observe(tituloRef.current);
    return () => observer.disconnect();
  }, [atual?.id, analisando]);

  useEffect(() => {
    if (!atual || atual.status !== 'novo') return;
    if (autoLidoRef.current.has(atual.id)) return;

    const id = atual.id;
    let restante = tempoLeituraMs(atual);
    let inicio = document.visibilityState === 'visible' ? Date.now() : null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const disparar = () => {
      if (autoLidoRef.current.has(id)) return;
      autoLidoRef.current.add(id);
      acao(`/conteudos/${id}/lido`);
    };

    const agendar = () => {
      if (restante <= 0) {
        disparar();
        return;
      }
      inicio = Date.now();
      timer = setTimeout(disparar, restante);
    };

    const aoMudarVisibilidade = () => {
      if (document.visibilityState === 'hidden') {
        if (timer) clearTimeout(timer);
        if (inicio !== null) {
          restante = Math.max(0, restante - (Date.now() - inicio));
          inicio = null;
        }
      } else {
        agendar();
      }
    };

    if (document.visibilityState === 'visible') {
      agendar();
    }
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [atual?.id, atual?.status]);

  async function analisar(url: string) {
    if (!url.trim()) return;
    if (!online) {
      setErro('Você está sem conexão. Reconecte-se para salvar novos links.');
      return;
    }
    if ('Notification' in window && Notification.permission === 'default')
      Notification.requestPermission();
    setErro(null);
    setAviso(null);
    setAnalisando(url);
    setSelecionado(null);
    setLink('');
    try {
      const r = await api('/conteudos', { url });
      setVisao(r);
      setSelecionado(r.id ?? null);
    } catch (e) {
      const falha = e as ErroApi;
      if (falha.codigo === 'LINK_DUPLICADO' && falha.dossieExistenteId) {
        // Post já salvo: não é um erro, só abre o dossiê que já existe
        setSelecionado(falha.dossieExistenteId);
        setAviso(falha.message);
      } else {
        setErro(falha.message);
        setLink(url);
      }
    } finally {
      setAnalisando(null);
    }
  }

  async function colar() {
    try {
      const t = await navigator.clipboard.readText();
      setLink(t);
      if (/instagram\.com/.test(t)) analisar(t);
    } catch {
      setErro('O navegador não permitiu ler a área de transferência. Cole com Ctrl+V.');
    }
  }

  async function acao(caminho: string, corpo: unknown = {}) {
    try {
      setErro(null);
      setVisao(await api(caminho, corpo));
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  function lidarCliqueMarca() {
    if (window.matchMedia('(max-width: 760px)').matches) {
      setMenuAberto(false);
      return;
    }
    setLateralRecolhida((prev) => !prev);
  }

  const u = visao?.usuario;
  const naTelaInicial = !analisando && !atual;
  const barraCaptura = (
    <>
      {erro && (
        <div className="erro" role="alert">
          <IconeAlerta size={16} />
          <span>{erro}</span>
        </div>
      )}
      {aviso && !erro && (
        <div className="aviso-info" role="status">
          <IconeInfo size={16} />
          <span>{aviso}</span>
        </div>
      )}
      <form
        className="caixa"
        onSubmit={(e) => {
          e.preventDefault();
          analisar(link);
        }}
      >
        <button
          type="button"
          className="colar"
          onClick={colar}
          title="Colar da área de transferência"
          aria-label="Colar link"
        >
          <IconeColar size={17} />
        </button>
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Cole o link do Instagram…"
          disabled={!!analisando}
        />
        <button
          type="submit"
          className="enviar"
          disabled={!!analisando || !link.trim()}
          aria-label="Enviar link"
        >
          <IconeEnviar size={17} />
        </button>
      </form>
    </>
  );

  return (
    <div className="app">
      {menuAberto && <div className="fundo-menu" onClick={() => setMenuAberto(false)} />}

      <aside
        className={[
          'lateral',
          menuAberto ? 'aberta' : '',
          lateralRecolhida ? 'recolhida' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="cabecalho-lateral">
          <button
            type="button"
            className="marca-btn"
            onClick={lidarCliqueMarca}
            title="Recolher barra lateral"
          >
            Salvô
          </button>
          <div className="controles-lateral">
            <button
              type="button"
              className="alternar-lateral"
              onClick={() => setLateralRecolhida(true)}
              title="Recolher barra lateral"
              aria-label="Recolher barra lateral"
            >
              <IconePainelFechar size={16} />
            </button>
            <button
              type="button"
              className="fechar-menu"
              onClick={() => setMenuAberto(false)}
              title="Fechar menu"
              aria-label="Fechar menu"
            >
              <IconeFechar size={18} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className="novo"
          onClick={() => {
            setSelecionado(null);
            setMenuAberto(false);
            setAviso(null);
          }}
        >
          <IconeMais size={15} />
          <span>Novo link</span>
        </button>

        {vencidos.length > 0 && (
          <button
            type="button"
            className="aviso-lembrete"
            onClick={() => {
              setSelecionado(vencidos[0].id);
              setMenuAberto(false);
              setAviso(null);
            }}
          >
            <IconeSino size={14} />
            <span>
              {vencidos.length} {vencidos.length === 1 ? 'item' : 'itens'} para revisar
            </span>
          </button>
        )}

        <div className="rotulo">Biblioteca</div>
        <nav className="lista">
          {visao?.conteudos.map((c) => (
            <button
              type="button"
              key={c.id}
              className={c.id === selecionado ? 'item ativo' : 'item'}
              onClick={() => {
                setSelecionado(c.id);
                setMenuAberto(false);
                setAviso(null);
              }}
            >
              <span className="item-icone">
                <IconeTipo tipo={c.tipo} size={15} />
              </span>
              <span className="item-titulo">{c.dossie.titulo}</span>
              {c.selos.includes('acao-pendente') && c.status !== 'aplicado' && (
                <span className="ponto" title="Interação pendente" />
              )}
            </button>
          ))}
          {visao && visao.conteudos.length === 0 && (
            <div className="vazio">Nada salvo ainda.</div>
          )}
        </nav>

        {u && (
          <div className="plano">
            <div className="plano-topo">
              <b>Plano {u.nomePlano}</b>
            </div>
            <div className="uso">
              {u.limite
                ? `${u.uso}/${u.limite} análises este mês`
                : `${u.uso} análises este mês`}
            </div>
            {u.limite && (
              <div className="barra">
                <div style={{ width: `${Math.min(100, (u.uso / u.limite) * 100)}%` }} />
              </div>
            )}
            <button
              type="button"
              className="trocar"
              onClick={() =>
                acao('/plano', { tipo: u.plano === 'gratis' ? 'premium' : 'gratis' })
              }
            >
              {u.plano === 'gratis' ? 'Migrar para Premium' : 'Voltar ao Grátis'}
            </button>
          </div>
        )}
      </aside>

      <main className={lateralRecolhida ? 'principal tela-cheia' : 'principal'}>
        <header className={tituloNoTopo ? 'topo rolado' : 'topo'}>
          <button
            type="button"
            className="hamburguer"
            onClick={() => setMenuAberto(!menuAberto)}
            aria-label="Abrir menu"
          >
            <IconeMenu size={18} />
          </button>

          {lateralRecolhida && (
            <button
              type="button"
              className="alternar-lateral-topo"
              onClick={() => setLateralRecolhida(false)}
              title="Abrir menu"
              aria-label="Mostrar barra lateral"
            >
              <IconeMenu size={18} />
            </button>
          )}

          <span className={tituloNoTopo ? 'topo-titulo visivel' : 'topo-titulo'}>
            {atual ? atual.dossie.titulo : ''}
          </span>
        </header>

        {!online && (
          <div className="banner-offline" role="status">
            <IconeWifiOff size={15} />
            <span>
              Sem conexão com a internet — seus dossiês salvos continuam disponíveis para
              leitura.
            </span>
          </div>
        )}

        <section
          className={naTelaInicial ? 'conteudo tela-inicial' : 'conteudo'}
          ref={conteudoRef}
        >
          {analisando && (
            <div className="conversa">
              <div className="bolha-usuario">{analisando}</div>
              <div className="pensando">
                <span className="spinner" />
                <span>Buscando a publicação e estruturando o dossiê…</span>
              </div>
            </div>
          )}

          {naTelaInicial && (
            <div className="boas-vindas">
              <h1>O que você salvou hoje?</h1>
              <p>
                Cole o link de um reel, post ou carrossel do Instagram para transformar o
                conteúdo em texto estruturado e agendar revisões.
              </p>
              <div className="entrada-centralizada">{barraCaptura}</div>
              {!visao && erro && (
                <button type="button" className="btn-secundario" onClick={carregarEstado}>
                  Tentar carregar biblioteca novamente
                </button>
              )}
            </div>
          )}

          {!analisando && atual && (
            <DossieView
              c={atual}
              planoAtual={u?.plano}
              tituloRef={tituloRef}
              onAcao={acao}
            />
          )}
        </section>

        {!naTelaInicial && <footer className="entrada">{barraCaptura}</footer>}
      </main>
    </div>
  );
}

function DossieView({
  c,
  planoAtual,
  tituloRef,
  onAcao,
}: {
  c: ConteudoVisao;
  planoAtual?: 'gratis' | 'premium';
  tituloRef: RefObject<HTMLHeadingElement | null>;
  onAcao: (p: string) => void;
}) {
  const d = c.dossie;
  const data = d.dataPublicacao
    ? new Date(d.dataPublicacao + 'T12:00:00').toLocaleDateString('pt-BR')
    : 'Data não informada';

  const selosVisiveis = c.selos.filter(
    (s) =>
      !(s === 'sem-fala' && c.tipo !== 'reel') &&
      !(s === 'acao-pendente' && c.status === 'aplicado'),
  );
  const minutosOriginais = Math.round(c.tempoEstimadoSeg / 60) || 1;
  const formatoTexto =
    c.tipo === 'carrossel'
      ? `Carrossel (${c.qtdMidias} ${c.qtdMidias === 1 ? 'mídia' : 'mídias'})`
      : c.tipo === 'reel'
        ? 'Reel (vídeo)'
        : 'Post (imagem)';
  const tituloVisual =
    c.tipo === 'carrossel'
      ? 'Conteúdo do carrossel'
      : c.tipo === 'reel'
        ? 'Conteúdo do vídeo'
        : 'Conteúdo da imagem';

  return (
    <article className="dossie">
      <h1 ref={tituloRef}>{d.titulo}</h1>

      <div className="selos">
        <span className={'status ' + c.status}>{ROTULO_STATUS[c.status]}</span>
        {selosVisiveis.map((s) => (
          <span key={s} className={'selo ' + s}>
            <ConteudoSelo selo={s} />
          </span>
        ))}
      </div>

      <p className="resumo">{d.resumo}</p>

      {d.acoes.length > 0 && (
        <div className="cartao destaque">
          <h3>
            <span className="ponto-selo" aria-hidden="true" /> Ações no post original
          </h3>
          <ul>
            {d.acoes.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          {d.prazo && (
            <div className="prazo">
              <IconeRelogio size={14} />
              <span>
                Prazo: {new Date(d.prazo + 'T12:00:00').toLocaleDateString('pt-BR')}
              </span>
            </div>
          )}
        </div>
      )}

      {d.sugestoes.length > 0 && (
        <div className="cartao">
          <h3>
            <IconePassos size={16} /> Próximos passos
          </h3>
          <ul>
            {d.sugestoes.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {d.transcricao && (
        <details open>
          <summary>
            <span className="titulo-secao">
              <IconeFala size={16} /> Transcrição completa
            </span>
            <IconeChevron size={16} className="chevron" />
          </summary>
          <p className="texto">{d.transcricao}</p>
        </details>
      )}

      {d.cenasVisuais.length > 0 && (
        <details open>
          <summary>
            <span className="titulo-secao">
              <span>{tituloVisual}</span>
              {d.cenasVisuais.length > 1 && (
                <span className="contador-secao">{d.cenasVisuais.length}</span>
              )}
            </span>
            <IconeChevron size={16} className="chevron" />
          </summary>
          <ol>
            {d.cenasVisuais.map((v, i) => (
              <li key={i}>{limparPrefixoCena(v)}</li>
            ))}
          </ol>
        </details>
      )}

      {planoAtual === 'gratis' &&
        d.cenasVisuais.length === 0 &&
        !c.selos.includes('simulado') && (
          <div className="upsell">
            <IconeInfo size={15} />
            <span>A descrição visual detalhada faz parte do plano Premium.</span>
          </div>
        )}

      {d.legenda && (
        <details>
          <summary>
            <span className="titulo-secao">
              <IconeLegenda size={16} /> Legenda original
            </span>
            <IconeChevron size={16} className="chevron" />
          </summary>
          <p className="texto">{d.legenda}</p>
        </details>
      )}

      <section className="detalhes-publicacao">
        <h3>
          <IconeInfo size={16} /> Sobre a publicação
        </h3>
        <dl className="grade-detalhes">
          <div className="detalhe-item">
            <dt>Autor</dt>
            <dd className="mono">{d.autor || '@desconhecido'}</dd>
          </div>
          <div className="detalhe-item">
            <dt>Formato</dt>
            <dd>{formatoTexto}</dd>
          </div>
          <div className="detalhe-item">
            <dt>Publicado em</dt>
            <dd className="mono">{data}</dd>
          </div>
          <div className="detalhe-item">
            <dt>Tempo no original</dt>
            <dd className="mono">~{minutosOriginais} min</dd>
          </div>
        </dl>
      </section>

      {d.tags.length > 0 && (
        <div className="tags">
          {d.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </div>
      )}

      <div className="botoes">
        {c.status === 'novo' && (
          <button type="button" onClick={() => onAcao(`/conteudos/${c.id}/lido`)}>
            <IconeCheck size={16} />
            <span>Marcar como lido</span>
          </button>
        )}
        {c.status === 'lido' && (
          <button type="button" onClick={() => onAcao(`/conteudos/${c.id}/aplicado`)}>
            <IconeCheck size={16} />
            <span>Marcar como concluído</span>
          </button>
        )}
        <a href={c.url} target="_blank" rel="noreferrer">
          <span>Abrir original</span>
          <IconeExterno size={14} />
        </a>
      </div>
    </article>
  );
}
