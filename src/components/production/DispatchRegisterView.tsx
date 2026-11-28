import React from 'react';
import { History, Save, Printer, Trash2, Search, QrCode } from 'lucide-react';
import type { DispatchHistoryLog, DispatchRegisterRow } from './types';

export interface DispatchRegisterViewProps {
  activeTab: 'entry' | 'history';
  setActiveTab: (tab: 'entry' | 'history') => void;
  loading: boolean;
  drHeader: { dispatch_date: string; customer_name: string };
  setDrHeader: React.Dispatch<React.SetStateAction<{ dispatch_date: string; customer_name: string }>>;
  drGrandTotal: number;
  drRows: DispatchRegisterRow[];
  handleDrLoad: () => void;
  handleDrSubmitAndExport: () => void;
  handleDrClear: () => void;
  handleDrProductClick: (rowIdx: number) => void;
  handleDrBatchClick: (rowIdx: number) => void;
  handleDrPkgClick: (rowIdx: number) => void;
  drHistoryFilters: { start_date: string; end_date: string; customer: string; batch: string };
  setDrHistoryFilters: React.Dispatch<
    React.SetStateAction<{ start_date: string; end_date: string; customer: string; batch: string }>
  >;
  handleDrHistorySearch: () => void;
  drHistoryScrollRef: React.RefObject<HTMLDivElement | null>;
  onDrHistoryScroll: React.UIEventHandler<HTMLDivElement>;
  drHistoryLogs: DispatchHistoryLog[];
  drHistoryStartIdx: number;
  drHistoryEndIdx: number;
}

