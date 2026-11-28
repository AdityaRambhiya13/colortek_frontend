import React, { useState, useEffect, useRef } from 'react';
import {
  ComplaintsAPI, ComplaintRegistrationAPI, ComplaintLabAPI, RepairedFormulationsAPI,
  ComplaintResolutionAPI, NotificationsAPI
} from '../services/api';
import { ComplaintRegistrationForm, type BatchReferenceData } from '../components/complaints/ComplaintRegistrationForm';
import {
  ResolvedComplaintModal,
  ImageLightboxModal,
  LabComplaintDetailsModal,
  ComplaintLogsModal,
  type ComplaintLogRecord
} from '../components/complaints/ComplaintModals';
import {
  LabComplaintsBoard,
  RepairedFormulationsBoard,
  ResolvedComplaintsBoard,
  type ComplaintBoardBatch,
  type RepairedTrialRecord
} from '../components/complaints/ComplaintSubviews';
import { useConfirmModal } from '../components/ConfirmModal';

interface LabComplaintDetailData {
  product_name?: string;
  customer_name?: string;
  complaint?: string;
  observation?: string;
  customer_formulation?: Array<{ rm?: string; batchNo?: string; qty?: string | number }>;
  full_bpbs_data?: { raw_materials?: Array<Record<string, unknown>> };
  test_results?: Array<{ method?: string; result?: string }>;
  images?: string[];
  image_references?: string[];
  [key: string]: unknown;
}

interface ResolvedComplaintDetailData {
  customer_name?: string;
  product_name?: string;
  complaint?: string;
  observation?: string;
  raw_materials?: Array<{ material?: string; raw_material?: string; item?: string; qty?: string | number }>;
  test_results?: Array<{ method?: string; standard?: string; result?: string }>;
}

interface ComplaintsMainProps {
  activeSubView: string;
  onShowToast: (msg: string, type: 'success' | 'error' | 'warning' | 'info') => void;
  onChangeView: (view: string) => void;
}

const PAGE_SIZE = 20;

const normalizeBatchNo = (val: string): string => {
  if (!val) return '';
  return val.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
};

