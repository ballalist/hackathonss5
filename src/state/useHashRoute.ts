import { useSyncExternalStore } from 'react';

/**
 * หน้าในแอป ใช้ hash แบบชื่อเดียว (#book) เพื่อให้ทำงานได้ทั้งบนเว็บปกติและใน Claude Artifact
 * ต่อท้ายชื่อหน้าด้วยส่วนย่อยได้ เช่น #home/location เพื่อเปิดมาที่ส่วนนั้นของหน้าโดยตรง
 */
export const ROUTES = ['home', 'book', 'my-bookings', 'staff', 'rules'] as const;
export type Route = (typeof ROUTES)[number];

/** เปิดเว็บโดยไม่ระบุหน้า หรือระบุชื่อที่ไม่รู้จัก ได้หน้าแรก */
const DEFAULT_ROUTE: Route = 'home';

export interface HashLocation {
  route: Route;
  /** ส่วนย่อยของหน้า ค่าว่างหมายถึงต้นหน้า */
  section: string;
}

export function parseHash(hash: string): HashLocation {
  const [name = '', section = ''] = hash.replace(/^#/, '').split('/');
  const isKnownRoute = (ROUTES as readonly string[]).includes(name);
  return { route: isKnownRoute ? (name as Route) : DEFAULT_ROUTE, section: isKnownRoute ? section : '' };
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useHashRoute(): Route {
  return useSyncExternalStore(subscribe, () => parseHash(window.location.hash).route);
}

/** ส่วนย่อยของหน้าที่ hash ระบุ (ค่าว่างเมื่อไม่ได้ระบุ) */
export function useHashSection(): string {
  return useSyncExternalStore(subscribe, () => parseHash(window.location.hash).section);
}

export function navigateTo(route: Route): void {
  window.location.hash = route;
}
