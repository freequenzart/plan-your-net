import type { EditorState } from '../domain/types';
import { t } from '../i18n';
import type { MessageKey } from '../i18n/locales/en';
import { html } from '../ui/html';
import { icon } from '../ui/templates';

export class AppHeader extends HTMLElement {
  connectedCallback() {
    this.classList.add('app-header');
    this.setAttribute('role', 'banner');
    this.innerHTML = `
      <a class="brand" href="./index.html" aria-label="${t('home')}"><span class="brand-symbol">${icon('network', 23)}</span><span class="brand-wordmark"><span>plan your</span><strong>net<span class="brand-dot">.</span></strong></span></a>
      <span class="header-divider"></span><div class="document-title"><input id="document-name" aria-label="${t('documentName')}" maxlength="120"><span class="save-status" role="status"></span></div>
      <div class="header-actions"><div class="mode-switch" aria-label="${t('viewMode')}"><button data-action="edit" title="${t('edit')}">${icon('pencil', 15)}<span>${t('edit')}</span></button><button data-action="view" title="${t('view')}">${icon('eye', 16)}<span>${t('view')}</span></button><button data-action="build" title="${t('buildMode')}">${icon('clipboard-check', 15)}<span>${t('buildMode')}</span></button></div>
      <details class="file-menu"><summary class="button secondary" title="${t('fileActions')}">${icon('folder-open', 17)}<span>${t('file')}</span>${icon('chevron-down', 13)}</summary><div class="dropdown">
      ${(
        [
          ['import', 'upload', 'import'],
          ['export', 'file-json', 'exportJson'],
          ['export-svg', 'image-down', 'exportSvg'],
          ['new', 'file-plus-2', 'newPlan'],
          ['demo', 'panels-top-left', 'loadDemo'],
        ] as [string, string, MessageKey][]
      )
        .map(
          ([action, symbol, label]) =>
            `<button data-action="${html(action)}">${icon(symbol, 16)}${t(label)}</button>`,
        )
        .join('')}</div></details>
      <button class="button secondary mark-actual-state" data-action="mark-actual" title="${t('markActualState')}" aria-label="${t('markActualState')}">${icon('clipboard-check', 16)}<span>${t('markActualState')}</span></button>
      <button class="button secondary save-json-button" data-action="save-json" title="${t('saveJson')}" aria-label="${t('saveJson')}">${icon('save', 16)}<span>${t('saveJson')}</span></button>
      <button class="button primary export-button" data-action="export" title="${t('exportJson')}">${icon('download', 16)}<span>${t('export')}</span></button></div>`;
  }

  update(state: EditorState, storageAvailable: boolean) {
    const input = this.querySelector<HTMLInputElement>('#document-name');
    if (input) {
      input.value = state.document.name;
      input.readOnly = state.mode === 'view';
    }
    this.querySelectorAll('.mode-switch [data-action]').forEach((button) => {
      const active = button.getAttribute('data-action') === state.mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
      button.setAttribute('aria-pressed', String(active));
    });
    const markActual = this.querySelector<HTMLButtonElement>('[data-action="mark-actual"]');
    if (markActual) {
      markActual.hidden = state.mode !== 'edit';
      markActual.disabled =
        !state.document.devices.length ||
        (state.document.devices.every(
          (device) => device.planning?.purchased && device.planning?.installed,
        ) &&
          state.document.links.every((link) =>
            link.medium === 'wireless'
              ? link.planning?.installed
              : link.planning?.purchased && link.planning?.installed,
          ));
    }
    const status = this.querySelector('.save-status');
    if (status) {
      status.innerHTML = `${icon(storageAvailable ? 'circle-check' : 'triangle-alert', 12)}<span>${t(storageAvailable ? 'saved' : 'unsaved')}</span>`;
      status.classList.toggle('save-error', !storageAvailable);
    }
  }
}