export const ComplaintsMain: React.FC<ComplaintsMainProps> = ({ activeSubView, onShowToast, onChangeView }) => {
  const { askConfirm, confirmModalElement } = useConfirmModal();
  const currentProduct = sessionStorage.getItem('product_name') || '';

  // --------------------------------------------------------------------------
  // STATE — COMPLAINT REGISTRATION
  // --------------------------------------------------------------------------
  const [productNameUi, setProductNameUi] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [initialObservation, setInitialObservation] = useState('');
  const [complaintDetails, setComplaintDetails] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [, setLoadingBatch] = useState(false);
  const [batchRefData, setBatchRefData] = useState<BatchReferenceData | null>(null);
  const [foundProductDb, setFoundProductDb] = useState('');
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [customerFormulation, setCustomerFormulation] = useState<{rm: string, batchNo: string, qty: string}[]>(() =>
    Array.from({ length: 10 }, () => ({ rm: '', batchNo: '', qty: '' }))
  );
  const [bypassMasterCheck, setBypassMasterCheck] = useState(false);

  // Logs modal
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [logsSearchTerm, setLogsSearchTerm] = useState('');
  const [logsDateFilter, setLogsDateFilter] = useState('');
  const [logsList, setLogsList] = useState<ComplaintLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [selectedLogDetail, setSelectedLogDetail] = useState<ComplaintLogRecord | null>(null);

  // Edit log mode states
  const [isEditingLog, setIsEditingLog] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editProductName, setEditProductName] = useState('');
  const [editBatchNo, setEditBatchNo] = useState('');
  const [editStatus, setEditStatus] = useState('Open');
  const [editComplaintText, setEditComplaintText] = useState('');
  const [editObservationText, setEditObservationText] = useState('');
  const [updatingLog, setUpdatingLog] = useState(false);

  // Lightbox
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // --------------------------------------------------------------------------
  // STATE — LAB COMPLAINTS BOARD
  // --------------------------------------------------------------------------
  const [labBatches, setLabBatches] = useState<ComplaintBoardBatch[]>([]);
  const [loadingLab, setLoadingLab] = useState(false);
  const [labSearchTerm, setLabSearchTerm] = useState('');
  const [selectedLabComplaint, setSelectedLabComplaint] = useState<ComplaintBoardBatch | null>(null);
  const [labComplaintDetails, setLabComplaintDetails] = useState<LabComplaintDetailData | null>(null);
  const [loadingLabDetail, setLoadingLabDetail] = useState(false);
  const [solving, setSolving] = useState(false);
  const [showModalImages, setShowModalImages] = useState(false);
  const [labCurrentPage, setLabCurrentPage] = useState(1);
  const [labPageInput, setLabPageInput] = useState('1');

  // --------------------------------------------------------------------------
  // STATE — REPAIRED FORMULATIONS
  // --------------------------------------------------------------------------
  const [repairedBatches, setRepairedBatches] = useState<ComplaintBoardBatch[]>([]);
  const [loadingRepaired, setLoadingRepaired] = useState(false);
  const [repairedSearchTerm, setRepairedSearchTerm] = useState('');
  const [repairedCurrentPage, setRepairedCurrentPage] = useState(1);
  const [repairedPageInput, setRepairedPageInput] = useState('1');
  const [selectedRepairedBatch, setSelectedRepairedBatch] = useState<ComplaintBoardBatch | null>(null);
  const [trialsList, setTrialsList] = useState<RepairedTrialRecord[]>([]);
  const [loadingTrials, setLoadingTrials] = useState(false);
  const [activeTrialIdx, setActiveTrialIdx] = useState(0);
  const [repairedViewMode, setRepairedViewMode] = useState<'list' | 'trials'>('list');

  // --------------------------------------------------------------------------
  // STATE — RESOLVED COMPLAINTS
  // --------------------------------------------------------------------------
  const [resolvedBatches, setResolvedBatches] = useState<string[]>([]);
  const [loadingResolved, setLoadingResolved] = useState(false);
  const [resolvedSearchTerm, setResolvedSearchTerm] = useState('');
  const [resolvedCurrentPage, setResolvedCurrentPage] = useState(1);
  const [resolvedPageInput, setResolvedPageInput] = useState('1');
  const [selectedResolvedBatch, setSelectedResolvedBatch] = useState<string | null>(null);
  const [resolvedDetails, setResolvedDetails] = useState<ResolvedComplaintDetailData | null>(null);
  const [loadingResolvedDetail, setLoadingResolvedDetail] = useState(false);

  const lastSearchedBatchNo = useRef('');

  // --------------------------------------------------------------------------
  // REGISTRATION FUNCTIONS
  // --------------------------------------------------------------------------
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      setImageFiles(prev => [...prev, ...filesArray]);
      setImagePreviews(prev => [...prev, ...filesArray.map(f => URL.createObjectURL(f))]);
    }
  };

  const removeImage = (idx: number) => {
    setImageFiles(prev => prev.filter((_, i) => i !== idx));
    setImagePreviews(prev => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleBatchSearch = async () => {
    if (!batchNo.trim()) { setBatchRefData(null); setFoundProductDb(''); return; }
    setLoadingBatch(true); setBatchRefData(null); setFoundProductDb('');
    onShowToast(`Searching globally for batch '${batchNo}'...`, 'info');
    const [success, data] = await ComplaintRegistrationAPI.getBatchDetailsGlobal(batchNo.trim());
    setLoadingBatch(false);
    if (success && typeof data !== 'string') {
      setBatchRefData(data);
      setFoundProductDb(data.found_product_name || '');
      setProductNameUi(data.production_sheet_data?.product || '');
      setCustomerName(data.production_sheet_data?.customer || '');
      onShowToast(`Batch loaded from '${data.found_product_name}'!`, 'success');
    } else {
      if (!bypassMasterCheck) {
        onShowToast(`No database record found for batch '${batchNo}'.`, 'warning');
      } else {
        onShowToast(`No database record found for batch '${batchNo}' (Bypass mode active).`, 'info');
      }
    }
  };

  const clearRegistrationForm = async () => {
    const confirmed = await askConfirm({
      title: 'Clear Complaint Form',
      message: 'Are you sure you want to clear the form?',
      confirmText: 'Clear Form',
      variant: 'warning',
    });
    if (confirmed) {
      setProductNameUi(''); setCustomerName(''); setBatchNo('');
      setInitialObservation(''); setComplaintDetails('');
      imagePreviews.forEach(p => URL.revokeObjectURL(p));
      setImageFiles([]); setImagePreviews([]);
      setBatchRefData(null); setFoundProductDb('');
      setCustomerFormulation(Array.from({ length: 10 }, () => ({ rm: '', batchNo: '', qty: '' })));
      setBypassMasterCheck(false);
    }
  };

  const handleSaveComplaint = async () => {
    if (!batchNo.trim() || !customerName.trim() || !complaintDetails.trim()) {
      onShowToast('Required: Batch No, Customer Name, Complaint Details.', 'warning'); return;
    }
    
    const targetProduct = foundProductDb || (productNameUi.trim() ? productNameUi.trim().toLowerCase().replace(/\s+/g, '_') : '') || currentProduct;
    if (!targetProduct) {
      if (bypassMasterCheck) {
        onShowToast('Please enter a Product Name.', 'warning');
      } else {
        onShowToast('Please load a valid batch first or enable bypass.', 'warning');
      }
      return;
    }

    setSaving(true);
    try {
      const payload = {
        batch_no: batchNo.trim(), customer_name: customerName.trim(),
        product_name_ui: productNameUi.trim() || targetProduct, complaint_text: complaintDetails.trim(),
        observation_text: initialObservation.trim(),
        raw_materials: batchRefData?.production_sheet_data || {},
        test_results: batchRefData?.master_test_results || [],
        customer_formulation: customerFormulation
      };
      const [success, data] = await ComplaintRegistrationAPI.registerComplaintWithImage(targetProduct, payload, imageFiles);
      if (success) {
        onShowToast(`Complaint for Batch '${batchNo}' registered!`, 'success');
        await NotificationsAPI.createNotification(
          "📌 Complaint Registered",
          `Batch ${batchNo} has been successfully registered.`,
          "success",
          ["production", "qc", "lab", "mf", "complaints", "cms"]
        );
        window.dispatchEvent(new CustomEvent('refresh-notifications'));
      } else {
        onShowToast(`Failed to register: ${data}`, 'error');
      }
    } catch (err: unknown) {
      console.error(err);
      const errMsg = err instanceof Error ? err.message : String(err);
      onShowToast(`Failed to save complaint: ${errMsg}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveToLab = async () => {
    if (!batchNo.trim()) {
      onShowToast('Please enter a batch number.', 'warning'); return;
    }
    
    const targetProduct = foundProductDb || (productNameUi.trim() ? productNameUi.trim().toLowerCase().replace(/\s+/g, '_') : '') || currentProduct;
    if (!targetProduct) {
      if (bypassMasterCheck) {
        onShowToast('Please enter a Product Name.', 'warning');
      } else {
        onShowToast('Please load batch details first or enable bypass.', 'warning');
      }
      return;
    }

    setMoving(true);
    try {
      const [success, data] = await ComplaintRegistrationAPI.moveToLab(targetProduct, batchNo.trim());
      if (success) {
        onShowToast(`Batch '${batchNo}' pushed to Lab queue!`, 'success');
        // Clear form fields after successfully pushing to the lab
        setProductNameUi(''); setCustomerName(''); setBatchNo('');
        setInitialObservation(''); setComplaintDetails('');
        imagePreviews.forEach(p => URL.revokeObjectURL(p));
        setImageFiles([]); setImagePreviews([]);
        setBatchRefData(null); setFoundProductDb('');
        setCustomerFormulation(Array.from({ length: 10 }, () => ({ rm: '', batchNo: '', qty: '' })));
      } else {
        onShowToast(`Move to Lab failed: ${data}`, 'error');
      }
    } catch (err: unknown) {
      console.error(err);
      const errMsg = err instanceof Error ? err.message : String(err);
      onShowToast(`Failed to move batch to lab: ${errMsg}`, 'error');
    } finally {
      setMoving(false);
    }
  };

  // --------------------------------------------------------------------------
  // LOGS MODAL
  // --------------------------------------------------------------------------
  const openLogsModal = async () => {
    setShowLogsModal(true); setLoadingLogs(true); setSelectedLogDetail(null);
    const [success, data] = await ComplaintsAPI.getEntriesFiltered(1, 100);
    setLoadingLogs(false);
    if (success && typeof data !== 'string') setLogsList(data.records || []);
    else onShowToast(`Failed to load logs: ${data}`, 'error');
  };

  const handleSearchLogs = async () => {
    setLoadingLogs(true);
    const [success, data] = await ComplaintsAPI.getEntriesFiltered(1, 100, logsSearchTerm.trim() || undefined, logsDateFilter || undefined);
    setLoadingLogs(false);
    if (success && typeof data !== 'string') setLogsList(data.records || []);
  };

  const clearLogsFilters = async () => {
    setLogsSearchTerm(''); setLogsDateFilter(''); setLoadingLogs(true);
    const [success, data] = await ComplaintsAPI.getEntriesFiltered(1, 100);
    setLoadingLogs(false);
    if (success && typeof data !== 'string') setLogsList(data.records || []);
  };

  const startEditLog = (log: ComplaintLogRecord) => {
    setEditCustomerName(String(log.customer_name || ''));
    setEditProductName(String(log.product_name || ''));
    setEditBatchNo(String(log.batch_no || ''));
    setEditStatus(String(log.status || 'Open'));
    setEditComplaintText(String(log.complaint_text || ''));
    setEditObservationText(String(log.observation_text || ''));
    setIsEditingLog(true);
  };

  const handleUpdateLog = async () => {
    if (!selectedLogDetail) return;
    if (!editCustomerName.trim() || !editBatchNo.trim() || !editComplaintText.trim()) {
      onShowToast('Required: Customer Name, Batch No, and Complaint Details.', 'warning');
      return;
    }
    setUpdatingLog(true);
    const [success, result] = await ComplaintsAPI.updateEntry(
      String(selectedLogDetail.product_name || ''),
      Number(selectedLogDetail.id),
      {
        customer_name: editCustomerName.trim(),
        batch_no: editBatchNo.trim(),
        status: editStatus,
        complaint_text: editComplaintText.trim(),
        observation_text: editObservationText.trim()
      }
    );
    setUpdatingLog(false);
    if (success) {
      onShowToast(result.message || 'Complaint updated successfully.', 'success');
      setIsEditingLog(false);
      // Refresh selected log detail
      setSelectedLogDetail({
        ...selectedLogDetail,
        customer_name: editCustomerName.trim(),
        batch_no: editBatchNo.trim(),
        status: editStatus,
        complaint_text: editComplaintText.trim(),
        observation_text: editObservationText.trim()
      });
      // Refresh list
      handleSearchLogs();
    } else {
      onShowToast(`Update failed: ${result}`, 'error');
    }
  };

  const handleDeleteLog = async (log: ComplaintLogRecord) => {
    const confirmed = await askConfirm({
      title: 'Delete Complaint',
      message: `Are you sure you want to delete complaint #${log.id} for batch '${log.batch_no}'?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;
    
    const [success, result] = await ComplaintsAPI.deleteEntry(String(log.product_name || ''), Number(log.id));
    if (success) {
      onShowToast(result.message || 'Complaint deleted successfully.', 'success');
      setSelectedLogDetail(null);
      setIsEditingLog(false);
      // Refresh list
      handleSearchLogs();
    } else {
      onShowToast(`Deletion failed: ${result}`, 'error');
    }
  };

  const parseJsonField = (field: unknown, type: 'rm' | 'tests') => {
    if (!field) return 'No details available.';
    try {
      const d = typeof field === 'string' ? JSON.parse(field) : field;
      if (type === 'rm') {
        const obj = d as { raw_materials?: unknown };
        const list = obj?.raw_materials || d;
        if (!Array.isArray(list)) return 'Invalid format.';
        return list.map((item: unknown, idx: number) => {
          if (typeof item === 'string') return `${idx + 1}) ${item}`;
          const rec = (item || {}) as Record<string, unknown>;
          return `${idx + 1}) ${rec.item || rec.raw_material || rec.material || 'N/A'} - Qty: ${rec.qty1 || rec.qty || '-'}`;
        }).join('\n');
      } else {
        if (!Array.isArray(d)) return 'Invalid format.';
        return d.map((t: unknown) => {
          const rec = (t || {}) as Record<string, unknown>;
          return `${rec.method || 'Unknown'}: ${rec.standard || 'N/A'} | Result: ${rec.result || 'N/A'}`;
        }).join('\n');
      }
    } catch { return 'Error parsing data.'; }
  };

  // --------------------------------------------------------------------------
  // LAB COMPLAINTS
  // --------------------------------------------------------------------------
  const loadLabComplaints = async () => {
    setLoadingLab(true);
    const [success, data] = await ComplaintLabAPI.listBatchesGlobal();
    setLoadingLab(false);
    if (success && Array.isArray(data)) {
      setLabBatches(data); setLabCurrentPage(1); setLabPageInput('1');
    } else { onShowToast(`Failed to load lab complaints: ${data}`, 'error'); }
  };

  const handleOpenLabDetail = async (batch: ComplaintBoardBatch) => {
    setSelectedLabComplaint(batch); setLoadingLabDetail(true); setLabComplaintDetails(null);
    const [success, data] = await ComplaintLabAPI.getRepairData(batch.product_name, batch.batch_no);
    setLoadingLabDetail(false);
    if (success && typeof data !== 'string') setLabComplaintDetails(data as LabComplaintDetailData);
    else onShowToast(`Failed to load complaint details: ${data}`, 'error');
  };

  const handleSolveComplaint = async () => {
    if (!selectedLabComplaint) return;
    const confirmed = await askConfirm({
      title: 'Resolve Complaint',
      message: `Mark batch '${selectedLabComplaint.batch_no}' as solved?`,
      confirmText: 'Mark Solved',
      variant: 'info',
    });
    if (!confirmed) return;
    setSolving(true);
    try {
      const [success, data] = await ComplaintLabAPI.solveComplaint(selectedLabComplaint.product_name, selectedLabComplaint.batch_no);
      if (success) {
        onShowToast('Complaint resolved! Batch removed from lab queue.', 'success');
        await NotificationsAPI.createNotification(
          "[SUCCESS] Complaint Solved",
          `Batch ${selectedLabComplaint.batch_no} marked as solved.`,
          "success",
          ["complaints", "lab"]
        );
        window.dispatchEvent(new CustomEvent('refresh-notifications'));
        setSelectedLabComplaint(null); setLabComplaintDetails(null); setShowModalImages(false);
        loadLabComplaints();
      } else { 
        onShowToast(`Failed to resolve: ${data}`, 'error'); 
      }
    } catch (err: unknown) {
      console.error(err);
      const errMsg = err instanceof Error ? err.message : String(err);
      onShowToast(`Failed to solve complaint: ${errMsg}`, 'error');
    } finally {
      setSolving(false);
    }
  };

  const handleModifyComplaint = async () => {
    if (!selectedLabComplaint || !labComplaintDetails) return;
    const cmsDataToLoad = {
      form_fields: { 'BATCH NO': selectedLabComplaint.batch_no, 'PRODUCT NAME': labComplaintDetails.product_name || 'N/A' },
      inventory: (labComplaintDetails.full_bpbs_data?.raw_materials || []).map((item: Record<string, unknown>, i: number) => ({
        sr_no: String(i + 1), mr_no: item.mrno || item.mr_no || item.mr || '',
        raw_material: item.item || item.raw_material || item.material || '', qty: String(item.qty1 || item.qty || '')
      })),
      tests: (labComplaintDetails.test_results || []).map((item) => ({
        method: item.method || '', standard: '', result: item.result || ''
      })),
      remarks: `Complaint: ${labComplaintDetails.complaint || ''}\n\nObservation: ${labComplaintDetails.observation || ''}`,
      image_references: labComplaintDetails.image_references || []
    };
    
    // Set active product scope in session
    const activeProd = selectedLabComplaint.product_name || labComplaintDetails.product_name;
    if (activeProd) {
      sessionStorage.setItem('product_name', activeProd);
    }
    
    sessionStorage.setItem('cms_context', 'complaint_repair');
    sessionStorage.setItem('complaint_origin_info', JSON.stringify({ product_name: selectedLabComplaint.product_name, batch_no: selectedLabComplaint.batch_no }));
    sessionStorage.setItem('complaint_data_to_load_in_cms', JSON.stringify(cmsDataToLoad));
    
    if (labComplaintDetails.full_bpbs_data) {
      sessionStorage.setItem('bpbs_data_to_load_in_cms', JSON.stringify(labComplaintDetails.full_bpbs_data));
    } else {
      sessionStorage.removeItem('bpbs_data_to_load_in_cms');
    }

    onChangeView('lab_formulations');
    onShowToast('Recipe repair workspace loaded in CMS!', 'success');
  };

  // --------------------------------------------------------------------------
  // REPAIRED FORMULATIONS
  // --------------------------------------------------------------------------
  const loadRepairedFormulations = async () => {
    setLoadingRepaired(true);
    const [success, data] = await RepairedFormulationsAPI.listBatchesWithTrialsGlobal();
    setLoadingRepaired(false);
    if (success && Array.isArray(data)) {
      setRepairedBatches(data); setRepairedCurrentPage(1); setRepairedPageInput('1');
      setSelectedRepairedBatch(null); setTrialsList([]); setRepairedViewMode('list');
    } else { onShowToast(`Failed to load repaired formulations: ${data}`, 'error'); }
  };

  const handleSelectRepairedBatch = async (batch: ComplaintBoardBatch) => {
    setSelectedRepairedBatch(batch); setLoadingTrials(true); setTrialsList([]); setActiveTrialIdx(0);
    const [success, data] = await RepairedFormulationsAPI.getTrialsForBatch(batch.product_name, batch.batch_no);
    setLoadingTrials(false);
    if (success && Array.isArray(data)) { setTrialsList(data); setRepairedViewMode('trials'); }
    else onShowToast(`Failed to fetch trials for ${batch.batch_no}: ${data}`, 'error');
  };

  const handleBackToRepairedList = () => {
    setRepairedViewMode('list'); setSelectedRepairedBatch(null); setTrialsList([]); setActiveTrialIdx(0);
  };

  // Parse modification_details for repaired batch & remarks
  const parseModificationDetails = (modDetails: string) => {
    let repairedBatchNo = 'N/A';
    let remarks = '';
    if (!modDetails) return { repairedBatchNo, remarks };
    if (modDetails.includes('Batch:')) {
      try {
        const batchIdx = modDetails.indexOf('Batch:');
        const afterBatch = modDetails.slice(batchIdx + 'Batch:'.length);
        if (afterBatch.includes('|')) {
          const pipeIdx = afterBatch.indexOf('|');
          repairedBatchNo = afterBatch.slice(0, pipeIdx).trim();
          remarks = afterBatch.slice(pipeIdx + 1).trim();
        } else {
          repairedBatchNo = afterBatch.trim();
        }
      } catch { repairedBatchNo = modDetails; }
    } else if (modDetails.includes(':')) {
      try {
        const colonIdx = modDetails.indexOf(':');
        const rest = modDetails.slice(colonIdx + 1).trim();
        if (rest) { repairedBatchNo = rest; }
      } catch { repairedBatchNo = modDetails; }
    } else if (modDetails.length < 30) {
      repairedBatchNo = modDetails;
    }
    return { repairedBatchNo, remarks };
  };

  // --------------------------------------------------------------------------
  // RESOLVED COMPLAINTS
  // --------------------------------------------------------------------------
  const loadResolvedComplaints = async (search?: string) => {
    setLoadingResolved(true);
    const [success, data] = await ComplaintResolutionAPI.listResolved(search);
    setLoadingResolved(false);
    if (success && Array.isArray(data)) {
      setResolvedBatches(data); setResolvedCurrentPage(1); setResolvedPageInput('1');
    } else { onShowToast(`Failed to load resolved complaints: ${data}`, 'error'); }
  };

  const handleOpenResolvedDetail = async (batchNo: string) => {
    setSelectedResolvedBatch(batchNo); setLoadingResolvedDetail(true); setResolvedDetails(null);
    const [success, data] = await ComplaintResolutionAPI.getResolvedDetails(batchNo);
    setLoadingResolvedDetail(false);
    if (success && typeof data !== 'string') setResolvedDetails(data as ResolvedComplaintDetailData);
    else onShowToast(`Failed to load details for ${batchNo}: ${data}`, 'error');
  };

  // --------------------------------------------------------------------------
  // EFFECTS (placed after callbacks to avoid forward declaration access)
  // --------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeSubView === 'complaints_lab') void loadLabComplaints();
      else if (activeSubView === 'repaired_formulations') void loadRepairedFormulations();
      else if (activeSubView === 'resolved_complaints') void loadResolvedComplaints();
    });
    return () => { cancelled = true; };
  }, [activeSubView]);

  // Debounced Batch Search for Complaint Registration
  const imagePreviewsRef = useRef<string[]>([]);
  useEffect(() => {
    imagePreviewsRef.current = imagePreviews;
  }, [imagePreviews]);
  useEffect(() => {
    return () => {
      imagePreviewsRef.current.forEach(p => URL.revokeObjectURL(p));
    };
  }, []);

  useEffect(() => {
    if (bypassMasterCheck) return;
    const trimmed = batchNo.trim();
    if (!trimmed) {
      let cancelled = false;
      Promise.resolve().then(() => {
        if (!cancelled) {
          setBatchRefData(null);
          setFoundProductDb('');
          lastSearchedBatchNo.current = '';
        }
      });
      return () => { cancelled = true; };
    }
    if (trimmed === lastSearchedBatchNo.current) return;

    const timer = setTimeout(() => {
      lastSearchedBatchNo.current = trimmed;
      void handleBatchSearch();
    }, 800); // 800ms debounce
    return () => clearTimeout(timer);
  }, [batchNo, bypassMasterCheck]);

  // --------------------------------------------------------------------------
  // PAGINATION HELPERS
  // --------------------------------------------------------------------------
  const filteredLabBatches = labBatches.filter(b => 
    normalizeBatchNo(b.batch_no).includes(normalizeBatchNo(labSearchTerm))
  );
  const labTotalPages = Math.max(1, Math.ceil(filteredLabBatches.length / PAGE_SIZE));
  const paginatedLabBatches = filteredLabBatches.slice((labCurrentPage - 1) * PAGE_SIZE, labCurrentPage * PAGE_SIZE);

  const filteredRepairedBatches = repairedBatches.filter(b => 
    normalizeBatchNo(b.batch_no).includes(normalizeBatchNo(repairedSearchTerm))
  );
  const repairedTotalPages = Math.max(1, Math.ceil(filteredRepairedBatches.length / PAGE_SIZE));
  const paginatedRepairedBatches = filteredRepairedBatches.slice((repairedCurrentPage - 1) * PAGE_SIZE, repairedCurrentPage * PAGE_SIZE);

  const filteredResolvedBatches = resolvedBatches.filter(b => 
    normalizeBatchNo(b).includes(normalizeBatchNo(resolvedSearchTerm))
  );
  const resolvedTotalPages = Math.max(1, Math.ceil(filteredResolvedBatches.length / PAGE_SIZE));
  const paginatedResolvedBatches = filteredResolvedBatches.slice((resolvedCurrentPage - 1) * PAGE_SIZE, resolvedCurrentPage * PAGE_SIZE);

  const handleLabGoPage = () => {
    const n = parseInt(labPageInput);
    if (!isNaN(n) && n >= 1 && n <= labTotalPages) setLabCurrentPage(n);
  };
  const handleRepairedGoPage = () => {
    const n = parseInt(repairedPageInput);
    if (!isNaN(n) && n >= 1 && n <= repairedTotalPages) setRepairedCurrentPage(n);
  };
  const handleResolvedGoPage = () => {
    const n = parseInt(resolvedPageInput);
    if (!isNaN(n) && n >= 1 && n <= resolvedTotalPages) setResolvedCurrentPage(n);
  };



  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: 'calc(100vh - 120px)', overflowY: 'auto', padding: '24px', boxSizing: 'border-box' }}>

      {/* =================== SUBVIEW 1: COMPLAINT REGISTRATION =================== */}
      {activeSubView === 'complaints' && (
        <ComplaintRegistrationForm
          productNameUi={productNameUi}
          setProductNameUi={setProductNameUi}
          customerName={customerName}
          setCustomerName={setCustomerName}
          batchNo={batchNo}
          setBatchNo={setBatchNo}
          initialObservation={initialObservation}
          setInitialObservation={setInitialObservation}
          complaintDetails={complaintDetails}
          setComplaintDetails={setComplaintDetails}
          customerFormulation={customerFormulation}
          setCustomerFormulation={setCustomerFormulation}
          imagePreviews={imagePreviews}
          handleImageChange={handleImageChange}
          removeImage={removeImage}
          onViewImage={(url) => setLightboxImage(url)}
          saving={saving}
          handleSaveComplaint={handleSaveComplaint}
          clearRegistrationForm={clearRegistrationForm}
          moving={moving}
          handleMoveToLab={handleMoveToLab}
          openLogsModal={openLogsModal}
          foundProductDb={foundProductDb}
          batchRefData={batchRefData}
          handleBatchSearch={handleBatchSearch}
          bypassMasterCheck={bypassMasterCheck}
          setBypassMasterCheck={setBypassMasterCheck}
        />
      )}

      {/* =================== SUBVIEW 2: LAB COMPLAINTS BOARD =================== */}
      {activeSubView === 'complaints_lab' && (
        <LabComplaintsBoard
          labSearchTerm={labSearchTerm}
          setLabSearchTerm={setLabSearchTerm}
          labCurrentPage={labCurrentPage}
          setLabCurrentPage={setLabCurrentPage}
          labPageInput={labPageInput}
          setLabPageInput={setLabPageInput}
          labTotalPages={labTotalPages}
          handleLabGoPage={handleLabGoPage}
          loadLabComplaints={loadLabComplaints}
          loadingLab={loadingLab}
          paginatedLabBatches={paginatedLabBatches}
          handleOpenLabDetail={handleOpenLabDetail}
        />
      )}

      {/* =================== SUBVIEW 3: REPAIRED FORMULATIONS =================== */}
      {activeSubView === 'repaired_formulations' && (
        <RepairedFormulationsBoard
          repairedViewMode={repairedViewMode}
          selectedRepairedBatch={selectedRepairedBatch}
          handleBackToRepairedList={handleBackToRepairedList}
          repairedSearchTerm={repairedSearchTerm}
          setRepairedSearchTerm={setRepairedSearchTerm}
          repairedCurrentPage={repairedCurrentPage}
          setRepairedCurrentPage={setRepairedCurrentPage}
          repairedPageInput={repairedPageInput}
          setRepairedPageInput={setRepairedPageInput}
          repairedTotalPages={repairedTotalPages}
          handleRepairedGoPage={handleRepairedGoPage}
          loadRepairedFormulations={loadRepairedFormulations}
          loadingRepaired={loadingRepaired}
          paginatedRepairedBatches={paginatedRepairedBatches}
          handleSelectRepairedBatch={handleSelectRepairedBatch}
          loadingTrials={loadingTrials}
          trialsList={trialsList}
          activeTrialIdx={activeTrialIdx}
          setActiveTrialIdx={setActiveTrialIdx}
          parseModificationDetails={parseModificationDetails}
        />
      )}

      {/* =================== SUBVIEW 4: RESOLVED COMPLAINTS =================== */}
      {activeSubView === 'resolved_complaints' && (
        <ResolvedComplaintsBoard
          resolvedSearchTerm={resolvedSearchTerm}
          setResolvedSearchTerm={setResolvedSearchTerm}
          resolvedCurrentPage={resolvedCurrentPage}
          setResolvedCurrentPage={setResolvedCurrentPage}
          resolvedPageInput={resolvedPageInput}
          setResolvedPageInput={setResolvedPageInput}
          resolvedTotalPages={resolvedTotalPages}
          handleResolvedGoPage={handleResolvedGoPage}
          loadResolvedComplaints={loadResolvedComplaints}
          loadingResolved={loadingResolved}
          paginatedResolvedBatches={paginatedResolvedBatches}
          handleOpenResolvedDetail={handleOpenResolvedDetail}
        />
      )}

      {/* =================== MODAL 1: COMPLAINT LOGS =================== */}
      <ComplaintLogsModal
        showLogsModal={showLogsModal}
        selectedLogDetail={selectedLogDetail}
        setSelectedLogDetail={setSelectedLogDetail}
        onClose={() => { setIsEditingLog(false); if (selectedLogDetail) setSelectedLogDetail(null); else setShowLogsModal(false); }}
        isEditingLog={isEditingLog}
        setIsEditingLog={setIsEditingLog}
        editCustomerName={editCustomerName}
        setEditCustomerName={setEditCustomerName}
        editProductName={editProductName}
        editBatchNo={editBatchNo}
        setEditBatchNo={setEditBatchNo}
        editStatus={editStatus}
        setEditStatus={setEditStatus}
        editComplaintText={editComplaintText}
        setEditComplaintText={setEditComplaintText}
        editObservationText={editObservationText}
        setEditObservationText={setEditObservationText}
        updatingLog={updatingLog}
        onUpdateLog={handleUpdateLog}
        startEditLog={startEditLog}
        handleDeleteLog={handleDeleteLog}
        logsSearchTerm={logsSearchTerm}
        setLogsSearchTerm={setLogsSearchTerm}
        logsDateFilter={logsDateFilter}
        setLogsDateFilter={setLogsDateFilter}
        onSearchLogs={handleSearchLogs}
        onClearLogsFilters={clearLogsFilters}
        loadingLogs={loadingLogs}
        logsList={logsList}
        parseJsonField={parseJsonField}
      />

      {/* =================== MODAL 2: LAB COMPLAINT DETAIL =================== */}
      <LabComplaintDetailsModal
        selectedLabComplaint={selectedLabComplaint}
        labComplaintDetails={labComplaintDetails}
        loadingLabDetail={loadingLabDetail}
        showModalImages={showModalImages}
        setShowModalImages={setShowModalImages}
        solving={solving}
        onClose={() => { setSelectedLabComplaint(null); setLabComplaintDetails(null); setShowModalImages(false); }}
        onViewImage={(url) => setLightboxImage(url)}
        onModify={handleModifyComplaint}
        onSolve={handleSolveComplaint}
      />

      {/* =================== MODAL 3: RESOLVED COMPLAINT DETAIL =================== */}
      <ResolvedComplaintModal
        selectedResolvedBatch={selectedResolvedBatch}
        resolvedDetails={resolvedDetails}
        loadingResolvedDetail={loadingResolvedDetail}
        onClose={() => { setSelectedResolvedBatch(null); setResolvedDetails(null); }}
      />

      {/* =================== LIGHTBOX =================== */}
      <ImageLightboxModal
        lightboxImage={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
      {confirmModalElement}
    </div>
  );
};
