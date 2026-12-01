import { route } from '../domain/model';
import type { EditorState, MapDocument, MapPoint } from '../domain/types';
import { LINK_LABEL_GRID_SIZE, type CanvasDrag } from './types';

function moveSelection(document: MapDocument, drag: CanvasDrag, delta: MapPoint) {
  const offsetX = Math.round(delta.x / 10) * 10;
  const offsetY = Math.round(delta.y / 10) * 10;
  const selectedDevices = new Set(
    drag.multiSelection.filter((item) => item.kind === 'device').map((item) => item.id),
  );
  const selectedRooms = new Set(
    drag.multiSelection.filter((item) => item.kind === 'room').map((item) => item.id),
  );
  const selectedLinks = new Set(
    drag.multiSelection.filter((item) => item.kind === 'link').map((item) => item.id),
  );
  const movedRooms = drag.before.rooms.filter((room) => selectedRooms.has(room.id));
  for (const room of document.rooms) {
    const original = drag.before.rooms.find((entry) => entry.id === room.id);
    if (!original || !selectedRooms.has(room.id)) continue;
    room.x = original.x + offsetX;
    room.y = original.y + offsetY;
  }
  for (const device of document.devices) {
    const original = drag.before.devices.find((entry) => entry.id === device.id);
    if (!original) continue;
    const followsRoom = movedRooms.some(
      (room) =>
        original.x > room.x &&
        original.x < room.x + room.width &&
        original.y > room.y &&
        original.y < room.y + room.height,
    );
    if (selectedDevices.has(device.id) || followsRoom) {
      device.x = original.x + offsetX;
      device.y = original.y + offsetY;
    }
  }
  for (const link of document.links) {
    if (!selectedLinks.has(link.id)) continue;
    const original = drag.before.links.find((entry) => entry.id === link.id);
    if (!original) continue;
    link.waypoints = original.waypoints?.map((waypoint) => ({
      x: waypoint.x + offsetX,
      y: waypoint.y + offsetY,
    }));
    const source = drag.before.devices.find((device) => device.id === original.source);
    const target = drag.before.devices.find((device) => device.id === original.target);
    if (source && target) {
      const label = original.labelPosition || route(original, source, target).label;
      link.labelPosition = { x: label.x + offsetX, y: label.y + offsetY };
    }
  }
}

function moveItem(document: MapDocument, drag: CanvasDrag, delta: MapPoint) {
  const item =
    drag.mode === 'device'
      ? document.devices.find((entry) => entry.id === drag.selection?.id)
      : document.rooms.find((entry) => entry.id === drag.selection?.id);
  if (!item || !drag.moved) return;
  if (drag.mode === 'resize' && 'width' in item) {
    item.width = Math.max(140, Math.round((drag.width + delta.x) / 10) * 10);
    item.height = Math.max(120, Math.round((drag.height + delta.y) / 10) * 10);
  } else {
    item.x = Math.round((drag.origin.x + delta.x) / 10) * 10;
    item.y = Math.round((drag.origin.y + delta.y) / 10) * 10;
    if (drag.mode === 'room-move')
      for (const id of drag.members) {
        const member = document.devices.find((device) => device.id === id);
        const original = drag.before.devices.find((device) => device.id === id);
        if (member && original) {
          member.x = original.x + item.x - drag.origin.x;
          member.y = original.y + item.y - drag.origin.y;
        }
      }
  }
}

export function applyCanvasDrag(
  state: EditorState,
  drag: CanvasDrag,
  point: MapPoint,
  client: MapPoint,
) {
  const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
  if (Math.abs(delta.x) + Math.abs(delta.y) > 3) drag.moved = true;
  if (drag.mode === 'pan') {
    state.camera.x += client.x - drag.last.x;
    state.camera.y += client.y - drag.last.y;
  } else if (drag.mode === 'waypoint' && drag.moved) {
    const link = state.document.links.find((entry) => entry.id === drag.selection?.id);
    if (link?.waypoints?.[drag.waypointIndex])
      link.waypoints[drag.waypointIndex] = {
        x: Math.max(-20000, Math.min(20000, Math.round(point.x / 10) * 10)),
        y: Math.max(-20000, Math.min(20000, Math.round(point.y / 10) * 10)),
      };
  } else if (drag.mode === 'link-label' && drag.moved) {
    const link = state.document.links.find((entry) => entry.id === drag.selection?.id);
    if (link)
      link.labelPosition = {
        x: Math.round((drag.origin.x + delta.x) / LINK_LABEL_GRID_SIZE) * LINK_LABEL_GRID_SIZE,
        y: Math.round((drag.origin.y + delta.y) / LINK_LABEL_GRID_SIZE) * LINK_LABEL_GRID_SIZE,
      };
  } else if (drag.mode === 'multi-move' && drag.moved) {
    moveSelection(state.document, drag, delta);
  } else if (['device', 'room-move', 'resize'].includes(drag.mode)) {
    moveItem(state.document, drag, delta);
  }
  drag.last = client;
}
