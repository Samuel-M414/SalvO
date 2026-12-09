import { DadosDossie } from '../src/domain/Dossie';
import { PedidoAnalise, ProvedorIA } from '../src/domain/portas/ProvedorIA';

/** Plano C: sem internet/sem chave, ainda gera um dossiê (marcado como simulado). */
export class ProvedorSimulado implements ProvedorIA {
  readonly nome = 'simulado';

  async analisar({ midia, incluirVisual }: PedidoAnalise): Promise<DadosDossie> {
    const legenda = midia.legenda || '';

    // Usa a primeira frase da legenda como título
    const frases = legenda.split(/[.!?\n]/);
    const primeiraFrase = frases.find((frase) => frase.trim().length > 5)?.trim();

    // Procura "comenta PALAVRA" na legenda
    const acao = /comenta(?:r|e)?\s+["“']?([A-Za-zÀ-ú0-9]+)/i.exec(legenda);

    return {
      titulo: (primeiraFrase ?? 'Post salvo').slice(0, 50),
      resumo: legenda
        ? legenda.slice(0, 300)
        : 'Não foi possível acessar o post agora. Dossiê de exemplo.',
      transcricao: '',
      cenasVisuais: incluirVisual
        ? midia.arquivos.map(
            (_, i) => `Mídia ${i + 1}: (descrição indisponível no modo simulado)`,
          )
        : [],
      legenda,
      autor: midia.autor || '@desconhecido',
      dataPublicacao: midia.dataPublicacao,
      acoes: acao ? [`Comentar "${acao[1].toUpperCase()}" para receber o material`] : [],
      prazo: null,
      sugestoes: [
        'Assistir o post original enquanto ele existe',
        'Tentar analisar de novo mais tarde',
      ],
      tags: [],
      provedor: this.nome,
    };
  }
}
