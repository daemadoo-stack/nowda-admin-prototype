import ExcelJS from 'exceljs';

/**
 * exceljs로 xlsx 워크북을 생성해 브라우저에서 내려받는다.
 * 외부 호출 없이 클라이언트에서만 동작한다.
 */
export async function exportXlsx(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();

  const safeSheetName = (sheetName || 'Sheet1').replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet1';
  const worksheet = workbook.addWorksheet(safeSheetName);

  const headerRow = worksheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FF1F2937' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEBF4FB' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;

  for (const row of rows) {
    const addedRow = worksheet.addRow(row);
    row.forEach((cellVal, colIdx) => {
      if (typeof cellVal === 'number') {
        addedRow.getCell(colIdx + 1).numFmt = '#,##0';
      }
    });
  }

  // 열 너비 자동 조정 (샘플 최대 100행 기준)
  const sampleRows = rows.slice(0, 100);
  headers.forEach((header, colIdx) => {
    let maxLen = estimateTextWidth(header);
    for (const row of sampleRows) {
      const cell = row[colIdx];
      const text =
        typeof cell === 'number'
          ? cell.toLocaleString('en-US')
          : cell == null
            ? ''
            : String(cell);
      const len = estimateTextWidth(text);
      if (len > maxLen) maxLen = len;
    }
    const column = worksheet.getColumn(colIdx + 1);
    column.width = Math.min(Math.max(maxLen + 4, 10), 42);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** 한글/CJK 문자를 2칸으로 계산해 엑셀 열 너비 추정 */
function estimateTextWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  }
  return width;
}
