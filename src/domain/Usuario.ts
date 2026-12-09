import { ErroSalvo } from './ErroSalvo';
import { Plano, TipoPlano } from './planos/Plano';

export interface UsuarioJSON {
  plano: TipoPlano;
  usoNoMes: number;
  mesReferencia: string;
}

/**
 * O usuário guarda o plano e quantas análises já fez no mês.
 * A contagem é privada e zera sozinha quando o mês vira.
 */
export class Usuario {
  private _usoNoMes = 0;
  private _mesReferencia: string;

  constructor(
    private _plano: Plano = Plano.de('gratis'),
    agora: Date = new Date(),
  ) {
    this._mesReferencia = Usuario.mesDe(agora);
  }

  get plano(): Plano {
    return this._plano;
  }

  usoNoMes(agora: Date = new Date()): number {
    this.virarMesSePreciso(agora);
    return this._usoNoMes;
  }

  podeAnalisar(agora: Date = new Date()): boolean {
    return this._plano.podeAnalisar(this.usoNoMes(agora));
  }

  registrarAnalise(agora: Date = new Date()): void {
    if (!this.podeAnalisar(agora)) {
      const limite = this._plano.limiteMensal;
      throw new ErroSalvo(
        'COTA_EXCEDIDA',
        `Limite do plano ${this._plano.nome} atingido (${limite}/mês).`,
        'cota',
        false,
      );
    }
    this._usoNoMes++;
  }

  trocarPlano(plano: Plano): void {
    this._plano = plano;
  }

  private virarMesSePreciso(agora: Date): void {
    const mesAtual = Usuario.mesDe(agora);

    if (mesAtual !== this._mesReferencia) {
      this._mesReferencia = mesAtual;
      this._usoNoMes = 0;
    }
  }

  /** "2026-12" para qualquer dia de dezembro de 2026. */
  private static mesDe(data: Date): string {
    return data.toISOString().slice(0, 7);
  }

  toJSON(): UsuarioJSON {
    return {
      plano: this._plano.tipo,
      usoNoMes: this._usoNoMes,
      mesReferencia: this._mesReferencia,
    };
  }

  static deJSON(json: UsuarioJSON): Usuario {
    const usuario = new Usuario(Plano.de(json.plano));
    usuario._usoNoMes = json.usoNoMes;
    usuario._mesReferencia = json.mesReferencia;
    return usuario;
  }
}
