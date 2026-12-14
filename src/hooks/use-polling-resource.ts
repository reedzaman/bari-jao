import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

type RefreshOptions = {
  keepDataOnError?: boolean;
};

type UsePollingResourceOptions<TData> = {
  enabled: boolean;
  initialData: TData;
  intervalMs: number;
  load: () => Promise<TData>;
};

export function usePollingResource<TData>({
  enabled,
  initialData,
  intervalMs,
  load,
}: UsePollingResourceOptions<TData>) {
  const [data, setData] = useState<TData>(initialData);
  const [error, setError] = useState('');
  const [isInitialLoading, setInitialLoading] = useState(enabled);
  const [isRefreshing, setRefreshing] = useState(false);
  const [prevEnabled, setPrevEnabled] = useState(enabled);
  const inFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  if (prevEnabled !== enabled) {
    setPrevEnabled(enabled);
    if (!enabled) {
      setData(initialData);
      setError('');
      setInitialLoading(false);
      setRefreshing(false);
    }
  }

  const refresh = useCallback(
    async ({ keepDataOnError = true }: RefreshOptions = {}) => {
      if (!enabled || inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;
      setError('');

      if (hasLoadedRef.current) {
        setRefreshing(true);
      } else {
        setInitialLoading(true);
      }

      try {
        const nextData = await load();
        hasLoadedRef.current = true;
        setData(nextData);
      } catch (nextError) {
        if (!keepDataOnError) {
          setData(initialData);
        }
        setError(nextError instanceof Error ? nextError.message : 'Could not refresh data.');
      } finally {
        inFlightRef.current = false;
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [enabled, initialData, load],
  );

  useEffect(() => {
    if (!enabled) {
      hasLoadedRef.current = false;
      return undefined;
    }

    const id = setTimeout(() => {
      void refresh({ keepDataOnError: false });
    }, 0);
    return () => clearTimeout(id);
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) {
      return undefined;
    }

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        void refresh();
      }
    }, intervalMs);

    return () => clearInterval(interval);
  }, [enabled, intervalMs, refresh]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refresh();
      }
    });

    return () => subscription.remove();
  }, [enabled, refresh]);

  return {
    data,
    error,
    isInitialLoading,
    isRefreshing,
    refresh,
    setData,
    setError,
  };
}
