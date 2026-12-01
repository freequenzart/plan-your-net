import type { AppMode } from '../domain/types';

export function appModeFromLocation(): AppMode | null {
  const route = window.location.hash.slice(1);
  if (route === 'edit' || route === 'build') return route;
  if (route === 'status') return 'view';
  return null;
}

export function appRoute(mode: AppMode): 'edit' | 'status' | 'build' {
  return mode === 'view' ? 'status' : mode;
}

export function pushAppRoute(mode: AppMode): void {
  const route = appRoute(mode);
  if (window.location.hash !== `#${route}`) window.history.pushState(null, '', `#${route}`);
}