export const DispatchRegisterView: React.FC<DispatchRegisterViewProps> = ({
  activeTab,
  setActiveTab,
  loading,
  drHeader,
  setDrHeader,
  drGrandTotal,
  drRows,
  handleDrLoad,
  handleDrSubmitAndExport,
  handleDrClear,
  handleDrProductClick,
  handleDrBatchClick,
  handleDrPkgClick,
  drHistoryFilters,
  setDrHistoryFilters,
  handleDrHistorySearch,
  drHistoryScrollRef,
  onDrHistoryScroll,
  drHistoryLogs,
  drHistoryStartIdx,
  drHistoryEndIdx,
}) => {
  return (
    <div className="glass-card animated-fade" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Navigation Tab Header */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', gap: '16px' }}>
        <button className={`theme-switch-btn ${activeTab === 'entry' ? 'btn-primary' : ''}`} style={{ padding: '8px 16px', borderRadius: 'var(--radius-sm)' }} onClick={() => setActiveTab('entry')}>
          Data Entry
        </button>
        <button className={`theme-switch-btn ${activeTab === 'history' ? 'btn-primary' : ''}`} style={{ padding: '8px 16px', borderRadius: 'var(--radius-sm)' }} onClick={() => setActiveTab('history')}>
          Search History Log
        </button>
      </div>

      {activeTab === 'entry' ? (
        <>
          {/* Dispatch Register Toolbar Parity */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            backgroundColor: '#ffffff',
            padding: '12px 16px',
            borderBottom: '1px solid #cbd5e1',
            minHeight: '80px',
            boxSizing: 'border-box',
            flexWrap: 'wrap',
            borderRadius: '6px',
            marginBottom: '16px'
          }}>
            {/* Dispatch Date Outline Field */}
            <div style={{ position: 'relative', width: '140px', height: '38px' }}>
              <span style={{
                position: 'absolute',
                top: '-8px',
                left: '10px',
                background: '#ffffff',
                padding: '0 4px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#475569',
                zIndex: 1,
                pointerEvents: 'none'
              }}>
                Dispatch Date
              </span>
              <input
                type="text"
                className="field-input"
                value={drHeader.dispatch_date}
                onChange={e => setDrHeader(p => ({ ...p, dispatch_date: e.target.value }))}
                style={{
                  textAlign: 'center',
                  height: '100%',
                  width: '100%',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0 10px',
                  fontSize: '14px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Customer Name Outline Field */}
            <div style={{ position: 'relative', flexGrow: 1, minWidth: '180px', maxWidth: '350px', height: '38px' }}>
              <span style={{
                position: 'absolute',
                top: '-8px',
                left: '10px',
                background: '#ffffff',
                padding: '0 4px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#475569',
                zIndex: 1,
                pointerEvents: 'none'
              }}>
                Customer Name
              </span>
              <input
                type="text"
                className="field-input"
                value={drHeader.customer_name}
                onChange={e => setDrHeader(p => ({ ...p, customer_name: e.target.value }))}
                placeholder="Customer Name"
                style={{
                  height: '100%',
                  width: '100%',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0 12px',
                  fontSize: '14px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Divider & Grand Total */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '1px', height: '24px', backgroundColor: '#cbd5e1' }}></div>
              <span style={{ fontWeight: 'bold', fontSize: '15px', color: '#334155', whiteSpace: 'nowrap' }}>
                Grand Total: {drGrandTotal.toFixed(2)}
              </span>
            </div>

            {/* Buttons Container */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button onClick={handleDrLoad} disabled={loading} style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '38px',
                padding: '0 16px',
                fontSize: '13px',
                fontWeight: 700,
                borderRadius: '4px',
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}>
                <History size={16} /> Load
              </button>

              <button onClick={handleDrSubmitAndExport} disabled={loading} style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '38px',
                padding: '0 16px',
                fontSize: '13px',
                fontWeight: 700,
                borderRadius: '4px',
                border: 'none',
                backgroundColor: '#10b981',
                color: '#ffffff',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}>
                <Save size={16} /> Save
              </button>

              <button onClick={handleDrSubmitAndExport} disabled={loading} style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '38px',
                padding: '0 16px',
                fontSize: '13px',
                fontWeight: 700,
                borderRadius: '4px',
                border: 'none',
                backgroundColor: '#3b82f6',
                color: '#ffffff',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}>
                <Printer size={16} /> Print
              </button>

              <button onClick={handleDrClear} disabled={loading} style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                height: '38px',
                padding: '0 16px',
                fontSize: '13px',
                fontWeight: 700,
                borderRadius: '4px',
                border: 'none',
                backgroundColor: '#c2410c',
                color: '#ffffff',
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}>
                <Trash2 size={16} /> Clear
              </button>
            </div>
          </div>

          {/* Data Table */}
          <div className="table-scroll-container" style={{ maxHeight: '480px', overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', border: '1px solid #cbd5e1', width: '100%', minWidth: '1760px' }}>
              <thead>
                <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', height: '50px' }}>
                  <th style={{ width: '90px', textAlign: 'center', borderRight: '1px solid #334155', borderBottom: '1px solid #cbd5e1', padding: '8px', fontSize: '13px', fontWeight: 'bold' }}>Sr.</th>
                  <th style={{ width: '480px', textAlign: 'center', borderRight: '1px solid #334155', borderBottom: '1px solid #cbd5e1', padding: '8px 14px', fontSize: '13px', fontWeight: 'bold' }}>Product Name</th>
                  <th style={{ width: '430px', textAlign: 'center', borderRight: '1px solid #334155', borderBottom: '1px solid #cbd5e1', padding: '8px 14px', fontSize: '13px', fontWeight: 'bold' }}>Batch No.</th>
                  <th style={{ width: '530px', textAlign: 'center', borderRight: '1px solid #334155', borderBottom: '1px solid #cbd5e1', padding: '8px', fontSize: '13px', fontWeight: 'bold' }}>Packaging Details</th>
                  <th style={{ width: '230px', textAlign: 'center', borderBottom: '1px solid #cbd5e1', padding: '8px 16px', fontSize: '13px', fontWeight: 'bold' }}>Total Qty</th>
                </tr>
              </thead>
              <tbody>
                {drRows.map((r, idx) => (
                  <tr key={idx} style={{ height: '48px' }}>
                    <td style={{
                      width: '60px',
                      textAlign: 'center',
                      backgroundColor: '#f8fafc',
                      fontWeight: 500,
                      borderRight: '1px solid #cbd5e1',
                      borderBottom: '1px solid #cbd5e1',
                      fontSize: '13px',
                      color: '#334155'
                    }}>{idx + 1}</td>

                    <td
                      onClick={() => handleDrProductClick(idx)}
                      style={{
                        width: '450px',
                        cursor: 'pointer',
                        backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                        borderRight: '1px solid #cbd5e1',
                        borderBottom: '1px solid #cbd5e1',
                        padding: 0
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', height: '100%' }}>
                        <Search size={16} color={r.product_name_field ? '#475569' : '#94a3b8'} style={{ flexShrink: 0 }} />
                        <span style={{
                          color: r.product_name_field ? '#000000' : '#94a3b8',
                          fontWeight: r.product_name_field ? 'bold' : 'normal',
                          fontSize: '14px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {r.product_name_field ? r.product_name_field.split('-').pop()?.trim() : 'Select Product...'}
                        </span>
                      </div>
                    </td>

                    <td
                      onClick={() => handleDrBatchClick(idx)}
                      style={{
                        width: '400px',
                        cursor: 'pointer',
                        backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                        borderRight: '1px solid #cbd5e1',
                        borderBottom: '1px solid #cbd5e1',
                        padding: 0
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', height: '100%' }}>
                        <QrCode size={16} color={r.batch_no ? '#475569' : '#94a3b8'} style={{ flexShrink: 0 }} />
                        <span style={{
                          color: r.batch_no ? '#000000' : (r.product_name_field ? '#94a3b8' : '#cbd5e1'),
                          fontWeight: r.batch_no ? 'bold' : 'normal',
                          fontSize: '14px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {r.batch_no ? r.batch_no : (r.product_name_field ? 'Select Batch...' : 'Select Product First...')}
                        </span>
                      </div>
                    </td>

                    <td
                      onClick={() => handleDrPkgClick(idx)}
                      style={{
                        width: '500px',
                        cursor: 'pointer',
                        backgroundColor: '#e0f2fe',
                        borderRight: '1px solid #cbd5e1',
                        borderBottom: '1px solid #cbd5e1',
                        padding: 0,
                        textAlign: 'center'
                      }}
                    >
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: '48px',
                        padding: '4px 10px',
                        boxSizing: 'border-box'
                      }}>
                        {r.packaging_details.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'center' }}>
                            {r.packaging_details.map((p, i: number) => {
                              const qty = parseFloat(String(p.size)) * (parseInt(String(p.packets), 10) || 0);
                              return (
                                <span key={i} style={{ color: '#000000', fontSize: '13px', fontWeight: 500 }}>
                                  {p.packets}x{p.size}{p.unit} = {qty.toFixed(1)}{p.unit}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span style={{ color: '#1d4ed8', fontSize: '13px', fontWeight: 500 }}>
                            Click to add...
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{
                      width: '200px',
                      textAlign: 'right',
                      backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                      borderBottom: '1px solid #cbd5e1',
                      fontWeight: 'bold',
                      paddingRight: '16px',
                      fontSize: '14px',
                      color: '#000000'
                    }}>
                      {r.total_qty.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', backgroundColor: 'var(--bg-app)', padding: '16px', borderRadius: 'var(--radius-md)' }}>
            <div className="form-input-container">
              <span className="form-label">From Date</span>
              <input type="text" className="field-input" placeholder="DD-MM-YYYY" value={drHistoryFilters.start_date} onChange={e => setDrHistoryFilters(p => ({ ...p, start_date: e.target.value }))} />
            </div>
            <div className="form-input-container">
              <span className="form-label">To Date</span>
              <input type="text" className="field-input" placeholder="DD-MM-YYYY" value={drHistoryFilters.end_date} onChange={e => setDrHistoryFilters(p => ({ ...p, end_date: e.target.value }))} />
            </div>
            <div className="form-input-container">
              <span className="form-label">Customer Filter</span>
              <input type="text" className="field-input" placeholder="Customer name" value={drHistoryFilters.customer} onChange={e => setDrHistoryFilters(p => ({ ...p, customer: e.target.value }))} />
            </div>
            <div className="form-input-container">
              <span className="form-label">Batch Filter</span>
              <input type="text" className="field-input" placeholder="Batch No." value={drHistoryFilters.batch} onChange={e => setDrHistoryFilters(p => ({ ...p, batch: e.target.value }))} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button onClick={handleDrHistorySearch} disabled={loading} className="btn-primary" style={{ height: '38px', width: '100%' }}>
                <Search size={16} /> Search History
              </button>
            </div>
          </div>

          <div ref={drHistoryScrollRef} onScroll={onDrHistoryScroll} className="table-scroll-container" style={{ maxHeight: '400px', overflowY: 'auto' }}>
            <table className="table-locked-header" style={{ minWidth: '1310px' }}>
              <colgroup>
                <col style={{ width: '150px' }} />
                <col style={{ width: '250px' }} />
                <col style={{ width: '250px' }} />
                <col style={{ width: '160px' }} />
                <col style={{ width: '330px' }} />
                <col style={{ width: '170px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Dispatch Date</th>
                  <th>Customer Name</th>
                  <th>Product</th>
                  <th style={{ textAlign: 'center' }}>Batch No.</th>
                  <th>Packaging Details</th>
                  <th style={{ textAlign: 'center' }}>Total Qty</th>
                </tr>
              </thead>
              <tbody>
                {drHistoryLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-light)', padding: '20px' }}>No records found. Adjust your date filters.</td>
                  </tr>
                ) : (
                  <>
                    {drHistoryStartIdx > 0 && (
                      <tr>
                        <td colSpan={6} style={{ height: `${drHistoryStartIdx * 40}px`, border: 0, padding: 0 }} />
                      </tr>
                    )}
                    {drHistoryLogs.slice(drHistoryStartIdx, drHistoryEndIdx).map((log, slicedIdx) => {
                      const idx = drHistoryStartIdx + slicedIdx;
                      const pkgs = log.packaging_details || [];
                      return (
                        <tr key={idx} style={{ height: '40px' }}>
                          <td>{log.dispatch_date}</td>
                          <td style={{ fontWeight: 600 }}>{log.customer_name}</td>
                          <td>{log.product_name_field}</td>
                          <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{log.batch_no}</td>
                          <td>
                            {pkgs.map((p, i: number) => (
                              <span key={i} style={{ display: 'inline-block', backgroundColor: 'var(--bg-app)', padding: '2px 6px', margin: '2px', borderRadius: '4px', fontSize: '0.8rem' }}>
                                {p.packets}x{p.size}{p.unit}
                              </span>
                            ))}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{log.total_qty}</td>
                        </tr>
                      );
                    })}
                    {drHistoryEndIdx < drHistoryLogs.length && (
                      <tr>
                        <td colSpan={6} style={{ height: `${(drHistoryLogs.length - drHistoryEndIdx) * 40}px`, border: 0, padding: 0 }} />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
