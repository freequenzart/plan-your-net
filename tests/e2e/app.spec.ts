import { expect, test } from '@playwright/test';
import type { MapDocument } from '../../src/domain/types';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('netmap.onboarding.v1', 'seen');
    localStorage.setItem(
      'netmap.preferences.v1',
      JSON.stringify({ language: 'en', theme: 'light' }),
    );
  });
  await page.goto('/');
  await expect(page).toHaveTitle('Plan Your Net · Network planner');
});

test('global listeners are removed while the app is disconnected and restored once', async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      action: (name: string) => unknown;
      state: { tool: string };
      tour: HTMLElement & { dialog: HTMLDialogElement; showStep: (index: number) => void };
    };
    let roomActions = 0;
    let resizeCalls = 0;
    const originalAction = application.action.bind(application);
    application.action = (name) => {
      if (name === 'room') roomActions += 1;
      return originalAction(name);
    };
    application.tour.showStep = () => {
      resizeCalls += 1;
    };

    application.remove();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
    const detachedKeydown = roomActions;

    document.body.append(application);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
    const reconnectedKeydown = roomActions;

    application.tour.dialog.open = true;
    application.remove();
    window.dispatchEvent(new Event('resize'));
    const detachedResize = resizeCalls;

    document.body.append(application);
    window.dispatchEvent(new Event('resize'));
    return {
      detachedKeydown,
      reconnectedKeydown,
      detachedResize,
      reconnectedResize: resizeCalls,
      tool: application.state.tool,
    };
  });

  expect(result.detachedKeydown).toBe(0);
  expect(result.reconnectedKeydown).toBe(1);
  expect(result.detachedResize).toBe(0);
  expect(result.reconnectedResize).toBe(1);
  expect(result.tool).toBe('room');
});

test('shell components retain canvas and editor behavior across language changes', async ({
  page,
}) => {
  const before = await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      state: { document: MapDocument };
      canvas: HTMLElement;
      handle: (detail: { action: string }) => void;
      action: (name: string) => unknown;
    };
    const handle = application.handle.bind(application);
    application.dataset.addCalls = '0';
    application.handle = (detail) => {
      if (detail.action === 'add-device')
        application.dataset.addCalls = String(Number(application.dataset.addCalls) + 1);
      handle(detail);
    };
    application.canvas.dataset.instance = 'original';
    void application.action('room');
    return JSON.stringify(application.state.document);
  });

  for (const language of ['de', 'en', 'de', 'en']) {
    await page.locator('select[name="language"]').selectOption(language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('app-header')).toHaveCount(1);
    await expect(page.locator('canvas-workspace network-canvas')).toHaveAttribute(
      'data-instance',
      'original',
    );
    await expect(page.locator('.editing-tools [data-action="room"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-action="save-json"]')).toHaveAttribute(
      'aria-label',
      language === 'de' ? 'Speichern' : 'Save',
    );
    expect(
      await page.evaluate(() => {
        const application = document.querySelector('plan-your-net-app') as HTMLElement & {
          state: { document: MapDocument };
        };
        return JSON.stringify(application.state.document);
      }),
    ).toBe(before);
  }

  await page.keyboard.press('v');
  if (page.viewportSize()!.width <= 720)
    await page.locator('[data-action="toggle-palette"]').click();
  await page.locator('.device-tile[data-type="tv"]').click();
  await expect(page.locator('plan-your-net-app')).toHaveAttribute('data-add-calls', '1');
  await expect(page.locator('.map-device')).toHaveCount(JSON.parse(before).devices.length + 1);
  await page.locator('[data-action="undo"]').click();
  await expect(page.locator('.map-device')).toHaveCount(JSON.parse(before).devices.length);
});

test('guided introduction highlights controls without changing the document', async ({ page }) => {
  const before = await page.locator('.map-device').count();
  await page.locator('[data-action="tour"]').click();
  await expect(page.locator('app-tour dialog')).toBeVisible();
  for (let step = 0; step < 8; step++) {
    await expect(page.locator('.tour-spotlight')).toBeVisible();
    const bounds = await page.locator('.tour-popover').boundingBox();
    const viewport = page.viewportSize()!;
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
    await page.locator('[data-tour-action="next"]').click();
  }
  await expect(page.locator('app-tour dialog')).not.toBeVisible();
  await expect(page.locator('.map-device')).toHaveCount(before);
});

