import type { Priority, TaskStatus, WebsiteStatus } from '../../types/models';
import { escapeHtml, priorityLabel, statusLabel, taskStatusLabel } from '../utils';

export function showToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
  const container = document.getElementById('wm-toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  toast.className = `wm-toast wm-toast-${variant}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add('wm-toast-leaving');
    window.setTimeout(() => toast.remove(), 200);
  }, 3200);
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  checkboxLabel?: string;
}

export function showConfirm(options: ConfirmOptions): Promise<{ confirmed: boolean; checked: boolean }> {
  const dialog = document.getElementById('wm-confirm-dialog') as HTMLDialogElement | null;
  if (!dialog) {
    return Promise.resolve({ confirmed: window.confirm(`${options.title}\n\n${options.message}`), checked: false });
  }

  const titleEl = dialog.querySelector('[data-confirm-title]') as HTMLElement;
  const msgEl = dialog.querySelector('[data-confirm-message]') as HTMLElement;
  const okBtn = dialog.querySelector('[data-confirm-ok]') as HTMLButtonElement;
  const cancelBtn = dialog.querySelector('[data-confirm-cancel]') as HTMLButtonElement;
  const checkboxWrap = dialog.querySelector('[data-confirm-checkbox-wrap]') as HTMLElement;
  const checkboxInput = dialog.querySelector('[data-confirm-checkbox]') as HTMLInputElement;
  const checkboxText = dialog.querySelector('[data-confirm-checkbox-label]') as HTMLElement;

  titleEl.textContent = options.title;
  msgEl.textContent = options.message;
  okBtn.textContent = options.confirmLabel ?? 'Confirm';
  okBtn.className = options.destructive ? 'wm-btn wm-btn-danger' : 'wm-btn wm-btn-primary';

  if (options.checkboxLabel) {
    checkboxWrap.hidden = false;
    checkboxText.textContent = options.checkboxLabel;
    checkboxInput.checked = false;
  } else {
    checkboxWrap.hidden = true;
    checkboxInput.checked = false;
  }

  return new Promise((resolve) => {
    let settled = false;
    const cleanup = (confirmed: boolean) => {
      if (settled) return;
      settled = true;
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      dialog.removeEventListener('cancel', onDialogCancel);
      if (dialog.open) dialog.close();
      resolve({ confirmed, checked: checkboxInput.checked });
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onDialogCancel = (e: Event) => {
      e.preventDefault();
      cleanup(false);
    };

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    dialog.addEventListener('cancel', onDialogCancel);

    dialog.showModal();
  });
}

export function websiteStatusBadge(status: WebsiteStatus): string {
  return `<span class="wm-badge wm-status-${status}">${escapeHtml(statusLabel(status))}</span>`;
}

export function taskStatusBadge(status: TaskStatus): string {
  return `<span class="wm-badge wm-task-${status}">${escapeHtml(taskStatusLabel(status))}</span>`;
}

export function priorityBadge(priority: Priority): string {
  return `<span class="wm-badge wm-priority-${priority}">${escapeHtml(priorityLabel(priority))}</span>`;
}

export function openModal(dialog: HTMLDialogElement | null): void {
  if (!dialog) return;
  if (!dialog.open) dialog.showModal();
}

export function closeModal(dialog: HTMLDialogElement | null): void {
  if (!dialog) return;
  if (dialog.open) dialog.close();
}

export function bindModalBackdropClose(dialog: HTMLDialogElement | null): void {
  if (!dialog) return;
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      closeModal(dialog);
    }
  });
  dialog.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(dialog));
  });
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'An unexpected error occurred.';
}
