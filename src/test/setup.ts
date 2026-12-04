import { afterEach } from 'vitest';

// React 18 exige este flag para `act` fora do react-dom/test-utils em jsdom.
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Radix UI usa ResizeObserver (RovingFocus/Presence) — jsdom não tem.
class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (typeof globalThis.ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = ResizeObserverMock;
}

// Testes que montam React manualmente não podem deixar modais ou portais
// no DOM compartilhado com o próximo caso.
afterEach(() => {
  if (typeof document !== 'undefined') {
    document.body.replaceChildren();
  }
});
