import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  IconChevronRight,
  IconCopy,
  IconExternalLink,
  IconFolder,
  IconLock,
  IconUser,
  IconUserShield,
} from '@tabler/icons-react';
import { api, type AdminProjectSummary, type AdminUsersResponse } from '../services/api';
import { useAuth } from '../auth/AuthContext';

type LoadState = 'loading' | 'ready' | 'error';

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function formatDate(iso: string | null): string | null {
  return iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null;
}

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs text-text-secondary hover:text-primary transition-colors"
      onClick={() => {
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <IconCopy size={14} stroke={1.75} aria-hidden="true" />
      {copied ? 'Copiado!' : 'Copiar'}
    </button>
  );
}

function ProjectRow({ project }: { project: AdminProjectSummary }) {
  const updated = formatDate(project.updatedAt);
  return (
    <li className="py-3 pl-4 border-l-2 border-border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/editor/${encodeURIComponent(project.id)}`}
          className="font-medium text-text hover:text-primary transition-colors"
        >
          {project.name}
        </Link>
        <span className="text-xs text-text-secondary">
          {plural(project.scenes, 'cena', 'cenas')} · {plural(project.choices, 'conexão', 'conexões')}
          {updated && ` · atualizado em ${updated}`}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        {project.shareUrl ? (
          <>
            <a
              href={project.shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-mono text-primary hover:underline break-all"
            >
              <IconExternalLink size={14} stroke={1.75} aria-hidden="true" className="shrink-0" />
              {project.shareUrl}
            </a>
            <CopyLinkButton url={project.shareUrl} />
          </>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
            <IconLock size={14} stroke={1.75} aria-hidden="true" />
            Privado — sem link público
          </span>
        )}
      </div>
    </li>
  );
}

function OwnerNode({
  title,
  subtitle,
  isAdmin,
  projects,
}: {
  title: string;
  subtitle?: string;
  isAdmin?: boolean;
  projects: AdminProjectSummary[];
}) {
  const Icon = isAdmin ? IconUserShield : IconUser;
  return (
    <details className="card p-0 group" open={projects.length > 0}>
      <summary className="flex flex-wrap items-center gap-3 p-4 cursor-pointer list-none select-none">
        <IconChevronRight
          size={16}
          stroke={2}
          aria-hidden="true"
          className="text-text-secondary transition-transform group-open:rotate-90"
        />
        <Icon size={20} stroke={1.75} aria-hidden="true" className="text-primary" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-text">
            {title}
            {isAdmin && <span className="badge ml-2 align-middle">admin</span>}
          </div>
          {subtitle && <div className="text-xs text-text-secondary break-all">{subtitle}</div>}
        </div>
        <span className="badge">{plural(projects.length, 'projeto', 'projetos')}</span>
      </summary>
      <div className="px-4 pb-3 pl-11">
        {projects.length === 0 ? (
          <p className="text-sm text-text-secondary pb-2">Nenhum projeto salvo.</p>
        ) : (
          <ul>
            {projects.map((p) => (
              <ProjectRow key={p.id} project={p} />
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    setErrorMessage(null);
    try {
      setData(await api.getAdminUsers());
      setState('ready');
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Falha ao carregar usuários');
      setState('error');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user?.role === 'admin') void load();
  }, [load, user?.role]);

  if (user && user.role !== 'admin') return <Navigate to="/" replace />;

  const totalProjects = data
    ? data.users.reduce((sum, u) => sum + u.projects.length, 0) + data.orphans.length
    : 0;

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="chrome border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 h-[72px] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-lg bg-copper shrink-0" />
            <div>
              <h1 className="text-lg font-semibold text-text">Usuários</h1>
              <p className="text-sm text-text-secondary">
                {data
                  ? `${plural(data.users.length, 'usuário', 'usuários')} · ${plural(totalProjects, 'projeto', 'projetos')}`
                  : 'Cada usuário e os projetos que ele salvou.'}
              </p>
            </div>
          </div>
          <Link to="/" className="btn-secondary">
            ← Projetos
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-3">
        {state === 'loading' && <p className="text-sm text-text-secondary animate-pulse">Carregando usuários…</p>}

        {state === 'error' && (
          <div className="card border-danger/30 p-6">
            <p className="text-danger font-medium mb-4">{errorMessage}</p>
            <button type="button" onClick={() => void load()} className="btn-secondary">
              Tentar novamente
            </button>
          </div>
        )}

        {state === 'ready' && data && (
          <>
            {data.users.map((u) => (
              <OwnerNode
                key={u.id}
                title={u.name}
                subtitle={u.email}
                isAdmin={u.role === 'admin'}
                projects={u.projects}
              />
            ))}
            {data.orphans.length > 0 && (
              <OwnerNode
                title="Sem dono"
                subtitle="Projetos criados antes das contas de usuário"
                projects={data.orphans}
              />
            )}
            <p className="flex items-center gap-1.5 text-xs text-text-secondary pt-2">
              <IconFolder size={14} stroke={1.75} aria-hidden="true" />
              Clique no nome de um projeto para abri-lo no editor. Ao salvar, ele continua pertencendo ao dono original.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
