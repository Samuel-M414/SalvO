/** Em que etapa da análise a falha aconteceu. */
export type EtapaFalha =
  'validacao' | 'biblioteca' | 'cota' | 'extracao' | 'ia' | 'servidor';

/** O motivo da falha, numa lista fechada que a interface sabe explicar. */
export type CodigoErro =
  | 'LINK_INVALIDO'
  | 'LINK_DUPLICADO'
  | 'ANALISE_EM_ANDAMENTO'
  | 'COTA_EXCEDIDA'
  | 'CONTEUDO_INDISPONIVEL'
  | 'CONTA_PRIVADA'
  | 'INSTAGRAM_BLOQUEADO'
  | 'SEM_CONEXAO'
  | 'TIMEOUT'
  | 'IA_INDISPONIVEL'
  | 'NAO_ENCONTRADO'
  | 'ACAO_INVALIDA'
  | 'ERRO_INTERNO';

export interface ErroSalvoJSON {
  codigo: CodigoErro;
  etapa: EtapaFalha;
  erro: string; // a mensagem, já pronta para mostrar ao usuário
  recuperavel: boolean;
  consomeCota: false; // nenhuma falha desconta análise do plano
  dossieExistenteId?: string;
}

/**
 * Erro do domínio do Salvô.
 *
 * Em vez de um Error genérico com um texto qualquer, cada falha diz O QUE deu
 * errado (codigo) e ONDE (etapa). Assim o servidor escolhe o status HTTP certo
 * e a interface mostra uma mensagem clara, sem o usuário perder cota.
 */
export class ErroSalvo extends Error {
  constructor(
    readonly codigo: CodigoErro,
    mensagem: string,
    readonly etapa: EtapaFalha,
    readonly recuperavel: boolean = true,
    readonly dossieExistenteId?: string,
  ) {
    super(mensagem);
    this.name = 'ErroSalvo';
  }

  // Atalhos para os erros que aparecem em mais de um lugar

  static linkInvalido(): ErroSalvo {
    return new ErroSalvo(
      'LINK_INVALIDO',
      'Cole um link válido de Reel, Post ou Carrossel do Instagram.',
      'validacao',
      false,
    );
  }

  static duplicado(id: string): ErroSalvo {
    return new ErroSalvo(
      'LINK_DUPLICADO',
      'Você já salvou este post. Abrimos o dossiê para você.',
      'biblioteca',
      false,
      id,
    );
  }

  static naoEncontrado(): ErroSalvo {
    return new ErroSalvo(
      'NAO_ENCONTRADO',
      'Conteúdo não encontrado.',
      'biblioteca',
      false,
    );
  }

  toJSON(): ErroSalvoJSON {
    return {
      codigo: this.codigo,
      etapa: this.etapa,
      erro: this.message,
      recuperavel: this.recuperavel,
      consomeCota: false,
      dossieExistenteId: this.dossieExistenteId,
    };
  }
}
