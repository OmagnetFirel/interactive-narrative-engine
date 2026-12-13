# BranchPlay

Plataforma **open source** para criar e assistir aulas em vídeo com **narrativa ramificada**: em certos momentos, o aluno escolhe entre opções e cada escolha leva a um trecho de vídeo diferente.

O professor monta a aula num editor visual, como um grafo de cenas ligadas por escolhas. O aluno assiste no navegador, por um link, e decide o percurso. Tudo roda na infraestrutura da própria instituição, com Docker Compose, sem serviço de vídeo de terceiros.

> Protótipo desenvolvido como Trabalho de Conclusão de Curso em Sistemas de Informação no CEFET/RJ: *BranchPlay: uma plataforma open source para autoria, gerenciamento e distribuição de vídeos interativos com narrativa ramificada* (2026).

Aula de demonstração: <https://play.branchplay.tech/play/9856af62-64d2-4a05-9e3b-10670ce23f89>

---

## Funcionalidades

**Editor (professor)**
- Aula montada como grafo num canvas: cada nó é uma **cena** com o seu vídeo, e cada ligação é uma **escolha**, com o texto escrito sobre ela.
- Papéis identificados automaticamente a partir das ligações: cena inicial, bifurcação (duas ou mais saídas) e final.
- Upload do vídeo de cada cena, com conversão para HLS e prévia no próprio canvas.
- Validação durante a montagem: erros que impedem salvar e avisos que só orientam.
- Momento em que as escolhas aparecem configurável por cena.
- Loops de uma cena para ela mesma (por exemplo, "Ainda não entendi" repete a explicação).
- Projetos por autor, visibilidade pública ou privada e link de compartilhamento.
- Tutorial integrado, acesso por convite e painel de administração de usuários.

**Player (aluno)**
- Reprodução no navegador, sem cadastro, pelo link público do projeto.
- As escolhas aparecem sobre o vídeo, alguns segundos antes do fim da cena; dá para escolher com o mouse, com toque ou pelas teclas 1, 2, 3…
- **Sem escolha automática:** se o aluno não escolher, o vídeo pausa pouco antes do fim da cena e espera.
- As cenas escolhidas são encadeadas sem recarregar o vídeo.
- Qualidade adaptativa (360p a 1080p), controle de velocidade e layout para celular.

## Decisões de projeto

| Decisão | Por quê |
|---|---|
| **Um único tipo de nó, a cena** | A escolha é expressa pelas ligações; início, bifurcação e final são deduzidos do grafo, então o professor não precisa classificar nada. |
| **Pausar até a decisão, sem caminho padrão** | Se o player escolhesse sozinho, o aluno poderia assistir à aula inteira sem agir, como numa videoaula linear. Exigir a escolha mantém cada bifurcação como uma ação do aluno (modo ativo do modelo ICAP; Chi e Wylie, 2014). |
| **Sessão HLS que cresce a cada escolha** | Ao dar play, a API abre uma playlist HLS do tipo EVENT com as cenas até a primeira escolha. A cada decisão, ela anexa os segmentos da cena seguinte e o player os acrescenta ao mesmo buffer: a aula continua sem trocar de vídeo. |
| **Codificação padronizada** | Todos os vídeos são convertidos com os mesmos parâmetros (H.264, 30 fps, AAC 48 kHz, segmentos de 4 s), para que clipes de origens diferentes possam ser encadeados. |
| **Implantação própria** | O grafo fica em JSON/PostgreSQL e a mídia em arquivos HLS no servidor, formatos que a instituição copia e mantém sem depender de um fornecedor. |

### Regras de validação

| Tipo | Regra |
|---|---|
| Impede salvar | Aula vazia; aula sem nenhuma bifurcação; loop na cena inicial ou na final. |
| Apontado, sem bloquear | Sem cena inicial ou com mais de uma; cena sem ligações ou inalcançável; ligação para cena inexistente; cena sem vídeo; escolha sem texto; caminho que não chega a um final; ciclo entre cenas diferentes; escolhas configuradas para aparecer antes do começo do vídeo. |

## Arquitetura

Monorepo com quatro pacotes:

