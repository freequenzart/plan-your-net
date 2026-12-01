import type { EditorState, MapDocument } from '../domain/types';
import { entryCostCents, entryPriced, planningEntries, planningRows } from '../domain/planning';
import { deviceName, errorMessage, mediumName, t } from '../i18n';
import {
  csvCell,
  downloadFile,
  parseDocument,
  type FilePickerApi,
  type WritableFileHandle,
} from '../services/files';
import { money } from '../ui/planning-fields';

interface FileEffects {
  state: () => EditorState;
  createSvg: () => string;
  toast: (message: string) => void;
  confirmReplace: () => Promise<boolean>;
  replace: (document: MapDocument, handle: WritableFileHandle | null) => void;
  chooseInput: () => void;
}

export class DocumentFiles {
  private jsonFileHandle: WritableFileHandle | null = null;

  constructor(private readonly effects: FileEffects) {}

  setHandle(handle: WritableFileHandle | null) {
    this.jsonFileHandle = handle;
  }

  export(format: 'json' | 'svg' = 'json') {
    const document = this.effects.state().document;
    const contents =
      format === 'svg' ? this.effects.createSvg() : JSON.stringify(document, null, 2);
    downloadFile(document.name, contents, format);
    this.effects.toast(t('exported', { format: format.toUpperCase() }));
  }

  exportShopping() {
    const document = this.effects.state().document;
    const rows = [
      [
        t('room'),
        t('name'),
        t('deviceType'),
        t('quantity'),
        t('unitPrice'),
        t('lengthMeters'),
        t('lineTotal'),
        t('notes'),
      ],
      ...planningRows(
        planningEntries(document).filter(
          (entry) => entry.costable && !entry.item.planning?.purchased,
        ),
      ).map((entry) => [
        entry.room?.name || t('roomUnassigned'),
        entry.item.name ||
          (entry.kind === 'link'
            ? `${document.devices.find((device) => device.id === entry.item.source)?.name} → ${document.devices.find((device) => device.id === entry.item.target)?.name}`
            : ''),
        entry.kind === 'device'
          ? deviceName(entry.item.type)
          : entry.kind === 'link'
            ? mediumName(entry.item.medium)
            : t('material'),
        entry.kind === 'device' ? entry.devices?.length || 1 : (entry.item.planning?.quantity ?? 1),
        entry.item.planning?.unitPrice ?? '',
        entry.kind === 'link' ? (entry.item.planning?.lengthMeters ?? '') : '',
        !entryPriced(entry) ? '' : money(entryCostCents(entry)),
        entry.item.planning?.notes || '',
      ]),
    ];
    downloadFile(
      document.name,
      '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n'),
      'csv',
    );
  }

  async import() {
    const picker = window as unknown as FilePickerApi;
    if (!picker.showOpenFilePicker) {
      this.effects.chooseInput();
      return;
    }
    try {
      const [handle] = await picker.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Network plan',
            accept: { 'application/json': ['.json'], 'image/svg+xml': ['.svg'] },
          },
        ],
      });
      if (handle) await this.importSelectedFile(await handle.getFile(), handle);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        this.effects.toast(errorMessage(error));
    }
  }

  async importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.importSelectedFile(file);
  }

  private async importSelectedFile(file: File, fileHandle: WritableFileHandle | null = null) {
    if (this.effects.state().mode === 'view') return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('error.fileTooLarge');
      const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml';
      const model = parseDocument(await file.text(), isSvg);
      if (await this.effects.confirmReplace()) {
        this.effects.replace(model, isSvg ? null : fileHandle);
        this.effects.toast(t('imported'));
      }
    } catch (error) {
      this.effects.toast(errorMessage(error));
    }
  }

  async saveJson(): Promise<void> {
    const picker = window as unknown as FilePickerApi;
    let handle = this.jsonFileHandle;
    try {
      if (!handle && picker.showSaveFilePicker)
        handle = await picker.showSaveFilePicker({
          suggestedName: `${this.effects.state().document.name.replace(/[^\p{L}\p{N}_-]/gu, '-') || 'plan-your-net'}.json`,
          types: [{ description: 'JSON network plan', accept: { 'application/json': ['.json'] } }],
        });
      if (!handle) {
        this.export('json');
        return;
      }
      let permission = await handle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted')
        permission = await handle.requestPermission({ mode: 'readwrite' });
      if (permission !== 'granted') {
        this.effects.toast(t('savePermissionDenied'));
        return;
      }
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(this.effects.state().document, null, 2));
      await writable.close();
      this.jsonFileHandle = handle;
      this.effects.toast(t('jsonSaved'));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        this.effects.toast(t('saveFailed'));
    }
  }
}
