import type { MapDocument, MapItemSelection, MapPoint, MapSelection } from '../domain/types';

export const CANVAS_GRID_SIZE = 24;
export const LINK_LABEL_GRID_SIZE = CANVAS_GRID_SIZE / 4;

export interface CanvasDrag {
  mode: string;
  start: MapPoint;
  last: MapPoint;
  selection: MapSelection;
  multiSelection: MapItemSelection[];
  before: MapDocument;
  moved: boolean;
  origin: MapPoint;
  width: number;
  height: number;
  members: string[];
  waypointIndex: number;
  routeIndex: number;
  routeSegment: boolean;
  wasSelected: boolean;
}
