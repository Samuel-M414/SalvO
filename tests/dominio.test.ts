import { describe, expect, it } from 'vitest';
import { AgendaLembretes } from '../src/domain/AgendaLembretes';
import { Biblioteca } from '../src/domain/Biblioteca';
import { Status } from '../src/domain/conteudo/Conteudo';
import { FabricaConteudo } from '../src/domain/conteudo/FabricaConteudo';
import { Dossie } from '../src/domain/Dossie';
import { LinkInstagram } from '../src/domain/LinkInstagram';
import { Plano } from '../src/domain/planos/Plano';
import { ServicoAnalise } from '../src/domain/ServicoAnalise';
import { Usuario } from '../src/domain/Usuario';
import { dadosFake, ExtratorFake, ProvedorFake } from './fakes';

const REEL = 'https://www.instagram.com/reel/ABC123/?igsh=xyz';

describe('R1 LinkInstagram', () => {
  it('normaliza e remove o rastreamento', () => {
    const l = LinkInstagram.criar(REEL);
    expect(l.url).toBe('https://www.instagram.com/reel/ABC123/');
    expect(l.tipo).toBe('reel');
  });
  it('recusa link que não é do Instagram', () => {
    expect(() => LinkInstagram.criar('https://youtube.com/watch?v=1')).toThrow();
  });
});

describe('R3 polimorfismo dos tipos', () => {
  it('a fábrica escolhe a subclasse certa', () => {
    expect(FabricaConteudo.criar(LinkInstagram.criar(REEL), 1).tipo).toBe('reel');
    const p = LinkInstagram.criar('https://instagram.com/p/XYZ/');
    expect(FabricaConteudo.criar(p, 1).tipo).toBe('post');
    const c = FabricaConteudo.criar(p, 4);
    expect(c.tipo).toBe('carrossel');
    expect(c.tempoEstimadoSeg()).toBe(120);
    expect(c.instrucaoParaIA()).toContain('4 mídias');
  });
});

describe('R5/R6 ciclo de vida e lembretes', () => {
  it('lido agenda +1, +3, +7; aplicado cancela', () => {
    const c = FabricaConteudo.criar(LinkInstagram.criar(REEL), 1);
    expect(() => c.marcarAplicado()).toThrow();
    const agora = new Date('2026-12-02T12:00:00Z');
    c.marcarLido(new AgendaLembretes(), agora);
    expect(c.status).toBe(Status.Lido);
    expect(c.lembretes.map((d) => d.toISOString().slice(0, 10))).toEqual([
      '2026-12-03',
      '2026-12-05',
      '2026-12-09',
    ]);
    c.marcarAplicado();
    expect(c.lembretes).toHaveLength(0);
    expect(() => c.marcarLido(new AgendaLembretes())).toThrow();
  });
});

describe('R4 planos', () => {
  it('grátis para em 5 análises e não inclui visual; premium não tem limite', () => {
    const u = new Usuario(Plano.de('gratis'));
    for (let i = 0; i < 5; i++) u.registrarAnalise();
    expect(u.podeAnalisar()).toBe(false);
    expect(() => u.registrarAnalise()).toThrow();
    u.trocarPlano(Plano.de('premium'));
    expect(u.podeAnalisar()).toBe(true);
    expect(u.plano.incluiVisual()).toBe(true);
  });
  it('a cota zera no mês seguinte', () => {
    const u = new Usuario(Plano.de('gratis'), new Date('2026-12-02'));
    for (let i = 0; i < 5; i++) u.registrarAnalise(new Date('2026-12-02'));
    expect(u.podeAnalisar(new Date('2027-01-01'))).toBe(true);
  });
});

describe('R8 selos do dossiê', () => {
  it('detecta "comenta X" na legenda e prazo vencido', () => {
    const d = new Dossie(
      dadosFake({ legenda: 'Comenta SETUP que eu te mando', prazo: '2026-11-01' }),
    );
    expect(d.selos(new Date('2026-12-02'))).toEqual(
      expect.arrayContaining(['acao-pendente', 'expirado']),
    );
  });
});

describe('ServicoAnalise', () => {
  it('R2 recusa duplicado e R9 descarta a mídia', async () => {
    const ext = new ExtratorFake();
    const s = new ServicoAnalise(ext, [new ProvedorFake()]);
    const u = new Usuario(Plano.de('premium'));
    const b = new Biblioteca();
    await s.analisar(REEL, u, b);
    await expect(
      s.analisar('https://instagram.com/reel/ABC123', u, b),
    ).rejects.toMatchObject({
      codigo: 'LINK_DUPLICADO',
      dossieExistenteId: 'ABC123',
    });
    expect(ext.descartados).toBe(1);
    expect(u.usoNoMes()).toBe(1);
  });
  it('R7 usa o próximo provedor quando o primeiro falha', async () => {
    const s = new ServicoAnalise(new ExtratorFake(), [
      new ProvedorFake('gemini', true),
      new ProvedorFake('simulado'),
    ]);
    const c = await s.analisar(REEL, new Usuario(Plano.de('premium')), new Biblioteca());
    expect(c.dossie.toJSON().provedor).toBe('simulado');
  });
  it('R4 o plano grátis pede análise sem visual', async () => {
    const p = new ProvedorFake();
    await new ServicoAnalise(new ExtratorFake(3), [p]).analisar(
      'https://instagram.com/p/Q1/',
      new Usuario(),
      new Biblioteca(),
    );
    expect(p.pedidos[0].incluirVisual).toBe(false);
    expect(p.pedidos[0].instrucao).toContain('carrossel');
  });
});
