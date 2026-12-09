import { Conteudo } from './conteudo/Conteudo';
import { ErroSalvo } from './ErroSalvo';
import { LinkInstagram } from './LinkInstagram';

/** Agregado: a coleção de conteúdos do usuário. */
export class Biblioteca {
  private readonly itens = new Map<string, Conteudo>();

  contem(link: LinkInstagram): boolean {
    return this.itens.has(link.codigo);
  }

  /** R2: o mesmo post não entra duas vezes. */
  adicionar(c: Conteudo): void {
    if (this.itens.has(c.id)) {
      throw ErroSalvo.duplicado(c.id);
    }
    this.itens.set(c.id, c);
  }

  buscar(id: string): Conteudo {
    const c = this.itens.get(id);
    if (!c) {
      throw ErroSalvo.naoEncontrado();
    }
    return c;
  }

  /** Mais recentes primeiro. */
  listar(): Conteudo[] {
    const todos = [...this.itens.values()];
    return todos.sort((a, b) => b.salvoEm.getTime() - a.salvoEm.getTime());
  }

  lembretesVencidos(agora: Date = new Date()): Conteudo[] {
    return this.listar().filter((c) => c.lembretes.some((d) => d <= agora));
  }
}
