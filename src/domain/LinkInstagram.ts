import { ErroSalvo } from './ErroSalvo';

export type TipoPost = 'reel' | 'post';

/**
 * Objeto de valor (imutável): um link do Instagram já validado e normalizado.
 * R1: só aceita /reel/, /reels/, /p/ e /tv/; remove ?igsh=, utm e afins.
 */
export class LinkInstagram {
  private static readonly PADRAO =
    /^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/i;

  private constructor(
    readonly url: string,
    readonly codigo: string,
    readonly tipo: TipoPost,
  ) {}

  static criar(texto: string): LinkInstagram {
    const limpo = texto.trim();
    const m = LinkInstagram.PADRAO.exec(limpo);
    if (!m) {
      throw ErroSalvo.linkInvalido();
    }
    const rota = m[1].toLowerCase();
    const codigo = m[2];
    const tipo: TipoPost = rota.startsWith('reel') || rota === 'tv' ? 'reel' : 'post';
    const caminho = tipo === 'reel' ? 'reel' : 'p';
    return new LinkInstagram(
      `https://www.instagram.com/${caminho}/${codigo}/`,
      codigo,
      tipo,
    );
  }

  equals(outro: LinkInstagram): boolean {
    return this.codigo === outro.codigo;
  }
}