test('TV endpoint is available and can be placed', async ({ page }) => {
  if (page.viewportSize()!.width <= 720)
    await page.locator('[data-action="toggle-palette"]').click();
  const tvTile = page.locator('.device-tile[data-type="tv"]');
  await expect(tvTile).toHaveText('TV / Smart TV');
  await tvTile.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.devices.find((device) => device.type === 'tv')?.type;
      }),
    )
    .toBe('tv');
});

test('Ctrl and Cmd add individual devices to a multiselect', async ({ page }) => {
  const devices = page.locator('.map-device');
  await devices.nth(0).click();
  await devices.nth(1).click({ modifiers: process.platform === 'darwin' ? ['Meta'] : ['Control'] });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const application = document.querySelector('plan-your-net-app') as HTMLElement & {
          state: { multiSelection: unknown[] };
        };
        return application.state.multiSelection.length;
      }),
    )
    .toBe(2);
  await devices.nth(1).click({ modifiers: process.platform === 'darwin' ? ['Meta'] : ['Control'] });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const application = document.querySelector('plan-your-net-app') as HTMLElement & {
          state: { multiSelection: unknown[] };
        };
        return application.state.multiSelection.length;
      }),
    )
    .toBe(1);
});

test('marquee selects all enclosed objects and supports delete and undo', async ({ page }) => {
  const bounds = await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      canvas: { fit: () => void };
      save: () => void;
    };
    application.canvas.fit();
    application.save();
    const canvas = document.querySelector('network-canvas svg')!.getBoundingClientRect();
    const items = [
      ...document.querySelectorAll<SVGGraphicsElement>(
        'network-canvas .map-device, network-canvas .map-room, network-canvas .map-link, network-canvas .link-label-group',
      ),
    ].map((item) => item.getBoundingClientRect());
    return {
      start: {
        x: Math.max(canvas.left + 2, Math.min(...items.map((item) => item.left)) - 4),
        y: Math.max(canvas.top + 2, Math.min(...items.map((item) => item.top)) - 4),
      },
      end: {
        x: Math.min(canvas.right - 2, Math.max(...items.map((item) => item.right)) + 4),
        y: Math.min(canvas.bottom - 2, Math.max(...items.map((item) => item.bottom)) + 4),
      },
    };
  });

  await page.keyboard.down('Shift');
  await page.mouse.move(bounds.start.x, bounds.start.y);
  await page.mouse.down();
  await page.mouse.move(bounds.end.x, bounds.end.y, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');

  await expect
    .poll(() =>
      page.evaluate(() => {
        const application = document.querySelector('plan-your-net-app') as HTMLElement & {
          state: { multiSelection: unknown[] };
        };
        return application.state.multiSelection.length;
      }),
    )
    .toBe(18);
  await expect(page.locator('.map-device.is-selected')).toHaveCount(8);
  await expect(page.locator('.map-room.is-selected')).toHaveCount(3);
  await expect(page.locator('.map-link.is-selected')).toHaveCount(7);

  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 950) await page.locator('.mobile-inspector').click();
  await page.locator('property-panel [data-color="#d75769"]').click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const application = document.querySelector('plan-your-net-app') as HTMLElement & {
          state: { document: MapDocument };
        };
        const mapDocument = application.state.document;
        return [...mapDocument.devices, ...mapDocument.rooms, ...mapDocument.links].every(
          (item) => item.color === '#d75769',
        );
      }),
    )
    .toBe(true);

  await page
    .locator('network-canvas svg[aria-label="Network plan"]')
    .click({ position: { x: 2, y: 2 } });
  await expect(
    page.locator('.map-device.is-selected, .map-room.is-selected, .map-link.is-selected'),
  ).toHaveCount(0);
  await page.keyboard.down('Shift');
  await page.mouse.move(bounds.start.x, bounds.start.y);
  await page.mouse.down();
  await page.mouse.move(bounds.end.x, bounds.end.y, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.map-device.is-selected')).toHaveCount(8);

  const beforeMove = await page.evaluate(() => {
    const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
    return {
      devices: document.devices.map(({ id, x, y }) => ({ id, x, y })),
      rooms: document.rooms.map(({ id, x, y }) => ({ id, x, y })),
    };
  });
  const firstSelected = await page.locator('.map-device.is-selected').first().boundingBox();
  expect(firstSelected).not.toBeNull();
  await page.mouse.move(
    firstSelected!.x + firstSelected!.width / 2,
    firstSelected!.y + firstSelected!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    firstSelected!.x + firstSelected!.width / 2 + 60,
    firstSelected!.y + firstSelected!.height / 2 + 36,
    { steps: 8 },
  );
  await page.mouse.up();
  const afterMove = await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return {
          devices: document.devices.map(({ id, x, y }) => ({ id, x, y })),
          rooms: document.rooms.map(({ id, x, y }) => ({ id, x, y })),
        };
      }),
    )
    .toMatchObject({ devices: expect.any(Array), rooms: expect.any(Array) })
    .then(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return {
          devices: document.devices.map(({ id, x, y }) => ({ id, x, y })),
          rooms: document.rooms.map(({ id, x, y }) => ({ id, x, y })),
        };
      }),
    );
  const deviceOffsets = afterMove.devices.map((device, index) => ({
    x: device.x - beforeMove.devices[index].x,
    y: device.y - beforeMove.devices[index].y,
  }));
  const roomOffsets = afterMove.rooms.map((room, index) => ({
    x: room.x - beforeMove.rooms[index].x,
    y: room.y - beforeMove.rooms[index].y,
  }));
  expect(new Set(deviceOffsets.map(({ x, y }) => `${x},${y}`)).size).toBe(1);
  expect(new Set(roomOffsets.map(({ x, y }) => `${x},${y}`)).size).toBe(1);

  await page.keyboard.press('Delete');
  await expect(page.locator('.map-device')).toHaveCount(0);
  await expect(page.locator('.map-room')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.map-device')).toHaveCount(8);
  await expect(page.locator('.map-room')).toHaveCount(3);
  await expect(page.locator('.map-link')).toHaveCount(7);
});

