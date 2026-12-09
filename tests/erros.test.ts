import { describe, expect, it } from 'vitest';
import { classificarFalhaYtDlp } from '../server/ExtratorYtDlp';
import { Biblioteca } from '../src/domain/Biblioteca';
import { FabricaConteudo } from '../src/domain/conteudo/FabricaConteudo';
import { Dossie } from '../src/domain/Dossie';
import { ErroSalvo } from '../src/domain/ErroSalvo';
import { LinkInstagram } from '../src/domain/LinkInstagram';
import { Plano } from '../src/domain/planos/Plano';
import { Extrator, Midia } from '../src/domain/portas/Extrator';
import { ServicoAnalise } from '../src/domain/ServicoAnalise';
import { Usuario } from '../src/domain/Usuario';
import { dadosFake, ExtratorFake, ProvedorFake } from './fakes';

const REEL = 'https://www.instagram.com/reel/ABC123/';

/** Extrator que falha com um ErroSalvo escolhido no teste. */
class ExtratorQueFalha implements Extrator {
  constructor(private readonly erro: Error) {}

  async baixar(): Promise<Midia> {
    throw this.erro;
  }
}

/** Extrator lento: deixa a primeira análise "em andamento" até o teste liberar. */
class ExtratorLento extends ExtratorFake {
  liberar!: () => void;

  async baixar(): Promise<Midia> {
    await new Promise<void>((resolve) => {
      this.liberar = resolve;
    });
    return super.baixar();
  }
}

describe('R10 falhas não gravam nada nem gastam cota', () => {
  it('post apagado: erro tipado, cota intacta, biblioteca vazia e link liberado', async () => {
    const apagado = new ErroSalvo('CONTEUDO_INDISPONIVEL', 'apagado', 'extracao', false);
    const servico = new ServicoAnalise(new ExtratorQueFalha(apagado), [
      new ProvedorFake(),
    ]);
    const usuario = new Usuario(Plano.de('gratis'));
    const biblioteca = new Biblioteca();

    await expect(servico.analisar(REEL, usuario, biblioteca)).rejects.toMatchObject({
      codigo: 'CONTEUDO_INDISPONIVEL',
      etapa: 'extracao',
    });

    expect(usuario.usoNoMes()).toBe(0);
    expect(biblioteca.listar()).toHaveLength(0);
    // Quando o post voltar, o mesmo link pode ser analisado (não virou duplicado)
    expect(biblioteca.contem(LinkInstagram.criar(REEL))).toBe(false);
  });

  it('erro desconhecido do extrator também vira ErroSalvo', async () => {
    const servico = new ServicoAnalise(new ExtratorQueFalha(new Error('???')), [
      new ProvedorFake(),
    ]);
    await expect(
      servico.analisar(REEL, new Usuario(), new Biblioteca()),
    ).rejects.toBeInstanceOf(ErroSalvo);
  });

  it('todas as IAs fora do ar: IA_INDISPONIVEL e mídia descartada', async () => {
    const extrator = new ExtratorFake();
    const servico = new ServicoAnalise(extrator, [
      new ProvedorFake('gemini', true),
      new ProvedorFake('reserva', true),
    ]);
    const usuario = new Usuario();

    await expect(servico.analisar(REEL, usuario, new Biblioteca())).rejects.toMatchObject(
      {
        codigo: 'IA_INDISPONIVEL',
      },
    );
    expect(usuario.usoNoMes()).toBe(0);
    expect(extrator.descartados).toBe(1);
  });

  it('o mesmo link enviado duas vezes ao mesmo tempo é processado uma vez só', async () => {
    const extrator = new ExtratorLento();
    const servico = new ServicoAnalise(extrator, [new ProvedorFake()]);
    const usuario = new Usuario(Plano.de('premium'));
    const biblioteca = new Biblioteca();

    const primeira = servico.analisar(REEL, usuario, biblioteca);
    await expect(servico.analisar(REEL, usuario, biblioteca)).rejects.toMatchObject({
      codigo: 'ANALISE_EM_ANDAMENTO',
    });

    extrator.liberar();
    await primeira;
    expect(usuario.usoNoMes()).toBe(1);
  });

  it('link inválido e cota esgotada também são erros tipados', async () => {
    const servico = new ServicoAnalise(new ExtratorFake(), [new ProvedorFake()]);
    await expect(
      servico.analisar('https://youtube.com/x', new Usuario(), new Biblioteca()),
    ).rejects.toMatchObject({ codigo: 'LINK_INVALIDO' });

    const usuario = new Usuario(Plano.de('gratis'));
    for (let i = 0; i < 5; i++) {
      usuario.registrarAnalise();
    }
    await expect(servico.analisar(REEL, usuario, new Biblioteca())).rejects.toMatchObject(
      {
        codigo: 'COTA_EXCEDIDA',
      },
    );
  });
});

