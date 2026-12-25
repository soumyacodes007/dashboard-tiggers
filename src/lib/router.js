// Hash routes for OpenTrigger v2 Dashboard & Studio Canvas (preserving legacy #/rules & #/activity aliases).
import { useSyncExternalStore } from 'react';

function parse() {
  const raw = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
  const parts = raw.split('/').filter(Boolean);
  const [a, b] = parts;
  if (!a) return { name: 'overview', params: {} };
  if ((a === 'workflows' || a === 'rules') && b === 'new') return { name: 'studio-new', params: {} };
  if ((a === 'workflows' || a === 'rules') && b) return { name: 'studio', params: { key: b } };
  if (a === 'workflows' || a === 'rules') return { name: 'workflows', params: {} };
  if (a === 'runs' || a === 'activity') return { name: 'runs', params: {} };
  if (a === 'settings') return { name: 'settings', params: { sec: b || 'account' } };
  if (['workers', 'connections'].includes(a)) return { name: a, params: {} };
  return { name: 'notfound', params: {} };
}

let seq = 0;
let route = { ...parse(), seq };
const subs = new Set();
addEventListener('hashchange', () => {
  route = { ...parse(), seq: ++seq };
  subs.forEach(f => f());
  document.querySelector('.content')?.scrollTo(0, 0);
});

export const useRoute = () =>
  useSyncExternalStore(
    f => (subs.add(f), () => subs.delete(f)),
    () => route,
  );
export const go = path => {
  location.hash = '#/' + path.replace(/^\//, '');
};
export const href = path => '#/' + path.replace(/^\//, '');
