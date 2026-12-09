import { execFile } from 'node:child_process';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { ErroSalvo } from '../src/domain/ErroSalvo';
import { LinkInstagram } from '../src/domain/LinkInstagram';
import { ArquivoMidia, Extrator, Midia } from '../src/domain/portas/Extrator';

const run = promisify(execFile);

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

// Tempos máximos: depois disso o processo é encerrado e o usuário recebe TIMEOUT
const TEMPO_METADADOS_MS = 45_000;
const TEMPO_DOWNLOAD_MS = 120_000;
const TEMPO_IMAGEM_MS = 20_000;

/** Baixa o post com o yt-dlp numa pasta temporária do servidor. */
export class ExtratorYtDlp implements Extrator {
  constructor(
    private readonly pastaTmp: string,
    private readonly cookies?: string,
  ) {}

  async baixar(link: LinkInstagram): Promise<Midia> {
    const pasta = path.join(this.pastaTmp, `${link.codigo}-${Date.now()}`);
    await mkdir(pasta, { recursive: true });
    const descartar = () => rm(pasta, { recursive: true, force: true }); // R9

    try {
      const base = [
        '--no-warnings',
        '--ignore-no-formats-error',
        '--no-playlist-reverse',
      ];
      if (this.cookies) {
        base.push('--cookies', this.cookies);
      }

      // 1. Metadados: legenda, autor, data e a lista de mídias do post
      const info = await this.lerMetadados(base, link);
      const entradas: any[] = info.entries?.length ? info.entries : [info];

      // 2. Vídeos (se houver)
      const erroVideo = await this.baixarVideos(base, link, pasta);

      // 3. Imagens: entradas sem vídeo -> baixa a imagem em resolução cheia
      await this.baixarImagens(entradas, pasta);

      const arquivos = await listarArquivos(pasta);

      // Uma entrada com formatos de vídeo precisa ter virado um arquivo de vídeo.
      // Sem isso, o Reel iria para a IA só com a capa e sem a fala.
      const esperavaVideo = entradas.some((e) => (e.formats ?? []).length > 0);
      const baixouVideo = arquivos.some((a) => a.mime.startsWith('video/'));
      if (esperavaVideo && !baixouVideo) {
        throw erroVideo
          ? classificarFalhaYtDlp(erroVideo)
          : new ErroSalvo(
              'INSTAGRAM_BLOQUEADO',
              'Não conseguimos baixar o vídeo deste post agora. Tente de novo em instantes.',
              'extracao',
            );
      }

      if (arquivos.length === 0) {
        throw new ErroSalvo(
          'CONTEUDO_INDISPONIVEL',
          'Não encontramos nenhuma mídia neste post.',
          'extracao',
        );
      }

      const data: string | undefined = info.upload_date ?? entradas[0]?.upload_date;
      const autor =
        info.channel ?? info.uploader_id ?? info.uploader ?? entradas[0]?.channel;

      return {
        arquivos,
        legenda: info.description ?? entradas[0]?.description ?? '',
        autor: '@' + (autor ?? 'desconhecido'),
        dataPublicacao: data
          ? `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6, 8)}`
          : null,
        descartar,
      };
    } catch (erro) {
      await descartar();
      throw erro instanceof ErroSalvo ? erro : classificarFalhaYtDlp(erro);
    }
  }

  private async lerMetadados(base: string[], link: LinkInstagram): Promise<any> {
    const { stdout } = await run('yt-dlp', [...base, '-J', link.url], {
      maxBuffer: 64 * 1024 * 1024,
      timeout: TEMPO_METADADOS_MS,
    });
    return JSON.parse(stdout);
  }

  /** Devolve o erro do download (se houve) em vez de engolir em silêncio. */
  private async baixarVideos(
    base: string[],
    link: LinkInstagram,
    pasta: string,
  ): Promise<unknown> {
    const destino = path.join(pasta, '%(playlist_index|1)s.%(ext)s');
    try {
      await run('yt-dlp', [...base, '-f', 'b[height<=720]/b', '-o', destino, link.url], {
        maxBuffer: 16 * 1024 * 1024,
        timeout: TEMPO_DOWNLOAD_MS,
      });
      return null;
    } catch (erro) {
      return erro;
    }
  }

