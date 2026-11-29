import { describe, expect, it } from 'vitest';
import { href, parseRoute, type Route } from './router';

describe('Router', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/einstellungen', { name: 'settings' }],
    ['#/quiz/abc', { name: 'quiz', id: 'abc' }],
    ['#/quiz/abc/praesentieren', { name: 'present', id: 'abc', step: 0 }],
    ['#/quiz/abc/praesentieren/7', { name: 'present', id: 'abc', step: 7 }],
    ['#/quiz/abc/praesentieren/-3', { name: 'present', id: 'abc', step: 0 }],
    ['#/quiz/abc/praesentieren/xyz', { name: 'present', id: 'abc', step: 0 }],
    ['#/gibtsnicht', { name: 'home' }],
    ['#/quiz', { name: 'home' }],
  ])('%s → %o', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it.each<Route>([
    { name: 'home' },
    { name: 'settings' },
    { name: 'quiz', id: '3f2a-…/ä' },
    { name: 'present', id: 'q1', step: 12 },
  ])('href und parseRoute sind umkehrbar: %o', (route) => {
    expect(parseRoute(href(route))).toEqual(route);
  });
});
