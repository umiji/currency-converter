// 位置情報の窓口（R-LOC、DD-08）。位置は端末の中だけで使い、国のコードだけを返す（R-LOC-06）。
// 国の判定の部品（country-coder）は、位置が取れたときに初めて読み込む（最初の表示を速くするため）。

export type GeoPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function permissionState(): Promise<GeoPermission> {
  if (!('geolocation' in navigator)) return 'unsupported';
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state;
  } catch {
    return 'prompt';
  }
}

export type CountryLookup = { ok: true; country: string } | { ok: false; reason: 'denied' | 'unavailable' | 'unknown' };

/** 位置を取り、国のコードを返す。精度は低くてよい（国が分かれば足りる） */
export function currentCountry(): Promise<CountryLookup> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ ok: false, reason: 'unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { iso1A2Code } = await import('country-coder');
          const code = iso1A2Code([pos.coords.longitude, pos.coords.latitude]);
          resolve(code ? { ok: true, country: code } : { ok: false, reason: 'unknown' });
        } catch {
          resolve({ ok: false, reason: 'unavailable' });
        }
      },
      (err) => resolve({ ok: false, reason: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60 * 1000 },
    );
  });
}