| Pacote | Papel | Tecnologias |
|---|---|---|
| `packages/editor` | Interface de autoria | React 19, React Flow (`@xyflow/react`), Tailwind CSS, Vite |
| `packages/api` | Projetos, autenticação, upload, conversão de vídeo e sessões HLS | Node.js 20, Express, FFmpeg, PostgreSQL |
| `packages/player` | Reprodução da aula com as escolhas | TypeScript, hls.js, Vite |
| `packages/shared` | Tipos do grafo, papéis das cenas e validação, usados pelos outros três | TypeScript |

Na implantação, o Docker Compose sobe também o PostgreSQL (projetos, usuários e registros de vídeo) e um Nginx que serve os segmentos HLS e as miniaturas. Em produção, um Caddy faz o HTTPS.

Detalhes dos fluxos de autoria, processamento de vídeo e reprodução: [ARQUITETURA.md](ARQUITETURA.md).

## Rodando localmente

### Pré-requisitos

- Node.js 20+
- pnpm 10+
- FFmpeg e ffprobe no `PATH` (para converter os vídeos)
- Docker e Docker Compose (opcional, para subir tudo junto ou só o banco)

### Com Docker Compose

```bash
git clone https://github.com/OmagnetFirel/interactive-narrative-engine.git
cd interactive-narrative-engine
cp .env.example .env        # ajuste ADMIN_EMAIL, ADMIN_PASSWORD e JWT_SECRET
docker compose up -d --build
```

| Serviço | Endereço |
|---|---|
| Editor | http://localhost:3000 |
| Player | http://localhost:5173 |
| API | http://localhost:3001 (saúde: `/health`) |
| Streaming HLS | http://localhost:8080 |
| PostgreSQL | localhost:5433 |

Entre no editor com o `ADMIN_EMAIL` e o `ADMIN_PASSWORD` do `.env`. Esse primeiro administrador é criado na subida da API e pode convidar outros autores.

### Sem Docker (modo de desenvolvimento)

```bash
pnpm install
pnpm --filter @ine/shared build
pnpm dev                    # editor, API e player em paralelo
```

Sem `DATABASE_URL`, a API guarda os projetos **em memória**, e eles se perdem ao reiniciar. Para persistir, suba só o banco (`docker compose up -d postgres`) e use a `DATABASE_URL` do `.env.example`.

Também é possível rodar cada parte separada: `pnpm dev:editor`, `pnpm dev:api` e `pnpm dev:player`.

### Variáveis de ambiente

O [`.env.example`](.env.example) lista todas, com comentários. As principais:

| Variável | Para quê |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Primeiro administrador do editor |
| `JWT_SECRET` | Assinatura das sessões de login |
| `DATABASE_URL` | PostgreSQL; sem ela, a API usa memória |
| `PUBLIC_PLAYER_URL` | Base dos links de compartilhamento |
| `CORS_ORIGINS` | Origens do editor e do player |
| `MAX_AUTHORS`, `MAX_PROJECTS_PER_USER`, `MAX_UPLOAD_BYTES_PER_USER` | Cotas por instalação e por autor |
| `RATE_LIMIT_*` | Limites de requisições |

## Implantação em produção

O [DEPLOY.md](DEPLOY.md) descreve a implantação com `docker-compose.prod.yml` (que inclui o Caddy para HTTPS): infraestrutura e DNS, variáveis de `.env.production`, migrations em `docker/migrations/`, firewall e backups (`ops/backup.sh`).

## Estrutura do repositório

```
packages/
  editor/      React: canvas, painel de propriedades, validação, tutorial, login e admin
  api/         Express: rotas, serviços de FFmpeg e de sessão HLS, repositórios
  player/      TypeScript: controladores de navegação e escolhas, serviço HLS, UI
  shared/      tipos do grafo, papéis das cenas, validação e normalização
docker/        Dockerfiles, nginx, Caddyfile, init.sql e migrations
ops/           script de backup
```

## Limitações

- Protótipo avaliado de forma exploratória, com amostra pequena; não mede aprendizagem.
- A atenção é a percebida pelo aluno, não medida objetivamente.
- Não há edição simultânea do mesmo projeto, integração com ambientes virtuais de aprendizagem, aplicativo nativo, cadastro aberto (autores entram por convite) nem relatórios dos caminhos escolhidos pelos alunos.
- A API converte um vídeo por vez.

## Licença

[MIT](LICENSE) © 2026 Victor Araujo Mouza da Silva
