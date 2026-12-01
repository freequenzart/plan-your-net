import * as NetworkModel from '../domain/model';
import { addDeviceReference, detachComponent } from '../domain/components';
import { updatePlanning, type PlanningKind, type PlanningValue } from '../domain/planning-updates';
import type { EditorState, MapDocument, MapPoint } from '../domain/types';
import { deviceName, errorMessage, t } from '../i18n';
import type { EditorEvent } from './events';

interface EditorEffects {
  state: () => EditorState;
  change: (mutate: () => void, deferRefresh?: boolean) => void;
  refresh: () => void;
  toast: (message: string) => void;
  center: () => MapPoint;
  commitDrag: (before: MapDocument) => void;
  closePalette: () => void;
}

export class DocumentEditor {
  constructor(private readonly effects: EditorEffects) {}

  private get state() {
    return this.effects.state();
  }

  handle(detail: EditorEvent) {
    const { change, refresh, toast } = this.effects;
    if (detail.action === 'plan-change') {
      if (this.state.mode !== 'view')
        this.changePlanning(detail.kind, detail.id, detail.name, detail.value, detail.deviceIds);
      return;
    }
    if (
      detail.action === 'add-custom-device-type' ||
      detail.action === 'import-custom-device-type'
    ) {
      if (this.state.mode !== 'edit') return;
      const name = detail.name.trim();
      if (
        !name ||
        name.length > 80 ||
        !NetworkModel.customDeviceIcons.includes(
          detail.icon as (typeof NetworkModel.customDeviceIcons)[number],
        )
      ) {
        toast(t('error.invalidCustomDeviceType'));
        return;
      }
      change(() => {
        (this.state.document.customDeviceTypes ||= []).push({
          id: `custom-${NetworkModel.id()}`,
          name,
          icon: detail.icon,
        });
      });
      return;
    }
    if (detail.action === 'remove-custom-device-type') {
      if (this.state.mode !== 'edit') return;
      if (this.state.document.devices.some((device) => device.type === detail.id)) {
        toast(t('customDeviceTypeInUse'));
        return;
      }
      change(() => {
        const remaining = this.state.document.customDeviceTypes?.filter(
          (type) => type.id !== detail.id,
        );
        this.state.document.customDeviceTypes = remaining?.length ? remaining : undefined;
      });
      return;
    }
    if (detail.action === 'remove-material') {
      if (this.state.mode !== 'view')
        change(() => {
          this.state.document.materials = this.state.document.materials?.filter(
            (item) => item.id !== detail.id,
          );
        });
      return;
    }
    if (detail.action === 'select') {
      this.state.multiSelection =
        detail.kind && detail.id ? [{ kind: detail.kind, id: detail.id }] : [];
      refresh();
      return;
    }
    if (detail.action === 'toggle-selection') {
      const existing = this.state.multiSelection.findIndex(
        (item) => item.kind === detail.kind && item.id === detail.id,
      );
      if (existing >= 0) this.state.multiSelection.splice(existing, 1);
      else this.state.multiSelection.push({ kind: detail.kind, id: detail.id });
      refresh();
      return;
    }
    if (detail.action === 'select-many') {
      this.state.multiSelection = detail.selections;
      refresh();
      return;
    }
    if (!this.state.editing) return;
    if (detail.action === 'add-reference') {
      const source = this.state.document.devices.find((device) => device.id === detail.id);
      if (!source) return;
      const point = detail.point || this.effects.center();
      change(() => {
        const copy = addDeviceReference(this.state.document, source, {
          x: Math.round(point.x / 10) * 10,
          y: Math.round(point.y / 10) * 10,
        });
        this.state.multiSelection = [{ kind: 'device', id: copy.id }];
        this.state.tool = 'select';
        this.state.connecting = null;
      });
      this.effects.closePalette();
      return;
    }
    if (detail.action === 'drag-commit') {
      this.effects.commitDrag(detail.before);
      return;
    }
    if (detail.action === 'add-device') {
      const type = NetworkModel.types.find((entry) => entry.id === detail.type);
      const customType = this.state.document.customDeviceTypes?.find(
        (entry) => entry.id === detail.type,
      );
      if (!type && !customType) return;
      const point = detail.point || this.effects.center();
      change(() => {
        const id = NetworkModel.id();
        const amount = this.state.document.devices.filter(
          (entry) => entry.type === detail.type,
        ).length;
        this.state.document.devices.push({
          id,
          type: detail.type,
          name:
            deviceName(detail.type, this.state.document.customDeviceTypes) +
            (amount ? ` ${amount + 1}` : ''),
          ip: '',
          color: NetworkModel.colors[0],
          x: Math.round(point.x / 10) * 10,
          y: Math.round(point.y / 10) * 10,
        });
        this.state.multiSelection = [{ kind: 'device', id }];
        this.state.tool = 'select';
        this.state.connecting = null;
      });
      this.effects.closePalette();
      return;
    }
    if (detail.action === 'add-room') {
      change(() => {
        const id = NetworkModel.id();
        this.state.document.rooms.push({
          id,
          name: `${t('room')} ${this.state.document.rooms.length + 1}`,
          color: NetworkModel.colors[0],
          x: detail.x,
          y: detail.y,
          width: detail.width,
          height: detail.height,
        });
        this.state.multiSelection = [{ kind: 'room', id }];
        this.state.tool = 'select';
      });
      return;
    }
    if (detail.action === 'connect') {
      if (!this.state.connecting) {
        this.state.connecting = detail.id;
        refresh();
        return;
      }
      if (this.state.connecting === detail.id) {
        toast(t('selectOtherDevice'));
        return;
      }
      const source = this.state.connecting;
      if (
        this.state.document.links.some(
          (link) =>
            (link.source === source && link.target === detail.id) ||
            (link.target === source && link.source === detail.id),
        )
      ) {
        toast(t('alreadyConnected'));
        return;
      }
      change(() => {
        const id = NetworkModel.id();
        this.state.document.links.push({
          id,
          source,
          target: detail.id,
          name: '',
          medium: 'ethernet',
          speed: '1 Gbit/s',
          color: NetworkModel.colors[0],
        });
        this.state.multiSelection = [{ kind: 'link', id }];
        this.state.connecting = null;
      });
      return;
    }
    if (detail.action === 'add-waypoint') {
      this.addWaypoint(detail.id, detail.point, detail.index);
      return;
    }
    if (detail.action === 'remove-waypoint') {
      const link = this.selected();
      if (link && 'source' in link && link.waypoints?.[detail.index])
        change(() => {
          link.waypoints?.splice(detail.index, 1);
        });
      return;
    }
    if (detail.action === 'property') {
      if (this.state.multiSelection.length > 1) {
        if (detail.name !== 'color') return;
        change(() => {
          for (const selection of this.state.multiSelection) {
            const list =
              selection.kind === 'device'
                ? this.state.document.devices
                : selection.kind === 'room'
                  ? this.state.document.rooms
                  : this.state.document.links;
            const selectedItem = list.find((item) => item.id === selection.id);
            if (selectedItem) selectedItem.color = String(detail.value);
          }
        });
        return;
      }
      const selected = this.selected();
      if (!selected) return;
      if (detail.name.includes('.') || detail.name === 'notes' || detail.name === 'cableType') {
        const selection = this.state.multiSelection[0];
        if (selection) this.changePlanning(selection.kind, selected.id, detail.name, detail.value);
        return;
      }
      const selection = this.state.multiSelection[0];
      const allowed =
        selection?.kind === 'device'
          ? ['name', 'ip', 'type', 'color', 'x', 'y']
          : selection?.kind === 'room'
            ? ['name', 'color', 'x', 'y', 'width', 'height']
            : ['name', 'color', 'medium', 'speed'];
      if (
        !allowed.includes(detail.name) ||
        Object.is(Reflect.get(selected, detail.name), detail.value)
      )
        return;
      change(() => {
        if ('type' in selected && detail.name === 'type')
          detachComponent(this.state.document, selected);
        Object.assign(selected, { [detail.name]: detail.value });
      });
    }
  }

