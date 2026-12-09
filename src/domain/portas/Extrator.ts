import { LinkInstagram } from '../LinkInstagram';

export interface ArquivoMidia {
  caminho: string;
  mime: string; // video/mp4, image/jpeg...
}

/** A mídia baixada fica só no servidor e precisa ser descartada depois (R9). */
export interface Midia {
  arquivos: ArquivoMidia[];
  legenda: string;
  autor: string;
  dataPublicacao: string | null;
  descartar(): Promise<void>;
}

/** Interface: quem sabe baixar um post (hoje: yt-dlp; amanhã: API da Meta). */
export interface Extrator {
  baixar(link: LinkInstagram): Promise<Midia>;
}
