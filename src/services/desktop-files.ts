import { isTauri } from '@tauri-apps/api/core';

const maximumFileBytes = 5 * 1024 * 1024;

type TextFileFormat = 'json' | 'svg' | 'csv';

export interface DesktopTextFile {
  name: string;
  path: string;
  contents: string;
  size: number;
}

export function isDesktopApp(): boolean {
  return isTauri();
}

export async function openDesktopTextFile(
  extensions: string[] = ['json', 'svg'],
  description = 'Network plan',
): Promise<DesktopTextFile | null> {
  if (!isTauri()) return null;

  const [{ open }, { readTextFile, stat }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/plugin-fs'),
  ]);
  const selected = await open({
    multiple: false,
    filters: [{ name: description, extensions }],
  });
  if (typeof selected !== 'string') return null;

  const metadata = await stat(selected);
  if (metadata.size > maximumFileBytes) throw new Error('error.fileTooLarge');
  const contents = await readTextFile(selected);
  return {
    name: selected.split(/[\\/]/).pop() || 'plan.json',
    path: selected,
    contents,
    size: metadata.size,
  };
}

export async function saveDesktopTextFile(
  existingPath: string | null,
  suggestedName: string,
  contents: string,
  format: TextFileFormat,
): Promise<string | null | undefined> {
  if (!isTauri()) return undefined;

  let path = existingPath;
  if (!path) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    path = await save({
      defaultPath: suggestedName,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
  }
  if (!path) return null;

  const { writeTextFile } = await import('@tauri-apps/plugin-fs');
  await writeTextFile(path, contents);
  return path;
}
