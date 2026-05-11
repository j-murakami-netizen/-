import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { getCategoryNumber } from './gapAnalysis';
import type {
  BudgetComparison,
  PieChartGroup,
  ReportData,
  ReportDocumentType,
  ReportExportOptions,
} from '../types/simulator';

const PDF_MIME_TYPE = 'application/pdf';

export async function exportReportToPdf(reportData: ReportData, options: ReportExportOptions): Promise<Blob> {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.innerHTML = buildReportHtml(reportData, options.documentType);
  document.body.appendChild(container);

  try {
    await document.fonts?.ready;
    const pages = Array.from(container.querySelectorAll<HTMLElement>('.report-page'));
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    for (const [index, page] of pages.entries()) {
      const canvas = await html2canvas(page, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
      });
      const image = canvas.toDataURL('image/png');
      if (index > 0) {
        pdf.addPage();
      }
      pdf.addImage(image, 'PNG', 0, 0, 210, 297);
    }

    return pdf.output('blob');
  } finally {
    container.remove();
  }
}

export function getPdfMimeType(): string {
  return PDF_MIME_TYPE;
}

function buildReportHtml(reportData: ReportData, documentType: ReportDocumentType): string {
  const pages = [
    buildCoverPage(reportData),
    ...(includesDocument(documentType, 'current')
      ? [buildCurrentSummaryPage(reportData), buildRevenuePage(reportData), buildPieChartPage(reportData), buildPatientPage(reportData)]
      : []),
    ...(includesDocument(documentType, 'budget') ? [buildBudgetPage(reportData), buildGapPage(reportData)] : []),
    ...(includesDocument(documentType, 'improvement')
      ? [buildSuggestionPage(reportData), buildImprovementCommentPage(reportData)]
      : []),
  ];

  return `
    <style>
      .report-root,
      .report-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Yu Gothic", "YuGothic", "Meiryo", sans-serif;
      }
      .report-root {
        width: 794px;
        color: #0f172a;
        background: #ffffff;
      }
      .report-page {
        width: 794px;
        min-height: 1123px;
        padding: 48px;
        background: #ffffff;
      }
      .cover {
        display: flex;
        min-height: 1123px;
        flex-direction: column;
        justify-content: space-between;
      }
      .eyebrow {
        color: #2563eb;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0;
      }
      h1 {
        margin: 18px 0 12px;
        font-size: 30px;
        line-height: 1.3;
      }
      h2 {
        margin: 0 0 18px;
        border-bottom: 2px solid #e2e8f0;
        padding-bottom: 10px;
        font-size: 22px;
      }
      h3 {
        margin: 22px 0 10px;
        font-size: 16px;
      }
      p {
        margin: 0;
        color: #334155;
        font-size: 13px;
        line-height: 1.8;
      }
      .meta {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-top: 26px;
      }
      .metric-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      .metric {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px;
        background: #f8fafc;
      }
      .metric-label {
        color: #64748b;
        font-size: 11px;
        font-weight: 700;
      }
      .metric-value {
        margin-top: 6px;
        color: #0f172a;
        font-size: 16px;
        font-weight: 800;
        word-break: break-word;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      th {
        background: #f1f5f9;
        color: #475569;
        font-weight: 800;
        text-align: left;
      }
      th,
      td {
        border: 1px solid #e2e8f0;
        padding: 8px;
        vertical-align: top;
        word-break: break-word;
      }
      .number {
        text-align: right;
        white-space: nowrap;
      }
      .comment {
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        background: #eff6ff;
        padding: 16px;
        color: #1e293b;
        font-size: 14px;
        line-height: 1.9;
      }
      .footer {
        margin-top: 28px;
        color: #64748b;
        font-size: 10px;
        line-height: 1.7;
      }
      .chart-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
      }
      .chart-card {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px;
        background: #ffffff;
      }
      .chart-title {
        color: #0f172a;
        font-size: 14px;
        font-weight: 800;
      }
      .chart-insight {
        min-height: 58px;
        margin-top: 6px;
        color: #475569;
        font-size: 10px;
        line-height: 1.6;
      }
      .chart-svg {
        display: block;
        width: 154px;
        height: 154px;
        margin: 10px auto;
      }
      .legend {
        display: grid;
        gap: 6px;
      }
      .legend-row {
        display: grid;
        grid-template-columns: 10px minmax(0, 1fr) 42px;
        gap: 6px;
        align-items: start;
        font-size: 9px;
      }
      .legend-swatch {
        width: 9px;
        height: 9px;
        margin-top: 2px;
        border-radius: 99px;
      }
      .legend-label {
        color: #475569;
        line-height: 1.35;
      }
      .legend-value {
        color: #0f172a;
        font-weight: 700;
        text-align: right;
      }
    </style>
    <div class="report-root">${pages.join('')}</div>
  `;
}

