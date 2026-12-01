import assert from 'node:assert/strict';
import { test } from 'node:test';
import { empty } from '../src/domain/model';
import type { EditorState } from '../src/domain/types';
import { applyCanvasDrag } from '../src/editor/canvas-drag';
import { selectInBounds } from '../src/editor/canvas-selection';
import type { CanvasDrag } from '../src/editor/types';

function editorState(): EditorState {
  const document = empty();
  document.devices.push(
    { id: 'inside', type: 'switch', name: 'Inside', ip: '', color: '#167d67', x: 40, y: 40 },
    { id: 'outside', type: 'switch', name: 'Outside', ip: '', color: '#167d67', x: 400, y: 40 },
  );
  document.rooms.push({
    id: 'room',
    name: 'Room',
    color: '#167d67',
    x: 0,
    y: 0,
    width: 200,
    height: 200,
  });
  document.links.push({
    id: 'link',
    source: 'inside',
    target: 'outside',
    name: '',
    medium: 'ethernet',
    speed: '',
    color: '#167d67',
    waypoints: [{ x: 250, y: 40 }],
    labelPosition: { x: 220, y: 60 },
  });
  return {
    document,
    multiSelection: [],
    tool: 'select',
    editing: true,
    mode: 'edit',
    camera: { x: 0, y: 0, zoom: 1 },
    connecting: null,
    grid: true,
  };
}

function canvasDrag(state: EditorState, overrides: Partial<CanvasDrag> = {}): CanvasDrag {
  return {
    mode: 'multi-move',
    start: { x: 0, y: 0 },
    last: { x: 0, y: 0 },
    selection: null,
    multiSelection: [],
    before: structuredClone(state.document),
    moved: false,
    origin: { x: 0, y: 0 },
    width: 200,
    height: 200,
    members: [],
    waypointIndex: 0,
    routeIndex: 0,
    routeSegment: false,
    wasSelected: false,
    ...overrides,
  };
}

test('group drag moves room members once and translates link geometry from its snapshot', () => {
  const state = editorState();
  const drag = canvasDrag(state, {
    multiSelection: [
      { kind: 'room', id: 'room' },
      { kind: 'device', id: 'inside' },
      { kind: 'link', id: 'link' },
    ],
  });
  const before = structuredClone(drag.before);
  applyCanvasDrag(state, drag, { x: 23, y: 34 }, { x: 23, y: 34 });
  applyCanvasDrag(state, drag, { x: 23, y: 34 }, { x: 23, y: 34 });
  assert.equal(state.document.rooms[0].x, 20);
  assert.equal(state.document.devices[0].x, 60);
  assert.equal(state.document.devices[0].y, 70);
  assert.equal(state.document.devices[1].x, 400);
  assert.deepEqual(state.document.links[0].waypoints, [{ x: 270, y: 70 }]);
  assert.deepEqual(state.document.links[0].labelPosition, { x: 240, y: 90 });
  assert.deepEqual(drag.before, before);
});

test('label dragging keeps the six-pixel grid and panning uses client deltas', () => {
  const state = editorState();
  const labelDrag = canvasDrag(state, {
    mode: 'link-label',
    selection: { kind: 'link', id: 'link' },
    origin: { x: 220, y: 60 },
  });
  applyCanvasDrag(state, labelDrag, { x: 8, y: 11 }, { x: 80, y: 110 });
  assert.deepEqual(state.document.links[0].labelPosition, { x: 228, y: 72 });
  const pan = canvasDrag(state, { mode: 'pan', last: { x: 100, y: 100 } });
  applyCanvasDrag(state, pan, { x: 2, y: 3 }, { x: 120, y: 130 });
  assert.deepEqual(state.camera, { x: 20, y: 30, zoom: 1 });
});

test('marquee selection includes crossing routes and works with reversed bounds', () => {
  const state = editorState();
  assert.deepEqual(selectInBounds(state.document, { x: 210, y: 50 }, { x: 190, y: 30 }), [
    { kind: 'link', id: 'link' },
  ]);
  assert.deepEqual(selectInBounds(state.document, { x: -10, y: -10 }, { x: 500, y: 250 }), [
    { kind: 'device', id: 'inside' },
    { kind: 'device', id: 'outside' },
    { kind: 'room', id: 'room' },
    { kind: 'link', id: 'link' },
  ]);
});
