import React from 'react';
import { ShieldAlert, Save, Printer, X } from 'lucide-react';
import type { RjmRow } from './types';

const RJM_COL_KEYS = [
  'customer_name',
  'product_name',
  'return_date',
  'replacement_date',
  'kgs',
  'remarks',
];

export interface RjmViewProps {
  rjmRows: RjmRow[];
  rjmTotalKgs: number;
  loading: boolean;
  activeCell: { row: number; col: string; subview: string } | null;
  setActiveCell: (cell: { row: number; col: string; subview: string } | null) => void;
  updateRjmRow: (idx: number, field: string, val: string) => void;
  handleGridKeyDown: (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
    colKeys: string[],
    maxRows: number,
    prefix: string
  ) => void;
  handleRjmSave: () => void;
  handleRjmPrint: () => void;
  handleRjmClear: () => void;
}

export const RjmView: React.FC<RjmViewProps> = ({
  rjmRows,
  rjmTotalKgs,
  loading,
  activeCell,
  setActiveCell,
  updateRjmRow,
  handleGridKeyDown,
  handleRjmSave,
  handleRjmPrint,
  handleRjmClear,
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
          <ShieldAlert size={28} color="#0f172a" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#0f172a', lineHeight: '1.2' }}>Rejected Material</span>
            <span style={{ fontSize: '11px', color: '#64748b' }}>Production Department</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#334155' }}>
            Total Kgs: {rjmTotalKgs.toFixed(2)} kg
          </span>
          <div style={{ height: '24px', width: '1px', backgroundColor: '#cbd5e1' }} />
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={handleRjmSave}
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
              onClick={handleRjmPrint}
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
              onClick={handleRjmClear}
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
        <table style={{ minWidth: '1870px', borderCollapse: 'collapse', tableLayout: 'fixed', width: '1870px' }}>
          <thead>
            <tr style={{ height: '55px' }}>
              <th style={{ width: '100px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Sr. No.</th>
              <th style={{ width: '330px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Customer Name</th>
              <th style={{ width: '380px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Product Name</th>
              <th style={{ width: '210px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Return Material Date</th>
              <th style={{ width: '210px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Replacement Date</th>
              <th style={{ width: '180px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Kgs</th>
              <th style={{ width: '430px', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px', textAlign: 'center', padding: '5px' }}>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {rjmRows.map((r, idx) => {
              const rowBg = idx % 2 !== 0 ? '#f8fafc' : '#ffffff';
              const getCellStyle = (colName: string) => {
                const isFocused = activeCell?.row === idx && activeCell?.col === colName && activeCell?.subview === 'rjm';
                return {
                  border: isFocused ? '2px solid #3b82f6' : '1px solid #cbd5e1',
                  padding: '0px',
                  height: '50px',
                  backgroundColor: isFocused ? '#e0f2fe' : rowBg,
                  position: 'relative' as const
                };
              };

              const getInputProps = (colName: string, alignment: 'center' | 'left') => ({
                id: `rjm-input-${idx}-${colName}`,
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
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => updateRjmRow(idx, colName, e.target.value.toUpperCase()),
                onFocus: () => setActiveCell({ row: idx, col: colName, subview: 'rjm' }),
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
                  <td style={getCellStyle('customer_name')}>
                    <input {...getInputProps('customer_name', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 0, RJM_COL_KEYS, 20, 'rjm')} placeholder="CUSTOMER NAME" />
                  </td>
                  <td style={getCellStyle('product_name')}>
                    <input {...getInputProps('product_name', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 1, RJM_COL_KEYS, 20, 'rjm')} placeholder="PRODUCT NAME" />
                  </td>
                  <td style={getCellStyle('return_date')}>
                    <input {...getInputProps('return_date', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 2, RJM_COL_KEYS, 20, 'rjm')} placeholder="DD-MM-YYYY" />
                  </td>
                  <td style={getCellStyle('replacement_date')}>
                    <input {...getInputProps('replacement_date', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 3, RJM_COL_KEYS, 20, 'rjm')} placeholder="DD-MM-YYYY" />
                  </td>
                  <td style={getCellStyle('kgs')}>
                    <input {...getInputProps('kgs', 'center')} onKeyDown={e => handleGridKeyDown(e, idx, 4, RJM_COL_KEYS, 20, 'rjm')} placeholder="0.00" />
                  </td>
                  <td style={getCellStyle('remarks')}>
                    <input {...getInputProps('remarks', 'left')} onKeyDown={e => handleGridKeyDown(e, idx, 5, RJM_COL_KEYS, 20, 'rjm')} placeholder="REMARKS" />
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
