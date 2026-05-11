'use client';

import { useEffect, useState } from 'react';
import { isFileSystemAccessSupported } from '../../lib/fileSave';
import type { ReportDocumentType, ReportExportOptions } from '../../types/simulator';

type Props = {
  open: boolean;
  defaultFileName: string;
  exporting: boolean;
  errorMessage?: string;
  onClose: () => void;
  onExport: (options: ReportExportOptions, fileName: string) => Promise<void>;
};

const documentOptions: Array<{ value: ReportDocumentType; label: string }> = [
  { value: 'current', label: '現状把握資料' },
  { value: 'budget', label: '予算比較資料' },
  { value: 'improvement', label: '改善提案資料' },
  { value: 'all', label: 'すべて出力' },
];

export function ReportExportModal({
  open,
  defaultFileName,
  exporting,
  errorMessage,
  onClose,
  onExport,
}: Props) {
  const [format, setFormat] = useState<ReportExportOptions['format']>('pdf');
  const [documentType, setDocumentType] = useState<ReportDocumentType>('all');
  const [fileName, setFileName] = useState(defaultFileName);

  useEffect(() => {
    if (open) {
      setFileName(defaultFileName);
    }
  }, [defaultFileName, open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">資料出力</h2>
              <p className="mt-1 text-xs text-slate-500">
                対応ブラウザでは保存先を選択し、非対応ブラウザでは通常ダウンロードします。
              </p>
            </div>
            <button
              type="button"
              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-slate-400"
              onClick={onClose}
              disabled={exporting}
            >
              閉じる
            </button>
          </div>
        </div>

        <div className="space-y-5 px-5 py-4">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">出力形式</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(['pdf', 'excel'] as const).map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                    format === value ? 'border-brand-400 bg-brand-50 text-brand-900' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-format"
                    checked={format === value}
                    onChange={() => setFormat(value)}
                    className="h-4 w-4 text-brand-600"
                  />
                  {value === 'pdf' ? 'PDF' : 'Excel'}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">出力資料</legend>
            <div className="mt-2 grid gap-2">
              {documentOptions.map((item) => (
                <label
                  key={item.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                    documentType === item.value
                      ? 'border-brand-400 bg-brand-50 text-brand-900'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-document"
                    checked={documentType === item.value}
                    onChange={() => setDocumentType(item.value)}
                    className="h-4 w-4 text-brand-600"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block text-sm font-semibold text-slate-800">
            ファイル名
            <input
              value={fileName}
              onChange={(event) => setFileName(event.target.value)}
              className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>

          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            保存方式: {isFileSystemAccessSupported() ? '保存先選択に対応' : '通常ダウンロード'}
          </div>

          {errorMessage ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</div> : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400 disabled:opacity-50"
            onClick={onClose}
            disabled={exporting}
          >
            キャンセル
          </button>
          <button
            type="button"
            className="rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={exporting || fileName.trim().length === 0}
            onClick={() => onExport({ format, documentType }, fileName.trim())}
          >
            {exporting ? '出力中...' : '出力する'}
          </button>
        </div>
      </div>
    </div>
  );
}
