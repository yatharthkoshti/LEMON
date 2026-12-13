import pkg from '../../package.json';

export interface RemoteVersionInfo {
  version: string;
  buildNumber: number;
  mandatory?: boolean;
  title: string;
  titleGu?: string;
  releaseNotes: string;
  releaseNotesGu?: string;
  apkUrl: string;
  websiteUrl: string;
  updatedAt: string;
}

export const CURRENT_APP_VERSION: string = pkg.version || '1.9.1';
export const CURRENT_BUILD_NUMBER: number = Number((pkg as { buildNumber?: number }).buildNumber || 11);

export const isSelfUpdateEnabled = (): boolean => {
  const envChannel = String((import.meta as any).env?.VITE_DISTRIBUTION_CHANNEL || '').toLowerCase();
  if (envChannel === 'play') return false;
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('DLN-PlayStore')) {
    return false;
  }
  return true;
};

// Compare semver or buildNumber: returns true if remote is newer than current
export const isNewerVersion = (
  remoteVer: string,
  currentVer: string = CURRENT_APP_VERSION,
  remoteBuildNumber?: number,
  currentBuildNumber: number = CURRENT_BUILD_NUMBER
): boolean => {
  if (typeof remoteBuildNumber === 'number' && remoteBuildNumber > currentBuildNumber) {
    return true;
  }

  const remoteParts = remoteVer.replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const currentParts = currentVer.replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);

  for (let i = 0; i < Math.max(remoteParts.length, currentParts.length); i++) {
    const r = remoteParts[i] || 0;
    const c = currentParts[i] || 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
};

export const pickLatestVersion = (candidates: RemoteVersionInfo[]): RemoteVersionInfo | null => {
  if (!candidates.length) return null;
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    if (isNewerVersion(c.version, best.version, c.buildNumber, best.buildNumber)) {
      best = c;
    }
  }
  return best;
};

// Check both yatharthkoshti/LEMON and smithaker10/LEMON in parallel and pick whichever has the latest version
export const fetchLatestVersion = async (): Promise<RemoteVersionInfo | null> => {
  if (!isSelfUpdateEnabled()) return null;

  const ts = Date.now();
  const endpoints = [
    `https://raw.githubusercontent.com/yatharthkoshti/LEMON/main/public/version.json?_nocache=${ts}`,
    `https://yatharthkoshti.github.io/LEMON/version.json?_nocache=${ts}`,
    `https://raw.githubusercontent.com/smithaker10/LEMON/main/public/version.json?_nocache=${ts}`,
    `https://smithaker10.github.io/LEMON/version.json?_nocache=${ts}`,
    `./version.json?_nocache=${ts}`
  ];

  const results = await Promise.allSettled(
    endpoints.map(async (url) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (!res.ok) return null;
        const data = await res.json();
        return data && data.version ? (data as RemoteVersionInfo) : null;
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const valid = results
    .filter((r): r is PromiseFulfilledResult<RemoteVersionInfo | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((v): v is RemoteVersionInfo => Boolean(v));

  return pickLatestVersion(valid);
};
