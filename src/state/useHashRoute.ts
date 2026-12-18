import { useSyncExternalStore } from 'react';

/** หน้าในแอป ใช้ hash แบบชื่อเดียว (#book) เพื่อให้ทำงานได้ทั้งบนเว็บปกติและใน Claude Artifact */
export const ROUTES = ['book', 'my-bookings', 'staff', 'rules'] as const;
export type Route = (typeof ROUTES)[number];

const DEFAULT_ROUTE: Route = 'book';

function parseRoute(hash: string): Route {
  const name = hash.replace(/^#/, '');
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : DEFAULT_ROUTE;
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useHashRoute(): Route {
  return useSyncExternalStore(subscribe, () => parseRoute(window.location.hash));
}

export function navigateTo(route: Route): void {
  window.location.hash = route;
}
