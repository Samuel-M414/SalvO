import { DadosDossie } from '../Dossie';
import { Midia } from './Extrator';

export interface PedidoAnalise {
  midia: Midia;
  instrucao: string; // vem do tipo de conteúdo (polimorfismo)
  incluirVisual: boolean; // vem do plano do usuário
}

/** Interface: qualquer IA que transforme mídia em dossiê (Gemini, Ollama, simulado...). */
export interface ProvedorIA {
  readonly nome: string;
  analisar(pedido: PedidoAnalise): Promise<DadosDossie>;
}