function buildCoverPage(reportData: ReportData): string {
  return `
    <section class="report-page cover">
      <div>
        <div class="eyebrow">LTC Manager</div>
        <h1>${escapeHtml(reportData.title)}</h1>
        <p>療養型病棟の現状把握、予算比較、予算達成に向けた患者構成改善案をまとめた資料です。</p>
        <div class="meta">
          ${metric('出力日時', formatDateTime(reportData.generatedAt))}
          ${metric('予算対象月', reportData.budgetTarget.targetMonth || '-')}
          ${metric('病棟入院料区分', reportData.setupCondition.admissionType)}
          ${metric('点数区分', reportData.setupCondition.useLifeCare ? '生活療養点数' : '通常点数')}
        </div>
      </div>
      <p class="footer">
        診療報酬点数は取得元マスターに基づくシミュレーション用データです。実際の算定可否、施設基準、届出状況は原典および地方厚生局資料で確認してください。
      </p>
    </section>
  `;
}

function buildCurrentSummaryPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>現状サマリー</h2>
      <h3>基本情報</h3>
      <div class="metric-grid">
        ${metric('病床数', `${reportData.basicCondition.totalBeds.toLocaleString()}床`)}
        ${metric('稼働率', formatPercent(getReportOccupancyRate(reportData)))}
        ${metric('稼働患者数', `${reportData.dashboard.operatingPatients.toFixed(1)}人`)}
        ${metric('月日数', `${reportData.basicCondition.daysPerMonth}日`)}
        ${metric('平均在院日数', `${reportData.basicCondition.avgLengthOfStay}日`)}
        ${metric('空床数', `${reportData.gapAnalysis.vacantBeds.toFixed(1)}床`)}
      </div>
      <h3>収支情報</h3>
      <div class="metric-grid">
        ${metric('月間売上', formatCurrency(reportData.dashboard.totalRevenue))}
        ${metric('月間費用', formatCurrency(reportData.dashboard.totalCost))}
        ${metric('月間利益', formatCurrency(reportData.dashboard.profit))}
        ${metric('利益率', formatPercent(reportData.dashboard.profitMargin))}
        ${metric('人件費率', formatPercent(reportData.dashboard.personnelCostRate))}
        ${metric('患者1人1日単価', formatCurrency(reportData.dashboard.avgDailyUnitPrice))}
        ${metric('損益分岐稼働率', formatPercent(reportData.dashboard.breakEvenOccupancyRate))}
      </div>
    </section>
  `;
}

function buildRevenuePage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>収支分析</h2>
      <table>
        <tbody>
          ${tableRow(['患者区分売上', formatCurrency(reportData.dashboard.totalPatientRevenue)])}
          ${tableRow(['加算売上', formatCurrency(reportData.dashboard.totalAddonRevenue)])}
          ${tableRow(['総売上', formatCurrency(reportData.dashboard.totalRevenue)])}
          ${tableRow(['人件費', formatCurrency(reportData.dashboard.totalPersonnelCost)])}
          ${tableRow(['変動費', formatCurrency(reportData.dashboard.totalVariableCost)])}
          ${tableRow(['固定費', formatCurrency(reportData.dashboard.totalFixedCost)])}
          ${tableRow(['総費用', formatCurrency(reportData.dashboard.totalCost)])}
          ${tableRow(['利益', formatCurrency(reportData.dashboard.profit)])}
        </tbody>
      </table>
      <h3>選択加算</h3>
      <table>
        <thead>
          <tr><th>加算名</th><th class="number">点数</th><th>算定単位</th></tr>
        </thead>
        <tbody>
          ${
            reportData.addons.filter((addon) => addon.enabled).length > 0
              ? reportData.addons
                  .filter((addon) => addon.enabled)
                  .map(
                    (addon) =>
                      `<tr><td>${escapeHtml(addon.name)}</td><td class="number">${addon.points.toLocaleString()}点</td><td>${
                        addon.unit === 'patient_day' ? '患者日' : '回'
                      }</td></tr>`,
                  )
                  .join('')
              : '<tr><td colspan="3">選択中の加算はありません。</td></tr>'
          }
        </tbody>
      </table>
    </section>
  `;
}

