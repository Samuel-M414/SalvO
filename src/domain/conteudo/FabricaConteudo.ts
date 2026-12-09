import { Dossie } from '../Dossie';
import { LinkInstagram } from '../LinkInstagram';
import { Carrossel } from './Carrossel';
import { Conteudo, ConteudoJSON } from './Conteudo';
import { Post } from './Post';
import { Reel } from './Reel';

/**
 * Decide qual subclasse de Conteudo criar: Reel, Post ou Carrossel.
 */
export class FabricaConteudo {
  static criar(
    link: LinkInstagram,
    qtdMidias: number,
    temVideo = false,
    salvoEm = new Date(),
  ): Conteudo {
    // Um link /p/ também pode ser um vídeo: nesse caso ele é tratado como Reel
    const ehVideoUnico = qtdMidias === 1 && temVideo;

    if (link.tipo === 'reel' || ehVideoUnico) {
      return new Reel(link, 1, salvoEm);
    }

    if (qtdMidias > 1) {
      return new Carrossel(link, qtdMidias, salvoEm);
    }

    return new Post(link, 1, salvoEm);
  }

  /** Reconstrói um conteúdo a partir do que foi salvo no arquivo JSON. */
  static deJSON(json: ConteudoJSON): Conteudo {
    const link = LinkInstagram.criar(json.url);
    const salvoEm = new Date(json.salvoEm);

    let conteudo: Conteudo;
    switch (json.tipo) {
      case 'reel':
        conteudo = new Reel(link, 1, salvoEm);
        break;
      case 'carrossel':
        conteudo = new Carrossel(link, json.qtdMidias, salvoEm);
        break;
      default:
        conteudo = new Post(link, 1, salvoEm);
    }

    conteudo.anexarDossie(new Dossie(json.dossie));

    const lembretes = json.lembretes.map((data) => new Date(data));
    conteudo.restaurar(json.status, lembretes);

    return conteudo;
  }
}
