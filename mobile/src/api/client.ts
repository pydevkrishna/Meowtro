import { offlineMetro } from '../engine/offlineRouter';
import { MetroBundle, RoutePlan } from '../types/metro';

// Point this to your free Render/Koyeb FastAPI URL once deployed (e.g. https://meowtro-api.onrender.com)
export const DEFAULT_BACKEND_URL = 'http://10.0.2.2:8000';

export async function planRouteWithFallback(
  backendUrl: string,
  fromId: string,
  toId: string,
  isSunday: boolean,
  includeRrts: boolean
): Promise<{ min_time: RoutePlan | null; min_interchange: RoutePlan | null; source: 'api' | 'offline' }> {
  if (backendUrl.trim()) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const url = `${backendUrl.replace(/\/$/, '')}/routes/plan?from_id=${encodeURIComponent(
        fromId
      )}&to_id=${encodeURIComponent(toId)}&mode=both&is_sunday_or_holiday=${isSunday}&include_rrts=${includeRrts}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        return { ...data, source: 'api' };
      }
    } catch {
      // Fall back transparently to offline engine underground
    }
  }
  return {
    min_time: offlineMetro.findRoute(fromId, toId, 'min_time', isSunday, includeRrts),
    min_interchange: offlineMetro.findRoute(fromId, toId, 'min_interchange', isSunday, includeRrts),
    source: 'offline',
  };
}

export async function syncBundleFromBackend(backendUrl: string): Promise<{ updated: boolean; version: string }> {
  const cleanUrl = backendUrl.replace(/\/$/, '');
  const verRes = await fetch(`${cleanUrl}/data/version`);
  if (!verRes.ok) throw new Error(`HTTP ${verRes.status}`);
  const ver = await verRes.json();
  if (ver.version === offlineMetro.bundle.version) {
    return { updated: false, version: ver.version };
  }
  const bundleRes = await fetch(`${cleanUrl}/data/bundle`);
  if (!bundleRes.ok) throw new Error(`HTTP ${bundleRes.status}`);
  const nextBundle = (await bundleRes.json()) as MetroBundle;
  offlineMetro.rebuild(nextBundle);
  return { updated: true, version: nextBundle.version };
}
