import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appShortcut } from '../src/editor/app-shortcuts';

test('maps editing shortcuts without platform suffix', () => {
  assert.equal(
    appShortcut({ key: 'r', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }),
    'room',
  );
  assert.equal(
    appShortcut({ key: 'Delete', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }),
    'delete',
  );
  assert.equal(
    appShortcut({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }),
    'escape',
  );
});

test('maps undo, redo and save for Ctrl and Cmd', () => {
  assert.equal(
    appShortcut({ key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }),
    'undo',
  );
  assert.equal(
    appShortcut({ key: 'y', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false }),
    'redo',
  );
  assert.equal(
    appShortcut({ key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }),
    'save',
  );
});
