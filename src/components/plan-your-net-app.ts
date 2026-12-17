import * as NetworkModel from '../domain/model';
import type { AppMode, EditorState, MapDocument, MapPoint, MapTool } from '../domain/types';
import type { EditorEvent } from '../editor/events';
import { eventElement } from '../editor/events';
import { AppSettings, t } from '../i18n';
import { parseDocument, type WritableFileHandle } from '../services/files';
import { loadDocument, saveDocument } from '../services/storage';
import { icon, iconButton } from '../ui/templates';
import { NetworkCanvas } from './network-canvas';
import { PropertyPanel } from './property-panel';
import { AssemblyView } from './assembly-view';
import type { PlanningKind, PlanningValue } from '../domain/planning-updates';
import { DevicePalette } from './device-palette';
import { AppTour, onboardingKey, type TourStepId } from './app-tour';
import { appShortcut } from '../editor/app-shortcuts';
import { appModeFromLocation, pushAppRoute } from '../editor/app-routing';
import type { AppHeader } from './app-header';
import type { CanvasWorkspace } from './canvas-workspace';
import { DocumentEditor } from '../editor/document-editor';
import { DocumentFiles } from '../editor/document-files';
import { DocumentCommands } from '../editor/document-commands';
export class PlanYourNetApp extends HTMLElement {
  state: EditorState = {
    document: NetworkModel.demo(),
    multiSelection: [],
    tool: 'select',
    editing: true,
    mode: 'edit',
    camera: { x: 30, y: 20, zoom: 0.8 },
    connecting: null,
    grid: true,
  };
  past: MapDocument[] = [];
  future: MapDocument[] = [];
  canvas: NetworkCanvas = document.createElement('network-canvas') as NetworkCanvas;
  inspector: PropertyPanel = document.createElement('property-panel') as PropertyPanel;
  assembly: AssemblyView = document.createElement('assembly-view') as AssemblyView;
  tour: AppTour = document.createElement('app-tour') as AppTour;
  toastTimer = 0;
  private refreshFrame = 0;
  private lifecycleController: AbortController | null = null;
  private readonly files = new DocumentFiles({
    state: () => this.state,
    createSvg: () => this.canvas.createSvg(),
    toast: (message) => this.toast(message),
    confirmReplace: () => this.confirmReplace(),
    replace: (document, handle) => this.replace(document, handle),
    chooseInput: () => this.querySelector<HTMLInputElement>('.file-input')?.click(),
  });
  private readonly editor = new DocumentEditor({
    state: () => this.state,
    change: (mutate, deferRefresh) => this.change(mutate, deferRefresh),
    refresh: () => this.refresh(),
    toast: (message) => this.toast(message),
    center: () => this.canvas.center(),
    closePalette: () => this.classList.remove('palette-open'),
    commitDrag: (before) => {
      this.past.push(before);
      if (this.past.length > 60) this.past.shift();
      this.future = [];
      this.save();
      this.refresh();
    },
  });
  private readonly commands = new DocumentCommands(this.editor, {
    state: () => this.state,
    change: (mutate) => this.change(mutate),
    toast: (message) => this.toast(message),
  });
  storageAvailable = true;
  renderShell() {
    this.innerHTML = `<app-header></app-header>
      <div class="workspace-bar"><div class="breadcrumbs">${t('workspace')} ${icon('chevron-right', 13)}<span>${t('networkPlan')}</span><span class="local-badge"><i></i>${t('localOnly')}</span></div><div class="workspace-actions"><button class="text-button mobile-library" data-action="toggle-palette">${icon('blocks', 16)}${t('library')}</button><button class="text-button mobile-inspector" data-action="toggle-inspector">${icon('sliders-horizontal', 16)}${t('details')}</button><span class="document-count"></span>
      <label class="language-control" title="${t('language')}">${icon('languages', 15)}<select name="language" aria-label="${t('language')}"><option value="de" ${AppSettings.current.language === 'de' ? 'selected' : ''}>DE</option><option value="en" ${AppSettings.current.language === 'en' ? 'selected' : ''}>EN</option></select></label>${iconButton('toggle-theme', 'moon', t('theme'))}${iconButton('tour', 'circle-help', t('tour'))}</div></div>
      <main class="editor-layout"><device-palette></device-palette><canvas-workspace></canvas-workspace><div class="inspector-mount"></div></main>
      <footer class="status-bar"><span>${icon('shield-check', 13)}<span>${t('privacy')}</span></span><span class="status-selection"></span><span class="version-label">PLAN YOUR NET <span>${__APP_VERSION__}</span></span></footer>
      <input class="file-input" type="file" accept=".json,.svg,application/json,image/svg+xml" aria-label="${t('import')}"><div class="toast" role="status" hidden></div>
      <dialog class="confirm-dialog replace-plan-dialog"><form method="dialog"><span class="dialog-symbol">${icon('file-warning', 25)}</span><h2>${t('confirmTitle')}</h2><p>${t('confirmBody')}</p><div><button class="button secondary" value="cancel">${t('cancel')}</button><button class="button primary" value="confirm">${t('replace')}</button></div></form></dialog>`;
    this.querySelector('.canvas-mount')?.append(this.canvas);
    this.querySelector('.inspector-mount')?.append(this.inspector);
    this.querySelector('.editor-layout')?.after(this.assembly);
    this.append(this.tour);
  }
  connectedCallback() {
    this.lifecycleController?.abort();
    const lifecycle = new AbortController();
    this.lifecycleController = lifecycle;
    const routeListener = () => this.setAppModeFromLocation();
    window.addEventListener('popstate', routeListener, { signal: lifecycle.signal });
    window.addEventListener('hashchange', routeListener, { signal: lifecycle.signal });
    let storageError = false;
    try {
      const saved = loadDocument();
      if (saved) this.state.document = saved;
    } catch {
      storageError = true;
    }
    this.renderShell();
    this.addEventListener(
      'map-action',
      (event) => this.handle((event as CustomEvent<EditorEvent>).detail),
      { signal: lifecycle.signal },
    );
    this.addEventListener(
      'click',
      (event) => {
        const target = eventElement(event)?.closest('[data-action]');
        if (target instanceof HTMLElement && !target.closest('device-palette'))
          void this.action(target.dataset.action || '');
      },
      { signal: lifecycle.signal },
    );
    this.addEventListener(
      'change',
      (event) => {
        const field = event.target;
        if (field instanceof HTMLSelectElement && field.name === 'language') {
          if (field.value !== 'de' && field.value !== 'en') return;
          this.canvas.cancel();
          AppSettings.current.language = field.value;
          const saved = AppSettings.save();
          this.renderShell();
          this.refresh();
          if (!saved) this.toast(t('preferencesError'));
        } else if (
          field instanceof HTMLInputElement &&
          field.id === 'document-name' &&
          this.state.mode !== 'view'
        ) {
          const name = field.value.trim() || t('defaultName');
          this.change(() => {
            this.state.document.name = name;
          });
        } else if (field instanceof HTMLInputElement && field.classList.contains('file-input'))
          void this.importFile(field);
      },
      { signal: lifecycle.signal },
    );
    document.addEventListener('keydown', (event) => this.keydown(event), {
      signal: lifecycle.signal,
    });
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!eventElement(event)?.closest('.file-menu'))
          this.querySelector('.file-menu')?.removeAttribute('open');
      },
      { signal: lifecycle.signal },
    );
    this.setAppModeFromLocation(true);
    this.refresh();
    requestAnimationFrame(() => this.canvas.fit());
    setTimeout(() => {
      try {
        if (!localStorage.getItem(onboardingKey)) this.startTour();
      } catch {}
    }, 0);
    if (storageError) this.toast(t('storageLoadError'));
  }
  private setAppModeFromLocation(replaceUnknown = false) {
    const mode = appModeFromLocation();
    if (!mode) {
      if (replaceUnknown) window.history.replaceState(null, '', '#edit');
      this.applyAppMode('edit');
      return;
    }
    this.applyAppMode(mode);
  }
  private applyAppMode(mode: AppMode) {
    const changed = this.state.mode !== mode || this.state.editing !== (mode === 'edit');
    this.canvas.cancel();
    this.state.editing = mode === 'edit';
    this.state.mode = mode;
    if (changed) {
      this.state.tool = 'select';
      this.state.connecting = null;
      this.state.multiSelection = [];
      this.classList.remove('palette-open', 'inspector-open');
      this.refresh();
      requestAnimationFrame(() => this.canvas.render());
    }
  }
  private setAppMode(mode: AppMode) {
    pushAppRoute(mode);
    this.applyAppMode(mode);
  }
  disconnectedCallback() {
    this.lifecycleController?.abort();
    this.lifecycleController = null;
    if (this.refreshFrame) cancelAnimationFrame(this.refreshFrame);
    this.refreshFrame = 0;
    clearTimeout(this.toastTimer);
  }
  refresh() {
    if (this.refreshFrame) {
      cancelAnimationFrame(this.refreshFrame);
      this.refreshFrame = 0;
    }
    document.title = t('appTitle');
    this.dataset.mode = this.state.mode || (this.state.editing ? 'edit' : 'view');
    this.canvas.update(this.state);
    this.inspector.update(this.state);
    this.querySelector<DevicePalette>('device-palette')?.update(this.state.document);
    if (this.state.mode === 'build') this.assembly.update(this.state.document);
    this.querySelector<AppHeader>('app-header')?.update(this.state, this.storageAvailable);
    this.querySelector<CanvasWorkspace>('canvas-workspace')?.update(
      this.state,
      this.past.length > 0,
      this.future.length > 0,
    );
    const count = this.querySelector('.document-count');
    if (count)
      count.textContent = t('deviceCount', {
        devices: this.state.document.devices.length,
        links: this.state.document.links.length,
      });
    const selected = this.querySelector('.status-selection');
    if (selected) {
      const primary = this.state.multiSelection[0];
      selected.textContent =
        this.state.multiSelection.length > 1
          ? t('selectedObjects', { count: this.state.multiSelection.length })
          : primary
            ? t(
                primary.kind === 'device'
                  ? 'deviceSelected'
                  : primary.kind === 'room'
                    ? 'roomSelected'
                    : 'linkSelected',
              )
            : t('noSelection');
    }
    const themeButton = this.querySelector('[data-action="toggle-theme"]');
    if (themeButton) {
      const dark = AppSettings.current.theme === 'dark';
      const label = `${t('theme')}: ${t(dark ? 'light' : 'dark')}`;
      themeButton.innerHTML = icon(dark ? 'sun' : 'moon');
      themeButton.setAttribute('title', label);
      themeButton.setAttribute('aria-label', label);
      themeButton.setAttribute('aria-pressed', String(dark));
    }
  }
  change(mutate: () => void, deferRefresh = false) {
    this.past.push(NetworkModel.clone(this.state.document));
    if (this.past.length > 60) this.past.shift();
    this.future = [];
    mutate();
    this.save();
    if (deferRefresh) {
      if (!this.refreshFrame)
        this.refreshFrame = requestAnimationFrame(() => {
          this.refreshFrame = 0;
          this.refresh();
        });
    } else this.refresh();
  }
  save() {
    try {
      saveDocument(this.state.document);
      this.storageAvailable = true;
    } catch {
      this.storageAvailable = false;
      this.toast(t('storageSaveError'));
    }
  }
  toast(message: string) {
    const toast = this.querySelector('.toast') as HTMLElement | null;
    if (!toast) return;
    clearTimeout(this.toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  }
  handle(detail: EditorEvent) {
    if (detail.action === 'inspect-device') {
      void this.action('edit');
      this.state.multiSelection = [{ kind: 'device', id: detail.id }];
      if (innerWidth <= 950) this.classList.add('inspector-open');
      this.refresh();
      return;
    }
    if (detail.action === 'camera') {
      this.querySelector<CanvasWorkspace>('canvas-workspace')?.updateZoom(this.state.camera.zoom);
      return;
    }
    if (detail.action === 'hint') {
      this.toast(detail.message);
      return;
    }
    if (detail.action === 'tool') {
      void this.action(detail.tool);
      return;
    }
    this.editor.handle(detail);
  }
  selected() {
    return this.editor.selected();
  }
  changePlanning(
    kind: PlanningKind,
    id: string,
    name: string,
    value: PlanningValue,
    deviceIds?: string[],
  ) {
    this.editor.changePlanning(kind, id, name, value, deviceIds);
  }
  addWaypoint(id: string, point: MapPoint, index: number) {
    this.editor.addWaypoint(id, point, index);
  }
  async action(action: string) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('property-panel, assembly-view'))
      active.blur();
    this.querySelector('.file-menu')?.removeAttribute('open');
    if (action === 'tour') {
      this.startTour();
      return;
    }
    if (action === 'toggle-theme') {
      this.canvas.cancel();
      AppSettings.current.theme = AppSettings.current.theme === 'dark' ? 'light' : 'dark';
      if (!AppSettings.save()) this.toast(t('preferencesError'));
      this.refresh();
      return;
    }
    if (['select', 'pan', 'room', 'connect'].includes(action)) {
      if (!this.state.editing) return;
      this.state.tool = action as MapTool;
      this.state.connecting = null;
      if (action === 'room') this.classList.remove('palette-open');
      this.refresh();
      return;
    }
    if (action === 'edit' || action === 'view' || action === 'build') {
      this.setAppMode(action);
      return;
    }
    if (action === 'deselect') {
      this.state.multiSelection = [];
      this.refresh();
      return;
    }
    if (action === 'zoom-in' || action === 'zoom-out') {
      this.canvas.zoom(action === 'zoom-in' ? 1.2 : 1 / 1.2);
      return;
    }
    if (action === 'reset-zoom') {
      this.canvas.zoom(1 / this.state.camera.zoom);
      return;
    }
    if (action === 'fit') {
      this.canvas.fit();
      return;
    }
    if (action === 'grid') {
      this.state.grid = !this.state.grid;
      this.refresh();
      return;
    }
    if (action === 'toggle-palette' || action === 'toggle-inspector') {
      const name = action === 'toggle-palette' ? 'palette-open' : 'inspector-open';
      this.classList.remove(name === 'palette-open' ? 'inspector-open' : 'palette-open');
      this.classList.toggle(name);
      return;
    }
    if (action === 'export' || action === 'export-svg') {
      this.export(action === 'export-svg' ? 'svg' : 'json');
      return;
    }
    if (action === 'save-json') {
      await this.files.saveJson();
      return;
    }
    if (action === 'mark-actual') {
      this.commands.execute(action);
      return;
    }
    if (action === 'export-shopping') {
      this.files.exportShopping();
      return;
    }
    if (!this.state.editing && this.state.mode !== 'build') {
      this.toast(t('editingRequired'));
      return;
    }
    if (this.commands.execute(action)) return;
    if (action === 'add-material') {
      const id = NetworkModel.id();
      this.assembly.openItems.set(`material:${id}`, true);
      this.change(() => {
        (this.state.document.materials ||= []).push({
          id,
          name: t('newMaterial'),
          unit: 'piece',
          planning: { quantity: 1 },
        });
      });
      return;
    }
    if (action === 'import') {
      await this.files.import();
      return;
    }
    if (action === 'undo' || action === 'redo') {
      const from = action === 'undo' ? this.past : this.future,
        to = action === 'undo' ? this.future : this.past;
      const next = from.pop();
      if (!next) return;
      to.push(NetworkModel.clone(this.state.document));
      this.state.document = next;
      this.state.multiSelection = [];
      this.state.connecting = null;
      this.save();
      this.refresh();
      return;
    }
    if ((action === 'new' || action === 'demo') && (await this.confirmReplace())) {
      const model = action === 'new' ? NetworkModel.empty() : NetworkModel.demo();
      if (action === 'new') model.name = t('defaultName');
      this.replace(model);
      this.toast(t(action === 'new' ? 'newCreated' : 'demoLoaded'));
    }
  }
  replace(model: MapDocument, fileHandle: WritableFileHandle | null = null) {
    this.files.setHandle(fileHandle);
    this.change(() => {
      this.state.document = model;
      this.state.multiSelection = [];
      this.state.connecting = null;
      this.state.tool = 'select';
    });
    this.canvas.fit();
  }
  private startTour(): void {
    const previous = {
      mode: this.state.mode || 'edit',
      multiSelection: [...this.state.multiSelection],
      tool: this.state.tool,
      palette: this.classList.contains('palette-open'),
      inspector: this.classList.contains('inspector-open'),
    };
    this.tour.start(
      (step: TourStepId) => {
        const build = step === 'build';
        void this.action(build ? 'build' : 'edit');
        this.classList.remove('palette-open', 'inspector-open');
        if (['devices', 'references'].includes(step) && innerWidth <= 720)
          this.classList.add('palette-open');
        if (step === 'properties') {
          const device = this.state.document.devices[0];
          if (device) this.state.multiSelection = [{ kind: 'device', id: device.id }];
          if (innerWidth <= 950) this.classList.add('inspector-open');
        }
        this.refresh();
      },
      () => {
        void this.action(previous.mode);
        this.state.multiSelection = previous.multiSelection;
        this.state.tool = previous.tool;
        this.classList.toggle('palette-open', previous.palette);
        this.classList.toggle('inspector-open', previous.inspector);
        this.refresh();
      },
    );
  }
  confirmReplace() {
    const dialog = this.querySelector<HTMLDialogElement>('.replace-plan-dialog');
    if (!dialog) return Promise.resolve(false);
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise<boolean>((resolve) =>
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), {
        once: true,
      }),
    );
  }
  export(format: 'json' | 'svg' = 'json') {
    this.files.export(format);
  }
  parseFile(contents: string, svg: boolean): MapDocument {
    return parseDocument(contents, svg);
  }
  async importFile(input: HTMLInputElement) {
    await this.files.importFile(input);
  }
  keydown(event: KeyboardEvent) {
    const target = eventElement(event);
    if (target?.closest('input, select, textarea, dialog') || this.querySelector('dialog[open]'))
      return;
    const shortcut = appShortcut(event);
    if (!shortcut) return;
    event.preventDefault();
    if (shortcut === 'escape') {
      this.canvas.cancel();
      this.state.tool = 'select';
      this.state.connecting = null;
      this.state.multiSelection = [];
      this.classList.remove('palette-open', 'inspector-open');
      this.refresh();
    } else if (shortcut === 'save') void this.files.saveJson();
    else if (shortcut === 'fit') this.canvas.fit();
    else if (shortcut === 'zoom-in') this.canvas.zoom(1.2);
    else if (shortcut === 'zoom-out') this.canvas.zoom(1 / 1.2);
    else void this.action(shortcut);
  }
}