describe('classificação das falhas do yt-dlp', () => {
  it('traduz as mensagens técnicas em códigos que o usuário entende', () => {
    expect(classificarFalhaYtDlp({ code: 'ENOENT' }).codigo).toBe('ERRO_INTERNO');
    expect(classificarFalhaYtDlp({ killed: true }).codigo).toBe('TIMEOUT');
    expect(
      classificarFalhaYtDlp({ stderr: 'HTTP Error 429: Too Many Requests' }).codigo,
    ).toBe('INSTAGRAM_BLOQUEADO');
    expect(classificarFalhaYtDlp({ stderr: 'ERROR: Login required' }).codigo).toBe(
      'CONTA_PRIVADA',
    );
    expect(classificarFalhaYtDlp({ stderr: 'HTTP Error 404: Not Found' }).codigo).toBe(
      'CONTEUDO_INDISPONIVEL',
    );
    // Resposta real do Instagram para post inexistente (testado em 03/12/2026)
    const vazio =
      'ERROR: [Instagram] X: Instagram sent an empty media response. use --cookies';
    expect(classificarFalhaYtDlp({ stderr: vazio }).codigo).toBe('CONTEUDO_INDISPONIVEL');
    expect(classificarFalhaYtDlp({ stderr: 'getaddrinfo ENOTFOUND' }).codigo).toBe(
      'SEM_CONEXAO',
    );
  });
});

describe('correções de domínio', () => {
  it('prazo de hoje não aparece como vencido (fuso de Brasília)', () => {
    const dossie = new Dossie(dadosFake({ prazo: '2026-12-03' }));
    const hojeAsTres = new Date(2026, 11, 3, 15, 0); // 03/12 15h, horário local
    const amanha = new Date(2026, 11, 4, 9, 0);

    expect(dossie.selos(hojeAsTres)).toContain('prazo');
    expect(dossie.selos(hojeAsTres)).not.toContain('expirado');
    expect(dossie.selos(amanha)).toContain('expirado');
  });

  it('link /p/ com um vídeo vira Reel', () => {
    const link = LinkInstagram.criar('https://instagram.com/p/VIDEO1/');
    expect(FabricaConteudo.criar(link, 1, true).tipo).toBe('reel');
    expect(FabricaConteudo.criar(link, 1, false).tipo).toBe('post');
  });

  it('selo "sem fala" só aparece em Reel (polimorfismo de esperaFala)', () => {
    const semFala = new Dossie(dadosFake({ transcricao: '' }));

    const reel = FabricaConteudo.criar(LinkInstagram.criar(REEL), 1);
    reel.anexarDossie(semFala);
    expect(reel.selos()).toContain('sem-fala');

    const carrossel = FabricaConteudo.criar(
      LinkInstagram.criar('https://instagram.com/p/C1/'),
      9,
    );
    carrossel.anexarDossie(semFala);
    expect(carrossel.selos()).not.toContain('sem-fala');
  });
});
