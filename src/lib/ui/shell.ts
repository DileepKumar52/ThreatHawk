import { applyThemeToDocument, getSettings, updateSettings } from '../services/settings';
import { showToast } from './dom';

export async function initShell(): Promise<void> {
  // Mobile sidebar drawer
  const openBtn = document.getElementById('wm-mobile-menu-btn');
  const closeBtn = document.getElementById('wm-sidebar-close-btn');
  const sidebar = document.getElementById('wm-sidebar');
  const backdrop = document.getElementById('wm-sidebar-backdrop');

  const setDrawer = (open: boolean) => {
    if (!sidebar || !backdrop || !openBtn) return;
    sidebar.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    openBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  };

  openBtn?.addEventListener('click', () => setDrawer(true));
  closeBtn?.addEventListener('click', () => setDrawer(false));
  backdrop?.addEventListener('click', () => setDrawer(false));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('is-open')) {
      setDrawer(false);
    }
  });

  // Theme sync from IndexedDB settings
  const themeBtn = document.getElementById('wm-theme-toggle');
  const themeLabel = document.getElementById('wm-theme-label');

  const updateThemeButton = (effective: 'light' | 'dark') => {
    if (!themeBtn) return;
    themeBtn.setAttribute('aria-label', effective === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    if (themeLabel) themeLabel.textContent = effective === 'dark' ? 'Dark' : 'Light';
    const sun = themeBtn.querySelector('[data-icon-sun]') as HTMLElement | null;
    const moon = themeBtn.querySelector('[data-icon-moon]') as HTMLElement | null;
    if (sun) sun.hidden = effective !== 'dark';
    if (moon) moon.hidden = effective === 'dark';
  };

  try {
    const settings = await getSettings();
    const effective = applyThemeToDocument(settings.theme);
    updateThemeButton(effective);
  } catch {
    const fallback = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    updateThemeButton(fallback);
  }

  themeBtn?.addEventListener('click', async () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyThemeToDocument(next);
    updateThemeButton(next);
    try {
      await updateSettings({ theme: next });
    } catch {
      showToast('Theme changed locally (could not save preference).', 'error');
    }
  });

  // Lightweight runtime error recovery notice (never alters or clears local data)
  window.addEventListener('unhandledrejection', (event) => {
    const msg = event.reason instanceof Error ? event.reason.message : '';
    if (msg && msg.toLowerCase().includes('indexeddb')) {
      showToast('Local database access failed. Ensure browser storage is enabled and reload.', 'error');
    }
  });
}
