import { addDeviceReference, detachComponent } from '../domain/components';
import { id, route } from '../domain/model';
import type { EditorState } from '../domain/types';
import { t } from '../i18n';
import type { DocumentEditor } from './document-editor';

interface CommandEffects {
  state: () => EditorState;
  change: (mutate: () => void) => void;
  toast: (message: string) => void;
}

export class DocumentCommands {
  constructor(
    private readonly editor: DocumentEditor,
    private readonly effects: CommandEffects,
  ) {}

  execute(action: string): boolean {
    const state = this.effects.state();
    const { change } = this.effects;
    if (action === 'mark-actual') {
      if (state.mode !== 'edit') return true;
      const hasIncompleteDevice = state.document.devices.some(
        (device) => !device.planning?.purchased || !device.planning?.installed,
      );
      const hasIncompleteLink = state.document.links.some((link) =>
        link.medium === 'wireless'
          ? !link.planning?.installed
          : !link.planning?.purchased || !link.planning?.installed,
      );
      if (!hasIncompleteDevice && !hasIncompleteLink) return true;
      change(() => {
        for (const device of state.document.devices)
          device.planning = { ...device.planning, purchased: true, installed: true };
        for (const link of state.document.links)
          link.planning =
            link.medium === 'wireless'
              ? { ...link.planning, installed: true }
              : { ...link.planning, purchased: true, installed: true };
      });
      this.effects.toast(t('actualStateSet'));
      return true;
    }
    if (action === 'add-bend' || action === 'reset-route') {
      const link = this.editor.selected();
      if (!link || !('source' in link)) return true;
      if (action === 'reset-route') {
        change(() => {
          delete link.waypoints;
        });
        return true;
      }
      const source = state.document.devices.find((device) => device.id === link.source);
      const target = state.document.devices.find((device) => device.id === link.target);
      if (source && target)
        this.editor.addWaypoint(
          link.id,
          route(link, source, target).label,
          Math.floor((link.waypoints?.length || 0) / 2),
        );
      return true;
    }
    if (action === 'delete' && state.multiSelection.length) {
      const selections = state.multiSelection;
      const deviceIds = new Set(
        selections.filter((item) => item.kind === 'device').map((item) => item.id),
      );
      const roomIds = new Set(
        selections.filter((item) => item.kind === 'room').map((item) => item.id),
      );
      const linkIds = new Set(
        selections.filter((item) => item.kind === 'link').map((item) => item.id),
      );
      change(() => {
        state.document.devices = state.document.devices.filter((item) => !deviceIds.has(item.id));
        state.document.rooms = state.document.rooms.filter((item) => !roomIds.has(item.id));
        state.document.links = state.document.links.filter(
          (item) =>
            !linkIds.has(item.id) && !deviceIds.has(item.source) && !deviceIds.has(item.target),
        );
        state.document.materials?.forEach((item) => {
          if (item.roomId && roomIds.has(item.roomId)) delete item.roomId;
        });
        state.multiSelection = [];
        state.connecting = null;
      });
      return true;
    }
    if (action === 'duplicate') {
      const selected = this.editor.selected();
      if (!selected || !('x' in selected)) return true;
      change(() => {
        if ('type' in selected) {
          const copy = addDeviceReference(
            state.document,
            selected,
            { x: selected.x + 40, y: selected.y + 40 },
            `${selected.name.slice(0, 110)} ${t('copySuffix')}`,
          );
          state.multiSelection = [{ kind: 'device', id: copy.id }];
          return;
        }
        const copy = {
          ...structuredClone(selected),
          id: id(),
          name: `${selected.name.slice(0, 110)} ${t('copySuffix')}`,
          x: selected.x + 40,
          y: selected.y + 40,
        };
        state.document.rooms.push(copy);
        state.multiSelection = [{ kind: 'room', id: copy.id }];
      });
      return true;
    }
    if (action === 'detach-reference') {
      const selected = this.editor.selected();
      if (selected && 'type' in selected) change(() => detachComponent(state.document, selected));
      return true;
    }
    return false;
  }
}
