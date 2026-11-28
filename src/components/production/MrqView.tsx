import React from 'react';
import { FileText, Save, Printer, X } from 'lucide-react';
import type { MrqRow } from './types';

const MRQ_COL_KEYS = [
  'department',
  'date',
  'product_or_material',
  'quantity',
  'expected_date',
  'remarks',
  'purpose',
  'indented_by',
  'verified_by',
  'approved_by',
];

export interface MrqViewProps {
  mrqRows: MrqRow[];
  mrqTotalQty: number;
  loading: boolean;
  activeCell: { row: number; col: string; subview: string } | null;
  setActiveCell: (cell: { row: number; col: string; subview: string } | null) => void;
  updateMrqRow: (idx: number, field: string, val: string) => void;
  handleGridKeyDown: (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
    colKeys: string[],
    maxRows: number,
    prefix: string
  ) => void;
  handleMrqSave: () => void;
  handleMrqPrint: () => void;
  handleMrqClear: () => void;
}

export const MrqView: React.FC<MrqViewProps> = ({
  mrqRows,
  mrqTotalQty,
  loading,
  activeCell,
  setActiveCell,
  updateMrqRow,
  handleGridKeyDown,
  handleMrqSave,
  handleMrqPrint,
  handleMrqClear,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
      {/* Master Toolbar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '15px 20px',
        borderBottom: '1px solid #cbd5e1',
        backgroundColor: '#ffffff'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FileText size={28} color="#0f172a" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#0f172a', lineHeight: '1.2' }}>Material Requisition</span>
            <span style={{ fontSize: '11px', color: '#64748b' }}>Production Department</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#334155' }}>
            Total Qty: {mrqTotalQty.toFixed(2)}
          </span>
          <div style={{ height: '24px', width: '1px', backgroundColor: '#cbd5e1' }} />
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={handleMrqSave}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '4px',
                fontWeight: 'bold',
                fontSize: '14px',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
              }}
            >
              <Save size={16} /> Save
            </button>
            <button
              onClick={handleMrqPrint}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#3b82f6',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '4px',
                fontWeight: 'bold',
                fontSize: '14px',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Printer size={16} /> Print
            </button>
            <button
              onClick={handleMrqClear}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#c2410c',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '4px',
                fontWeight: 'bold',
                fontSize: '14px',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <X size={16} /> Clear
            </button>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div className="table-scroll-container" style={{ maxHeight: '600px', overflowX: 'auto', overflowY: 'auto', backgroundColor: '#f1f5f9', padding: '0px' }}>
        <table style={{ minWidth: '2500px', borderCollapse: 'collapse', tableLayout: 'fixed', width: '2500px' }}>
          <thead>
            <tr style={{ height: '55px' }}>
              <th style={{ width: '100px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Sr. No.</th>
              <th style={{ width: '280px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Department</th>
              <th style={{ width: '190px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Date</th>
              <th style={{ width: '380px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Product / Material</th>
              <th style={{ width: '170px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Quantity</th>
              <th style={{ width: '190px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Expected Date</th>
              <th style={{ width: '330px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Remarks</th>
              <th style={{ width: '280px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Purpose of Indent</th>
              <th style={{ width: '210px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Indented By</th>
              <th style={{ width: '210px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Verified By</th>
              <th style={{ width: '210px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Approved By</th>
            </tr>
          </thead>
          <tbody>
            {mrqRows.map((r, idx) => {
              const rowBg = idx % 2 !== 0 ? '#f8fafc' : '#ffffff';
              const getCellStyle = (colName: string) => {
                const isFocused = activeCell?.row === idx && activeCell?.col === colName && activeCell?.subview === 'mrq';
                return {
                  border: isFocused ? '2px solid #3b82f6' : '1px solid #cbd5e1',
                  padding: '0px',
                  height: '50px',
                  backgroundColor: isFocused ? '#e0f2fe' : rowBg,
                  position: 'relative' as const
                };
              };

              const getInputProps = (colName: string, alignment: 'center' | 'left') => ({
                id: `mrq-input-${idx}-${colName}`,
                type: 'text',
                className: 'cell-input',
                style: {
                  border: 'none',
                  outline: 'none',
                  width: '100%',
                  height: '100%',
                  background: 'transparent',
                  textTransform: 'uppercase' as const,
                  textAlign: alignment,
                  padding: '10px',
                  fontSize: '14px'
                },
                value: r[colName] || '',
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => updateMrqRow(idx, colName, e.target.value.toUpperCase()),
                onFocus: () => setActiveCell({ row: idx, col: colName, subview: 'mrq' }),
                onBlur: () => setActiveCell(null)
              });

              return (
                <tr key={idx} style={{ height: '50px' }}>
                  <td style={{
                    textAlign: 'center',
                    backgroundColor: rowBg,
                    border: '1px solid #cbd5e1',
                    fontWeight: 500,
                    color: '#475569',
                    fontSize: '13px'
                  }}>
                    {idx + 1}
                  </td>
                  <td style={getCellStyle('department')}>
                    <input {...getInputProps('department', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 0, MRQ_COL_KEYS, 30, 'mrq')} placeholder="DEPT" />
                  </td>
                  <td style={getCellStyle('date')}>
                    <input {...getInputProps('date', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 1, MRQ_COL_KEYS, 30, 'mrq')} placeholder="DD-MM-YYYY" />
                  </td>
                  <td style={getCellStyle('product_or_material')}>
                    <input {...getInputProps('product_or_material', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 2, MRQ_COL_KEYS, 30, 'mrq')} placeholder="MATERIAL DETAILS" />
                  </td>
                  <td style={getCellStyle('quantity')}>
                    <input {...getInputProps('quantity', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 3, MRQ_COL_KEYS, 30, 'mrq')} placeholder="0.00" />
                  </td>
                  <td style={getCellStyle('expected_date')}>
                    <input {...getInputProps('expected_date', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 4, MRQ_COL_KEYS, 30, 'mrq')} placeholder="DD-MM-YYYY" />
                  </td>
                  <td style={getCellStyle('remarks')}>
                    <input {...getInputProps('remarks', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 5, MRQ_COL_KEYS, 30, 'mrq')} placeholder="REMARKS" />
                  </td>
                  <td style={getCellStyle('purpose')}>
                    <input {...getInputProps('purpose', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 6, MRQ_COL_KEYS, 30, 'mrq')} placeholder="REQUIRED FOR" />
                  </td>
                  <td style={getCellStyle('indented_by')}>
                    <input {...getInputProps('indented_by', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 7, MRQ_COL_KEYS, 30, 'mrq')} placeholder="INDENTED BY" />
                  </td>
                  <td style={getCellStyle('verified_by')}>
                    <input {...getInputProps('verified_by', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 8, MRQ_COL_KEYS, 30, 'mrq')} placeholder="VERIFIED BY" />
                  </td>
                  <td style={getCellStyle('approved_by')}>
                    <input {...getInputProps('approved_by', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 9, MRQ_COL_KEYS, 30, 'mrq')} placeholder="APPROVED BY" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
