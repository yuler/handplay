import { isCategoryId, isGameId } from './games/catalog';
import type { CategoryId, GameId } from './games/types';

export type Route =
  | { name: 'lobby' }
  | { name: 'category'; category: CategoryId }
  | { name: 'play'; id: GameId };

export interface RouteState {
  fromLobby?: boolean;
  fromCategory?: CategoryId;
}

/** Returns null for unknown paths so callers can redirect to the lobby. */
export function parseRoute(pathname: string): Route | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/index.html') return { name: 'lobby' };
  const cat = /^\/([a-z0-9-]+)$/.exec(path);
  if (cat && isCategoryId(cat[1])) return { name: 'category', category: cat[1] };
  const m = /^\/play\/([a-z0-9-]+)$/.exec(path);
  if (m && isGameId(m[1])) return { name: 'play', id: m[1] };
  return null;
}

export function categoryPath(category: CategoryId): string {
  return `/${category}`;
}

export function playPath(id: GameId): string {
  return `/play/${id}`;
}

export function currentState(): RouteState {
  return (history.state as RouteState | null) ?? {};
}

export function pushRoute(path: string, state: RouteState = {}) {
  history.pushState(state, '', path);
}

export function replaceRoute(path: string, state: RouteState = {}) {
  history.replaceState(state, '', path);
}
