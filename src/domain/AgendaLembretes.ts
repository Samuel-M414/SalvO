/** R6: revisão espaçada. Ao ler o dossiê, agenda lembretes em +1, +3 e +7 "unidades". */
export class AgendaLembretes {
  static readonly INTERVALOS = [1, 3, 7];
  static readonly DIA_MS = 24 * 60 * 60 * 1000;
  static readonly MINUTO_MS = 60 * 1000;

  /** unidadeMs = um dia na vida real; um minuto na demo. */
  constructor(private readonly unidadeMs: number = AgendaLembretes.DIA_MS) {}

  agendar(apartirDe: Date): Date[] {
    return AgendaLembretes.INTERVALOS.map(
      (n) => new Date(apartirDe.getTime() + n * this.unidadeMs),
    );
  }

  static vencidos(lembretes: Date[], agora: Date = new Date()): Date[] {
    return lembretes.filter((d) => d <= agora);
  }
}
