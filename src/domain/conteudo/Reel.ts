import { Conteudo, TipoConteudo } from './Conteudo';

/**
 * Um vídeo curto do Instagram.
 * A IA precisa transcrever a fala e descrever o que aparece na tela.
 */
export class Reel extends Conteudo {
  get tipo(): TipoConteudo {
    return 'reel';
  }

  instrucaoParaIA(): string {
    return (
      'É um vídeo curto (Reel). Transcreva TODA a fala, palavra por palavra. ' +
      'Descreva o visual cena a cena: o que aparece na tela, textos sobrepostos, ' +
      'código, telas de programas, componentes, gestos e demonstrações.'
    );
  }

  tempoEstimadoSeg(): number {
    return 60;
  }

  protected esperaFala(): boolean {
    return true;
  }
}
