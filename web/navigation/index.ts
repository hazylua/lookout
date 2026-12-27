import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function navigate(address: string) {
  if (address !== location.pathname + location.search) history.pushState(null, "", address);
  window.scrollTo(0, 0);
  notify();
}

export function replaceQuery(query: string) {
  history.replaceState(null, "", location.pathname + (query === "" ? "" : `?${query}`));
  notify();
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => location.pathname);
}

export function useQuery(): string {
  return useSyncExternalStore(subscribe, () => location.search);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function followLinksInPlace() {
  addEventListener("popstate", notify);
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (link === null || link.target !== "" || link.origin !== location.origin) return;
    event.preventDefault();
    navigate(link.pathname + link.search);
  });
}
