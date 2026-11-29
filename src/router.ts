import { useCallback, useEffect, useState } from 'react';

/**
 * Hash-Routing: funktioniert auf GitHub Pages und offline ohne Server-Regeln.
 * Die Präsentationsposition steht in der URL → Reload macht an derselben Stelle weiter.
 */
export type Route =
  | { name: 'home' }
  | { name: 'settings' }
  | { name: 'quiz'; id: string }
  | { name: 'present'; id: string; step: number };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'einstellungen' && parts.length === 1) return { name: 'settings' };
  if (parts[0] === 'quiz' && parts[1]) {
    if (parts.length === 2) return { name: 'quiz', id: parts[1] };
    if (parts[2] === 'praesentieren' && parts.length <= 4) {
      const step = Number.parseInt(parts[3] ?? '0', 10);
      return { name: 'present', id: parts[1], step: Number.isFinite(step) && step >= 0 ? step : 0 };
    }
  }
  return { name: 'home' };
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'settings':
      return '#/einstellungen';
    case 'quiz':
      return `#/quiz/${encodeURIComponent(route.id)}`;
    case 'present':
      return `#/quiz/${encodeURIComponent(route.id)}/praesentieren/${route.step}`;
  }
}

export function navigate(route: Route, { replace = false } = {}) {
  const target = href(route);
  if (replace) {
    history.replaceState(history.state, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

export function useRoute(): [Route, typeof navigate] {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [route, useCallback(navigate, [])];
}