  private async baixarImagens(entradas: any[], pasta: string): Promise<void> {
    const jaBaixados = await readdir(pasta);

    for (let i = 0; i < entradas.length; i++) {
      const numero = i + 1;
      if (jaBaixados.some((f) => Number(f.split('.')[0]) === numero)) {
        continue;
      }

      const imagem = melhorMiniatura(entradas[i]);
      if (!imagem) {
        continue;
      }

      const resposta = await fetch(imagem, {
        signal: AbortSignal.timeout(TEMPO_IMAGEM_MS),
      });
      if (resposta.ok) {
        const bytes = Buffer.from(await resposta.arrayBuffer());
        await writeFile(path.join(pasta, `${numero}.jpg`), bytes);
      }
    }
  }
}

async function listarArquivos(pasta: string): Promise<ArquivoMidia[]> {
  const nomes = await readdir(pasta);
  return nomes
    .filter((nome) => MIME[path.extname(nome).toLowerCase()])
    .sort((a, b) => Number(a.split('.')[0]) - Number(b.split('.')[0]))
    .map((nome) => ({
      caminho: path.join(pasta, nome),
      mime: MIME[path.extname(nome).toLowerCase()],
    }));
}

function melhorMiniatura(entrada: any): string | undefined {
  const lista: any[] = entrada?.thumbnails ?? [];
  const maior = [...lista].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  return maior?.url ?? entrada?.thumbnail;
}

/**
 * Traduz a falha do yt-dlp (ou da rede) num ErroSalvo que o usuário entende.
 * Exportada para poder ser testada sem chamar o Instagram.
 */
export function classificarFalhaYtDlp(erro: unknown): ErroSalvo {
  const e = erro as {
    code?: string;
    killed?: boolean;
    name?: string;
    stderr?: string;
    message?: string;
  };
  const texto = `${e?.stderr ?? ''} ${e?.message ?? ''}`.toLowerCase();

  if (e?.code === 'ENOENT') {
    return new ErroSalvo(
      'ERRO_INTERNO',
      'O servidor não encontrou o yt-dlp instalado.',
      'servidor',
      false,
    );
  }

  if (e?.killed || e?.name === 'TimeoutError' || texto.includes('timed out')) {
    return new ErroSalvo(
      'TIMEOUT',
      'A busca do post demorou demais e foi cancelada para não travar sua tela.',
      'extracao',
    );
  }

  if (texto.includes('429') || texto.includes('too many requests')) {
    return new ErroSalvo(
      'INSTAGRAM_BLOQUEADO',
      'O Instagram bloqueou a busca temporariamente. Sua cota foi preservada.',
      'extracao',
    );
  }

  // Mensagem genérica do Instagram: não dá para saber se foi apagado ou é privado
  if (
    texto.includes('rate-limit reached or login required') ||
    texto.includes('empty media response')
  ) {
    return new ErroSalvo(
      'CONTEUDO_INDISPONIVEL',
      'O Instagram não liberou este post: ele pode ter sido apagado, ser de conta ' +
        'privada ou o Instagram pediu login. Sua cota foi preservada.',
      'extracao',
    );
  }

  if (
    texto.includes('login required') ||
    texto.includes('private') ||
    texto.includes('cookies')
  ) {
    return new ErroSalvo(
      'CONTA_PRIVADA',
      'Este post é de uma conta privada ou o Instagram pediu login para abri-lo.',
      'extracao',
      false,
    );
  }

  if (
    texto.includes('404') ||
    texto.includes('not found') ||
    texto.includes('not available') ||
    texto.includes('unavailable') ||
    texto.includes('does not exist')
  ) {
    return new ErroSalvo(
      'CONTEUDO_INDISPONIVEL',
      'Não encontramos este post. Ele pode ter sido apagado pelo autor ou o link está incompleto.',
      'extracao',
      false,
    );
  }

  if (
    texto.includes('getaddrinfo') ||
    texto.includes('failed to resolve') ||
    texto.includes('connection') ||
    texto.includes('network')
  ) {
    return new ErroSalvo(
      'SEM_CONEXAO',
      'O servidor do Salvô está sem acesso à internet agora.',
      'extracao',
    );
  }

  return new ErroSalvo(
    'CONTEUDO_INDISPONIVEL',
    'Não conseguimos buscar este post no Instagram. Confira o link e tente de novo.',
    'extracao',
  );
}
