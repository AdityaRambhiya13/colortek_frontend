import type ExcelJS from 'exceljs';

export interface MasterExcelParams {
  docNo?: string;
  reviewNo?: string;
  reviewDate?: string;
  issueNo?: string;
  issueDate?: string;
  formulaDate?: string;
  customerName?: string;
  productName?: string;
  batchNo?: string;
  refNo?: string;
  refBookNo?: string;
  grams?: number | string;
  packaging?: string;
  viscosity?: string;
  density?: string;
  ratio?: string;
  filtration?: string;
  remarks?: string;
  sender?: string;
  approval?: string;
  date?: string;
  time?: string;
  isLab?: boolean;
  inventory?: Array<{
    material?: string;
    raw_material?: string;
    qty?: number | string;
    percent?: number | string;
    final_qty?: number | string;
    rounded_qty?: number | string;
    remarks?: string;
  }>;
}

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const headerFill: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF2F2F2' },
};

/**
 * Applies borders and default font to a merged rectangle or individual cell range
 */
const styleRange = (
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  options?: {
    font?: Partial<ExcelJS.Font>;
    alignment?: Partial<ExcelJS.Alignment>;
    fill?: ExcelJS.Fill;
    border?: Partial<ExcelJS.Borders>;
    numFmt?: string;
  }
) => {
  for (let r = startRow; r <= endRow; r++) {
    const row = ws.getRow(r);
    for (let c = startCol; c <= endCol; c++) {
      const cell = row.getCell(c);
      cell.border = options?.border || thinBorder;
      if (options?.font) cell.font = { name: 'Arial', size: 10, ...options.font };
      if (options?.alignment) cell.alignment = { vertical: 'middle', ...options.alignment };
      if (options?.fill) cell.fill = options.fill;
      if (options?.numFmt) cell.numFmt = options.numFmt;
    }
  }
};

const formatDate = (val?: string) => {
  if (!val) return '';
  const clean = val.split(' ')[0].trim();
  try {
    const parts = clean.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      // YYYY-MM-DD -> DD/MM/YYYY
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return clean;
  } catch {
    return clean;
  }
};

