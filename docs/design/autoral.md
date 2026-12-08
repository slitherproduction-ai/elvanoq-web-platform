# Portal — direção autoral (dezembro de 2026)

Substitui a camada "Signature" (novembro), que usava brilhos, cartões, degradês
e rótulos em maiúsculas espaçadas. O Portal passa a seguir as mesmas regras
aprovadas para os apps no redesign autoral (28/11/2026).

## Quem usa e para quê

Gente comum, no Brasil, com uma lista de um provedor e uma TV. O trabalho do
Portal é um só: levar a lista até a TV. Tudo na página inicial serve a isso;
revenda, segurança e documentos ficam um passo atrás.

## Tokens

| Papel | Valor |
|---|---|
| Fundo | `#080B11` |
| Texto | `#EEF2F8` |
| Secundário | `#B8C1CE` |
| Apagado | `#8C97A8` |
| Linhas | `rgba(238,242,248,0.10)` |
| Link / ativo | `#7FB2FF` |
| OK | `#5EE0A8` |
| Ao vivo / erro | `#FF5A5F` |
| Aviso | `#E8B44C` |

- Só Inter (a fonte dos apps). Escala: 13 · 15 · 17 · 20 · 26 · 34 · 52.
  Títulos em peso 500–600 com espaçamento negativo, nunca 800.
  Números (códigos, preços) em algarismos tabulares.
- Sem maiúsculas espaçadas, sem palavra destacada em cor no título,
  sem "↗" ou "→" colado no texto dos links.
- Linhas finas no lugar de cartões. Raio só em campos e botões (8 px).
- Botão principal claro com texto escuro; foco com contorno azul `#7FB2FF`.
  Secundário: link sublinhado.
- Movimento: um só momento, que responde ao que a pessoa digita (o código).
  Nada de entrada animada por seção.

## Página inicial

```
┌ cabeçalho: marca · navegação · Área do parceiro · idioma ───────────────┐
│ Abra o app na TV.            │ ┌──────────── TV ────────────┐            │
│ Digite o código que aparece. │ │  tela real do app (demo)   │ (sangra    │
│ [ LG-3F9A21C07B44  ] Enviar  │ └────────────────────────────┘  à direita)│
│ TV LG reconhecida            │      ─┴─                                  │
├─ Onde funciona ──────────────────────────────────────────────────────────┤
│ Aparelho      Como instalar            Situação                   link    │
│ Android       APK ...                  ● Disponível                       │
│ ...                                                                       │
├─ Como funciona (sequência real: 1 instalar, 2 enviar, 3 ativar) ────────┤
├─ Preço em uma frase: 7 dias de teste, R$ 24,90 por ano por aparelho, Pix ┤
├─ O que o app faz / o que não faz (duas colunas) ─────────────────────────┤
├─ Perguntas · rodapé ─────────────────────────────────────────────────────┤
```

O elemento memorável é o campo do código: a pessoa digita o que a TV mostra,
o Portal reconhece o sistema pelo formato (`LG-`, `SM-`, `VD-`, `WH-`, `TT-`,
`IOS-`, `ROKU-`) e abre Adicionar lista já preenchido (`?codigo=`, que o
Portal já aceitava). Formato de MAC (Android) leva a Adicionar lista sem
preencher, com o aviso de onde digitar.

## Revisão contra o "jeito padrão"

- Herói com título enorme, degradê e dois botões → trocado por um herói que
  faz a tarefa (o campo do código) e a tela real do app.
- Três cartões iguais de recursos → tabela de aparelhos com a situação real de
  cada um (inclusive o que ainda está em análise na loja).
- Rótulo em maiúsculas acima de cada seção → título simples em texto normal.
- Números 01/02/03 só onde há sequência de verdade (instalar → enviar → ativar).
- Texto que serviria para qualquer concorrente → fatos do produto: prefixos de
  código, 7 dias, R$ 24,90 por ano, Pix, Media Station X.
- Fundo quase preto e linhas finas são regra aprovada da marca (não escolha
  livre): mantidos, mas sem o único acento berrante; o azul só marca link e
  estado ativo.

## Implementação

`dist/autoral.css` é a última folha em todas as páginas (substitui
`brand.css`). A página inicial ganhou HTML novo; as demais mantêm a estrutura
e recebem o sistema visual pela folha. Nenhum ID, URL, script ou fluxo foi
alterado; `home-code.js` só monta o endereço `/adicionar-lista/?codigo=`.
