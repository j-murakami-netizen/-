type SaveFilePicker = (options?: {
  suggestedName?: string;
  types?: Array<{
    description: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<{
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}>;

type WindowWithFileSystemAccess = Window & {
  showSaveFilePicker?: SaveFilePicker;
};

export type SaveTarget = {
  fileName: string;
  mode: 'picker' | 'download';
  save: (blob: Blob) => Promise<void>;
};

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return typeof (window as WindowWithFileSystemAccess).showSaveFilePicker === 'function';
}

export async function createSaveTarget(suggestedName: string, mimeType: string): Promise<SaveTarget | undefined> {
  const fileName = ensureExtension(suggestedName, mimeType);

  if (isFileSystemAccessSupported()) {
    try {
      const picker = (window as WindowWithFileSystemAccess).showSaveFilePicker;
      const handle = await picker?.({
        suggestedName: fileName,
        types: [
          {
            description: getDescription(mimeType),
            accept: {
              [mimeType]: [getExtension(mimeType)],
            },
          },
        ],
      });

      if (handle) {
        return {
          fileName,
          mode: 'picker',
          save: async (blob: Blob) => {
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
          },
        };
      }
    } catch (error) {
      if (isPickerAbort(error)) {
        return undefined;
      }
    }
  }

  return {
    fileName,
    mode: 'download',
    save: async (blob: Blob) => {
      downloadBlob(blob, fileName);
    },
  };
}

export async function saveBlobWithPicker(blob: Blob, suggestedName: string, mimeType: string): Promise<void> {
  const target = await createSaveTarget(suggestedName, mimeType);
  if (!target) {
    return;
  }

  await target.save(blob);
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ensureExtension(fileName: string, mimeType: string): string {
  const extension = getExtension(mimeType);
  return fileName.toLowerCase().endsWith(extension) ? fileName : `${fileName}${extension}`;
}

function getExtension(mimeType: string): string {
  if (mimeType === 'application/pdf') {
    return '.pdf';
  }

  return '.xlsx';
}

function getDescription(mimeType: string): string {
  if (mimeType === 'application/pdf') {
    return 'PDF document';
  }

  return 'Excel workbook';
}

function isPickerAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
