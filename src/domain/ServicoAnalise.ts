import { Biblioteca } from './Biblioteca';
import { Conteudo } from './conteudo/Conteudo';
import { FabricaConteudo } from './conteudo/FabricaConteudo';
import { Dossie } from './Dossie';
import { ErroSalvo } from './ErroSalvo';
import { LinkInstagram } from './LinkInstagram';
import { Extrator, Midia } from './portas/Extrator';
import { ProvedorIA } from './portas/ProvedorIA';
import { Usuario } from './Usuario';

/**
 * Orquestra a análise. Recebe o extrator e a lista de provedores pelo
 * construtor (injeção de dependência): nos testes, a gente passa versões falsas.
 *
 * R10: qualquer falha vira um ErroSalvo e NADA é gravado nem descontado da cota.
 */
export class ServicoAnalise {
  // Códigos dos posts que estão sendo analisados agora (evita processar duas vezes)
  private readonly emAndamento = new Set<string>();

  constructor(
    private readonly extrator: Extrator,
    private readonly provedores: ProvedorIA[], // em ordem de preferência
  ) {
    if (provedores.length === 0) {
      throw new Error('Informe pelo menos um provedor de IA.');
    }
  }

  async analisar(
    url: string,
    usuario: Usuario,
    biblioteca: Biblioteca,
  ): Promise<Conteudo> {
    // R1: valida e limpa o link
    const link = LinkInstagram.criar(url);

    // R2: não analisa duas vezes o mesmo post
    if (biblioteca.contem(link)) {
      throw ErroSalvo.duplicado(link.codigo);
    }
    if (this.emAndamento.has(link.codigo)) {
      throw new ErroSalvo(
        'ANALISE_EM_ANDAMENTO',
        'Esse post já está sendo analisado. Aguarde alguns segundos.',
        'biblioteca',
      );
    }

    // R4: respeita a cota do plano
    if (!usuario.podeAnalisar()) {
      throw new ErroSalvo(
        'COTA_EXCEDIDA',
        `Você usou as ${usuario.plano.limiteMensal} análises do plano ${usuario.plano.nome} ` +
          'deste mês. A cota renova no dia 1º.',
        'cota',
        false,
      );
    }

    this.emAndamento.add(link.codigo);
    try {
      return await this.baixarEAnalisar(link, usuario, biblioteca);
    } finally {
      this.emAndamento.delete(link.codigo);
    }
  }

  private async baixarEAnalisar(
    link: LinkInstagram,
    usuario: Usuario,
    biblioteca: Biblioteca,
  ): Promise<Conteudo> {
    // R10: se o download falhar, o erro sobe direto (sem dossiê falso, sem gastar cota)
    const midia = await this.baixar(link);

    try {
      // R3: a fábrica escolhe Reel, Post ou Carrossel
      const temVideo = midia.arquivos.some((a) => a.mime.startsWith('video/'));
      const conteudo = FabricaConteudo.criar(link, midia.arquivos.length, temVideo);

      const dados = await this.analisarComFallback(conteudo, midia, usuario);
      conteudo.anexarDossie(new Dossie(dados));

      // Só desconta a cota e grava depois que tudo deu certo
      usuario.registrarAnalise();
      biblioteca.adicionar(conteudo);
      return conteudo;
    } finally {
      // R9: o vídeo nunca fica guardado, só o texto
      await midia.descartar();
    }
  }

  private async baixar(link: LinkInstagram): Promise<Midia> {
    try {
      return await this.extrator.baixar(link);
    } catch (erro) {
      if (erro instanceof ErroSalvo) {
        throw erro;
      }
      // Erro que o extrator não soube classificar
      throw new ErroSalvo(
        'CONTEUDO_INDISPONIVEL',
        'Não conseguimos buscar este post no Instagram. Confira o link e tente de novo.',
        'extracao',
      );
    }
  }

  /** R7: se um provedor falhar, tenta o próximo da lista. */
  private async analisarComFallback(conteudo: Conteudo, midia: Midia, usuario: Usuario) {
    const erros: string[] = [];

    for (const provedor of this.provedores) {
      try {
        const pedido = {
          midia: midia,
          instrucao: conteudo.instrucaoParaIA(), // polimorfismo: depende do tipo
          incluirVisual: usuario.plano.incluiVisual(), // polimorfismo: depende do plano
        };
        return await provedor.analisar(pedido);
      } catch (erro) {
        erros.push(`${provedor.nome}: ${(erro as Error).message}`);
      }
    }

    console.warn('[ia] todos os provedores falharam:', erros.join(' | '));
    throw new ErroSalvo(
      'IA_INDISPONIVEL',
      'Os modelos de análise estão indisponíveis agora. Tente de novo em instantes.',
      'ia',
    );
  }
}