  selected() {
    const selection =
      this.state.multiSelection.length === 1 ? this.state.multiSelection[0] : undefined;
    return !selection
      ? undefined
      : (selection.kind === 'device'
          ? this.state.document.devices
          : selection.kind === 'room'
            ? this.state.document.rooms
            : this.state.document.links
        ).find((item) => item.id === selection.id);
  }

  changePlanning(
    kind: PlanningKind,
    id: string,
    name: string,
    value: PlanningValue,
    deviceIds?: string[],
  ): void {
    try {
      const document = updatePlanning(this.state.document, kind, id, name, value, deviceIds);
      if (JSON.stringify(document) === JSON.stringify(this.state.document)) return;
      this.effects.change(() => {
        this.state.document = document;
      }, true);
    } catch (error) {
      this.effects.toast(errorMessage(error));
    }
  }

  addWaypoint(id: string, point: MapPoint, index: number) {
    const link = this.state.document.links.find((entry) => entry.id === id);
    if (!link || !this.state.editing) return;
    if ((link.waypoints?.length || 0) >= 100) {
      this.effects.toast(t('error.invalidWaypoints'));
      return;
    }
    this.effects.change(() => {
      link.waypoints ||= [];
      link.waypoints.splice(Math.max(0, Math.min(link.waypoints.length, index)), 0, {
        x: Math.max(-20000, Math.min(20000, Math.round(point.x / 10) * 10)),
        y: Math.max(-20000, Math.min(20000, Math.round(point.y / 10) * 10)),
      });
      this.state.multiSelection = [{ kind: 'link', id: link.id }];
    });
  }
}
