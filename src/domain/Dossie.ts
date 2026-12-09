/** Tudo o que a IA extraiu do post. É isso que fica salvo para sempre (o vídeo não). */
export interface DadosDossie {
  titulo: string;
  resumo: string;
  transcricao: string;
  cenasVisuais: string[];
  legenda: string;
  autor: string;
  dataPublicacao: string | null; // ISO (AAAA-MM-DD)
  acoes: string[];
  prazo: string | null; // ISO, se o criador deu um prazo
  sugestoes: string[];
  tags: string[];
  provedor: string; // quem gerou: gemini, simulado...
}

export type Selo = 'acao-pendente' | 'prazo' | 'expirado' | 'sem-fala' | 'simulado';

export class Dossie {
  private static readonly PADROES_ACAO = [
    /comenta(?:r|e)?\s+["“']?([A-Za-zÀ-ú0-9]+)/i,
    /manda(?:r)?\s+(?:uma\s+)?(?:dm|direct|mensagem)/i,
    /link\s+na\s+bio/i,
  ];

  constructor(private readonly dados: DadosDossie) {}

  get titulo(): string {
    return this.dados.titulo;
  }

  get acoes(): string[] {
    return [...this.dados.acoes];
  }

  /** R8: ação pedida pelo criador e prazo viram selos. Prazo vencido = "pode ter expirado". */
  selos(hoje: Date = new Date()): Selo[] {
    const selos: Selo[] = [];

    if (this.temAcaoPendente()) {
      selos.push('acao-pendente');
    }

    if (this.dados.prazo) {
      // O prazo vale até o fim do dia, no horário local (e não meia-noite UTC)
      const fimDoPrazo = new Date(`${this.dados.prazo.slice(0, 10)}T23:59:59`);
      const prazoVenceu = fimDoPrazo < hoje;
      if (prazoVenceu) {
        selos.push('expirado');
      } else {
        selos.push('prazo');
      }
    }

    if (this.dados.transcricao.trim() === '') {
      selos.push('sem-fala');
    }

    if (this.dados.provedor === 'simulado') {
      selos.push('simulado');
    }

    return selos;
  }

  /** A IA pode não ter listado a ação; então a gente também procura na legenda. */
  temAcaoPendente(): boolean {
    if (this.dados.acoes.length > 0) {
      return true;
    }

    for (const padrao of Dossie.PADROES_ACAO) {
      if (padrao.test(this.dados.legenda)) {
        return true;
      }
    }
    return false;
  }

  toJSON(): DadosDossie {
    return {
      ...this.dados,
      cenasVisuais: [...this.dados.cenasVisuais],
    };
  }
}
