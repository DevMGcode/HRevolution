type Cell = string | number | boolean | null | undefined;

const escape = (v: Cell): string => {
  const s = v == null ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Construye un CSV con separador ";" (el que Excel espera en es-CO). */
export const toCsv = (headers: string[], rows: Cell[][]): string =>
  [headers, ...rows].map((r) => r.map(escape).join(';')).join('\r\n');

/** Descarga un CSV con BOM UTF-8 para que Excel muestre bien las tildes. */
export function downloadCsv(filename: string, headers: string[], rows: Cell[][]): void {
  const blob = new Blob(['﻿' + toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
