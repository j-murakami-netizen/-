'use client';

import { useMemo, useState } from 'react';
import { exportReportToExcel, getExcelMimeType } from '../../lib/excelExport';
import { createSaveTarget } from '../../lib/fileSave';
import { exportReportToPdf, getPdfMimeType } from '../../lib/pdfExport';
import type { ReportData, ReportExportOptions } from '../../types/simulator';
import { ReportExportModal } from './ReportExportModal';

type Props = {
  reportData: ReportData;
};

export function ReportExportButton({ reportData }: Props) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const defaultFileName = useMemo(() => `療養病棟シミュレーション_${formatDateForFileName(new Date())}`, []);

  const handleExport = async (options: ReportExportOptions, fileName: string) => {
    setExporting(true);
    setErrorMessage(undefined);

    try {
      const mimeType = options.format === 'pdf' ? getPdfMimeType() : getExcelMimeType();
      const saveTarget = await createSaveTarget(fileName, mimeType);
      if (!saveTarget) {
        return;
      }

      const blob =
        options.format === 'pdf'
          ? await exportReportToPdf(reportData, options)
          : exportReportToExcel(reportData, options);
      await saveTarget.save(blob);
      setOpen(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '資料出力に失敗しました');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="rounded-md bg-brand-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
        onClick={() => setOpen(true)}
      >
        資料出力
      </button>
      <ReportExportModal
        open={open}
        defaultFileName={defaultFileName}
        exporting={exporting}
        errorMessage={errorMessage}
        onClose={() => setOpen(false)}
        onExport={handleExport}
      />
    </>
  );
}

function formatDateForFileName(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}
