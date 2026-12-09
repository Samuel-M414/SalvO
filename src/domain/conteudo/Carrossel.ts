import { Conteudo, TipoConteudo } from './Conteudo';

/**
 * Várias imagens (ou vídeos) no mesmo post.
 * A IA descreve cada mídia separadamente, na ordem.
 */
export class Carrossel extends Conteudo {
  get tipo(): TipoConteudo {
    return 'carrossel';
  }

  instrucaoParaIA(): string {
    return (
      `É um carrossel com ${this.qtdMidias} mídias. Para CADA uma, em ordem, ` +
      'gere um item em cenasVisuais começando com "Imagem N:", com descrição ' +
      'detalhada e todo o texto escrito nela. Se alguma for vídeo, transcreva a fala.'
    );
  }

  tempoEstimadoSeg(): number {
    const segundosPorImagem = 30;
    return segundosPorImagem * this.qtdMidias;
  }
}
