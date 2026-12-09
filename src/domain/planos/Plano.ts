export type TipoPlano = 'gratis' | 'premium';

/**
 * R4: cada plano decide quantas análises o usuário pode fazer por mês
 * e se a análise inclui a descrição visual.
 */
export abstract class Plano {
  abstract get tipo(): TipoPlano;
  abstract get nome(): string;
  abstract get limiteMensal(): number;
  abstract incluiVisual(): boolean;

  podeAnalisar(usoNoMes: number): boolean {
    return usoNoMes < this.limiteMensal;
  }

  static de(tipo: TipoPlano): Plano {
    if (tipo === 'premium') {
      return new PlanoPremium();
    }
    return new PlanoGratis();
  }
}

export class PlanoGratis extends Plano {
  get tipo(): TipoPlano {
    return 'gratis';
  }

  get nome(): string {
    return 'Grátis';
  }

  get limiteMensal(): number {
    return 5;
  }

  // No grátis a IA analisa só a fala e a legenda
  incluiVisual(): boolean {
    return false;
  }
}

/**
 * Sem fins lucrativos: o valor pago cobre o custo da API (centavos por vídeo).
 */
export class PlanoPremium extends Plano {
  get tipo(): TipoPlano {
    return 'premium';
  }

  get nome(): string {
    return 'Premium';
  }

  get limiteMensal(): number {
    return Number.POSITIVE_INFINITY;
  }

  incluiVisual(): boolean {
    return true;
  }
}
