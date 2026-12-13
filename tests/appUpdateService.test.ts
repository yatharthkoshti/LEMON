import { describe, expect, it } from 'vitest';
import { isNewerVersion, pickLatestVersion, RemoteVersionInfo } from '../src/services/appUpdateService';

const makeInfo = (version: string, buildNumber: number, repo: string): RemoteVersionInfo => ({
  version,
  buildNumber,
  title: 'Update',
  releaseNotes: 'Notes',
  apkUrl: `https://${repo}.github.io/LEMON/Digital-Labour-Naka.apk`,
  websiteUrl: `https://${repo}.github.io/LEMON/`,
  updatedAt: '2026-12-13'
});

describe('appUpdateService multi-repo version selection', () => {
  it('picks whichever repo has the newer buildNumber or semver', () => {
    const smithaker = makeInfo('1.9.1', 11, 'smithaker10');
    const yatharth = makeInfo('1.9.2', 12, 'yatharthkoshti');
    const picked = pickLatestVersion([smithaker, yatharth]);
    expect(picked?.version).toBe('1.9.2');
    expect(picked?.apkUrl).toContain('yatharthkoshti.github.io');
  });

  it('prefers higher version even if listed first', () => {
    const smithaker = makeInfo('2.0.0', 15, 'smithaker10');
    const yatharth = makeInfo('1.9.2', 12, 'yatharthkoshti');
    const picked = pickLatestVersion([smithaker, yatharth]);
    expect(picked?.version).toBe('2.0.0');
    expect(picked?.apkUrl).toContain('smithaker10.github.io');
  });

  it('detects newer semver or buildNumber via isNewerVersion', () => {
    expect(isNewerVersion('1.9.2', '1.9.1', 11, 11)).toBe(true);
    expect(isNewerVersion('1.9.1', '1.9.1', 12, 11)).toBe(true);
    expect(isNewerVersion('1.9.1', '1.9.1', 11, 11)).toBe(false);
  });
});
