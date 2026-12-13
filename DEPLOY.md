# Deploy de produção

Configuração dimensionada para até cinco autores, uma transcodificação por vez
e aproximadamente dez espectadores simultâneos.

## Infraestrutura

- Servidor Linux (VPS ou máquina da instituição) com 4 vCPU, 8 GB RAM e pelo
  menos 75 GB de disco SSD.
- Docker Engine com o plugin Compose.
- Um domínio com cinco hosts (editor, player, API, upload e mídia), apontando
  para o servidor. O Caddy obtém os certificados HTTPS automaticamente.
- Portas públicas: somente 80 e 443.
- PostgreSQL e containers da aplicação não devem publicar portas no host.

### Opcional: Cloudflare

Se o DNS estiver na Cloudflare, dá para usar o proxy (nuvem laranja) em
`editor`, `play` e `api`. Deixe `upload` e `media` só com DNS (nuvem cinza):
uploads podem exceder o limite do proxy gratuito, e vídeo não deve ser entregue
pelo CDN gratuito. Nesses dois hosts, a proteção contra DDoS e a franquia de
tráfego ficam por conta do servidor.

## Preparação

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

Substitua todos os valores de exemplo. Gere os segredos, por exemplo:

```bash
openssl rand -base64 48
```

Crie registros DNS para os cinco hosts apontando ao IPv4 da VPS. Antes de
subir a aplicação, confira se `.env.production` não está versionado.

## Inicialização

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml config
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

O primeiro usuário administrador é criado com `ADMIN_EMAIL` e
`ADMIN_PASSWORD`. Depois do login, ele pode gerar links de convite. Cada
convite serve para criar uma única conta e vale até o primeiro acesso, a menos
que um prazo seja definido ao criá-lo; não existe cadastro público.

## Migrations

Numa instalação nova, o banco é criado por `docker/init.sql`, que já tem o
esquema atual: nenhuma migration é necessária.

Numa instalação que já possua banco, aplique as migrations de
`docker/migrations/` que ainda não foram aplicadas, em ordem, antes de trocar a
versão da API. Reiniciar a API não atualiza o esquema.

| Migration | O que muda |
|---|---|
| `001_add_project_sharing.sql` | Visibilidade e link de compartilhamento dos projetos |
| `002_multiuser_auth.sql` | Usuários, convites, sessões de login e dono de cada projeto e vídeo |
| `003_public_by_default.sql` | Projetos passam a ser públicos por padrão |
| `004_invites_until_first_access.sql` | Convites sem prazo, válidos até o primeiro acesso |

Cada uma é aplicada assim (troque o nome do arquivo):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T postgres psql -U ine_user -d ine_database \
  < docker/migrations/001_add_project_sharing.sql
```

Ao iniciar, a API cria as tabelas de autenticação que estiverem faltando, mas
não as demais alterações, como visibilidade e link de compartilhamento.
Manter as migrations explícitas também facilita auditoria e recuperação.

## Firewall

Permita entrada TCP 80/443 e UDP 443. Não publique 5432, 3000, 3001, 5173 ou
8080.

Proteja o SSH: use só autenticação por chave e, se possível, restrinja a porta
22 a endereços conhecidos. Uma opção é acessar o servidor por uma VPN privada,
como o Tailscale, e então bloquear a porta 22 na interface pública.

## Backups

O script abaixo salva PostgreSQL e o volume de mídia e remove cópias locais
com mais de sete dias:

```bash
chmod +x ops/backup.sh
./ops/backup.sh
```

Agende-o diariamente e copie ao menos uma cópia semanal para outro provedor
ou computador. O backup diário oferecido pela VPS não substitui `pg_dump`.
Teste periodicamente a restauração em uma stack separada.

## Checklist de validação

1. `/health` retorna `ok` e os containers aparecem saudáveis.
2. Login incorreto é limitado após cinco tentativas.
3. O administrador gera um convite e o convidado cria sua conta.
4. Dois usuários não conseguem listar ou abrir projetos e vídeos um do outro.
5. Projeto privado não abre no player; projeto público abre pelo share token.
6. Upload de vídeo, transcodificação e reprodução HLS funcionam.
7. Uma segunda transcodificação simultânea recebe HTTP 429.
8. Reiniciar os containers preserva banco e mídia.
9. CPU, memória e disco permanecem estáveis durante dez reproduções.
10. Um backup é restaurado com sucesso em ambiente separado.

Configure alerta de disco em 70% e alerta crítico em 85%. Remova projetos ou
amplie o volume antes de atingir o limite; FFmpeg precisa de espaço temporário
durante a transcodificação.
