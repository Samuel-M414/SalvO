import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Estado, Repositorio } from '../src/domain/portas/Repositorio';

/** Persistência em arquivo JSON (como na Aula 9). */
export class RepositorioJson implements Repositorio {
  // Fila: uma gravação só começa quando a anterior termina
  private fila: Promise<void> = Promise.resolve();

  constructor(private readonly arquivo: string) {}

  async carregar(): Promise<Estado | null> {
    let texto: string;
    try {
      texto = await readFile(this.arquivo, 'utf8');
    } catch {
      return null; // primeira vez: ainda não existe arquivo
    }

    // Arquivo existe mas está quebrado: melhor parar do que sobrescrever os dados
    try {
      return JSON.parse(texto);
    } catch {
      throw new Error(
        `O arquivo ${this.arquivo} está corrompido. Restaure um backup antes de continuar.`,
      );
    }
  }

  salvar(estado: Estado): Promise<void> {
    const gravacao = this.fila.then(() => this.gravarComSeguranca(estado));
    this.fila = gravacao.catch(() => {}); // uma falha não trava as próximas
    return gravacao;
  }

  /** Grava num arquivo temporário e só depois troca: nunca fica um JSON pela metade. */
  private async gravarComSeguranca(estado: Estado): Promise<void> {
    await mkdir(path.dirname(this.arquivo), { recursive: true });
    const temporario = this.arquivo + '.tmp';
    await writeFile(temporario, JSON.stringify(estado, null, 2), 'utf8');
    await rename(temporario, this.arquivo);
  }
}
