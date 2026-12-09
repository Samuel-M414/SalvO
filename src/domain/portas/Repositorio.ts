import { ConteudoJSON } from '../conteudo/Conteudo';
import { UsuarioJSON } from '../Usuario';

export interface Estado {
  usuario: UsuarioJSON;
  conteudos: ConteudoJSON[];
}

/** Interface: onde o estado é guardado (arquivo JSON, memória nos testes...). */
export interface Repositorio {
  carregar(): Promise<Estado | null>;
  salvar(estado: Estado): Promise<void>;
}
