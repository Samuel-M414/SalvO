# Salvô

Transforma vídeos e posts salvos do Instagram em **conhecimento permanente**.

**O problema:** a gente salva reels úteis e nunca mais vê; o que manda para os outros se perde no chat; e o criador pode apagar o post a qualquer momento.

**A solução:** você cola o link e o Salvô baixa a mídia **só no servidor**, usa IA multimodal (Gemini) para **transcrever a fala e descrever o visual** (cena a cena ou imagem a imagem) e guarda um **dossiê** de texto: título, resumo, transcrição, visual, ações pedidas pelo criador ("comenta X") e prazo. Depois, lembra você de revisar em +1, +3 e +7 dias.

Projeto final de Programação Orientada a Objetos (UNIFESP, 2/2026), Grupo 16.

## Como rodar

```bash
npm install
cp .env.example .env   # cole sua GEMINI_API_KEY
npm run dev            # API em :3001 + interface em http://localhost:5173
npm test               # 19 testes (regras de negócio)
```

Requer `yt-dlp` e `ffmpeg` no PATH. Regras visuais da interface em [`DESIGN.md`](DESIGN.md).

## Modelo de domínio (`src/domain`)

| Conceito de POO | Onde |
|---|---|
| Classe abstrata + herança | `Conteudo` → `Reel`, `Post`, `Carrossel`; `Plano` → `PlanoGratis`, `PlanoPremium` |
| Polimorfismo | `instrucaoParaIA()`, `tempoEstimadoSeg()` e `esperaFala()` mudam por tipo; `incluiVisual()` e `limiteMensal` mudam por plano |
| Interfaces | `ProvedorIA` (Gemini, Simulado), `Extrator` (yt-dlp), `Repositorio` (JSON em `dados/estado.json`) |
| Encapsulamento | `status` e `lembretes` privados em `Conteudo`; `usoNoMes` em `Usuario` |
| Composição | `Conteudo` tem um `Dossie`; `Biblioteca` tem os conteúdos |
| Injeção de dependência | `ServicoAnalise` recebe o extrator e a lista de provedores |
| Herança de classe da linguagem | `ErroSalvo extends Error`, com `codigo` e `etapa` da falha |

## Regras de negócio

- **R1** só aceita links do Instagram e remove rastreadores (`LinkInstagram`)
- **R2** o mesmo post não entra duas vezes (`Biblioteca`)
- **R3** cada tipo diz à IA como analisar sua mídia (`Reel`/`Post`/`Carrossel`)
- **R4** Grátis: 5 análises/mês, sem visual; Premium: ilimitado com visual (`Plano`, `Usuario`)
- **R5** status só avança: novo → lido → concluído (`Conteudo`); a interface marca como lido sozinha depois de alguns segundos com o dossiê aberto
- **R6** ao ler, agenda revisões em +1, +3, +7; aplicar cancela (`AgendaLembretes`)
- **R7** se um provedor de IA falhar, tenta o próximo (`ServicoAnalise`); o simulado só entra sem chave ou com `SIMULADO_COMO_RESERVA=1`
- **R8** ações do criador e prazos viram selos (`Dossie`)
- **R9** a mídia baixada é sempre apagada (`ServicoAnalise`, `ExtratorYtDlp`, `ProvedorGemini`)
- **R10** toda falha vira um `ErroSalvo` (link inválido, duplicado, post apagado ou privado, bloqueio, tempo esgotado, IA fora do ar): nada é gravado e a cota não é descontada; o servidor responde o status HTTP correspondente
