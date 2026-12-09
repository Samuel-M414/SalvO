import { AgendaLembretes } from '../AgendaLembretes';
import { Dossie, DadosDossie, Selo } from '../Dossie';
import { ErroSalvo } from '../ErroSalvo';
import { LinkInstagram } from '../LinkInstagram';

export enum Status {
  Novo = 'novo',
  Lido = 'lido',
  Aplicado = 'aplicado',
}

export type TipoConteudo = 'reel' | 'post' | 'carrossel';

export interface ConteudoJSON {
  id: string;
  tipo: TipoConteudo;
  url: string;
  status: Status;
  salvoEm: string;
  lembretes: string[];
  qtdMidias: number;
  dossie: DadosDossie;
}

/**
 * Classe abstrata: um conteúdo salvo do Instagram.
 * Encapsulamento: status e lembretes são privados, e só mudam pelos métodos
 * que aplicam as regras R5 e R6.
 */
export abstract class Conteudo {
  private _status: Status = Status.Novo;
  private _lembretes: Date[] = [];
  private _dossie?: Dossie; // composição: o dossiê pertence ao conteúdo

  constructor(
    readonly link: LinkInstagram,
    readonly qtdMidias: number = 1,
    readonly salvoEm: Date = new Date(),
  ) {}

  /** O dossiê é anexado uma única vez, depois da análise. */
  anexarDossie(dossie: Dossie): void {
    if (this._dossie) throw new Error('Este conteúdo já tem dossiê.');
    this._dossie = dossie;
  }

  get dossie(): Dossie {
    if (!this._dossie) throw new Error('Conteúdo ainda não analisado.');
    return this._dossie;
  }

  abstract get tipo(): TipoConteudo;

  /** R3 (polimorfismo): cada tipo diz à IA como analisar a sua mídia. */
  abstract instrucaoParaIA(): string;

  /** R3 (polimorfismo): tempo para consumir o original. */
  abstract tempoEstimadoSeg(): number;

  /**
   * Polimorfismo: só faz sentido avisar "sem fala" em quem deveria ter fala.
   * Por padrão não; o Reel sobrescreve e responde que sim.
   */
  protected esperaFala(): boolean {
    return false;
  }

  /** R8: os selos do dossiê, ajustados ao tipo do conteúdo. */
  selos(hoje: Date = new Date()): Selo[] {
    const selos = this.dossie.selos(hoje);
    if (this.esperaFala()) {
      return selos;
    }
    return selos.filter((selo) => selo !== 'sem-fala');
  }

  get id(): string {
    return this.link.codigo;
  }

  get status(): Status {
    return this._status;
  }

  // Devolve uma cópia: quem está de fora não consegue mexer na lista original
  get lembretes(): Date[] {
    return [...this._lembretes];
  }

  /** R5 + R6: só sai de Novo; ao ler, agenda os lembretes de revisão. */
  marcarLido(agenda: AgendaLembretes, agora: Date = new Date()): void {
    if (this._status !== Status.Novo) {
      throw new ErroSalvo(
        'ACAO_INVALIDA',
        `Não dá para marcar como lido um conteúdo "${this._status}".`,
        'validacao',
        false,
      );
    }
    this._status = Status.Lido;
    this._lembretes = agenda.agendar(agora);
  }

  /** R5 + R6: só depois de lido; aplicar o conhecimento cancela os lembretes. */
  marcarAplicado(): void {
    if (this._status !== Status.Lido) {
      throw new ErroSalvo(
        'ACAO_INVALIDA',
        'Leia o dossiê antes de marcar como concluído.',
        'validacao',
        false,
      );
    }
    this._status = Status.Aplicado;
    this._lembretes = [];
  }

  /** Usado só para reconstruir a partir do arquivo salvo. */
  restaurar(status: Status, lembretes: Date[]): void {
    this._status = status;
    this._lembretes = lembretes;
  }

  toJSON(): ConteudoJSON {
    return {
      id: this.id,
      tipo: this.tipo,
      url: this.link.url,
      status: this._status,
      salvoEm: this.salvoEm.toISOString(),
      lembretes: this._lembretes.map((d) => d.toISOString()),
      qtdMidias: this.qtdMidias,
      dossie: this.dossie.toJSON(),
    };
  }
}