test('custom endpoints are created, placed, exported and individually imported', async ({
  page,
}) => {
  if (page.viewportSize()!.width <= 720)
    await page.locator('[data-action="toggle-palette"]').click();
  await page.locator('[data-custom-command="create"]').click();
  const dialog = page.locator('device-palette .custom-device-dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('[name="name"]').fill('Rack display');
  await dialog.locator('[name="icon"]').selectOption('tv');
  await dialog.locator('[type="submit"]').click();

  const customTile = page.locator('.custom-device-entry .device-tile').first();
  await expect(customTile).toHaveText('Rack display');
  await customTile.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.devices.find((device) => device.type.startsWith('custom-'))?.type;
      }),
    )
    .toMatch(/^custom-/);

  if (page.viewportSize()!.width <= 720)
    await page.locator('[data-action="toggle-palette"]').click();
  const downloadEvent = page.waitForEvent('download');
  await page.locator('[data-custom-action="export"]').click();
  const download = await downloadEvent;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  expect(JSON.parse(Buffer.concat(chunks).toString('utf8'))).toMatchObject({
    format: 'plan-your-net-device-type',
    name: 'Rack display',
    icon: 'tv',
  });

  await page.locator('.custom-device-file').setInputFiles({
    name: 'imported-endpoint.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'plan-your-net-device-type',
        version: 1,
        name: 'Imported display',
        icon: 'monitor',
      }),
    ),
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.customDeviceTypes?.length;
      }),
    )
    .toBe(2);
});

test('mark current state sets devices and connections to current', async ({ page }) => {
  const button = page.locator('[data-action="mark-actual"]');
  await expect(button).toBeVisible();
  await button.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return (
          document.devices.every(
            (device) => device.planning?.purchased && device.planning?.installed,
          ) &&
          document.links.every((link) =>
            link.medium === 'wireless'
              ? link.planning?.installed
              : link.planning?.purchased && link.planning?.installed,
          )
        );
      }),
    )
    .toBe(true);
  await expect(button).toBeDisabled();
});

