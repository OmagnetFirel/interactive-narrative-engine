# Arquitetura do BranchPlay

Este documento descreve como o BranchPlay está organizado e como funcionam os quatro fluxos principais: autoria, processamento de vídeo, reprodução e persistência. Para instalar e rodar, veja o [README](README.md); para produção, o [DEPLOY.md](DEPLOY.md).

## Índice

1. [Visão geral](#visão-geral)
2. [Modelo de dados](#modelo-de-dados)
3. [Fluxo de autoria](#fluxo-de-autoria)
4. [Fluxo de processamento de vídeo](#fluxo-de-processamento-de-vídeo)
5. [Fluxo de reprodução](#fluxo-de-reprodução)
6. [Persistência e implantação](#persistência-e-implantação)
7. [Autenticação e limites](#autenticação-e-limites)
8. [Referência da API](#referência-da-api)

---

## Visão geral

O BranchPlay é um monorepo com quatro pacotes que compartilham o mesmo modelo de grafo:

```
            professor                                 aluno
                │                                       │
        ┌───────▼────────┐                     ┌────────▼────────┐
        │     editor     │                     │     player      │
        │ React + React  │                     │ TypeScript +    │
        │ Flow           │                     │ hls.js          │
        └───────┬────────┘                     └────────┬────────┘
                │  projetos, upload                     │  projeto público,
                │                                       │  sessão HLS
                └──────────────┐         ┌──────────────┘
                         ┌─────▼─────────▼─────┐
                         │         api         │
                         │ Express + FFmpeg    │
                         └─────┬─────────┬─────┘
                               │         │ segmentos HLS
                    ┌──────────▼──┐  ┌───▼──────────────┐
                    │ PostgreSQL  │  │ volume de mídia  │──► Nginx ──► player
                    └─────────────┘  └──────────────────┘

        shared: tipos do grafo, papéis das cenas e validação (usado pelos três)
```

| Pacote | Responsabilidade |
|---|---|
| `editor` | Canvas de autoria, painel de propriedades, upload, validação, tutorial, login, convites e administração. |
| `api` | Projetos, autenticação, upload e conversão de vídeo com FFmpeg, sessões HLS de reprodução. |
| `player` | Abre o projeto público, reproduz em HLS, mostra as escolhas e pede à API as cenas seguintes. |
| `shared` | Tipos (`InteractiveGraph`, `GraphNode`, `GraphEdge`), `getSceneRoles` e `validateGraph`. |

---

## Modelo de dados

Uma aula é um **grafo direcionado**: as cenas são os nós e as escolhas são as arestas. Há um único tipo de nó, a cena (`type: "video"`), que corresponde a um trecho de vídeo. O texto de cada aresta é o rótulo do botão que o aluno vê.

```json
{
  "id": "aula-aquecimento",
  "name": "Aula: aquecimento global",
  "visibility": "public",
  "nodes": [
    { "id": "1", "type": "video", "position": { "x": 250, "y": 0 },
      "data": { "label": "Introdução", "videoUrl": ".../intro.m3u8",
                "duration": 10, "choiceBeforeEnd": 7 } },
    { "id": "2", "type": "video", "position": { "x": 60, "y": 300 },
      "data": { "label": "Explicação da professora", "videoUrl": ".../explicacao.m3u8",
                "duration": 10 } },
    { "id": "3", "type": "video", "position": { "x": 440, "y": 300 },
      "data": { "label": "Camada de ozônio", "videoUrl": ".../ozonio.m3u8",
                "duration": 10, "endMessage": "Fim da aula." } }
  ],
  "edges": [
    { "id": "e1-2", "source": "1", "target": "2", "label": "É a Terra esquentando" },
    { "id": "e1-3", "source": "1", "target": "3", "label": "É o buraco na camada de ozônio" }
  ]
}
```

| Campo da cena (`data`) | Significado |
|---|---|
| `label` | Nome da cena no editor. |
| `videoUrl`, `thumbnail`, `duration` | Playlist HLS, miniatura e duração, preenchidas após a conversão. |
| `choiceBeforeEnd` | Quantos segundos antes do fim as escolhas aparecem (cenas com bifurcação; padrão: 7). |
| `endMessage` | Mensagem de encerramento (cenas finais). |

### Papéis das cenas

O papel de cada cena é **deduzido do grafo** (`packages/shared/src/utils/graphRoles.ts`), e o autor não precisa marcá-lo:

| Papel | Regra |
|---|---|
| Início | Nenhuma ligação de entrada vinda de outra cena. |
| Bifurcação | Duas ou mais ligações de saída. |
| Final | Nenhuma ligação de saída para outra cena. |

Uma ligação de uma cena para ela mesma (loop) é ignorada no cálculo de início e final. Com ela, uma explicação pode ser repetida ("Ainda não entendi") até o aluno seguir adiante.

### Validação

`validateGraph` (`packages/shared/src/utils/graphValidation.ts`) roda no editor durante a montagem e também na API ao salvar:

| Gravidade | Códigos |
|---|---|
| Impede salvar | `empty_graph`, `no_branch` (aula sem nenhuma bifurcação, que seria um vídeo linear), `invalid_self_loop` (loop na cena inicial ou final). |
| Erro informativo | `missing_start`, `orphan_node`, `unreachable_node`, `invalid_edge`. |
| Aviso | `multiple_starts`, `missing_video`, `missing_label`, `no_reachable_end`, `cycle`, `choice_timing`. |

Ciclos entre cenas diferentes são permitidos, porque podem fazer sentido numa aula (voltar para refazer uma escolha), mas geram aviso.

---

## Fluxo de autoria

1. O autor cria cenas no canvas (botão **Adicionar cena**, que posiciona a cena no centro da tela, ou o **+** abaixo de uma cena, que cria uma cena filha já ligada) e liga uma cena à outra arrastando as alças.
2. No painel de propriedades, nomeia a cena e envia o vídeo. A API guarda uma cópia temporária, lê os metadados com `ffprobe` (duração, resolução, taxa de quadros) e devolve um identificador; a duração da cena é preenchida sem digitação.
3. O editor pede a conversão e consulta o status até o vídeo ficar pronto; então mostra a miniatura e a prévia do clipe na própria cena.
4. O texto de cada escolha é editado diretamente sobre a ligação. Nas bifurcações, o autor define `choiceBeforeEnd`; nas cenas finais, a mensagem de encerramento.
5. O painel de validação acompanha a montagem. O editor avisa sobre alterações não salvas e pede confirmação antes de excluir uma cena.
6. Ao salvar, o projeto vai para a API como o documento JSON acima. Projetos são **públicos por padrão** e abertos por um link com `shareToken`; o modo privado funciona como rascunho, porque o player só abre projetos públicos.

Um tutorial em cinco passos apoia o primeiro uso.

---

## Fluxo de processamento de vídeo

A conversão acontece na própria API, com FFmpeg, no servidor onde o BranchPlay está instalado (`packages/api/src/services/ffmpegService.ts`). Nenhum arquivo vai para um serviço de vídeo de terceiros.

1. `POST /api/videos/upload` recebe o arquivo (multipart) e lê os metadados. Antes disso, o editor lê a resolução do arquivo no navegador e avisa o autor quando ela fica abaixo de 480p, sem impedir o envio.
2. `POST /api/videos/:videoId/process` responde imediatamente que o pedido foi aceito; a conversão segue em segundo plano.
3. O editor consulta `GET /api/videos/:videoId/status` até o status ficar `ready`.

A conversão gera, com `libx264`, até quatro variantes HLS (1080p, 720p, 480p e 360p, sem ultrapassar a resolução original; vídeos menores que 360p são ampliados para 360p), uma playlist mestra e uma miniatura. Os parâmetros são **padronizados** para que vídeos de origens diferentes possam ser encadeados na reprodução:

| Parâmetro | Valor |
|---|---|
| Vídeo | H.264, 30 fps, GOP fixo, `yuv420p` |
| Áudio | AAC estéreo, 48 kHz (vídeos sem áudio recebem uma faixa silenciosa) |
| Segmentos | MPEG-TS de 4 s |

A API converte **um vídeo por vez** (`transcodeLock.ts`): um pedido feito durante outra conversão é recusado, e o editor pode tentar de novo. Ao final, o arquivo temporário é removido. A saída fica em `hls/<videoId>/` no volume de mídia, servido pelo Nginx.

---

## Fluxo de reprodução

O player (`packages/player`) carrega o projeto por `GET /api/projects/share/:token`, encontra a cena inicial e reproduz em HLS: nativamente onde o navegador suporta, ou com hls.js.

### Sessão HLS

Para encadear cenas sem recarregar o vídeo, a API mantém uma **sessão de reprodução** (`hlsSessionService.ts`):

1. Ao dar play, `POST /api/sessions` cria uma playlist HLS do tipo `EVENT`, com endereço fixo, contendo as cenas até o primeiro ponto de escolha (a cena inicial e as que seguem em linha reta).
2. Alguns segundos antes do fim da cena (`choiceBeforeEnd`), o player mostra as opções sobre o vídeo. O aluno escolhe com o mouse, com toque ou pelas teclas 1, 2, 3…
3. A opção escolhida define a ligação e, com ela, a próxima cena. `POST /api/sessions/:id/append` anexa à playlist os segmentos dessa cena (e das que seguem em linha reta), separados por `#EXT-X-DISCONTINUITY`.
4. O player recarrega a playlist e acrescenta os segmentos ao mesmo buffer: a reprodução continua sem trocar de fonte.
5. No final, `POST /api/sessions/:id/end` encerra a sessão.

O append envia `expectedCount`, o número de vídeos que a sessão deve ter antes dele. Isso o torna idempotente (um append repetido não duplica a cena) e permite que a mesma cena apareça mais de uma vez no percurso, como num loop. Se as contagens não batem, a API responde `409`.

Se a sessão falhar, o player recorre a uma playlist concatenada do percurso (`POST /api/playlists/stitch`).

### Sem escolha automática

Não há caminho padrão nem escolha por tempo esgotado. Se o aluno não escolher, o vídeo **pausa pouco antes do fim da cena** e uma mensagem pede a decisão (`CHOICE_PAUSE_LEAD_SEC`, em `packages/player/src/core/config.ts`). Se o player escolhesse sozinho, o aluno poderia assistir à aula inteira sem agir, como numa videoaula linear.

### Configuração do hls.js

Como a playlist da sessão é `EVENT` (sem `#EXT-X-ENDLIST`), o hls.js a trata como transmissão ao vivo. Por isso a configuração do modo de sessão (`HLS_STITCHED_CONFIG`) usa `liveMaxLatencyDurationCount: Infinity`: com um limite finito, o hls.js pularia para perto do fim de cenas longas para "alcançar o ao vivo".

### Celular

Em telas de toque, um toque mostra ou esconde os controles, os menus de qualidade e velocidade abrem como painéis inferiores, e, com o celular em pé, a tela vira uma grade fixa: vídeo logo abaixo do cabeçalho e escolhas no espaço que sobra, rolando se não couberem. No iPhone, onde a tela cheia de elementos é limitada, o player usa uma tela cheia simulada.

---

## Persistência e implantação

| Dado | Onde fica |
|---|---|
| Projetos (grafo em JSON) | PostgreSQL, tabela `projects` (`graph` em `jsonb`) |
| Registros de vídeo | PostgreSQL, tabela `videos` |
| Usuários, convites e sessões de login | PostgreSQL |
| Segmentos HLS e miniaturas | Volume de arquivos, servido pelo Nginx |

Sem `DATABASE_URL`, a API usa armazenamento em memória, útil só para desenvolvimento: os projetos se perdem ao reiniciar.

A implantação de referência é o Docker Compose: PostgreSQL, API com FFmpeg, editor, player e Nginx para a mídia; em produção (`docker-compose.prod.yml`), um Caddy faz o HTTPS. O esquema inicial está em `docker/init.sql` e as alterações em `docker/migrations/`, aplicadas manualmente na ordem (ver [DEPLOY.md](DEPLOY.md)).

---

## Autenticação e limites

- O editor é restrito a **autores convidados**. O primeiro administrador é criado na subida da API a partir de `ADMIN_EMAIL` e `ADMIN_PASSWORD`; ele convida outros autores. Um convite vale até o primeiro acesso (ou pelo prazo definido ao criá-lo).
- Senhas com Argon2. O login devolve um token de acesso de 15 minutos e um token de renovação de 30 dias, em cookie `httpOnly`, que é rotacionado a cada uso.
- Cada autor vê e edita só os próprios projetos. O administrador acessa todos e tem uma página de usuários com os projetos de cada um e os links públicos.
- O aluno não precisa de conta: o player só abre projetos públicos, e a sessão de reprodução só aceita vídeos que pertencem ao projeto do link.
- Cotas por instalação e por autor (`MAX_AUTHORS`, `MAX_PROJECTS_PER_USER`, `MAX_UPLOAD_BYTES_PER_USER`) e limites de requisições (`RATE_LIMIT_*`).

---

## Referência da API

| Método | Rota | Uso |
|---|---|---|
| GET | `/health` | Estado da API e do banco |
| POST | `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` | Sessão do autor |
| GET | `/api/auth/me` | Autor logado |
| POST | `/api/auth/invites` | Criar convite (admin) |
| GET / POST | `/api/auth/invites/:token`, `/api/auth/invites/:token/accept` | Consultar e aceitar convite |
| GET | `/api/admin/users` | Usuários e os seus projetos (admin) |
| GET / POST | `/api/projects`, `/api/projects/:id` | Listar, abrir e salvar projetos do autor |
| GET | `/api/projects/share/:token` | Projeto público, usado pelo player |
| GET | `/api/videos` | Vídeos do autor |
| POST | `/api/videos/upload`, `/api/videos/:videoId/process` | Enviar e converter vídeo |
| GET | `/api/videos/:videoId/status` | Andamento da conversão |
| POST | `/api/videos/check-compatibility`, `/api/videos/:videoId/retranscode`, `/api/videos/retranscode-all` | Verificar e refazer a conversão de vídeos antigos |
| POST | `/api/sessions`, `/api/sessions/:id/append`, `/api/sessions/:id/end` | Sessão HLS de reprodução |
| POST | `/api/playlists/stitch` | Playlist concatenada (alternativa à sessão) |
