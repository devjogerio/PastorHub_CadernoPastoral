# Design — Sistema de Ícones do Site Institucional PastorHub

> Data: 2026-11-28
> Escopo: site institucional (versões estática e React), antes de qualquer substituição visual.

## Intent
Unificar os ícones usados no site institucional em um catálogo canônico com tokens de estilo, estados, acessibilidade e carregamento consistentes.

## Goals
- Um único vocabulário visual de ícones para o site institucional.
- Tamanhos, peso, cor, espaçamento, alinhamento e estados padronizados.
- Responsivo mobile/desktop.
- Acessibilidade: ícones decorativos com `aria-hidden`; controles com rótulo/estado acessível.
- Otimização: uso local, sem dependência nova no estático; React reaproveitando ícones equivalentes.

## Non-goals
- Migrar ícones de outros apps (admin, usuário, versículos) nesta fase.
- Renomear semântica de ícones já existentes.

## Constraints
- Estático: `window.icon(name, cls)` em `pastorhub-static/js/icons.js`; estilos `.icon`, `.icon-sm`, `.icon-lg`.
- React: `lucide-react`; componentes com `className`/tamanho.
- Tokens existentes: `--navy`, `--blue`, `--lime`, `--accent`, `--muted`, `--ink`.

## Approaches
1. **Catálogo canônico unificado** (escolhido): centralizar paths canônicos e wrappers; React usa mesmo vocabulário normalizado.
2. **Adapters por plataforma** mantendo dois sistemas: adiado por risco de duplicação.

## Decisions
- Catálogo canônico com nomes normalizados.
- Tokens: size, stroke, color, estados, foco.
- Substituição por mapeamento semântico.

## Remaining
- Implementar plano em `docs/superpowers/plans/2026-11-28-icon-system-site.md`.