test('Status mode shows all devices and cables with acquired/installed colors', async ({
  page,
}) => {
  const statusMode = page.locator('[data-action="view"]');
  await expect(statusMode).toHaveText('Status');
  await statusMode.click();
  await expect(page).toHaveURL(/#status$/);
  await page.goBack();
  await expect(page).toHaveURL(/#edit$/);
  await expect(page.locator('[data-action="edit"]')).toHaveAttribute('aria-current', 'page');
  await page.goForward();
  await expect(page).toHaveURL(/#status$/);
  await expect(statusMode).toHaveAttribute('aria-current', 'page');
  await page.setViewportSize({ width: 320, height: 820 });
  await expect(page.locator('.map-device')).toHaveCount(8);
  await expect(page.locator('.map-link')).toHaveCount(7);
  await expect(page.locator('.status-color-legend')).toBeVisible();
  const legendBounds = await page.locator('.status-color-legend').boundingBox();
  expect(legendBounds).not.toBeNull();
  expect(legendBounds!.x).toBeGreaterThanOrEqual(0);
  expect(legendBounds!.x + legendBounds!.width).toBeLessThanOrEqual(320);
  await expect(page.locator('.status-view-switch')).toHaveCount(0);

  await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      state: {
        document: MapDocument;
        multiSelection: { kind: 'device'; id: string }[];
      };
      save: () => void;
      refresh: () => void;
    };
    application.state.document.devices[0].planning = { purchased: true, installed: true };
    application.state.document.links[0].planning = { purchased: true, installed: true };
    application.state.multiSelection = [
      {
        kind: 'device',
        id: application.state.document.devices[0].id,
      },
    ];
    application.save();
    application.refresh();
  });
  await expect(page.locator('.map-device[data-status="actual"]')).toHaveCount(1);
  await expect(page.locator('.map-device[data-status="planned"]')).toHaveCount(7);
  await expect(page.locator('.map-link[data-status="actual"]')).toHaveCount(1);
  await expect(page.locator('.map-link[data-status="planned"]')).toHaveCount(6);
  await expect(
    page.locator('.map-device[data-status="actual"] .status-glow-ring').first(),
  ).toHaveAttribute('stroke', '#24c6b0');
  await expect(
    page.locator('.map-device[data-status="planned"] .status-glow-ring').first(),
  ).toHaveAttribute('stroke', '#ff9f1c');
  const frameDevice = page.locator('.map-device').first();
  const frameDeviceId = await frameDevice.getAttribute('data-id');
  const frameDeviceColor = await page.evaluate((id) => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      state: { document: MapDocument };
    };
    return application.state.document.devices.find((device) => device.id === id)?.color;
  }, frameDeviceId);
  await expect(frameDevice.locator('.device-frame')).toHaveAttribute('stroke', frameDeviceColor!);
  await frameDevice.hover();
  await expect(frameDevice.locator('.device-frame')).toHaveAttribute('stroke', frameDeviceColor!);
  await expect(frameDevice.locator('.device-frame')).toHaveCSS('stroke-width', '2.5px');
  const selectedFrame = page.locator('.map-device.is-selected .selection-device-frame').first();
  await expect(selectedFrame).toBeVisible();
  const expectedDeviceColor = await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      state: { document: MapDocument; multiSelection: { kind: 'device'; id: string }[] };
    };
    const selected = application.state.multiSelection[0];
    return application.state.document.devices.find((device) => device.id === selected?.id)?.color;
  });
  await expect(selectedFrame).toHaveAttribute('stroke', expectedDeviceColor!);
  await expect(selectedFrame).not.toHaveAttribute('stroke-dasharray', /.+/);
  for (const status of ['actual', 'planned'] as const) {
    const linkElement = page.locator(`.map-link[data-status="${status}"]`).first();
    const expectedStatusColor = status === 'actual' ? '#24c6b0' : '#ff9f1c';
    await expect(linkElement.locator('path.visible-link')).toHaveAttribute(
      'stroke',
      expectedStatusColor,
    );
    await expect(linkElement.locator('.status-link-endpoint')).toHaveCount(2);
    await expect(linkElement.locator('.status-link-endpoint').first()).toHaveAttribute(
      'fill',
      status === 'actual' ? '#24c6b0' : '#ff9f1c',
    );
    if (status === 'planned')
      await expect(linkElement.locator('path.visible-link')).toHaveAttribute(
        'stroke-dasharray',
        '2 7',
      );
  }
});

test('double-clicking a connection route adds a bend point', async ({ page }) => {
  await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as HTMLElement & {
      save: () => void;
    };
    application.save();
  });
  await page.evaluate(() => {
    const route = document.querySelector('[data-route-index]');
    const bounds = route?.getBoundingClientRect();
    route?.dispatchEvent(
      new MouseEvent('dblclick', {
        bubbles: true,
        clientX: (bounds?.left || 0) + (bounds?.width || 0) / 2,
        clientY: (bounds?.top || 0) + (bounds?.height || 0) / 2,
        detail: 2,
      }),
    );
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.links.reduce((total, link) => total + (link.waypoints?.length || 0), 0);
      }),
    )
    .toBe(1);
});

