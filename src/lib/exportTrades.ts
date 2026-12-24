import * as XLSX from 'xlsx';
import { buildTradeExportRows, getTradeExportFilename } from '@/lib/trading';
import type { Currency, Trade } from '@/types/journal';

export function exportTradesToExcel(
  trades: Trade[],
  currency: Currency = 'USD'
): void {
  const rows = buildTradeExportRows(trades, currency, 'local');
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 12 }, // Date
    { wch: 12 }, // Symbol
    { wch: 22 }, // Strategy
    { wch: 8 },  // Side
    { wch: 11 }, // Result
    { wch: 12 }, // Entry Price
    { wch: 12 }, // Exit Price
    { wch: 13 }, // Position Size
    { wch: 14 }, // P&L (USD/INR)
    { wch: 14 }, // Adherence (%)
    { wch: 45 }, // Checklist Details
    { wch: 35 }, // Notes
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Trade History');
  XLSX.writeFile(workbook, getTradeExportFilename());
}
