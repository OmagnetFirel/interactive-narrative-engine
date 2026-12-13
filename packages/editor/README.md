# BranchPlay · editor

Interface de autoria do BranchPlay: o professor monta a aula como um grafo de cenas ligadas por escolhas, envia o vídeo de cada cena e salva o projeto.

Feito com React 19, React Flow (`@xyflow/react`), Tailwind CSS e Vite.

## Comandos

```bash
pnpm --filter editor dev       # http://localhost:3000
pnpm --filter editor build
pnpm --filter editor lint
```

Precisa do pacote `@ine/shared` compilado (`pnpm --filter @ine/shared build`) e da API rodando. Os endereços da API, do player e da mídia vêm de `VITE_API_URL`, `VITE_PLAYER_URL`, `VITE_MEDIA_URL` e `VITE_UPLOAD_API_URL`; em desenvolvimento, os padrões apontam para `localhost`.

## Onde está cada coisa

| Pasta | Conteúdo |
|---|---|
| `src/EditorWorkspace.tsx` | Canvas, criação e ligação de cenas, salvamento |
| `src/components/Nodes`, `src/components/Edges` | Cena e escolha (ligação com o texto editável) |
| `src/components/PropertiesPanel`, `VideoUpload`, `VideoPreview` | Propriedades da cena e envio do vídeo |
| `src/components/ValidationPanel` | Erros e avisos do grafo |
| `src/components/Tutorial` | Tutorial de primeiro uso |
| `src/pages` | Login, convite, lista de projetos e administração de usuários |
| `src/auth`, `src/services` | Sessão do autor e chamadas à API |

Visão geral do projeto: [README](../../README.md) · Arquitetura: [ARQUITETURA.md](../../ARQUITETURA.md)