test('connection labels drag independently, persist, undo, and render above every line', async ({
  page,
}) => {
  const label = page.locator('.link-label-group').first();
  const linkId = await label.getAttribute('data-id');
  const initialTransform = await label.getAttribute('transform');
  const bounds = await label.boundingBox();
  expect(bounds).not.toBeNull();
  const aboveEveryLine = await label.evaluate((element) => {
    const root = element.closest('.diagram-content');
    const lines = root?.querySelectorAll('.map-link');
    const lastLine = lines?.item((lines.length || 1) - 1);
    return (
      !!root &&
      !!lastLine &&
      !!(lastLine.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
    );
  });
  expect(aboveEveryLine).toBe(true);

  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width / 2 + 60, bounds!.y + bounds!.height / 2 + 35, {
    steps: 6,
  });
  await page.mouse.up();

  await expect
    .poll(() =>
      page.evaluate((id) => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.links.find((link) => link.id === id)?.labelPosition;
      }, linkId),
    )
    .toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
  const savedPosition = await page.evaluate((id) => {
    const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
    return document.links.find((link) => link.id === id)?.labelPosition;
  }, linkId);
  expect(savedPosition!.x % 6).toBe(0);
  expect(savedPosition!.y % 6).toBe(0);
  await expect(label).not.toHaveAttribute('transform', initialTransform || '');
  await expect(page.locator('.floating-toolbar [data-action="undo"]')).toBeEnabled();
  await page.locator('.floating-toolbar [data-action="undo"]').click();
  await expect
    .poll(() =>
      page.evaluate((id) => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.links.find((link) => link.id === id)?.labelPosition;
      }, linkId),
    )
    .toBeUndefined();
});

test('header actions fit responsive breakpoints without overlap', async ({ page }) => {
  for (const width of [320, 360, 390, 600, 720, 721, 768, 950, 951, 1000, 1024, 1100, 1150, 1151]) {
    await page.setViewportSize({ width, height: 820 });
    const layout = await page.evaluate(() => {
      const actions = [...document.querySelectorAll<HTMLElement>('.header-actions > *')]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            name: element.className || element.tagName,
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            visible: getComputedStyle(element).display !== 'none',
          };
        })
        .filter((element) => element.visible);
      const overlaps: string[] = [];
      for (let left = 0; left < actions.length; left++)
        for (let right = left + 1; right < actions.length; right++)
          if (
            actions[left].left < actions[right].right &&
            actions[left].right > actions[right].left &&
            actions[left].top < actions[right].bottom &&
            actions[left].bottom > actions[right].top
          )
            overlaps.push(`${actions[left].name}/${actions[right].name}`);
      return {
        viewport: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        rightmostAction: Math.max(...actions.map((action) => action.right)),
        overlaps,
      };
    });
    expect(layout.documentWidth, `document overflow at ${width}px`).toBe(width);
    expect(layout.rightmostAction, `header clipped at ${width}px`).toBeLessThanOrEqual(width);
    expect(layout.overlaps, `header overlaps at ${width}px`).toEqual([]);
  }
});

test('save overwrites the selected JSON handle without opening another picker', async ({
  page,
}) => {
  const sourceDocument: MapDocument = {
    version: 1,
    name: 'Opened plan',
    devices: [],
    rooms: [],
    links: [],
  };
  await page.evaluate((contents) => {
    const state = { contents: '', savePickerCalls: 0 };
    const handle = {
      name: 'opened-plan.json',
      getFile: async () => new File([contents], 'opened-plan.json', { type: 'application/json' }),
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      createWritable: async () => ({
        write: async (value: string) => {
          state.contents = value;
        },
        close: async () => {},
      }),
    };
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      value: async () => [handle],
    });
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => {
        state.savePickerCalls += 1;
        throw new Error('Save picker should not be called for an opened file');
      },
    });
    Object.defineProperty(window, '__planSaveTestState', { configurable: true, value: state });
  }, JSON.stringify(sourceDocument));

  await page.locator('.file-menu > summary').click();
  await page.locator('[data-action="import"]').click();
  const replaceDialog = page.locator('dialog.replace-plan-dialog');
  await expect(replaceDialog).toBeVisible();
  await replaceDialog.locator('[value="confirm"]').click();
  const nameInput = page.locator('#document-name');
  await nameInput.fill('Updated plan');
  await nameInput.press('Tab');
  await page.locator('[data-action="save-json"]').click();

  const result = await page.evaluate(
    () =>
      (
        window as unknown as {
          __planSaveTestState: { contents: string; savePickerCalls: number };
        }
      ).__planSaveTestState,
  );
  expect(JSON.parse(result.contents).name).toBe('Updated plan');
  expect(result.savePickerCalls).toBe(0);
});

