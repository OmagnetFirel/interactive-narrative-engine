import { createContext, useContext } from 'react';

/** Ações que a cena dispara no editor (o estado do grafo fica no EditorWorkspace). */
export interface SceneActions {
  /** Cria uma cena logo abaixo de `parentId`, já ligada a ela. */
  addChildScene: (parentId: string) => void;
}

export const SceneActionsContext = createContext<SceneActions>({
  addChildScene: () => {},
});

export function useSceneActions(): SceneActions {
  return useContext(SceneActionsContext);
}
