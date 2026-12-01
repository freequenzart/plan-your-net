import { media } from '../domain/model';
import type { EditorState } from '../domain/types';
import { mediumName, t } from '../i18n';
import { icon, iconButton } from '../ui/templates';

export class CanvasWorkspace extends HTMLElement {
  connectedCallback() {
    this.classList.add('canvas-area');
    this.setAttribute('role', 'region');
    this.setAttribute('aria-label', t('editor'));
    this.innerHTML = `<div class="canvas-title"><span class="canvas-title-icon">${icon('workflow', 17)}</span><span>${t('topology')}</span><span class="canvas-subtitle">${icon('circle', 6)}${t('livePlan')}</span></div>
      <div class="floating-toolbar" role="toolbar" aria-label="${t('tools')}"><div class="editing-tools">${iconButton('select', 'mouse-pointer-2', t('selectTool'))}${iconButton('pan', 'hand', t('panTool'))}<span class="tool-divider"></span>${iconButton('room', 'door-open', t('roomTool'))}${iconButton('connect', 'cable', t('connectTool'))}</div><span class="tool-divider edit-divider"></span>${iconButton('undo', 'undo-2', t('undo'))}${iconButton('redo', 'redo-2', t('redo'))}</div><div class="canvas-mount"></div>
      <div class="canvas-bottom"><div class="canvas-legend">${media.map((medium) => `<span><i class="${medium === 'wireless' ? 'legend-dash' : medium === 'fiber' ? 'legend-dot fiber-dot' : 'legend-dot'}"></i>${mediumName(medium)}</span>`).join('')}</div><div class="status-color-legend" hidden><span><i class="actual-status-dot"></i>${t('actualState')}</span><span><i class="planned-status-dot"></i>${t('plannedState')}</span></div><div class="zoom-controls">${iconButton('zoom-out', 'minus', t('zoomOut'))}<button class="zoom-value" data-action="reset-zoom" title="${t('resetZoom')}">100 %</button>${iconButton('zoom-in', 'plus', t('zoomIn'))}<span class="tool-divider"></span>${iconButton('fit', 'maximize', t('fit'))}${iconButton('grid', 'grid-2x2', t('toggleGrid'))}</div></div><div class="tool-hint" role="status" hidden></div>`;
  }

  updateZoom(zoom: number) {
    const value = this.querySelector('.zoom-value');
    if (value) value.textContent = `${Math.round(zoom * 100)} %`;
  }

  update(state: EditorState, canUndo: boolean, canRedo: boolean) {
    const statusLegend = this.querySelector<HTMLElement>('.status-color-legend');
    if (statusLegend) statusLegend.hidden = state.mode !== 'view';
    const connectionLegend = this.querySelector<HTMLElement>('.canvas-legend');
    if (connectionLegend) connectionLegend.hidden = state.mode === 'view';
    this.querySelectorAll('.editing-tools [data-action]').forEach((button) => {
      const active = button.getAttribute('data-action') === state.tool;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    for (const [action, enabled] of [
      ['undo', canUndo],
      ['redo', canRedo],
    ] as const) {
      const button = this.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
      if (button) button.disabled = state.mode === 'view' || !enabled;
    }
    this.updateZoom(state.camera.zoom);
    const hint = this.querySelector<HTMLElement>('.tool-hint');
    if (hint) {
      hint.hidden =
        !state.editing ||
        (!['room', 'connect'].includes(state.tool) && state.multiSelection[0]?.kind !== 'link');
      hint.textContent = t(
        state.tool === 'room'
          ? 'roomHint'
          : state.tool === 'connect'
            ? state.connecting
              ? 'targetHint'
              : 'connectHint'
            : 'routeHint',
      );
    }
    this.querySelector('[data-action="grid"]')?.setAttribute('aria-pressed', String(state.grid));
  }
}