export const generateAndDownloadMasterFormulationExcel = async (params: MasterExcelParams) => {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Colortek CMS';
  wb.lastModifiedBy = 'Colortek CMS';
  wb.created = new Date();
  wb.modified = new Date();

  const titleText = params.isLab 
    ? 'Master Formulation Book - Lab' 
    : 'Master Formulation Book - Production';

  const sheetName = params.isLab ? 'Lab Master Formulation' : 'Master Formulation';
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2
      }
    }
  });

  // Set 7 column widths matching the reference layout
  ws.columns = [
    { key: 'sr', width: 9 },         // A: Sr. No.
    { key: 'steps', width: 16 },      // B: STEPS
    { key: 'material', width: 34 },   // C: RAW MATERIAL
    { key: 'qty', width: 14 },        // D: QUANTITY
    { key: 'pct', width: 12 },        // E: %
    { key: 'finalQty', width: 16 },   // F: FINAL QUANTITY
    { key: 'roundQty', width: 18 }    // G: ROUND QUANTITY
  ];

  // -------------------------------------------------------------
  // ROW 1: Title Row (A1:G1)
  // -------------------------------------------------------------
  ws.getRow(1).height = 28;
  ws.mergeCells(1, 1, 1, 7);
  const titleCell = ws.getCell('A1');
  titleCell.value = titleText;
  styleRange(ws, 1, 1, 1, 7, {
    font: { name: 'Arial', size: 13, bold: true, color: { argb: 'FF000000' } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    fill: headerFill
  });

  // -------------------------------------------------------------
  // DOCUMENT CONTROL HEADER (ROWS 2 to 4)
  // -------------------------------------------------------------
  const docNoVal = params.docNo || '';
  const reviewNoVal = params.reviewNo || '03';
  const reviewDateVal = params.reviewDate || '01.04.2025';
  const issueNoVal = params.issueNo || '01';
  const issueDateVal = params.issueDate || '01.04.2025';

  // Row 2: Doc # / Issue 01
  ws.getRow(2).height = 20;
  ws.mergeCells(2, 1, 2, 2); // A2:B2
  ws.getCell('A2').value = '';
  styleRange(ws, 2, 1, 2, 2);

  ws.mergeCells(2, 3, 2, 4); // C2:D2
  ws.getCell('C2').value = `DOC # ${docNoVal}`.trim();
  styleRange(ws, 2, 3, 2, 4, {
    font: { bold: true, size: 9 },
    alignment: { vertical: 'middle', horizontal: 'left' }
  });

  ws.mergeCells(2, 5, 2, 7); // E2:G2
  ws.getCell('E2').value = `ISSUE ${issueNoVal}`.trim();
  styleRange(ws, 2, 5, 2, 7, {
    font: { bold: true, size: 9 },
    alignment: { vertical: 'middle', horizontal: 'left' }
  });

  // Row 3: Review / Issue Date
  ws.getRow(3).height = 20;
  ws.mergeCells(3, 1, 3, 2); // A3:B3
  ws.getCell('A3').value = '';
  styleRange(ws, 3, 1, 3, 2);

  ws.mergeCells(3, 3, 3, 4); // C3:D3
  ws.getCell('C3').value = `REVIEW ${reviewNoVal}`.trim();
  styleRange(ws, 3, 3, 3, 4, {
    font: { bold: true, size: 9 },
    alignment: { vertical: 'middle', horizontal: 'left' }
  });

  ws.mergeCells(3, 5, 3, 7); // E3:G3
  ws.getCell('E3').value = `ISSUE DATE: ${issueDateVal ? formatDate(issueDateVal) : '01.04.2025'}`.trim();
  styleRange(ws, 3, 5, 3, 7, {
    font: { bold: true, size: 9 },
    alignment: { vertical: 'middle', horizontal: 'left' }
  });

  // Row 4: Review Date
  ws.getRow(4).height = 20;
  ws.mergeCells(4, 1, 4, 2); // A4:B4
  ws.getCell('A4').value = '';
  styleRange(ws, 4, 1, 4, 2);

  ws.mergeCells(4, 3, 4, 7); // C4:G4
  ws.getCell('C4').value = `REVIEW DATE: ${formatDate(reviewDateVal)}`.trim();
  styleRange(ws, 4, 3, 4, 7, {
    font: { bold: true, size: 9 },
    alignment: { vertical: 'middle', horizontal: 'left' }
  });

  // -------------------------------------------------------------
  // SPECIFICATION METADATA ROWS (ROWS 5 to 11)
  // -------------------------------------------------------------
  const metadataRows = [
    { label: 'FORMULA DATE:', value: formatDate(params.formulaDate || params.date || '') },
    { label: 'CUSTOMER NAME:', value: (params.customerName || '').toUpperCase() },
    { label: 'PRODUCT NAME:', value: (params.productName || '').toUpperCase() },
    { label: 'BATCH NO:', value: (params.batchNo || '').toUpperCase() },
    { label: 'REF NO:', value: (params.refNo || '').toUpperCase() },
    { label: 'REF BOOK NO :', value: (params.refBookNo || '').toUpperCase() },
    { label: 'QUANTITY (Grams):', value: Number(params.grams) || (params.grams ? String(params.grams) : 100) },
  ];

  metadataRows.forEach((item, idx) => {
    const rowIdx = 5 + idx; // Rows 5 to 11
    ws.getRow(rowIdx).height = 20;
    
    // Label: Columns A:B (1..2)
    ws.mergeCells(rowIdx, 1, rowIdx, 2);
    ws.getCell(rowIdx, 1).value = item.label;
    styleRange(ws, rowIdx, 1, rowIdx, 2, {
      font: { bold: true, size: 10 },
      alignment: { vertical: 'middle', horizontal: 'left' }
    });

    // Value: Columns C:G (3..7)
    ws.mergeCells(rowIdx, 3, rowIdx, 7);
    ws.getCell(rowIdx, 3).value = item.value;
    styleRange(ws, rowIdx, 3, rowIdx, 7, {
      font: { bold: idx === 1 || idx === 2 || idx === 3 || idx === 6, size: 10 },
      alignment: { vertical: 'middle', horizontal: 'left' }
    });
  });

  // -------------------------------------------------------------
  // ROW 12: Main Table Headers
  // -------------------------------------------------------------
  ws.getRow(12).height = 24;
  const headers = [
    { col: 1, text: 'Sr. No.', align: 'center' },
    { col: 2, text: 'STEPS', align: 'center' },
    { col: 3, text: 'RAW MATERIAL', align: 'center' },
    { col: 4, text: 'QUANTITY', align: 'center' },
    { col: 5, text: '%', align: 'center' },
    { col: 6, text: 'FINAL\nQUANTITY', align: 'center' },
    { col: 7, text: 'ROUND QUANTITY', align: 'center' }
  ];

  headers.forEach(h => {
    const cell = ws.getCell(12, h.col);
    cell.value = h.text;
    cell.border = thinBorder;
    cell.fill = headerFill;
    cell.font = { name: 'Arial', size: 9.5, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: h.align as 'left' | 'center' | 'right', wrapText: true };
  });

  // -------------------------------------------------------------
  // ROWS 13+: At least 24 Data Rows (expands cleanly for larger recipes)
  // -------------------------------------------------------------
  const inventory = params.inventory || [];
  const totalBaseQty = inventory.reduce((sum, item) => sum + (parseFloat(String(item.qty || 0)) || 0), 0);
  const targetGrams = parseFloat(String(params.grams || 100)) || 100;
  const dataRowCount = Math.max(24, inventory.length);

  let calcTotalQty = 0;
  let calcTotalFinal = 0;
  let calcTotalRounded = 0;

  for (let i = 0; i < dataRowCount; i++) {
    const rowIdx = 13 + i;
    ws.getRow(rowIdx).height = 19;

    const item = i < inventory.length ? inventory[i] : null;
    const matName = item ? (item.material || item.raw_material || '').trim() : '';
    const rawQty = item && item.qty !== undefined && item.qty !== '' ? parseFloat(String(item.qty)) : null;

    let pctVal: number | null = null;
    let finalQtyVal: number | null = null;
    let roundQtyVal: number | string | null = null;

    if (rawQty !== null && !isNaN(rawQty)) {
      calcTotalQty += rawQty;
      pctVal = totalBaseQty > 0 ? (rawQty / totalBaseQty) * 100 : 0;
      finalQtyVal = totalBaseQty > 0 ? (rawQty / totalBaseQty) * targetGrams : 0;
      calcTotalFinal += finalQtyVal;
      
      const parsedRound = item?.rounded_qty !== undefined && item.rounded_qty !== '' 
        ? parseFloat(String(item.rounded_qty)) 
        : null;
      roundQtyVal = parsedRound !== null && !isNaN(parsedRound) ? parsedRound : (item?.rounded_qty || '');
      if (typeof roundQtyVal === 'number') {
        calcTotalRounded += roundQtyVal;
      }
    }

    // Col A: Sr. No.
    const cellA = ws.getCell(rowIdx, 1);
    cellA.value = i + 1;
    cellA.alignment = { vertical: 'middle', horizontal: 'center' };
    cellA.font = { name: 'Arial', size: 9.5 };
    cellA.border = thinBorder;

    // Col B: STEPS (Remarks)
    const cellB = ws.getCell(rowIdx, 2);
    cellB.value = item?.remarks || '';
    cellB.alignment = { vertical: 'middle', horizontal: 'left' };
    cellB.font = { name: 'Arial', size: 9.5 };
    cellB.border = thinBorder;

    // Col C: RAW MATERIAL
    const cellC = ws.getCell(rowIdx, 3);
    cellC.value = matName;
    cellC.alignment = { vertical: 'middle', horizontal: 'left' };
    cellC.font = { name: 'Arial', size: 9.5, bold: Boolean(matName) };
    cellC.border = thinBorder;

    // Col D: QUANTITY
    const cellD = ws.getCell(rowIdx, 4);
    if (rawQty !== null && !isNaN(rawQty)) {
      cellD.value = Number(rawQty.toFixed(2));
      cellD.numFmt = '0.00';
    } else {
      cellD.value = '';
    }
    cellD.alignment = { vertical: 'middle', horizontal: 'right' };
    cellD.font = { name: 'Arial', size: 9.5 };
    cellD.border = thinBorder;

    // Col E: % (Shows 0.00 if row is blank, matching the physical reference sheet)
    const cellE = ws.getCell(rowIdx, 5);
    if (pctVal !== null) {
      cellE.value = Number(pctVal.toFixed(2));
    } else {
      cellE.value = 0.00;
    }
    cellE.numFmt = '0.00';
    cellE.alignment = { vertical: 'middle', horizontal: 'right' };
    cellE.font = { name: 'Arial', size: 9.5 };
    cellE.border = thinBorder;

    // Col F: FINAL QUANTITY (Shows 0.00 if blank, matching the reference sheet)
    const cellF = ws.getCell(rowIdx, 6);
    if (finalQtyVal !== null) {
      cellF.value = Number(finalQtyVal.toFixed(2));
    } else {
      cellF.value = 0.00;
    }
    cellF.numFmt = '0.00';
    cellF.alignment = { vertical: 'middle', horizontal: 'right' };
    cellF.font = { name: 'Arial', size: 9.5 };
    cellF.border = thinBorder;

    // Col G: ROUND QUANTITY
    const cellG = ws.getCell(rowIdx, 7);
    if (roundQtyVal !== null && String(roundQtyVal).trim() !== '') {
      cellG.value = roundQtyVal;
    } else {
      cellG.value = '';
    }
    cellG.alignment = { vertical: 'middle', horizontal: 'right' };
    cellG.font = { name: 'Arial', size: 9.5 };
    cellG.border = thinBorder;
  }

  // -------------------------------------------------------------
  // TOTAL ROW (right after data rows)
  // -------------------------------------------------------------
  const totalRow = 13 + dataRowCount;
  ws.getRow(totalRow).height = 22;

  // Empty cols A:B
  ws.getCell(totalRow, 1).value = '';
  ws.getCell(totalRow, 1).border = thinBorder;
  ws.getCell(totalRow, 2).value = '';
  ws.getCell(totalRow, 2).border = thinBorder;

  // C: 'TOTAL'
  const cellCTotal = ws.getCell(totalRow, 3);
  cellCTotal.value = 'TOTAL';
  cellCTotal.alignment = { vertical: 'middle', horizontal: 'center' };
  cellCTotal.font = { name: 'Arial', size: 10, bold: true };
  cellCTotal.border = thinBorder;
  cellCTotal.fill = headerFill;

  // D: Total Qty
  const cellDTotal = ws.getCell(totalRow, 4);
  cellDTotal.value = Number(calcTotalQty.toFixed(2));
  cellDTotal.numFmt = '0.00';
  cellDTotal.alignment = { vertical: 'middle', horizontal: 'right' };
  cellDTotal.font = { name: 'Arial', size: 10, bold: true };
  cellDTotal.border = thinBorder;
  cellDTotal.fill = headerFill;

  // E: 100%
  const cellETotal = ws.getCell(totalRow, 5);
  cellETotal.value = calcTotalQty > 0 ? 100.00 : 0.00;
  cellETotal.numFmt = '0.00';
  cellETotal.alignment = { vertical: 'middle', horizontal: 'right' };
  cellETotal.font = { name: 'Arial', size: 10, bold: true };
  cellETotal.border = thinBorder;
  cellETotal.fill = headerFill;

  // F: Total Final Qty
  const cellFTotal = ws.getCell(totalRow, 6);
  cellFTotal.value = Number(calcTotalFinal.toFixed(2));
  cellFTotal.numFmt = '0.00';
  cellFTotal.alignment = { vertical: 'middle', horizontal: 'right' };
  cellFTotal.font = { name: 'Arial', size: 10, bold: true };
  cellFTotal.border = thinBorder;
  cellFTotal.fill = headerFill;

  // G: Total Rounded Qty
  const cellGTotal = ws.getCell(totalRow, 7);
  cellGTotal.value = calcTotalRounded;
  cellGTotal.alignment = { vertical: 'middle', horizontal: 'right' };
  cellGTotal.font = { name: 'Arial', size: 10, bold: true };
  cellGTotal.border = thinBorder;
  cellGTotal.fill = headerFill;

  // -------------------------------------------------------------
  // FOOTER PARAMETERS & METADATA
  // -------------------------------------------------------------
  const fStart = totalRow + 1;

  // PACKING & VISCOSITY
  ws.getRow(fStart).height = 20;
  ws.mergeCells(fStart, 1, fStart, 2);
  ws.getCell(fStart, 1).value = 'PACKING :-';
  styleRange(ws, fStart, 1, fStart, 2, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart, 3, fStart, 4);
  ws.getCell(fStart, 3).value = params.packaging || '';
  styleRange(ws, fStart, 3, fStart, 4, { font: { size: 9.5 } });

  ws.getCell(fStart, 5).value = 'VISCOSITY :-';
  styleRange(ws, fStart, 5, fStart, 5, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart, 6, fStart, 7);
  ws.getCell(fStart, 6).value = params.viscosity || '';
  styleRange(ws, fStart, 6, fStart, 7, { font: { size: 9.5 } });

  // FILTERATION & DENSITY
  ws.getRow(fStart + 1).height = 20;
  ws.mergeCells(fStart + 1, 1, fStart + 1, 2);
  ws.getCell(fStart + 1, 1).value = 'FILTERATION :-';
  styleRange(ws, fStart + 1, 1, fStart + 1, 2, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 1, 3, fStart + 1, 4);
  ws.getCell(fStart + 1, 3).value = params.filtration || '';
  styleRange(ws, fStart + 1, 3, fStart + 1, 4, { font: { size: 9.5 } });

  ws.getCell(fStart + 1, 5).value = 'DENSITY :-';
  styleRange(ws, fStart + 1, 5, fStart + 1, 5, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 1, 6, fStart + 1, 7);
  ws.getCell(fStart + 1, 6).value = params.density || '';
  styleRange(ws, fStart + 1, 6, fStart + 1, 7, { font: { size: 9.5 } });

  // RATIO
  ws.getRow(fStart + 2).height = 20;
  ws.mergeCells(fStart + 2, 1, fStart + 2, 4);
  ws.getCell(fStart + 2, 1).value = '';
  styleRange(ws, fStart + 2, 1, fStart + 2, 4);

  ws.getCell(fStart + 2, 5).value = 'RATIO';
  styleRange(ws, fStart + 2, 5, fStart + 2, 5, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 2, 6, fStart + 2, 7);
  ws.getCell(fStart + 2, 6).value = params.ratio || '';
  styleRange(ws, fStart + 2, 6, fStart + 2, 7, { font: { size: 9.5 } });

  // REMARK :-
  ws.getRow(fStart + 3).height = 20;
  ws.mergeCells(fStart + 3, 1, fStart + 3, 2);
  ws.getCell(fStart + 3, 1).value = 'REMARK :-';
  styleRange(ws, fStart + 3, 1, fStart + 3, 2, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 3, 3, fStart + 3, 7);
  ws.getCell(fStart + 3, 3).value = params.remarks || '';
  styleRange(ws, fStart + 3, 3, fStart + 3, 7, { font: { bold: true, size: 9.5 } });

  // SENDER
  ws.getRow(fStart + 4).height = 20;
  ws.mergeCells(fStart + 4, 1, fStart + 4, 2);
  ws.getCell(fStart + 4, 1).value = '';
  styleRange(ws, fStart + 4, 1, fStart + 4, 2);

  ws.mergeCells(fStart + 4, 3, fStart + 4, 4);
  ws.getCell(fStart + 4, 3).value = 'SENDER';
  styleRange(ws, fStart + 4, 3, fStart + 4, 4, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 4, 5, fStart + 4, 7);
  ws.getCell(fStart + 4, 5).value = (params.sender || '').toUpperCase();
  styleRange(ws, fStart + 4, 5, fStart + 4, 7, { font: { bold: true, size: 9.5 } });

  // APPROVAL
  ws.getRow(fStart + 5).height = 20;
  ws.mergeCells(fStart + 5, 1, fStart + 5, 2);
  ws.getCell(fStart + 5, 1).value = '';
  styleRange(ws, fStart + 5, 1, fStart + 5, 2);

  ws.mergeCells(fStart + 5, 3, fStart + 5, 4);
  ws.getCell(fStart + 5, 3).value = 'APPROVAL';
  styleRange(ws, fStart + 5, 3, fStart + 5, 4, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 5, 5, fStart + 5, 7);
  ws.getCell(fStart + 5, 5).value = (params.approval || '').toUpperCase();
  styleRange(ws, fStart + 5, 5, fStart + 5, 7, { font: { bold: true, size: 9.5 } });

  // DATE & TIME
  ws.getRow(fStart + 6).height = 20;
  ws.mergeCells(fStart + 6, 1, fStart + 6, 2);
  ws.getCell(fStart + 6, 1).value = '';
  styleRange(ws, fStart + 6, 1, fStart + 6, 2);

  ws.getCell(fStart + 6, 3).value = 'DATE';
  styleRange(ws, fStart + 6, 3, fStart + 6, 3, { font: { bold: true, size: 9.5 } });

  ws.getCell(fStart + 6, 4).value = formatDate(params.date || params.formulaDate || '');
  styleRange(ws, fStart + 6, 4, fStart + 6, 4, { font: { size: 9.5 } });

  ws.getCell(fStart + 6, 5).value = 'TIME';
  styleRange(ws, fStart + 6, 5, fStart + 6, 5, { font: { bold: true, size: 9.5 } });

  ws.mergeCells(fStart + 6, 6, fStart + 6, 7);
  ws.getCell(fStart + 6, 6).value = params.time || '';
  styleRange(ws, fStart + 6, 6, fStart + 6, 7, { font: { size: 9.5 } });

  // -------------------------------------------------------------
  // SIGNATURE SECTION
  // -------------------------------------------------------------
  const sigStart = fStart + 7;
  const sigDeptHeader = params.isLab ? 'LAB SIGNATURE' : 'PRODUCTION SIGNATURE';

  // Signature Titles
  ws.getRow(sigStart).height = 22;
  ws.mergeCells(sigStart, 1, sigStart, 2); // Incharge
  ws.getCell(sigStart, 1).value = 'INCHARGE SIGNATURE';
  styleRange(ws, sigStart, 1, sigStart, 2, {
    font: { bold: true, size: 9.5 },
    alignment: { vertical: 'middle', horizontal: 'center' },
    fill: headerFill
  });

  ws.mergeCells(sigStart, 3, sigStart, 4); // Approver
  ws.getCell(sigStart, 3).value = 'APPROVER SIGNATURE';
  styleRange(ws, sigStart, 3, sigStart, 4, {
    font: { bold: true, size: 9.5 },
    alignment: { vertical: 'middle', horizontal: 'center' },
    fill: headerFill
  });

  ws.mergeCells(sigStart, 5, sigStart, 7); // Production / Lab
  ws.getCell(sigStart, 5).value = sigDeptHeader;
  styleRange(ws, sigStart, 5, sigStart, 7, {
    font: { bold: true, size: 9.5 },
    alignment: { vertical: 'middle', horizontal: 'center' },
    fill: headerFill
  });

  // Merged Tall Signature Boxes (~54pt height)
  ws.getRow(sigStart + 1).height = 20;
  ws.getRow(sigStart + 2).height = 20;
  ws.getRow(sigStart + 3).height = 20;

  ws.mergeCells(sigStart + 1, 1, sigStart + 3, 2); // Box 1
  styleRange(ws, sigStart + 1, 1, sigStart + 3, 2);

  ws.mergeCells(sigStart + 1, 3, sigStart + 3, 4); // Box 2
  styleRange(ws, sigStart + 1, 3, sigStart + 3, 4);

  ws.mergeCells(sigStart + 1, 5, sigStart + 3, 7); // Box 3
  styleRange(ws, sigStart + 1, 5, sigStart + 3, 7);

  // -------------------------------------------------------------
  // TRIGGER DOWNLOAD IN BROWSER
  // -------------------------------------------------------------
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  const filePrefix = (params.batchNo || 'FORMULATION').replace(/[/\\?%*:|"<>]/g, '_');
  const fileSuffix = params.isLab ? '_LAB_MASTER.xlsx' : '_MASTER.xlsx';
  anchor.download = `${filePrefix}${fileSuffix}`;
  anchor.click();
  window.URL.revokeObjectURL(url);
};