test('blur saving, references, grouping and rollout status work together', async ({ page }) => {
  if (page.viewportSize()!.width <= 950)
    await page.locator('[data-action="toggle-inspector"]').click();
  await page.locator('property-panel [data-select="switch"]').click();
  const input = page.locator('property-panel input[name="name"]');
  await input.fill('Office switch');
  await page.locator('.workspace-bar').click({ position: { x: 4, y: 4 } });
  await expect(page.locator('.map-device[data-id="switch"]')).toHaveAttribute(
    'aria-label',
    'Office switch',
  );
  await page.locator('property-panel [data-action="duplicate"]').click();
  await expect(page.locator('.map-device')).toHaveCount(9);
  const component = await page.evaluate(() => {
    const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
    return document.devices.find((device) => device.id === 'switch')!.componentId!;
  });
  await page.locator('[data-action="build"]').click();
  await page.locator('[name="assembly-grouping"]').selectOption('deviceType');
  const row = page.locator(
    `.assembly-item[data-entry-kind="component"][data-entry-id="${component}"]`,
  );
  await expect(row.locator('.assembly-quantity')).toHaveText('2×');
  await row.locator('summary input[name="planning.unitPrice"]').fill('49.90');
  await row.locator('summary input[name="planning.unitPrice"]').press('Tab');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const document = JSON.parse(localStorage.getItem('netmap.document.v1')!) as MapDocument;
        return document.devices
          .filter(
            (device) =>
              device.componentId ===
              document.devices.find((item) => item.id === 'switch')!.componentId,
          )
          .map((device) => device.planning?.unitPrice);
      }),
    )
    .toEqual([49.9, 49.9]);
  await row.locator('summary input[name="planning.purchased"]').check();
  await page.locator('[data-plan-filter="shopping"]').click();
  await expect(row).toHaveCount(0);
  await expect(page.locator('[name="assembly-grouping"]')).toHaveValue('deviceType');
  await page.locator('[data-plan-filter="open"]').click();
  await row.locator('summary input[name="planning.installed"]').click();
  await expect(row).toHaveCount(0);
});

test('SVG export includes editable topology metadata', async ({ page }) => {
  await page.locator('.file-menu > summary').click();
  const downloadEvent = page.waitForEvent('download');
  await page.locator('[data-action="export-svg"]').click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const contents = Buffer.concat(chunks).toString('utf8');
  expect(contents).toContain('netmap-document');
  const topology = await page.evaluate((contents) => {
    const document = new DOMParser().parseFromString(contents, 'image/svg+xml');
    return JSON.parse(
      document.querySelector('metadata#netmap-document')!.textContent!,
    ) as MapDocument;
  }, contents);
  expect(topology.devices).toHaveLength(8);
  expect(topology.links).toHaveLength(7);
});

test('JSON and SVG imports round-trip and reject invalid SVG without replacing the plan', async ({
  page,
}) => {
  const importedDocument: MapDocument = {
    version: 1,
    name: 'Imported plan',
    devices: [],
    rooms: [],
    links: [],
  };
  const fileInput = page.locator('.file-input');
  const confirm = page.locator('.replace-plan-dialog [value="confirm"]');

  await fileInput.setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(importedDocument)),
  });
  await expect(page.locator('.replace-plan-dialog')).toBeVisible();
  await confirm.click();
  await expect(page.locator('#document-name')).toHaveValue(importedDocument.name);

  const svg = await page.evaluate(() => {
    const application = document.querySelector('plan-your-net-app') as unknown as {
      canvas: { createSvg: () => string };
    };
    return application.canvas.createSvg();
  });
  await fileInput.setInputFiles({
    name: 'plan.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });
  await expect(page.locator('.replace-plan-dialog')).toBeVisible();
  await confirm.click();
  await expect(page.locator('#document-name')).toHaveValue(importedDocument.name);

  const savedDocument = await page.evaluate(() => localStorage.getItem('netmap.document.v1'));
  for (const contents of [
    '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><metadata id="netmap-document">{</metadata></svg>',
  ]) {
    await page.evaluate(() => {
      const toast = document.querySelector<HTMLElement>('.toast');
      if (toast) toast.hidden = true;
    });
    await fileInput.setInputFiles({
      name: 'invalid.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(contents),
    });
    await expect(page.locator('.toast')).toBeVisible();
    await expect(page.locator('.replace-plan-dialog')).not.toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('netmap.document.v1')))
      .toBe(savedDocument);
  }
});
