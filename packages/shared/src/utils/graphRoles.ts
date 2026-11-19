import type { GraphEdge, SceneRoles } from '../types/graph.js';

interface MinimalNode {
    id: string;
}

interface MinimalEdge {
    source: string;
    target: string;
}

/**
 * Papéis de uma cena, derivados apenas das conexões.
 *
 * Um loop (ligação da cena para ela mesma, como "rever esta parte") conta
 * como escolha da bifurcação, mas não define início nem final: a cena
 * continua sendo início se ninguém mais leva a ela, e final se ela não
 * leva a nenhuma outra cena.
 */
export function getSceneRoles(nodeId: string, edges: MinimalEdge[]): SceneRoles {
    let incomingFromOthers = 0;
    let outgoing = 0;
    let outgoingToOthers = 0;
    for (const edge of edges) {
        const isLoop = edge.source === edge.target;
        if (edge.target === nodeId && !isLoop) incomingFromOthers++;
        if (edge.source === nodeId) {
            outgoing++;
            if (!isLoop) outgoingToOthers++;
        }
    }
    return {
        isStart: incomingFromOthers === 0,
        isBranch: outgoing > 1,
        isEnd: outgoingToOthers === 0,
    };
}

/** A ligação volta para a própria cena? */
export function isSelfLoop(edge: MinimalEdge): boolean {
    return edge.source === edge.target;
}

/** Papéis de todas as cenas do grafo, indexados pelo id. */
export function computeSceneRoles(nodes: MinimalNode[], edges: MinimalEdge[]): Map<string, SceneRoles> {
    const roles = new Map<string, SceneRoles>();
    for (const node of nodes) {
        roles.set(node.id, getSceneRoles(node.id, edges));
    }
    return roles;
}

/** O grafo tem ao menos uma cena com duas ou mais escolhas? */
export function hasBranch(edges: MinimalEdge[]): boolean {
    const outgoing = new Map<string, number>();
    for (const edge of edges) {
        const count = (outgoing.get(edge.source) ?? 0) + 1;
        if (count > 1) return true;
        outgoing.set(edge.source, count);
    }
    return false;
}

export function getOutgoingEdges<E extends GraphEdge>(nodeId: string, edges: E[]): E[] {
    return edges.filter(edge => edge.source === nodeId);
}
