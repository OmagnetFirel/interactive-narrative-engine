import type { Express, Request, Response } from 'express';
import type { InteractiveGraph } from '@ine/shared';
import { getBlockingErrors, normalizeGraph, validateGraph } from '@ine/shared';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from '../middleware/requireAdmin.js';
import { buildShareUrl, getProjectsRepository } from '../repositories/projectsRepo.js';
import { listUsers } from '../services/authService.js';
import { quotas } from '../config/runtime.js';

export function registerProjectsRoutes(app: Express) {
    const repo = getProjectsRepository();

    // Public: resolve project by share token (player)
    app.get('/api/projects/share/:token', async (req: Request, res: Response) => {
        try {
            const project = await repo.getByShareToken(req.params.token);
            if (!project) return res.status(404).json({ error: 'Projeto não encontrado' });
            res.json(project);
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Erro ao buscar projeto';
            console.error('❌ /api/projects/share/:token:', msg);
            res.status(500).json({ error: msg });
        }
    });

    app.get('/api/projects', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
        try {
            const projects = await repo.list(req.user!.sub);
            res.json({ projects, count: projects.length });
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Erro ao listar projetos';
            console.error('❌ /api/projects list:', msg);
            res.status(500).json({ error: msg });
        }
    });

    app.post('/api/projects', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
        const body = req.body as InteractiveGraph;

        if (!body || !body.id || !body.name || !Array.isArray(body.nodes) || !Array.isArray(body.edges)) {
            return res.status(400).json({
                error: 'Grafo inválido: id, name, nodes e edges são obrigatórios',
            });
        }

        // Converte formatos antigos (nós de escolha/fim) e exige ao menos uma bifurcação.
        const normalized = normalizeGraph(body.nodes as never[], body.edges as never[]);
        const graph: InteractiveGraph = { ...body, nodes: normalized.nodes, edges: normalized.edges };
        const blocking = getBlockingErrors(validateGraph(graph.nodes, graph.edges));
        if (blocking.length > 0) {
            return res.status(422).json({
                error: blocking[0].message,
                code: 'GRAPH_NOT_SAVABLE',
                errors: blocking,
            });
        }

        try {
            // O administrador pode editar o projeto de outra pessoa: o dono original é mantido.
            let ownerId = req.user!.sub;
            if (req.user!.role === 'admin') {
                const owned = await repo.getOwned(graph.id);
                if (owned?.ownerId) ownerId = owned.ownerId;
            }
            const existing = await repo.get(graph.id, ownerId);
            if (!existing && await repo.countByOwner(ownerId) >= quotas.projectsPerUser) {
                return res.status(409).json({
                    error: `Limite de ${quotas.projectsPerUser} projetos por usuário atingido`,
                    code: 'PROJECT_QUOTA_EXCEEDED',
                    limit: quotas.projectsPerUser,
                });
            }
            const saved = await repo.upsert(graph, ownerId);
            const shareUrl = saved.shareToken ? buildShareUrl(saved.shareToken) : undefined;
            console.log(`✅ Projeto salvo (${repo.mode}): ${saved.name} (${saved.nodes.length} nós)`);
            res.status(201).json({
                message: 'Projeto criado com sucesso',
                project: saved,
                shareToken: saved.shareToken,
                shareUrl,
            });
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Erro ao salvar projeto';
            console.error('❌ /api/projects upsert:', msg);
            res.status(500).json({ error: msg });
        }
    });

    // Admin: usuários e os projetos de cada um (com o link público, quando houver).
    app.get('/api/admin/users', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
        try {
            const [users, owned] = await Promise.all([listUsers(), repo.listAllOwned()]);
            const summarize = ({ graph }: { graph: InteractiveGraph }) => ({
                id: graph.id,
                name: graph.name,
                visibility: graph.visibility ?? 'public',
                scenes: graph.nodes?.length ?? 0,
                choices: graph.edges?.length ?? 0,
                updatedAt: graph.metadata?.updatedAt ?? null,
                shareUrl: graph.visibility !== 'private' && graph.shareToken ? buildShareUrl(graph.shareToken) : null,
            });
            const knownIds = new Set(users.map((u) => u.id));
            const result = users.map((user) => ({
                ...user,
                projects: owned.filter((p) => p.ownerId === user.id).map(summarize),
            }));
            const orphans = owned.filter((p) => !p.ownerId || !knownIds.has(p.ownerId)).map(summarize);
            res.json({ users: result, orphans });
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Erro ao listar usuários';
            console.error('❌ /api/admin/users:', msg);
            res.status(500).json({ error: msg });
        }
    });

    app.get('/api/projects/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
        try {
            const project = req.user!.role === 'admin'
                ? (await repo.getOwned(req.params.id))?.graph ?? null
                : await repo.get(req.params.id, req.user!.sub);
            if (!project) return res.status(404).json({ error: 'Projeto não encontrado' });
            res.json(project);
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Erro ao buscar projeto';
            console.error('❌ /api/projects get:', msg);
            res.status(500).json({ error: msg });
        }
    });
}
