import { ComponentProps, ComponentType, createElement, lazy } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'nettopology_chunk_reload_ts_v1';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  'error loading dynamically imported module',
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'unable to preload css',
  'chunkloaderror',
  'loading chunk',
  'loading css chunk',
  'error resolving module specifier',
  'expected a javascript module script',
];

export type PreloadableComponent<TProps = any> = ComponentType<TProps> & {
  preload: () => Promise<ComponentType<TProps>>;
};

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
      ? `${error.name} ${error.message}`
      : String((error as any)?.message || error);
  const lower = message.toLowerCase();
  return CHUNK_ERROR_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function forceHardReload(): void {
  if (typeof window === 'undefined') return;
  try {
    fetch(window.location.href, {
      cache: 'reload',
      credentials: 'same-origin',
    })
      .catch(() => {})
      .finally(() => {
        window.location.reload();
      });
  } catch {
    window.location.reload();
  }
}

export function triggerChunkRecoveryReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawTs = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastReloadTs = rawTs ? Number(rawTs) : 0;
    const now = Date.now();
    if (Number.isFinite(lastReloadTs) && lastReloadTs > 0 && now - lastReloadTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    forceHardReload();
    return true;
  } catch {
    return false;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function lazyWithRetry<
  TModule extends Record<string, any>,
  TKey extends keyof TModule & string = 'default'
>(
  importer: () => Promise<TModule>,
  exportName?: TKey
): PreloadableComponent<
  ComponentProps<TModule[TKey] extends ComponentType<any> ? TModule[TKey] : ComponentType<any>>
> {
  type TComponent = TModule[TKey] extends ComponentType<any> ? TModule[TKey] : ComponentType<any>;
  type TProps = ComponentProps<TComponent>;

  let cachedComponent: TComponent | null = null;
  let pendingPromise: Promise<TComponent> | null = null;

  const loadComponent = (): Promise<TComponent> => {
    if (cachedComponent) {
      return Promise.resolve(cachedComponent);
    }
    if (pendingPromise) {
      return pendingPromise;
    }

    pendingPromise = (async () => {
      const retryDelays = [350, 900];
      let lastError: unknown;

      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          const mod = await importer();
          const resolved = (exportName ? mod[exportName] : mod.default) as TComponent | undefined;
          if (!resolved) {
            throw new Error(`Lazy module missing expected export "${String(exportName || 'default')}"`);
          }
          cachedComponent = resolved;
          return resolved;
        } catch (err) {
          lastError = err;
          if (attempt < retryDelays.length) {
            await wait(retryDelays[attempt]);
          }
        }
      }

      if (isChunkLoadError(lastError)) {
        const reloading = triggerChunkRecoveryReload();
        if (reloading) {
          // Wait briefly so navigation completes cleanly without flashing an intermediate 500 screen.
          await wait(4000);
        }
      }

      pendingPromise = null;
      lazyInner = createLazyInner();
      throw lastError;
    })();

    return pendingPromise;
  };

  const createLazyInner = () =>
    lazy(async () => {
      const resolved = await loadComponent();
      return { default: resolved };
    });

  let lazyInner = createLazyInner();

  const PreloadableLazyWrapper = ((props: TProps) => {
    return createElement(lazyInner, props as any);
  }) as PreloadableComponent<TProps>;

  PreloadableLazyWrapper.displayName = `LazyWithRetry(${String(exportName || 'default')})`;
  PreloadableLazyWrapper.preload = loadComponent;

  return PreloadableLazyWrapper;
}
