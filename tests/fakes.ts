import { DadosDossie } from '../src/domain/Dossie';
import { Extrator, Midia } from '../src/domain/portas/Extrator';
import { PedidoAnalise, ProvedorIA } from '../src/domain/portas/ProvedorIA';

export function dadosFake(extra: Partial<DadosDossie> = {}): DadosDossie {
  return {
    titulo: 'Setup',
    resumo: 'r',
    transcricao: 'fala',
    cenasVisuais: [],
    legenda: '',
    autor: '@x',
    dataPublicacao: null,
    acoes: [],
    prazo: null,
    sugestoes: [],
    tags: [],
    provedor: 'fake',
    ...extra,
  };
}

export class ExtratorFake implements Extrator {
  descartados = 0;
  constructor(
    private qtd = 1,
    private falhar = false,
  ) {}
  async baixar(): Promise<Midia> {
    if (this.falhar) throw new Error('bloqueado');
    return {
      arquivos: Array.from({ length: this.qtd }, (_, i) => ({
        caminho: `m${i}`,
        mime: 'image/jpeg',
      })),
      legenda: 'comenta SETUP',
      autor: '@x',
      dataPublicacao: null,
      descartar: async () => {
        this.descartados++;
      },
    };
  }
}

export class ProvedorFake implements ProvedorIA {
  pedidos: PedidoAnalise[] = [];
  constructor(
    readonly nome = 'fake',
    private falhar = false,
  ) {}
  async analisar(p: PedidoAnalise): Promise<DadosDossie> {
    this.pedidos.push(p);
    if (this.falhar) throw new Error('fora do ar');
    return dadosFake({ provedor: this.nome });
  }
}
