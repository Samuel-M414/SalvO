import { Conteudo, TipoConteudo } from './Conteudo';

/**
 * Uma única imagem.
 * Não tem fala, então a IA só descreve a imagem e copia o texto dela.
 */
export class Post extends Conteudo {
  get tipo(): TipoConteudo {
    return 'post';
  }

  instrucaoParaIA(): string {
    return (
      'É uma imagem única (Post). Não há fala: deixe a transcrição vazia. ' +
      'Descreva a imagem com o máximo de detalhe e copie todo o texto que aparece nela.'
    );
  }

  tempoEstimadoSeg(): number {
    return 20;
  }
}
