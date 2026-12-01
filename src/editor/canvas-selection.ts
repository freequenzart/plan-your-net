import { route } from '../domain/model';
import type { MapDocument, MapItemSelection, MapPoint } from '../domain/types';

export function selectInBounds(
  document: MapDocument,
  start: MapPoint,
  end: MapPoint,
): MapItemSelection[] {
  const bounds = selectionBounds(start, end);
  const selections: MapItemSelection[] = [];
  for (const device of document.devices)
    if (containsPoint(bounds, device)) selections.push({ kind: 'device', id: device.id });
  for (const room of document.rooms)
    if (containsPoint(bounds, { x: room.x + room.width / 2, y: room.y + room.height / 2 }))
      selections.push({ kind: 'room', id: room.id });
  for (const link of document.links) {
    const source = document.devices.find((device) => device.id === link.source);
    const target = document.devices.find((device) => device.id === link.target);
    if (!source || !target) continue;
    const path = route(link, source, target);
    if (
      containsPoint(bounds, link.labelPosition || path.label) ||
      path.segments.some((segment) => segmentIntersectsBounds(segment.start, segment.end, bounds))
    )
      selections.push({ kind: 'link', id: link.id });
  }
  return selections;
}

interface SelectionBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function selectionBounds(start: MapPoint, end: MapPoint): SelectionBounds {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    right: Math.max(start.x, end.x),
    bottom: Math.max(start.y, end.y),
  };
}

export function containsPoint(bounds: SelectionBounds, point: MapPoint): boolean {
  return (
    point.x >= bounds.left &&
    point.x <= bounds.right &&
    point.y >= bounds.top &&
    point.y <= bounds.bottom
  );
}

export function segmentIntersectsBounds(
  start: MapPoint,
  end: MapPoint,
  bounds: SelectionBounds,
): boolean {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  let minimum = 0;
  let maximum = 1;
  for (const [direction, distance] of [
    [-deltaX, start.x - bounds.left],
    [deltaX, bounds.right - start.x],
    [-deltaY, start.y - bounds.top],
    [deltaY, bounds.bottom - start.y],
  ]) {
    if (direction === 0) {
      if (distance < 0) return false;
      continue;
    }
    const ratio = distance / direction;
    if (direction < 0) {
      if (ratio > maximum) return false;
      minimum = Math.max(minimum, ratio);
    } else {
      if (ratio < minimum) return false;
      maximum = Math.min(maximum, ratio);
    }
  }
  return minimum <= maximum;
}
