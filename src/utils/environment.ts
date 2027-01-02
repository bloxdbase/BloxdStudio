/**
 * Environment detection helper for Bloxd Studio.
 * Detects whether the application is running inside a desktop app wrapper
 * (.exe, .dmg, Linux .AppImage/.deb, or Electron) or on the public web browser.
 */

const DESKTOP_STORAGE_KEY = 'bloxd_studio_desktop_app';

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;

  // 1. Electron / Bloxd Studio Desktop user agent check
  const ua = (window.navigator?.userAgent || '').toLowerCase();
  const uaMatch =
    ua.includes('electron') ||
    ua.includes('bloxdstudio-desktop') ||
    ua.includes('bloxd-studio-app');

  // 2. Electron renderer process global check
  const win = window as any;
  const globalMatch = Boolean(
    win.process?.type === 'renderer' ||
      win.process?.versions?.electron ||
      win.electronAPI ||
      win.__BLOXD_DESKTOP__
  );

  // 3. Query param set by standalone .exe, .dmg, .AppImage, and .deb launchers (?desktop=1)
  let queryMatch = false;
  try {
    const params = new URLSearchParams(window.location.search);
    queryMatch = params.get('desktop') === '1' || params.get('app') === '1';
  } catch {
    // Ignore URL parse errors
  }

  if (uaMatch || globalMatch || queryMatch) {
    try {
      window.sessionStorage?.setItem(DESKTOP_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    return true;
  }

  // 4. Remember desktop mode across client-side navigations within the same app window
  try {
    if (window.sessionStorage?.getItem(DESKTOP_STORAGE_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore storage errors
  }

  return false;
}
