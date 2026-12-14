import ExcelJS from 'exceljs';

/**
 * exceljs로 xlsx 워크북을 생성해 브라우저에서 내려받는다.
 * 외부 호출 없이 클라이언트에서만 동작한다.
 */
export async function exportXlsx(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null>>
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
    const addedRow = worksheet.addRow(row.map((cell) => (cell === null ? '' : cell)));
    row.forEach((cellVal, colIdx) => {
      if (typeof cellVal === 'number') {
        addedRow.getCell(colIdx + 1).numFmt = Number.isInteger(cellVal)
          ? '#,##0'
          : '#,##0.0#';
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

export const COUPON_FILE_EXT_MSG = 'xlsx, csv, txt 파일만 올릴 수 있습니다.';

/** 파일명에서 소문자 확장자 추출 (없으면 '') */
export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

/** exceljs 셀 값을 문자열로 안전하게 추출 */
function extractCellText(cell: ExcelJS.Cell): string {
  const value = cell.value;
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return cell.text ?? value.toISOString();
  }
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text ?? '').join('');
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('result' in value) {
      const res = value.result;
      if (res == null) return '';
      if (typeof res === 'string' || typeof res === 'number' || typeof res === 'boolean') {
        return String(res);
      }
      if (res instanceof Date) return res.toISOString();
    }
  }
  return cell.text ?? '';
}

/** CSV 한 줄에서 첫 칸 추출 (쉼표 앞, 따옴표 제거) */
function extractCsvFirstCell(line: string): string {
  const trimmedStart = line.trimStart();
  if (trimmedStart.startsWith('"')) {
    let out = '';
    let i = 1;
    while (i < trimmedStart.length) {
      const ch = trimmedStart[i];
      if (ch === '"') {
        if (trimmedStart[i + 1] === '"') {
          out += '"';
          i += 2;
          continue;
        }
        break;
      }
      out += ch;
      i += 1;
    }
    return out.trim();
  }
  const commaIdx = line.indexOf(',');
  const raw = commaIdx === -1 ? line : line.slice(0, commaIdx);
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

/**
 * xlsx·csv·txt 파일에서 첫 번째 열(또는 각 줄)의 값 목록을 읽는다 (기획서 6.8절, T12).
 * - xlsx: 첫 시트 A열
 * - csv: 각 줄 첫 칸 (쉼표 앞, 따옴표 제거)
 * - txt: 각 줄
 * - 앞뒤 공백 제거, 빈 값 제외, 첫 값이 '쿠폰번호'(또는 headerLabel)이면 머리글로 제외
 */
export async function readFirstColumn(
  file: File,
  headerLabel: string = '쿠폰번호'
): Promise<string[]> {
  const ext = getFileExtension(file.name);
  if (ext !== 'xlsx' && ext !== 'csv' && ext !== 'txt') {
    throw new Error(COUPON_FILE_EXT_MSG);
  }

  const values: string[] = [];

  if (ext === 'xlsx') {
    const buffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (sheet && sheet.rowCount > 0) {
      for (let r = 1; r <= sheet.rowCount; r++) {
        const cell = sheet.getRow(r).getCell(1);
        const text = extractCellText(cell).trim();
        if (text) {
          values.push(text);
        }
      }
    }
  } else {
    const rawText = (await file.text()).replace(/^\uFEFF/, '');
    const lines = rawText.split(/\r?\n/);
    for (const line of lines) {
      const text = ext === 'csv' ? extractCsvFirstCell(line) : line.trim();
      if (text) {
        values.push(text);
      }
    }
  }

  if (values.length > 0 && headerLabel && values[0] === headerLabel) {
    values.shift();
  }

  return values;
}

/**
 * exceljs로 업로드 양식 xlsx 파일을 생성해 브라우저에서 내려받는다 (T12).
 * 개인정보가 포함되지 않는 양식용으로 CMN-P04 사유 입력 없이 바로 내려받는다.
 */
export async function writeTemplate(
  fileName: string,
  sheetName: string,
  headers: string[],
  sampleRows: Array<Array<string | number>>
): Promise<void> {
  await exportXlsx(fileName, sheetName, headers, sampleRows);
}
