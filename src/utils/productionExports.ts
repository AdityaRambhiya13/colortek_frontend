import type React from 'react';

// ============================================================================
// HELPERS FOR PDF EXPORT & REMARKS PARSING
// ============================================================================
export const parseIrRemarks = (remarksStr: string): { okVal: string; rejVal: string } => {
  let okVal = '';
  let rejVal = '';
  if (!remarksStr) return { okVal, rejVal };
  const okMatch = remarksStr.match(/Ok:\s*([^|]+)/);
  if (okMatch) okVal = okMatch[1].trim();
  const rejMatch = remarksStr.match(/Rej:\s*([^|]+)/);
  if (rejMatch) rejVal = rejMatch[1].trim();
  if (!okMatch && !rejMatch) okVal = remarksStr;
  return { okVal, rejVal };
};

export const parseProductString = (fullText: string): { main: string; sub: string } => {
  if (!fullText) return { main: '', sub: '' };
  const parts = fullText.split(' - ');
  if (parts.length >= 2) {
    return { main: parts[0].trim(), sub: parts.slice(1).join(' - ').trim() };
  }
  return { main: '', sub: fullText.trim() };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const exportIrToPdf = async (productName: string, entries: any[]) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF('l', 'mm', 'a4');
  const todayStr = new Date().toLocaleDateString('en-GB');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('INWARD REGISTER REPORT', 148, 15, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Product: ${productName.toUpperCase()}`, 15, 22);
  doc.text('Department: Production Department', 15, 27);
  doc.text(`Date: ${todayStr}`, 282, 22, { align: 'right' });

  const headers = [
    'Sr.', 'Letter No.', 'Letter Date', 'Transporter',
    'Supplier Code', 'Invoice No.', 'Material', 'Lot/Batch',
    'Qty', 'Unit', 'Mfg Date', 'Exp Date', 'Ok', 'Rejected', 'Given By'
  ];

  const body = entries.map((e, idx) => {
    const { okVal, rejVal } = parseIrRemarks(e.remarks || '');
    return [
      idx + 1,
      e.inward_letter_no || '',
      e.inward_letter_date || '',
      e.transporter_name || '',
      e.supplier_code || '',
      e.invoice_no || '',
      e.material || '',
      e.lot_batch_no || '',
      e.quantity || '',
      e.unit || '',
      e.mfg_date || '',
      e.expiry_date || '',
      e.ok || okVal || '',
      e.rejected || rejVal || '',
      e.report_given_by || ''
    ];
  });

  autoTable(doc, {
    head: [headers],
    body,
    startY: 32,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, halign: 'center', valign: 'middle' },
    headStyles: { halign: 'center', fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 18 },
      2: { cellWidth: 16 },
      3: { cellWidth: 30 },
      4: { cellWidth: 16 },
      5: { cellWidth: 18 },
      6: { cellWidth: 35 },
      7: { cellWidth: 18 },
      8: { cellWidth: 12 },
      9: { cellWidth: 10 },
      10: { cellWidth: 16 },
      11: { cellWidth: 16 },
      12: { cellWidth: 25 },
      13: { cellWidth: 25 },
      14: { cellWidth: 20 }
    }
  });

  doc.save(`Inward_Register_${productName || 'Report'}_${todayStr.replace(/\//g, '-')}.pdf`);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const exportDrToPdf = async (customerName: string, dispatchDate: string, rows: any[]) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF('l', 'mm', 'a4');
  const todayStr = new Date().toLocaleDateString('en-GB');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('DISPATCH REGISTER REPORT', 148, 15, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Customer Name: ${customerName}`, 15, 22);
  doc.text(`Dispatch Date: ${dispatchDate}`, 15, 27);
  doc.text(`Date Printed: ${todayStr}`, 282, 22, { align: 'right' });

  const headers = [
    'Sr.', 'Date', 'Customer Name', 'Product Name',
    'Batch No.', 'Packaging Details', 'Total Qty'
  ];

  const body = rows
    .filter(r => r.batch_no || r.product_name_field)
    .map((r, idx) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const parts = r.packaging_details.map((p: any) => `${p.packets}x${p.size}${p.unit}`);
      return [
        idx + 1,
        dispatchDate,
        customerName,
        r.product_name_field || '',
        r.batch_no || '',
        parts.join(', '),
        r.total_qty || '0'
      ];
    });

  autoTable(doc, {
    head: [headers],
    body,
    startY: 32,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, halign: 'center', valign: 'middle' },
    headStyles: { halign: 'center', fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 20 },
      2: { cellWidth: 50 },
      3: { cellWidth: 65 },
      4: { cellWidth: 30 },
      5: { cellWidth: 65 },
      6: { cellWidth: 40 }
    }
  });

  doc.save(`Dispatch_Report_${customerName.replace(/\s+/g, '_')}_${dispatchDate}.pdf`);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const exportMrqToPdf = async (productName: string, entries: any[]) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF('l', 'mm', 'a4');
  const todayStr = new Date().toLocaleDateString('en-GB');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('MATERIAL REQUISITION REPORT', 148, 15, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Product: ${productName.toUpperCase()}`, 15, 22);
  doc.text('Department: Production Department', 15, 27);
  doc.text(`Date Printed: ${todayStr}`, 282, 22, { align: 'right' });

  const headers = [
    'Sr.', 'Department', 'Date', 'Product / Material', 'Qty',
    'Expected Date', 'Remarks', 'Purpose of Indent', 'Indented By', 'Verified By', 'Approved By'
  ];

  const body = entries.map((e, idx) => [
    idx + 1,
    e.department || '',
    e.date || '',
    e.product_or_material || '',
    e.quantity || '',
    e.expected_date || '',
    e.remarks || '',
    e.purpose || '',
    e.indented_by || '',
    e.verified_by || '',
    e.approved_by || ''
  ]);

  autoTable(doc, {
    head: [headers],
    body,
    startY: 32,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.5, halign: 'center', valign: 'middle' },
    headStyles: { halign: 'center', fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 25 },
      2: { cellWidth: 18 },
      3: { cellWidth: 40 },
      4: { cellWidth: 14 },
      5: { cellWidth: 20 },
      6: { cellWidth: 35 },
      7: { cellWidth: 35 },
      8: { cellWidth: 25 },
      9: { cellWidth: 25 },
      10: { cellWidth: 25 }
    }
  });

  doc.save(`Material_Requisition_${productName || 'Report'}_${todayStr.replace(/\//g, '-')}.pdf`);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const exportRjmToPdf = async (productName: string, entries: any[]) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF('l', 'mm', 'a4');
  const todayStr = new Date().toLocaleDateString('en-GB');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('REJECTED MATERIAL RECORD', 148, 15, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Product: ${productName.toUpperCase()}`, 15, 22);
  doc.text('Department: Production Department', 15, 27);
  doc.text(`Date Printed: ${todayStr}`, 282, 22, { align: 'right' });

  const headers = ['Sr.', 'Customer Name', 'Product Name', 'Return Date', 'Replacement Date', 'Kgs', 'Remarks'];

  const body = entries.map((e, idx) => [
    idx + 1,
    e.customer_name || '',
    e.product_name || '',
    e.return_date || '',
    e.replacement_date || '',
    e.kgs || '',
    e.remarks || ''
  ]);

  autoTable(doc, {
    head: [headers],
    body,
    startY: 32,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2, halign: 'center', valign: 'middle' },
    headStyles: { halign: 'center', fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 50 },
      2: { cellWidth: 60 },
      3: { cellWidth: 30 },
      4: { cellWidth: 30 },
      5: { cellWidth: 25 },
      6: { cellWidth: 65 }
    }
  });

  doc.save(`Rejected_Material_${productName || 'Report'}_${todayStr.replace(/\//g, '-')}.pdf`);
};

export const getStatusBadgeStyle = (statusVal: string): React.CSSProperties => {
  if (statusVal === 'ok') {
    return {
      backgroundColor: '#d1fae5',
      color: '#065f46',
      border: '1px solid #10b981',
      fontWeight: 'bold'
    };
  }
  if (statusVal === 'not_ok') {
    return {
      backgroundColor: '#fee2e2',
      color: '#991b1b',
      border: '1px solid #ef4444',
      fontWeight: 'bold'
    };
  }
  return {
    backgroundColor: '#fef3c7',
    color: '#92400e',
    border: '1px solid #f59e0b',
    fontWeight: 'bold'
  };
};

export const getStatusText = (statusVal: string): string => {
  if (statusVal === 'ok') return '✓ OK';
  if (statusVal === 'not_ok') return '✗ NOT OK';
  return '⏳ PENDING';
};

// Sticky table header styles for double-row headers
export const headerRow1Style: React.CSSProperties = {
  position: 'sticky',
  top: '0px',
  zIndex: 12,
  backgroundColor: '#0f172a',
  color: '#ffffff',
  border: '1px solid #475569',
  textAlign: 'center',
  verticalAlign: 'middle',
  fontWeight: 'bold',
  fontSize: '13px',
  padding: '10px'
};

export const headerRow2Style: React.CSSProperties = {
  position: 'sticky',
  top: '38px',
  zIndex: 12,
  backgroundColor: '#0f172a',
  color: '#ffffff',
  border: '1px solid #475569',
  textAlign: 'center',
  verticalAlign: 'middle',
  fontWeight: 'bold',
  fontSize: '13px',
  padding: '10px'
};

// ============================================================================
// FINISHED GOODS CATEGORY & SORTING CONFIGURATION (fg.py matching)
// ============================================================================
export const CATEGORY_ORDER = [
  'ISOTRAP', 'ISO LACQ', 'AQUATRAP', 'THERMOTEK', 'THERMOSET',
  'META COAT', 'ECO COAT', 'LICO COAT', 'UV', 'THINNERS', 'ACRO', 'P.U', 'OTHERS'
];

export const PRODUCT_TO_CATEGORY_MAP: Record<string, string> = {
  'clear gloss': 'ISOTRAP', 'clear matt': 'ISOTRAP', 'white gloss': 'ISOTRAP',
  'white matt': 'ISOTRAP', 'white gloss nx': 'ISOTRAP', 'black gloss': 'ISOTRAP',
  'black matt': 'ISOTRAP', 'hardner c': 'ISOTRAP', 'adhesion agent': 'ISOTRAP',
  'dyes': 'ISOTRAP', 'dye 20 kg packing': 'ISOTRAP', 'spl-2 black paste': 'ISOTRAP',
  '09/65 black paste': 'ISOTRAP', '862 white paste': 'ISOTRAP', '09/70 white paste': 'ISOTRAP',
  '08 white paste': 'ISOTRAP', 'brc paste': 'ISOTRAP', 'paste/powder/additive': 'ISOTRAP',
  'super fine silver': 'ISOTRAP', 'rtu dark blue f.matt': 'ISOTRAP', 'matt paste': 'ISOTRAP',
  'sparkle silver lacquer': 'ISOTRAP', 'rtu dark blue matt': 'ISOTRAP', '09/85 black paste': 'ISOTRAP',
  'dye flourocent yellow': 'ISOTRAP', 'cry sss clear gloss': 'ISOTRAP', '04/211 red paste': 'ISOTRAP',
  'sb 406 green paste': 'ISOTRAP', '08 glitter rainbow 417 pink': 'ISOTRAP', 'silver paste 12': 'ISOTRAP',
  'hydro di n': 'AQUATRAP', 't.pig': 'AQUATRAP', 't.pig xtr': 'AQUATRAP',
  'opig paste': 'AQUATRAP', 'opig flourocent pink paste': 'AQUATRAP', 'silkan w 350 gla': 'AQUATRAP',
  'h.q. medium a/d': 'UV', 'pp premier b': 'UV', 'pp premier lc': 'UV',
  'diluent fast': 'THINNERS', 'diluent slow': 'THINNERS', 'diluent medium': 'THINNERS',
};

export const CUSTOM_PRODUCT_ORDER = [
  'Clear Gloss', 'Clear Matt', 'White Gloss', 'White Matt', 'White Gloss NX', 'Black Gloss', 'Black Matt', 'Isofix UV Pro Black Gloss', 'Isofiix UV Pro Black Matt', 'Eco Coat Gloss / Isonil 401 Clear Gloss', 'lico coat clear gloss', 'thermotek 400 clear gloss', 'thermotek 401 clear matt', 'thermotek 402 white gloss', 'thermotek 404 black gloss', 'thermotek 405 black matt', 'meta coat 101 clear matt', 'meta coat 100 clear gloss', 'meta coat 103 white matt', 'meta coat 102 white gloss', 'meta coat 104 black gloss', 'meta coat 105 black matt', 'aquatrap XL3', 'Aquatrap Xl 4 Base', 'Aquatrap Xl 4 Top', 'AQUATRAP XL3 UV PRO', 'AQUATEK', 'Aquatrap Xl 7', 'Aquanic G-50 Hs', 'AQUANIC-MATTE-9', 'HYDRO DI N', 'T.PIG', 'T.PIG XTR', 'DYE FLOUROCENT', 'ECO COAT 101 WHITE GLOSS', 'DYES', 'DYE 20 KG PACKING', 'UVAC BASE FLLP', 'UVAC BASE ABS JP 100/700', 'UVAC BASE', 'UVAC BASE GLA 375', 'UVAC BASE NEW', 'UVAC BASE LC', 'UVAC TOP LS 40', 'UVAC TOP', 'UVAC TOP LC', 'UVAC TOP GLA', 'UVAC TOP RC-10', 'UVAC TOP ECO', 'UV CLEAR COAT SP-10', 'UV HARD COAT XL 2', 'UV CLEAR COAT 3333', 'UV PRIME', 'UV PRIME PP LC', 'UV PRIME 1060 PP', 'UV PRIME 1200 PP', 'UV MATT PASTE 55', 'UV MATT PASTE IN2200', 'UV MATT PASTE 1071', 'UV MATE 200', 'FLOUROCENT YELLOW PASTE', 'UV WHITE PASTE HD-70', 'UV WHITE 70 HV', 'UV HIGH DEPOSITE INK', 'UV DYE PACKING', 'UV DYE XTR SOLUTION', 'MATT PASTE', 'RTU DARK BLUE MATT', 'ISOTRAP RTU BROWN MATT', 'Isotrap Rtu Legent Brown (2)', 'THERMOTEK RTU BLUE F.MATT', 'ISOTRAP RTU GOLDEN YELLOW GLOSS', 'ISOTRAP RTU AL DAWALI BLUE', 'ISOTRAP RTU 170 RED', 'ISOTRAP RTU TEAM RED', 'ISOTRAP RTU L.YELLOW GLOSS', 'DILUENT SLOW', 'DILUENT FAST', 'DILUENT MEDIUM', 'HARDNER C', 'ADHESION AGENT', 'ISOTRAP SUPER FINE SILVER', 'H.Q.SILVER 56 GLA', 'SILKAN W 350 GLA', 'PASTE/POWDER/ADDITIVE', 'OPIG PASTE', 'BRC PASTE', 'TMK BLACK PASTE', 'TMK WHITE PASTE', '09/70 WHITE PASTE', '862 WHITE PASTE', '08 WHITE PASTE', 'UV WHITE PASTE', 'SPL-2 BLACK PASTE', '09/65 BLACK PASTE', 'Opig Ultra Black 20', 'ACRO WHITE GLOSS', 'ACRO GLOSS', 'ACRO WHITE GLOSS HS', 'ACRO BLACK GLOSS HS', 'ACRO OPO GOLD WHITE(PEARL)'
];

export const CUSTOM_SORT_MAP = new Map<string, { index: number; displayName: string }>(
  CUSTOM_PRODUCT_ORDER.map((name, i) => [name.trim().toLowerCase(), { index: i, displayName: name }])
);

export const getCategoryForProduct = (productName: string): string => {
  const pLower = productName.trim().toLowerCase();
  if (PRODUCT_TO_CATEGORY_MAP[pLower]) return PRODUCT_TO_CATEGORY_MAP[pLower];
  if (pLower.startsWith('isotr') || pLower.includes('isotrap')) return 'ISOTRAP';
  if (pLower.includes('additive')) return 'ISOTRAP';
  if (pLower.startsWith('dye ')) return 'ISOTRAP';
  if (pLower.includes('pearl')) return 'ISOTRAP';
  if (pLower.startsWith('isolacq') || pLower.includes('isolaq')) return 'ISO LACQ';
  if (pLower.startsWith('thinner') || pLower.endsWith('thinner')) return 'THINNERS';
  if (pLower.includes('opig')) return 'AQUATRAP';
  if (pLower.startsWith('aqua') || pLower.includes('aquatrap')) return 'AQUATRAP';
  if (pLower.startsWith('thermotek') || pLower.includes('tmk')) return 'THERMOTEK';
  if (pLower.startsWith('thermoset')) return 'THERMOSET';
  if (pLower.startsWith('meta')) return 'META COAT';
  if (pLower.startsWith('eco')) return 'ECO COAT';
  if (pLower.startsWith('lico') || pLower.includes(' lico')) return 'LICO COAT';
  if (pLower.startsWith('uv') || pLower.includes(' uv ')) return 'UV';
  if (pLower.startsWith('acro')) return 'ACRO';
  if (pLower.startsWith('p.u') || pLower.includes(' p.u') || pLower.includes(' pu ') || pLower.startsWith('pu ')) return 'P.U';
  return 'OTHERS';
};

export const getSortKeys = (mainProdFromDb: string): [number, string, string] => {
  const cleanName = mainProdFromDb.trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanName === 'dyes') {
    return [35.0, '', mainProdFromDb];
  }
  if (cleanName.startsWith('dye')) {
    return [35.1, cleanName, mainProdFromDb];
  }
  if (cleanName.includes('uv dye')) {
    return [64, cleanName, mainProdFromDb];
  }
  const match = CUSTOM_SORT_MAP.get(cleanName);
  if (match) {
    return [match.index, '', match.displayName];
  }
  return [99999, cleanName, mainProdFromDb];
};

export const getBatchNumber = (batchVal: string): number => {
  if (!batchVal) return 0;
  const match = batchVal.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
};