function buildPieChartPage(reportData: ReportData): string {
  const groups = [
    reportData.pieChartAnalysis.revenueComposition,
    reportData.pieChartAnalysis.costComposition,
    reportData.pieChartAnalysis.patientComposition,
  ];

  return `
    <section class="report-page">
      <h2>円グラフ分析</h2>
      <p>売上構成、費用構成、患者構成を円グラフで確認します。患者構成は医療区分・区分番号・ADL区分を組み合わせて集計しています。</p>
      <div class="chart-grid" style="margin-top: 18px;">
        ${groups.map((group) => pieChartGroup(group)).join('')}
      </div>
    </section>
  `;
}

function pieChartGroup(group: PieChartGroup): string {
  return `
    <div class="chart-card">
      <div class="chart-title">${escapeHtml(group.title)}</div>
      <div class="chart-insight">${escapeHtml(group.insight)}</div>
      ${pieChartSvg(group)}
      <div class="legend">
        ${
          group.segments.length > 0
            ? group.segments
                .map(
                  (segment) => `
                    <div class="legend-row">
                      <span class="legend-swatch" style="background:${segment.color};"></span>
                      <span class="legend-label">${escapeHtml(segment.label)}</span>
                      <span class="legend-value">${formatPercent(segment.ratio)}</span>
                    </div>
                  `,
                )
                .join('')
            : '<div class="legend-row"><span></span><span class="legend-label">入力値が0のため分析対象がありません。</span><span></span></div>'
        }
      </div>
    </div>
  `;
}

