export type Cell = string | number | null;

/** Quotes cells for CSV, and neutralises text that a spreadsheet would run as a formula. */
function cell(c: Cell): string {
  if (c === null) return '';
  let s = String(c);
  if (typeof c === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const toCsv = (rows: Cell[][]): string => rows.map((r) => r.map(cell).join(',')).join('\r\n');

export function downloadCsv(filename: string, rows: Cell[][]): void {
  // BOM so Excel reads UTF-8 correctly.
  const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
