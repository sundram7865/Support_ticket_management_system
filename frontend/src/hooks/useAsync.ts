import { useCallback, useEffect, useState, type DependencyList } from 'react';

interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
}

/**
 * Runs an async loader whenever `deps` change. Ignores results from stale requests
 * and exposes `reload()` / `setData()` for optimistic updates after mutations.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: undefined, loading: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: undefined }));
    loader()
      .then((data) => {
        if (!cancelled) setState({ data, error: undefined, loading: false });
      })
      .catch((error: Error) => {
        if (!cancelled) setState((previous) => ({ ...previous, error, loading: false }));
      });
    return () => {
      cancelled = true;
    };
    // `loader` is intentionally excluded: callers pass the values it depends on via `deps`.
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((data: T) => setState((previous) => ({ ...previous, data })), []);

  return { ...state, reload, setData };
}