function pieChartSvg(group: PieChartGroup): string {
  if (group.segments.length === 0) {
    return `
      <svg class="chart-svg" viewBox="0 0 120 120" aria-label="${escapeHtml(group.title)}">
        <circle cx="60" cy="60" r="48" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 4" />
        <text x="60" y="64" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="700">未入力</text>
      </svg>
    `;
  }

  let current = 0;
  const slices = group.segments
    .map((segment) => {
      const start = current;
      const end = current + segment.ratio;
      current = end;
      return `<path d="${describeArc(60, 60, 52, start * 360 - 90, end * 360 - 90)}" fill="${segment.color}" stroke="#ffffff" stroke-width="2" />`;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 120 120" aria-label="${escapeHtml(group.title)}">
      ${slices}
      <circle cx="60" cy="60" r="34" fill="#ffffff" />
      <text x="60" y="56" text-anchor="middle" fill="#64748b" font-size="9" font-weight="700">最大構成</text>
      <text x="60" y="72" text-anchor="middle" fill="#0f172a" font-size="13" font-weight="800">${formatPercent(
        group.segments[0]?.ratio ?? 0,
      )}</text>
    </svg>
  `;
}

function buildPatientPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>患者構成分析</h2>
      <table>
        <thead>
          <tr>
            <th>医療区分</th>
            <th class="number">区分番号</th>
            <th>ADL区分</th>
            <th class="number">患者数</th>
            <th class="number">構成比</th>
            <th class="number">1日点数</th>
            <th class="number">月間売上</th>
          </tr>
        </thead>
        <tbody>
          ${reportData.patientRows
            .map(
              (row) => `
                <tr>
                  <td>${escapeHtml(row.medicalCategory)}</td>
                  <td class="number">${escapeHtml(getCategoryNumber(row))}</td>
                  <td>${escapeHtml(row.adlCategory)}</td>
                  <td class="number">${row.patientCount.toFixed(1)}人</td>
                  <td class="number">${formatPercent(row.ratio)}</td>
                  <td class="number">${row.dailyPoints.toLocaleString()}点</td>
                  <td class="number">${formatCurrency(row.monthlyRevenue)}</td>
                </tr>
              `,
            )
            .join('')}
        </tbody>
      </table>
    </section>
  `;
}

function buildBudgetPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>予算比較</h2>
      <div class="metric-grid">
        ${metric('月間目標売上', formatCurrency(reportData.budgetTarget.monthlyRevenueTarget))}
        ${metric('月間目標利益', formatCurrency(reportData.budgetTarget.monthlyProfitTarget))}
        ${metric('年間目標売上', formatCurrency(reportData.budgetTarget.annualRevenueTarget))}
        ${metric('年間目標利益', formatCurrency(reportData.budgetTarget.annualProfitTarget))}
      </div>
      <h3>現状と予算の比較</h3>
      ${budgetComparisonTable(reportData.budgetComparison)}
    </section>
  `;
}

function buildGapPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>予算達成ギャップ分析</h2>
      <div class="metric-grid">
        ${metric('月間売上予算まであと', formatCurrency(reportData.gapAnalysis.monthlyRevenueGap))}
        ${metric('月間利益予算まであと', formatCurrency(reportData.gapAnalysis.monthlyProfitGap))}
        ${metric('空床数', `${reportData.gapAnalysis.vacantBeds.toFixed(1)}床`)}
        ${metric('必要追加患者数', `+${reportData.gapAnalysis.requiredAdditionalPatients}人`)}
        ${metric('推奨患者区分', reportData.gapAnalysis.recommendedPatientLabel)}
      </div>
    </section>
  `;
}

function buildSuggestionPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>必要患者数提案</h2>
      <table>
        <thead>
          <tr>
            <th class="number">優先順位</th>
            <th>医療区分</th>
            <th class="number">区分番号</th>
            <th>ADL区分</th>
            <th class="number">必要追加人数</th>
            <th class="number">想定増収</th>
            <th>備考</th>
          </tr>
        </thead>
        <tbody>
          ${
            reportData.gapAnalysis.suggestions.length > 0
              ? reportData.gapAnalysis.suggestions
                  .map(
                    (suggestion) => `
                      <tr>
                        <td class="number">${suggestion.priority}</td>
                        <td>${escapeHtml(suggestion.medicalCategory)}</td>
                        <td class="number">${escapeHtml(suggestion.categoryNumber)}</td>
                        <td>${escapeHtml(suggestion.adlCategory)}</td>
                        <td class="number">+${suggestion.requiredAdditionalPatients}名</td>
                        <td class="number">${formatCurrency(suggestion.expectedRevenueIncrease)}</td>
                        <td>${escapeHtml(suggestion.note)}</td>
                      </tr>
                    `,
                  )
                  .join('')
              : '<tr><td colspan="7">追加提案はありません。</td></tr>'
          }
        </tbody>
      </table>
    </section>
  `;
}

function buildImprovementCommentPage(reportData: ReportData): string {
  return `
    <section class="report-page">
      <h2>改善提案コメント</h2>
      <div class="comment">${escapeHtml(reportData.gapAnalysis.improvementComment)}</div>
      ${
        reportData.budgetTarget.memo
          ? `<h3>予算メモ</h3><div class="comment">${escapeHtml(reportData.budgetTarget.memo)}</div>`
          : ''
      }
    </section>
  `;
}

function budgetComparisonTable(rows: BudgetComparison[]): string {
  return `
    <table>
      <thead>
        <tr>
          <th>項目</th>
          <th class="number">現状</th>
          <th class="number">予算</th>
          <th class="number">差額</th>
          <th class="number">達成率</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (row) => `
              <tr>
                <td>${escapeHtml(row.item)}</td>
                <td class="number">${formatCurrency(row.current)}</td>
                <td class="number">${formatCurrency(row.target)}</td>
                <td class="number">${formatDifference(row.difference)}</td>
                <td class="number">${formatPercent(row.achievementRate)}</td>
              </tr>
            `,
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function tableRow(values: [string, string]): string {
  return `<tr><th>${escapeHtml(values[0])}</th><td class="number">${escapeHtml(values[1])}</td></tr>`;
}

function metric(label: string, value: string): string {
  return `
    <div class="metric">
      <div class="metric-label">${escapeHtml(label)}</div>
      <div class="metric-value">${escapeHtml(value)}</div>
    </div>
  `;
}

function describeArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number): string {
  if (endAngle - startAngle >= 359.99) {
    return [
      `M ${cx} ${cy - radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx} ${cy - radius}`,
      `L ${cx} ${cy}`,
      'Z',
    ].join(' ');
  }

  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return [`M ${cx} ${cy}`, `L ${start.x} ${start.y}`, `A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`, 'Z'].join(
    ' ',
  );
}

function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
  const angleInRadians = (angleInDegrees * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

function includesDocument(documentType: ReportDocumentType, target: Exclude<ReportDocumentType, 'all'>): boolean {
  return documentType === 'all' || documentType === target;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDifference(value: number): string {
  if (value < 0) {
    return `▲${formatCurrency(Math.abs(value))}`;
  }
  return formatCurrency(value);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('ja-JP', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function getReportOccupancyRate(reportData: ReportData): number {
  return reportData.basicCondition.totalBeds > 0
    ? reportData.dashboard.operatingPatients / reportData.basicCondition.totalBeds
    : 0;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
