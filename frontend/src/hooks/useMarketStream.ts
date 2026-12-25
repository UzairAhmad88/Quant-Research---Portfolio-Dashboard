import { useCallback, useEffect, useState } from 'react';
import { quote, type Quote } from '../lib/analytics';
import { refreshBars } from '../lib/realLifeEngine';

const REFRESH_MS = 60_000;

/** Latest daily prices for a watchlist, refreshed every minute while the page is open. */
export function useMarketStream(symbols: string[]) {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [lastUpdate, setLastUpdate] = useState('');
  const [loading, setLoading] = useState(true);
  const key = symbols.join(',');

  const refresh = useCallback(async () => {
    const list = key.split(',').filter(Boolean);
    setLoading(true);
    await refreshBars(...list);
    setQuotes(Object.fromEntries(list.map((s) => [s, quote(s)])));
    setLastUpdate(new Date().toLocaleTimeString());
    setLoading(false);
  }, [key]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { quotes, lastUpdate, loading, refresh };
}
