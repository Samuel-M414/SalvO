import { GoogleGenAI } from '@google/genai';
import { readFile, stat } from 'node:fs/promises';
import { DadosDossie } from '../src/domain/Dossie';
import { PedidoAnalise, ProvedorIA } from '../src/domain/portas/ProvedorIA';

const LIMITE_INLINE = 18 * 1024 * 1024;

export class ProvedorGemini implements ProvedorIA {
  readonly nome: string;
  private readonly ai: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly modelo: string,
  ) {
    this.ai = new GoogleGenAI({ apiKey });
    this.nome = modelo; // cada modelo é um provedor da cadeia de fallback (R7)
  }

  async analisar({
    midia,
    instrucao,
    incluirVisual,
  }: PedidoAnalise): Promise<DadosDossie> {
    if (midia.arquivos.length === 0) {
      throw new Error('sem mídia para analisar');
    }

    // Arquivos enviados para a Files API: são apagados no final (R9 também vale lá)
    const enviados: string[] = [];
    try {
      return await this.gerarDossie(midia, instrucao, incluirVisual, enviados);
    } finally {
      for (const nome of enviados) {
        await this.ai.files.delete({ name: nome }).catch(() => {});
      }
    }
  }

  private async gerarDossie(
    midia: PedidoAnalise['midia'],
    instrucao: string,
    incluirVisual: boolean,
    enviados: string[],
  ): Promise<DadosDossie> {
    const partes: any[] = [];

    let total = 0;
    for (const a of midia.arquivos) {
      total += (await stat(a.caminho)).size;
    }

    for (const a of midia.arquivos) {
      if (total <= LIMITE_INLINE) {
        partes.push({
          inlineData: {
            mimeType: a.mime,
            data: (await readFile(a.caminho)).toString('base64'),
          },
        });
      } else {
        partes.push(await this.enviarArquivo(a.caminho, a.mime, enviados));
      }
    }

    partes.push({
      text: montarPrompt(
        instrucao,
        incluirVisual,
        midia.legenda,
        midia.autor,
        midia.dataPublicacao,
      ),
    });

    const resp = await this.ai.models.generateContent({
      model: this.modelo,
      contents: [{ role: 'user', parts: partes }],
      config: { responseMimeType: 'application/json' },
    });

    let j: any;
    try {
      j = JSON.parse(resp.text ?? '');
    } catch {
      throw new Error('a IA respondeu fora do formato JSON esperado');
    }

    return {
      titulo: String(j.titulo ?? 'Sem título').slice(0, 80),
      resumo: String(j.resumo ?? ''),
      transcricao: String(j.transcricao ?? ''),
      cenasVisuais: incluirVisual ? arr(j.cenasVisuais) : [],
      legenda: midia.legenda,
      autor: midia.autor,
      dataPublicacao: midia.dataPublicacao,
      acoes: arr(j.acoes),
      prazo:
        typeof j.prazo === 'string' && /^\d{4}-\d{2}-\d{2}/.test(j.prazo)
          ? j.prazo.slice(0, 10)
          : null,
      sugestoes: arr(j.sugestoes),
      tags: arr(j.tags).slice(0, 6),
      provedor: this.nome,
    };
  }

  /** Vídeos grandes: sobe para a Files API e espera ficar pronto. */
  private async enviarArquivo(caminho: string, mimeType: string, enviados: string[]) {
    let f = await this.ai.files.upload({ file: caminho, config: { mimeType } });
    enviados.push(f.name!);

    for (let i = 0; i < 30 && f.state === 'PROCESSING'; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      f = await this.ai.files.get({ name: f.name! });
    }

    if (f.state !== 'ACTIVE') {
      throw new Error(`o envio do vídeo para a IA não terminou (estado: ${f.state})`);
    }
    return { fileData: { fileUri: f.uri, mimeType } };
  }
}

const arr = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : [];

function montarPrompt(
  instrucao: string,
  visual: boolean,
  legenda: string,
  autor: string,
  data: string | null,
) {
  return `Você analisa posts do Instagram e gera um DOSSIÊ em português do Brasil para a pessoa
nunca mais precisar ver o post original (ele pode ser apagado). NÃO perca informação:
detalhes técnicos, nomes de programas, comandos, valores, componentes e passos devem aparecer.

${instrucao}
${visual ? '' : 'PLANO GRÁTIS: NÃO descreva o visual; deixe cenasVisuais como [].'}

Autor: ${autor || 'desconhecido'} | Publicado em: ${data ?? 'desconhecido'}
Legenda original:
"""${legenda || '(sem legenda)'}"""

Responda SOMENTE com JSON neste formato:
{
  "titulo": "título curto, até 50 caracteres",
  "resumo": "3 a 5 frases dizendo do que se trata e o que se aprende",
  "transcricao": "toda a fala, palavra por palavra ('' se não houver fala)",
  "cenasVisuais": ["Cena 1 (0:00-0:05): ...", "..."],
  "acoes": ["ações que o criador pede, ex.: 'Comentar SETUP para receber o link'"],
  "prazo": "AAAA-MM-DD se houver data limite (promoção, inscrição), senão null",
  "sugestoes": ["2 a 4 próximos passos práticos para quem salvou"],
  "tags": ["até 5 temas curtos em minúsculas"]
}`;
}
