import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Check,
  Download,
  FileCode2,
  Filter,
  PieChart,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ManageEngineSdpDateRangePreset,
  SdpDepartmentInvolvementReportPayload,
  SdpDeptBreakdownCount,
  SdpDeptInvolvementTicketCompact,
} from '../types';
import { FieldInfoTooltip } from './common/FieldInfoTooltip';
import {
  ManageEngineSdpRelatedTicketsModal,
  SdpRelatedTicketsModalDescriptor,
} from './ManageEngineSdpRelatedTicketsModal';
import { getManageEngineSdpSessionBucket } from '../utils/manageEngineSdpSessionStore';

interface ManageEngineSdpDepartmentInvolvementTabProps {
  report: SdpDepartmentInvolvementReportPayload | null;
  loading: boolean;
  error: string | null;
  isLightMode: boolean;
  isEn: boolean;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateField: 'created' | 'lastResponse';
  dateFrom: string;
  dateTo: string;
  onChangeDateRange: (patch: {
    dateRangePreset?: ManageEngineSdpDateRangePreset;
    dateField?: 'created' | 'lastResponse';
    dateFrom?: string;
    dateTo?: string;
  }) => void;
  onRefresh: (force?: boolean) => void;
  onOpenTicketById: (ticketId: string) => void;
  onInspectRequesterHistory?: (requesterQuery: string) => void;
  sessionUserKey?: string;
}

const UNSPECIFIED_DEPT_TOKEN = '__unspecified_department__';

const QUICK_WINDOWS: Array<{
  id: ManageEngineSdpDateRangePreset;
  fa: string;
  en: string;
}> = [
  { id: '30d', fa: '۱ ماه گذشته', en: '1 Month' },
  { id: '60d', fa: '۲ ماه گذشته', en: '2 Months' },
  { id: '90d', fa: '۳ ماه گذشته', en: '3 Months' },
  { id: '180d', fa: '۶ ماه گذشته', en: '6 Months' },
  { id: '270d', fa: '۹ ماه گذشته', en: '9 Months' },
  { id: '1y', fa: '۱ سال گذشته', en: '1 Year' },
  { id: '2y', fa: '۲ سال گذشته', en: '2 Years' },
  { id: 'custom', fa: 'تاریخ دلخواه', en: 'Custom Range' },
];

const DEPT_PALETTE = [
  '#0d9488',
  '#0284c7',
  '#6366f1',
  '#d97706',
  '#059669',
  '#e11d48',
  '#7c3aed',
  '#ea580c',
  '#0891b2',
  '#4f46e5',
];

function escapeHtmlSafe(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCellSafe(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export const ManageEngineSdpDepartmentInvolvementTab: React.FC<
  ManageEngineSdpDepartmentInvolvementTabProps
> = ({
  report,
  loading,
  error,
  isLightMode,
  isEn,
  dateRangePreset,
  dateField,
  dateFrom,
  dateTo,
  onChangeDateRange,
  onRefresh,
  onOpenTicketById,
  onInspectRequesterHistory,
  sessionUserKey = 'default',
}) => {
  const sessionBucket = getManageEngineSdpSessionBucket(sessionUserKey);
  const uiSession = sessionBucket.deptInvolvementUi;

  const [selectedTechNames, setSelectedTechNames] = useState<string[]>(
    () => uiSession.selectedTechNames
  );
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>(
    () => uiSession.selectedDepartments
  );
  const [techSearch, setTechSearch] = useState(() => uiSession.techSearch);
  const [deptSearch, setDeptSearch] = useState(() => uiSession.deptSearch);
  const [deptTableSearch, setDeptTableSearch] = useState(() => uiSession.deptTableSearch);
  const [topReqScope, setTopReqScope] = useState<'all' | 'selected_depts'>(
    () => uiSession.topReqScope
  );
  const [topRequesterLimit, setTopRequesterLimit] = useState<number>(
    () => uiSession.topRequesterLimit
  );
  const [issuesScope, setIssuesScope] = useState<'scope' | 'top10'>(
    () => uiSession.issuesScope
  );
  const [expandedTechKey, setExpandedTechKey] = useState<string | null>(
    () => uiSession.expandedTechKey
  );
  const [activeRelatedModal, setActiveRelatedModal] =
    useState<SdpRelatedTicketsModalDescriptor | null>(null);

  useEffect(() => {
    sessionBucket.deptInvolvementUi = {
      selectedTechNames,
      selectedDepartments,
      techSearch,
      deptSearch,
      deptTableSearch,
      topReqScope,
      topRequesterLimit,
      issuesScope,
      expandedTechKey,
    };
  }, [
    sessionBucket,
    selectedTechNames,
    selectedDepartments,
    techSearch,
    deptSearch,
    deptTableSearch,
    topReqScope,
    topRequesterLimit,
    issuesScope,
    expandedTechKey,
  ]);

  const surfaceBg = isLightMode
    ? 'bg-white border-slate-200'
    : 'bg-slate-900/95 border-slate-800';
  const subSurfaceBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800';
  const inputCls = isLightMode
    ? 'bg-white border border-slate-300 text-slate-900 focus:border-teal-500 outline-none'
    : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500 outline-none';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const fmt = (n: number, decimals = 0) =>
    n.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  const formatDeptLabel = (dept: string, isUnspecified?: boolean) => {
    if (isUnspecified || dept === UNSPECIFIED_DEPT_TOKEN) {
      return isEn ? 'Unspecified Department' : 'دپارتمان ثبت‌نشده';
    }
    return dept;
  };

  const formatTechLabel = (name: string, isUnassigned?: boolean) => {
    if (isUnassigned) {
      return isEn ? 'Unassigned' : 'بدون کارشناس';
    }
    return name;
  };

  const allTechnicians = useMemo(() => {
    if (!report) return [];
    return report.technicians.filter((t) => !t.isUnassigned);
  }, [report]);

  const filteredTechOptions = useMemo(() => {
    const q = techSearch.trim().toLowerCase();
    if (!q) return allTechnicians;
    return allTechnicians.filter((t) => t.technicianName.toLowerCase().includes(q));
  }, [allTechnicians, techSearch]);

  const allDeptOptions = useMemo(() => {
    if (!report) return [];
    return report.departments;
  }, [report]);

  const filteredDeptOptions = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return allDeptOptions;
    return allDeptOptions.filter((d) =>
      formatDeptLabel(d.name, d.isUnspecified).toLowerCase().includes(q)
    );
  }, [allDeptOptions, deptSearch, isEn]);

  const toggleTech = (name: string) => {
    setSelectedTechNames((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const toggleDept = (deptName: string) => {
    setSelectedDepartments((prev) =>
      prev.includes(deptName) ? prev.filter((x) => x !== deptName) : [...prev, deptName]
    );
  };

  const openTechResolvedTicketsModal = (
    techName: string,
    isUnassigned: boolean,
    specificDept?: string
  ) => {
    if (!report) return;
    const deptSet = specificDept
      ? new Set([specificDept])
      : selectedDepartments.length > 0
      ? new Set(selectedDepartments)
      : null;

    const matching = report.tickets.filter((tk) => {
      if (!tk.isClosed) return false;
      if (isUnassigned) {
        if (!tk.isUnassigned) return false;
      } else if (tk.technicianName !== techName) {
        return false;
      }
      if (deptSet && !deptSet.has(tk.department)) return false;
      return true;
    });

    const techDisplay = formatTechLabel(techName, isUnassigned);
    const deptText = specificDept
      ? formatDeptLabel(specificDept, specificDept === UNSPECIFIED_DEPT_TOKEN)
      : selectedDepartments.length > 0
      ? selectedDepartments
          .map((d) => formatDeptLabel(d, d === UNSPECIFIED_DEPT_TOKEN))
          .join('، ')
      : isEn
      ? 'All Departments'
      : 'همه دپارتمان‌ها';

    setActiveRelatedModal({
      id: `tech_${techName}_${specificDept || 'scope'}`,
      titleEn: `Resolved Tickets — ${techDisplay}`,
      titleFa: `تیکت‌های حل‌شده توسط ${techDisplay}`,
      subtitleEn: `Departments: ${deptText} · ${matching.length} resolved ticket(s)`,
      subtitleFa: `دپارتمان: ${deptText} · ${fmt(matching.length)} تیکت حل‌شده`,
      tickets: matching,
    });
  };

  const openDepartmentTicketsModal = (deptName: string, isUnspecified?: boolean) => {
    if (!report) return;
    const matching = report.tickets.filter((tk) => tk.department === deptName);
    const label = formatDeptLabel(deptName, isUnspecified);
    setActiveRelatedModal({
      id: `dept_${deptName}`,
      titleEn: `Department Tickets — ${label}`,
      titleFa: `تمامی تیکت‌های دپارتمان ${label}`,
      subtitleEn: `${matching.length} ticket(s) submitted in the active timeframe`,
      subtitleFa: `${fmt(matching.length)} تیکت ثبت‌شده توسط این دپارتمان در بازه زمانی انتخاب‌شده`,
      tickets: matching,
    });
  };

  const openRequesterTicketsModal = (requesterKey: string, requesterName: string) => {
    if (!report) return;
    const matching = scopedTicketsForRequesters.filter(
      (tk) => tk.requesterKey === requesterKey
    );
    setActiveRelatedModal({
      id: `req_${requesterKey}`,
      titleEn: `Tickets Submitted by ${requesterName}`,
      titleFa: `تمامی تیکت‌های ثبت‌شده توسط ${requesterName}`,
      subtitleEn: `${matching.length} ticket(s) in the active scope`,
      subtitleFa: `${fmt(matching.length)} تیکت ثبت‌شده توسط این کاربر در محدوده جدول`,
      tickets: matching,
    });
  };

  const openTagTicketsModal = (tagName: string) => {
    if (!report) return;
    const topKeys = new Set(top10Requesters.map((r) => r.requesterKey));
    const base =
      issuesScope === 'top10'
        ? scopedTicketsForRequesters.filter((tk) => topKeys.has(tk.requesterKey))
        : scopedTicketsForRequesters;
    const tagLower = tagName.toLowerCase();
    const matching = base.filter((tk) =>
      tk.tags.some((t) => t.toLowerCase() === tagLower)
    );
    setActiveRelatedModal({
      id: `tag_${tagName}`,
      titleEn: `Access Follow-Up Tag — ${tagName}`,
      titleFa: `تمامی تیکت‌های با تگ پیگیری دسترسی: ${tagName}`,
      subtitleEn: `${matching.length} matching ticket(s)`,
      subtitleFa: `${fmt(matching.length)} تیکت دارای تگ «${tagName}»`,
      tickets: matching,
    });
  };

  // Compute interactive Technician x Department Involvement rows from real live tickets
  const involvementRows = useMemo(() => {
    if (!report) return [];
    const techFilterSet = new Set(selectedTechNames);
    const deptFilterSet = new Set(selectedDepartments);

    const visibleTechs =
      techFilterSet.size > 0
        ? report.technicians.filter((t) => techFilterSet.has(t.technicianName))
        : report.technicians.filter((t) => !t.isUnassigned);

    return visibleTechs.map((t) => {
      const selectedBreakdown =
        deptFilterSet.size > 0
          ? t.departmentBreakdown.filter((d) => deptFilterSet.has(d.department))
          : t.departmentBreakdown;

      const resolvedInSelectedDepts =
        deptFilterSet.size > 0
          ? selectedBreakdown.reduce((sum, d) => sum + d.resolvedCount, 0)
          : t.totalResolvedCount;

      const assignedInSelectedDepts =
        deptFilterSet.size > 0
          ? selectedBreakdown.reduce((sum, d) => sum + d.assignedTotalCount, 0)
          : t.totalAssignedCount;

      const involvementPct =
        t.totalResolvedCount > 0
          ? Math.round((resolvedInSelectedDepts / t.totalResolvedCount) * 1000) / 10
          : 0;

      const selectedTicketsIds =
        deptFilterSet.size > 0
          ? Array.from(new Set(selectedBreakdown.flatMap((d) => d.ticketIds)))
          : t.resolvedTicketIds;

      return {
        ...t,
        selectedBreakdown,
        resolvedInSelectedDepts,
        assignedInSelectedDepts,
        involvementPct,
        selectedTicketsIds,
      };
    });
  }, [report, selectedTechNames, selectedDepartments]);

  const combinedTeamInvolvement = useMemo(() => {
    const totalResolved = involvementRows.reduce((s, r) => s + r.totalResolvedCount, 0);
    const resolvedSelected = involvementRows.reduce((s, r) => s + r.resolvedInSelectedDepts, 0);
    const pctVal =
      totalResolved > 0 ? Math.round((resolvedSelected / totalResolved) * 1000) / 10 : 0;
    return { totalResolved, resolvedSelected, pct: pctVal };
  }, [involvementRows]);

  // Department Matrix Columns: show all selected departments OR every single department in report (no slice cap)
  const [matrixDeptFilter, setMatrixDeptFilter] = useState('');
  const matrixDepartments = useMemo(() => {
    if (!report) return [];
    const base =
      selectedDepartments.length > 0
        ? report.departments.filter((d) => selectedDepartments.includes(d.name))
        : report.departments;
    const q = matrixDeptFilter.trim().toLowerCase();
    if (!q) return base;
    return base.filter((d) =>
      formatDeptLabel(d.name, d.isUnspecified).toLowerCase().includes(q)
    );
  }, [report, selectedDepartments, matrixDeptFilter, isEn]);

  // Department Ticket Volumes Table (with search filter)
  const displayedDeptVolumes = useMemo(() => {
    if (!report) return [];
    const q = deptTableSearch.trim().toLowerCase();
    if (!q) return report.departmentVolumes;
    return report.departmentVolumes.filter((d) =>
      formatDeptLabel(d.department, d.isUnspecified).toLowerCase().includes(q)
    );
  }, [report, deptTableSearch, isEn]);

  // Matrix row sums (across visible dept columns) + per-department column sums + grand totals
  const matrixTotals = useMemo(() => {
    const byRow = new Map<
      string,
      { rowPctSum: number; rowResolvedCount: number }
    >();
    const colAccum = new Map<
      string,
      { colPctSum: number; colResolvedCount: number }
    >();
    for (const md of matrixDepartments) {
      colAccum.set(md.name, { colPctSum: 0, colResolvedCount: 0 });
    }

    let grandTotalResolved = 0;
    let grandMatrixResolved = 0;
    let grandPctSumRaw = 0;

    for (const row of involvementRows) {
      grandTotalResolved += row.totalResolvedCount;
      const byDept = new Map<string, SdpDeptBreakdownCount>(
        row.departmentBreakdown.map((d) => [d.department, d])
      );
      let rowPctSumRaw = 0;
      let rowResolvedCount = 0;
      for (const md of matrixDepartments) {
        const hit = byDept.get(md.name);
        const pctVal = hit?.resolvedPct || 0;
        const cntVal = hit?.resolvedCount || 0;
        rowPctSumRaw += pctVal;
        rowResolvedCount += cntVal;
        const acc = colAccum.get(md.name);
        if (acc) {
          acc.colPctSum += pctVal;
          acc.colResolvedCount += cntVal;
        }
      }
      const rowKey = row.technicianId || row.technicianName;
      byRow.set(rowKey, {
        rowPctSum: Math.round(rowPctSumRaw * 10) / 10,
        rowResolvedCount,
      });
      grandMatrixResolved += rowResolvedCount;
      grandPctSumRaw += rowPctSumRaw;
    }

    const byDept = new Map<
      string,
      { colPctSum: number; colResolvedCount: number; teamSharePct: number }
    >();
    for (const [deptName, acc] of colAccum.entries()) {
      byDept.set(deptName, {
        colPctSum: Math.round(acc.colPctSum * 10) / 10,
        colResolvedCount: acc.colResolvedCount,
        teamSharePct:
          grandTotalResolved > 0
            ? Math.round((acc.colResolvedCount / grandTotalResolved) * 1000) / 10
            : 0,
      });
    }

    return {
      byRow,
      byDept,
      grandTotalResolved,
      grandMatrixResolved,
      grandColPctSum: Math.round(grandPctSumRaw * 10) / 10,
      grandTeamSharePct:
        grandTotalResolved > 0
          ? Math.round((grandMatrixResolved / grandTotalResolved) * 1000) / 10
          : 0,
    };
  }, [involvementRows, matrixDepartments]);

  // Totals row for Submitted Tickets by Department table
  const deptVolumeTotals = useMemo(() => {
    let submitted = 0;
    let shareRaw = 0;
    let resolved = 0;
    let active = 0;
    let requesters = 0;
    for (const d of displayedDeptVolumes) {
      submitted += d.totalSubmittedCount;
      shareRaw += d.sharePct;
      resolved += d.resolvedCount;
      active += d.activeCount;
      requesters += d.uniqueRequestersCount;
    }
    return {
      submitted,
      sharePct: Math.round(shareRaw * 10) / 10,
      resolved,
      active,
      requesters,
    };
  }, [displayedDeptVolumes]);

  // Scoped Tickets for Top 10 Requesters ("all" vs "selected_depts")
  const scopedTicketsForRequesters: SdpDeptInvolvementTicketCompact[] = useMemo(() => {
    if (!report) return [];
    if (topReqScope === 'selected_depts' && selectedDepartments.length > 0) {
      const dSet = new Set(selectedDepartments);
      return report.tickets.filter((tk) => dSet.has(tk.department));
    }
    return report.tickets;
  }, [report, topReqScope, selectedDepartments]);

  // Compute Top-N Requesters live from scoped tickets + their Access Follow-Up tags
  const top10Requesters = useMemo(() => {
    if (!report) return [];
    const applyLimit = <T,>(arr: T[]): T[] =>
      topRequesterLimit > 0 ? arr.slice(0, topRequesterLimit) : arr;

    if (
      (topReqScope === 'all' || selectedDepartments.length === 0) &&
      topRequesterLimit > 0 &&
      topRequesterLimit <= report.topRequestersAll.length
    ) {
      return report.topRequestersAll.slice(0, topRequesterLimit);
    }

    type Agg = {
      requesterKey: string;
      requesterName: string;
      email: string;
      department: string;
      isUnspecifiedDept: boolean;
      totalSubmittedCount: number;
      resolvedCount: number;
      activeCount: number;
      tagCounts: Map<string, { tagName: string; count: number }>;
      catCounts: Map<string, { category: string; count: number }>;
      sampleTicketIds: string[];
    };
    const map = new Map<string, Agg>();
    for (const tk of scopedTicketsForRequesters) {
      if (!tk.requesterName || tk.requesterName === '-') continue;
      let agg = map.get(tk.requesterKey);
      if (!agg) {
        agg = {
          requesterKey: tk.requesterKey,
          requesterName: tk.requesterName,
          email: tk.requesterEmail,
          department: tk.department,
          isUnspecifiedDept: tk.isUnspecifiedDept,
          totalSubmittedCount: 0,
          resolvedCount: 0,
          activeCount: 0,
          tagCounts: new Map(),
          catCounts: new Map(),
          sampleTicketIds: [],
        };
        map.set(tk.requesterKey, agg);
      }
      agg.totalSubmittedCount++;
      if (tk.isClosed) agg.resolvedCount++;
      else agg.activeCount++;
      if (agg.sampleTicketIds.length < 18) agg.sampleTicketIds.push(tk.displayId);
      if (tk.category) {
        const ck = tk.category.toLowerCase();
        const prevC = agg.catCounts.get(ck);
        if (prevC) prevC.count++;
        else agg.catCounts.set(ck, { category: tk.category, count: 1 });
      }
      for (const tg of tk.tags) {
        const k = tg.toLowerCase();
        const prev = agg.tagCounts.get(k);
        if (prev) prev.count++;
        else agg.tagCounts.set(k, { tagName: tg, count: 1 });
      }
    }

    const totalScope = scopedTicketsForRequesters.length || 1;
    const sorted = Array.from(map.values())
      .sort(
        (a, b) =>
          b.totalSubmittedCount - a.totalSubmittedCount ||
          b.resolvedCount - a.resolvedCount ||
          a.requesterName.localeCompare(b.requesterName)
      );

    return applyLimit(sorted).map((r) => {
      const sortedTags = Array.from(r.tagCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
        .map((t) => ({
          tagName: t.tagName,
          color: report.tagColors[t.tagName.toLowerCase()],
          count: t.count,
          sharePct: Math.round((t.count / r.totalSubmittedCount) * 1000) / 10,
        }));
      const topCat =
        Array.from(r.catCounts.values()).sort((a, b) => b.count - a.count)[0]?.category || '';
      return {
        requesterKey: r.requesterKey,
        requesterId: r.requesterKey,
        requesterName: r.requesterName,
        email: r.email,
        department: r.department,
        isUnspecifiedDept: r.isUnspecifiedDept,
        totalSubmittedCount: r.totalSubmittedCount,
        shareOfAllPct: Math.round((r.totalSubmittedCount / totalScope) * 1000) / 10,
        resolvedCount: r.resolvedCount,
        activeCount: r.activeCount,
        topProblemTag: sortedTags[0] || null,
        topTags: sortedTags,
        topCategory: topCat,
        sampleTicketIds: r.sampleTicketIds,
      };
    });
  }, [report, topReqScope, selectedDepartments, scopedTicketsForRequesters, topRequesterLimit]);

  // Access Follow-Up Tags ranking computed for either whole scope or specifically Top 10 Requesters' tickets
  const displayedAccessIssueTags = useMemo(() => {
    if (!report) return [];
    const top10KeySet = new Set(top10Requesters.map((r) => r.requesterKey));
    const sourceTickets =
      issuesScope === 'top10'
        ? scopedTicketsForRequesters.filter((tk) => top10KeySet.has(tk.requesterKey))
        : scopedTicketsForRequesters;

    if (
      issuesScope === 'scope' &&
      (topReqScope === 'all' || selectedDepartments.length === 0)
    ) {
      return report.accessIssueTags;
    }

    type TagAgg = {
      tagName: string;
      ticketIds: Set<string>;
      resolvedCount: number;
      deptCounts: Map<string, { department: string; count: number }>;
      reqCounts: Map<string, { name: string; department: string; count: number }>;
      techCounts: Map<string, { name: string; count: number }>;
      sampleTicketIds: string[];
    };
    const tagMap = new Map<string, TagAgg>();
    let taggedCount = 0;

    for (const tk of sourceTickets) {
      if (tk.tags.length > 0) taggedCount++;
      const seen = new Set<string>();
      for (const tg of tk.tags) {
        const k = tg.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        let entry = tagMap.get(k);
        if (!entry) {
          entry = {
            tagName: tg,
            ticketIds: new Set(),
            resolvedCount: 0,
            deptCounts: new Map(),
            reqCounts: new Map(),
            techCounts: new Map(),
            sampleTicketIds: [],
          };
          tagMap.set(k, entry);
        }
        if (!entry.ticketIds.has(tk.id)) {
          entry.ticketIds.add(tk.id);
          if (tk.isClosed) entry.resolvedCount++;
          if (entry.sampleTicketIds.length < 24) entry.sampleTicketIds.push(tk.displayId);

          const dk = tk.department.toLowerCase();
          const prevD = entry.deptCounts.get(dk);
          if (prevD) prevD.count++;
          else entry.deptCounts.set(dk, { department: tk.department, count: 1 });

          const prevR = entry.reqCounts.get(tk.requesterKey);
          if (prevR) prevR.count++;
          else
            entry.reqCounts.set(tk.requesterKey, {
              name: tk.requesterName,
              department: tk.department,
              count: 1,
            });

          if (!tk.isUnassigned) {
            const tkKey = tk.technicianName.toLowerCase();
            const prevT = entry.techCounts.get(tkKey);
            if (prevT) prevT.count++;
            else entry.techCounts.set(tkKey, { name: tk.technicianName, count: 1 });
          }
        }
      }
    }

    const totalScope = sourceTickets.length || 1;
    const totalTagged = taggedCount || 1;
    return Array.from(tagMap.values())
      .map((t) => ({
        tagName: t.tagName,
        color: report.tagColors[t.tagName.toLowerCase()],
        totalCount: t.ticketIds.size,
        shareOfAllTicketsPct: Math.round((t.ticketIds.size / totalScope) * 1000) / 10,
        shareOfTaggedTicketsPct: Math.round((t.ticketIds.size / totalTagged) * 1000) / 10,
        resolvedCount: t.resolvedCount,
        topDepartments: Array.from(t.deptCounts.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 4),
        topRequesters: Array.from(t.reqCounts.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 4)
          .map((x) => ({ requesterName: x.name, department: x.department, count: x.count })),
        topTechnicians: Array.from(t.techCounts.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 4)
          .map((x) => ({ technicianName: x.name, count: x.count })),
        sampleTicketIds: t.sampleTicketIds,
      }))
      .sort((a, b) => b.totalCount - a.totalCount || a.tagName.localeCompare(b.tagName));
  }, [report, issuesScope, topReqScope, selectedDepartments, scopedTicketsForRequesters, top10Requesters]);

  // CSV Download Handler
  const handleDownloadCsv = () => {
    if (!report) return;
    const lines: string[] = [];
    lines.push(
      [
        isEn ? 'Section' : 'بخش',
        isEn ? 'Name / Technician' : 'نام / کارشناس',
        isEn ? 'Department' : 'دپارتمان',
        isEn ? 'Total / Assigned' : 'کل',
        isEn ? 'Resolved / Selected Depts' : 'حل‌شده / دپارتمان منتخب',
        isEn ? 'Involvement / Share %' : 'درصد درگیری / سهم ٪',
        isEn ? 'Primary Access Follow-Up Tag' : 'بیشترین مشکل (پیگیری دسترسی)',
      ]
        .map(escapeCsvCellSafe)
        .join(',')
    );

    const deptLabelSummary =
      selectedDepartments.length > 0
        ? selectedDepartments
            .map((d) => formatDeptLabel(d, d === UNSPECIFIED_DEPT_TOKEN))
            .join(' | ')
        : isEn
        ? 'All Departments'
        : 'همه دپارتمان‌ها';

    for (const r of involvementRows) {
      lines.push(
        [
          isEn ? 'Staff Involvement' : 'درصد درگیری نیرو',
          r.technicianName,
          deptLabelSummary,
          r.totalResolvedCount,
          r.resolvedInSelectedDepts,
          `${r.involvementPct}%`,
          r.selectedBreakdown
            .slice(0, 4)
            .map(
              (d) =>
                `${formatDeptLabel(d.department, d.isUnspecified)}: ${d.resolvedCount} (${d.resolvedPct}%)`
            )
            .join(' | '),
        ]
          .map(escapeCsvCellSafe)
          .join(',')
      );
    }

    for (const d of report.departmentVolumes) {
      lines.push(
        [
          isEn ? 'Department Volume' : 'آمار تیکت دپارتمان',
          formatDeptLabel(d.department, d.isUnspecified),
          formatDeptLabel(d.department, d.isUnspecified),
          d.totalSubmittedCount,
          d.resolvedCount,
          `${d.sharePct}%`,
          d.topTags[0] ? `${d.topTags[0].tagName} (${d.topTags[0].count})` : '-',
        ]
          .map(escapeCsvCellSafe)
          .join(',')
      );
    }

    for (const req of top10Requesters) {
      lines.push(
        [
          isEn
            ? `Top ${topRequesterLimit > 0 ? topRequesterLimit : 'All'} Requesters`
            : topRequesterLimit > 0
            ? `${fmt(topRequesterLimit)} کاربر پرتیکت`
            : 'همه کاربران پرتیکت',
          req.requesterName,
          formatDeptLabel(req.department, req.isUnspecifiedDept),
          req.totalSubmittedCount,
          req.resolvedCount,
          `${req.shareOfAllPct}%`,
          req.topProblemTag
            ? `${req.topProblemTag.tagName} (${req.topProblemTag.count} / ${req.topProblemTag.sharePct}%)`
            : req.topCategory || '-',
        ]
          .map(escapeCsvCellSafe)
          .join(',')
      );
    }

    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sdp-department-involvement-${dateRangePreset}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Dedicated Full Matrix CSV Download (all departments as columns + row sum & column totals)
  const handleDownloadMatrixCsv = () => {
    if (!report || matrixDepartments.length === 0) return;
    const header = [
      isEn ? 'Technician' : 'نام نیرو',
      isEn ? 'Total Resolved' : 'کل تیکت حل‌شده',
      ...matrixDepartments.map((md) => formatDeptLabel(md.name, md.isUnspecified)),
      isEn ? 'Row Sum (%)' : 'جمع درصد ستون‌ها',
    ]
      .map(escapeCsvCellSafe)
      .join(',');
    const rows = involvementRows.map((row) => {
      const byDept = new Map<string, SdpDeptBreakdownCount>(
        row.departmentBreakdown.map((d) => [d.department, d])
      );
      const rowKey = row.technicianId || row.technicianName;
      const rowMeta = matrixTotals.byRow.get(rowKey) || { rowPctSum: 0, rowResolvedCount: 0 };
      const cells = [
        formatTechLabel(row.technicianName, row.isUnassigned),
        String(row.totalResolvedCount),
        ...matrixDepartments.map((md) => {
          const hit = byDept.get(md.name);
          return hit && hit.resolvedCount > 0 ? `${hit.resolvedPct}% (${hit.resolvedCount})` : '0%';
        }),
        `${rowMeta.rowPctSum}% (${rowMeta.rowResolvedCount})`,
      ];
      return cells.map(escapeCsvCellSafe).join(',');
    });
    const footerCells = [
      isEn ? 'Column Totals' : 'جمع کل ستون‌ها',
      String(matrixTotals.grandTotalResolved),
      ...matrixDepartments.map((md) => {
        const colMeta = matrixTotals.byDept.get(md.name) || {
          colPctSum: 0,
          colResolvedCount: 0,
          teamSharePct: 0,
        };
        return `${colMeta.colPctSum}% (${colMeta.colResolvedCount})`;
      }),
      `${matrixTotals.grandColPctSum}% (${matrixTotals.grandMatrixResolved})`,
    ];
    const footerRow = footerCells.map(escapeCsvCellSafe).join(',');
    const blob = new Blob([`\uFEFF${[header, ...rows, footerRow].join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sdp-involvement-matrix-${dateRangePreset}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // HTML Report Download Handler
  const handleDownloadHtml = () => {
    if (!report) return;
    const dir = isEn ? 'ltr' : 'rtl';
    const title = isEn
      ? `Department Involvement & Requester Analytics (${report.connector.name})`
      : `گزارش درصد درگیری دپارتمان‌ها و پرتیکت‌ترین کاربران (${report.connector.name})`;

    const selectedDeptSummary =
      selectedDepartments.length > 0
        ? selectedDepartments
            .map((d) => formatDeptLabel(d, d === UNSPECIFIED_DEPT_TOKEN))
            .join('، ')
        : isEn
        ? 'All Departments'
        : 'همه دپارتمان‌ها';

    const techRowsHtml = involvementRows
      .map(
        (r) => `
      <tr>
        <td><strong>${escapeHtmlSafe(r.technicianName)}</strong></td>
        <td class="num">${r.totalResolvedCount}</td>
        <td class="num">${r.resolvedInSelectedDepts}</td>
        <td class="num"><strong>${r.involvementPct}%</strong></td>
        <td>${r.selectedBreakdown
          .slice(0, 5)
          .map(
            (d) =>
              `${escapeHtmlSafe(formatDeptLabel(d.department, d.isUnspecified))}: ${d.resolvedCount} (${d.resolvedPct}%)`
          )
          .join(' · ')}</td>
      </tr>`
      )
      .join('');

    const deptFooterTotalSubmitted = report.departmentVolumes.reduce(
      (s, d) => s + d.totalSubmittedCount,
      0
    );
    const deptFooterTotalShare =
      Math.round(report.departmentVolumes.reduce((s, d) => s + d.sharePct, 0) * 10) / 10;
    const deptFooterTotalResolved = report.departmentVolumes.reduce(
      (s, d) => s + d.resolvedCount,
      0
    );
    const deptFooterTotalActive = report.departmentVolumes.reduce(
      (s, d) => s + d.activeCount,
      0
    );
    const deptFooterTotalRequesters = report.departmentVolumes.reduce(
      (s, d) => s + d.uniqueRequestersCount,
      0
    );

    const deptRowsHtml = report.departmentVolumes
      .map(
        (d) => `
      <tr>
        <td><strong>${escapeHtmlSafe(formatDeptLabel(d.department, d.isUnspecified))}</strong></td>
        <td class="num">${d.totalSubmittedCount}</td>
        <td class="num">${d.sharePct}%</td>
        <td class="num">${d.resolvedCount}</td>
        <td class="num">${d.activeCount}</td>
        <td class="num">${d.uniqueRequestersCount}</td>
        <td>${
          d.topTags[0]
            ? `${escapeHtmlSafe(d.topTags[0].tagName)} (${d.topTags[0].count})`
            : '—'
        }</td>
      </tr>`
      )
      .join('');

    const deptFooterHtml = `
      <tr class="tot">
        <td><strong>${isEn ? `Total (${report.departmentVolumes.length})` : `جمع کل (${report.departmentVolumes.length} دپارتمان)`}</strong></td>
        <td class="num"><strong>${deptFooterTotalSubmitted}</strong></td>
        <td class="num"><strong>${deptFooterTotalShare}%</strong></td>
        <td class="num"><strong>${deptFooterTotalResolved}</strong></td>
        <td class="num"><strong>${deptFooterTotalActive}</strong></td>
        <td class="num"><strong>${deptFooterTotalRequesters}</strong></td>
        <td>—</td>
      </tr>`;

    const reqRowsHtml = top10Requesters
      .map(
        (r, i) => `
      <tr>
        <td class="num">${i + 1}</td>
        <td><strong>${escapeHtmlSafe(r.requesterName)}</strong></td>
        <td>${escapeHtmlSafe(formatDeptLabel(r.department, r.isUnspecifiedDept))}</td>
        <td class="num">${r.totalSubmittedCount}</td>
        <td class="num">${r.shareOfAllPct}%</td>
        <td>${
          r.topProblemTag
            ? `<strong>${escapeHtmlSafe(r.topProblemTag.tagName)}</strong> (${r.topProblemTag.count} · ${r.topProblemTag.sharePct}%)`
            : escapeHtmlSafe(r.topCategory || '—')
        }</td>
      </tr>`
      )
      .join('');

    const matrixHeadersHtml = matrixDepartments
      .map(
        (md) =>
          `<th class="num">${escapeHtmlSafe(formatDeptLabel(md.name, md.isUnspecified))}</th>`
      )
      .join('');

    const matrixRowsHtml = involvementRows
      .map((row) => {
        const byDept = new Map<string, SdpDeptBreakdownCount>(
          row.departmentBreakdown.map((d) => [d.department, d])
        );
        const rowKey = row.technicianId || row.technicianName;
        const rowMeta = matrixTotals.byRow.get(rowKey) || { rowPctSum: 0, rowResolvedCount: 0 };
        const deptCells = matrixDepartments
          .map((md) => {
            const hit = byDept.get(md.name);
            return hit && hit.resolvedCount > 0
              ? `<td class="num"><strong>${hit.resolvedPct}%</strong> (${hit.resolvedCount})</td>`
              : `<td class="num">0%</td>`;
          })
          .join('');
        return `<tr><td><strong>${escapeHtmlSafe(
          formatTechLabel(row.technicianName, row.isUnassigned)
        )}</strong></td><td class="num">${row.totalResolvedCount}</td>${deptCells}<td class="num"><strong>${rowMeta.rowPctSum}%</strong> (${rowMeta.rowResolvedCount})</td></tr>`;
      })
      .join('');

    const matrixFooterHtml = `
      <tr class="tot">
        <td><strong>${isEn ? 'Column Totals' : 'جمع کل ستون‌ها'}</strong></td>
        <td class="num"><strong>${matrixTotals.grandTotalResolved}</strong></td>
        ${matrixDepartments
          .map((md) => {
            const colMeta = matrixTotals.byDept.get(md.name) || {
              colPctSum: 0,
              colResolvedCount: 0,
              teamSharePct: 0,
            };
            return `<td class="num"><strong>${colMeta.colPctSum}%</strong> (${colMeta.colResolvedCount})</td>`;
          })
          .join('')}
        <td class="num"><strong>${matrixTotals.grandColPctSum}%</strong> (${matrixTotals.grandMatrixResolved})</td>
      </tr>`;

    const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlSafe(title)}</title>
<style>
  body { font-family: Tahoma, Arial, sans-serif; background:#f8fafc; color:#0f172a; margin:0; padding:24px; line-height:1.6; }
  .wrap { max-width:1400px; margin:0 auto; background:#fff; border:1px solid #cbd5e1; border-radius:12px; padding:24px; overflow-x:auto; }
  h1 { font-size:20px; margin:0 0 6px 0; }
  h2 { font-size:15px; margin:24px 0 8px 0; border-bottom:1px solid #e2e8f0; padding-bottom:6px; }
  .meta { color:#475569; font-size:12px; margin-bottom:16px; }
  .tbl-wrap { overflow-x:auto; margin-bottom:12px; }
  table { width:100%; border-collapse:collapse; font-size:12px; margin-bottom:12px; }
  th, td { border-bottom:1px solid #e2e8f0; padding:8px 10px; text-align:${isEn ? 'left' : 'right'}; white-space:nowrap; }
  th { background:#f1f5f9; font-weight:700; }
  tr.tot td { background:#f1f5f9; border-top:2px solid #94a3b8; font-weight:700; }
  .num { font-family: monospace; text-align:end; }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHtmlSafe(title)}</h1>
  <div class="meta">${isEn ? 'Scope' : 'محدوده دپارتمان'}: ${escapeHtmlSafe(selectedDeptSummary)} · ${
      isEn ? 'Tickets in Range' : 'تعداد تیکت در بازه'
    }: ${report.inRangeCount} · ${isEn ? 'Resolved' : 'حل‌شده'}: ${report.resolvedCount}</div>
  <h2>${isEn ? 'Technician Involvement (%)' : 'درصد درگیری نیروها در دپارتمان‌ها'}</h2>
  <div class="tbl-wrap"><table><thead><tr><th>${isEn ? 'Technician' : 'نیرو'}</th><th class="num">${
      isEn ? 'Total Resolved' : 'کل حل‌شده'
    }</th><th class="num">${isEn ? 'Selected Depts' : 'دپارتمان منتخب'}</th><th class="num">${
      isEn ? 'Involvement %' : 'درصد درگیری'
    }</th><th>${isEn ? 'Breakdown' : 'تفکیک'}</th></tr></thead><tbody>${techRowsHtml}</tbody></table></div>
  <h2>${isEn ? 'Staff × All Departments Resolution Matrix (%)' : 'ماتریس کامل درصد درگیری نیروها به تفکیک همه دپارتمان‌ها'}</h2>
  <div class="tbl-wrap"><table><thead><tr><th>${isEn ? 'Technician' : 'نیرو'}</th><th class="num">${
      isEn ? 'Resolved' : 'کل حل‌شده'
    }</th>${matrixHeadersHtml}<th class="num">${
      isEn ? 'Row Sum (%)' : 'جمع درصد ستون‌ها'
    }</th></tr></thead><tbody>${matrixRowsHtml}</tbody><tfoot>${matrixFooterHtml}</tfoot></table></div>
  <h2>${isEn ? 'Submitted Tickets by Department' : 'تعداد تیکت ثبت‌شده هر دپارتمان'}</h2>
  <div class="tbl-wrap"><table><thead><tr><th>${isEn ? 'Department' : 'دپارتمان'}</th><th class="num">${
      isEn ? 'Submitted' : 'ثبت‌شده'
    }</th><th class="num">${isEn ? 'Share %' : 'سهم ٪'}</th><th class="num">${
      isEn ? 'Resolved' : 'حل‌شده'
    }</th><th class="num">${isEn ? 'Active' : 'باز'}</th><th class="num">${
      isEn ? 'Requesters' : 'کاربران'
    }</th><th>${
      isEn ? 'Top Access Tag' : 'بیشترین مشکل (پیگیری دسترسی)'
    }</th></tr></thead><tbody>${deptRowsHtml}</tbody><tfoot>${deptFooterHtml}</tfoot></table></div>
  <h2>${
    isEn
      ? `Top ${topRequesterLimit > 0 ? topRequesterLimit : 'All'} Requesters & Primary Problem (Access Follow-Up)`
      : topRequesterLimit > 0
      ? `${fmt(topRequesterLimit)} نفری که بیشترین تیکت را زده‌اند و بیشترین مشکل آن‌ها (پیگیری دسترسی)`
      : 'همه کاربرانی که تیکت زده‌اند و بیشترین مشکل آن‌ها (پیگیری دسترسی)'
  }</h2>
  <div class="tbl-wrap"><table><thead><tr><th class="num">#</th><th>${isEn ? 'Requester' : 'کاربر'}</th><th>${
      isEn ? 'Department' : 'دپارتمان'
    }</th><th class="num">${isEn ? 'Tickets' : 'تعداد'}</th><th class="num">${
      isEn ? 'Share %' : 'سهم ٪'
    }</th><th>${isEn ? 'Primary Problem (Access Follow-Up)' : 'بیشترین مشکل (پیگیری دسترسی)'}</th></tr></thead><tbody>${reqRowsHtml}</tbody></table></div>
</div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sdp-department-involvement-${dateRangePreset}-${new Date()
      .toISOString()
      .slice(0, 10)}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      {/* Control Header & Dedicated Time Range Bar */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceBg}`}>
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PieChart className="w-5 h-5 text-teal-500 shrink-0" />
              <h2 className={`text-base font-bold ${textPrimary}`}>
                {isEn
                  ? 'Department Involvement, Volumes & Top Requesters Analytics'
                  : 'تحلیل درصد درگیری نیروها، تیکت دپارتمان‌ها و ۱۰ کاربر پرتیکت'}
              </h2>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Staff Department Involvement %' : 'درصد درگیری نیرو با دپارتمان‌ها'}
                infoWhatEn="Shows what percentage of each technician's resolved tickets within the selected timeframe belong to your chosen departments (or across all departments)."
                infoWhatFa="نشان می‌دهد چند درصد از تیکت‌هایی که هر کارشناس در بازه زمانی منتخب حل کرده، متعلق به دپارتمان‌های انتخاب‌شده (یا همه دپارتمان‌ها) بوده است."
                infoWhyEn="Helps ICT managers measure workload focus per unit, identify which departments generate the highest support demand, and pinpoint the top 10 users' recurring issues from Access Follow-Up tags."
                infoWhyFa="برای سنجش دقیق میزان درگیری هر نیروی فنی با واحدهای سازمانی، آمار تیکت‌های هر دپارتمان و کشف مشکل اصلی ۱۰ کاربر پرتیکت از بخش پیگیری دسترسی کاربرد دارد."
                infoExampleEn="Example: 32 resolved tickets for Sales & Finance out of 80 resolved by Technician A = 40.0% involvement."
                infoExampleFa="مثال: اگر کارشناس الف در ۳ ماه گذشته ۸۰ تیکت حل کرده و ۳۲ مورد آن برای دپارتمان فروش و مالی باشد، درصد درگیری او ۴۰.۰٪ خواهد بود."
              />
            </div>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              {isEn
                ? 'Choose a time window (1M, 3M, 6M, 1Y or custom dates), pick one or more technicians and target departments to calculate exact resolution involvement.'
                : 'بازه زمانی (۱ ماه، ۳ ماه، ۶ ماه، ۱ سال یا تاریخ دلخواه)، نیروهای مورد نظر و دپارتمان‌های هدف (یا همه‌شون) را انتخاب کنید تا درصد درگیری دقیق، آمار دپارتمان‌ها و ۱۰ کاربر پرتیکت نمایش داده شود.'}
            </p>
          </div>

          <div
            className={`flex flex-wrap items-center gap-2 pt-3 border-t ${
              isLightMode ? 'border-slate-200/80' : 'border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() => onRefresh(true)}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-500' : ''}`} />
              <span>{isEn ? 'Recalculate Live' : 'بروزرسانی زنده'}</span>
            </button>

            {report && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'HTML Report' : 'خروجی HTML'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isEn ? 'CSV' : 'خروجی CSV'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Dedicated Time Window Bar (1M / 3M / 6M / 1Y / Custom Dates) */}
        <div
          className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-3 ${subSurfaceBg}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${textPrimary}`}>
              <Calendar className="w-4 h-4 text-teal-500 shrink-0" />
              <span>{isEn ? 'Time Window:' : 'بازه زمانی:'}</span>
            </span>
            <div
              className={`inline-flex flex-wrap items-center gap-1 rounded-lg border p-0.5 ${
                isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              {QUICK_WINDOWS.map((w) => {
                const active = dateRangePreset === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChangeDateRange({ dateRangePreset: w.id })}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-teal-600 text-white'
                        : isLightMode
                        ? 'text-slate-700 hover:bg-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isEn ? w.en : w.fa}
                  </button>
                );
              })}
            </div>

            {dateRangePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => onChangeDateRange({ dateFrom: e.target.value })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                />
                <span className={`text-xs ${textMuted}`}>—</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => onChangeDateRange({ dateTo: e.target.value })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono ${inputCls}`}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="sdp-inv-date-field" className={textMuted}>
              {isEn ? 'Date Basis:' : 'مبنای تاریخ:'}
            </label>
            <select
              id="sdp-inv-date-field"
              value={dateField}
              onChange={(e) =>
                onChangeDateRange({
                  dateField: e.target.value === 'lastResponse' ? 'lastResponse' : 'created',
                })
              }
              className={`px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
            >
              <option value="created">{isEn ? 'Ticket Created Date' : 'تاریخ ثبت تیکت'}</option>
              <option value="lastResponse">
                {isEn ? 'Last Response / Update Date' : 'تاریخ آخرین پاسخ / بروزرسانی'}
              </option>
            </select>
          </div>
        </div>

        {/* Two Interactive Pickers: Technicians + Departments */}
        {report && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Staff / Technicians Selector */}
            <div className={`rounded-lg border p-3 space-y-2.5 ${subSurfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <UserCheck className="w-4 h-4 text-teal-500 shrink-0" />
                  <span className={`font-bold ${textPrimary}`}>
                    {isEn ? 'Select Staff / Technicians:' : 'انتخاب نیروها / کارشناسان:'}
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${textMuted}`}>
                    {selectedTechNames.length > 0
                      ? isEn
                        ? `${selectedTechNames.length} selected`
                        : `${fmt(selectedTechNames.length)} نیرو انتخاب شده`
                      : isEn
                      ? `All (${allTechnicians.length})`
                      : `همه (${fmt(allTechnicians.length)} نیرو)`}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  {selectedTechNames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTechNames([])}
                      className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isEn ? 'Show All' : 'انتخاب همه'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={techSearch}
                  onChange={(e) => setTechSearch(e.target.value)}
                  placeholder={isEn ? 'Filter technician name...' : 'جستجوی نام نیرو...'}
                  className={`w-full ps-8 pe-3 py-1.5 rounded-lg text-xs ${inputCls}`}
                />
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
                {filteredTechOptions.map((t) => {
                  const active = selectedTechNames.includes(t.technicianName);
                  return (
                    <button
                      key={t.technicianId || t.technicianName}
                      type="button"
                      onClick={() => toggleTech(t.technicianName)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:border-teal-400'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-teal-500/50'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{t.technicianName}</span>
                      <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-teal-100' : textMuted}`}>
                        {fmt(t.totalResolvedCount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Departments Selector */}
            <div className={`rounded-lg border p-3 space-y-2.5 ${subSurfaceBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className={`font-bold ${textPrimary}`}>
                    {isEn ? 'Target Departments (or All):' : 'انتخاب دپارتمان‌های هدف (یا همه):'}
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${textMuted}`}>
                    {selectedDepartments.length > 0
                      ? isEn
                        ? `${selectedDepartments.length} selected`
                        : `${fmt(selectedDepartments.length)} دپارتمان`
                      : isEn
                      ? `All (${allDeptOptions.length})`
                      : `همه دپارتمان‌ها (${fmt(allDeptOptions.length)})`}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  {selectedDepartments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedDepartments([])}
                      className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isEn ? 'All Departments' : 'همه‌شون (کل دپارتمان‌ها)'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={deptSearch}
                  onChange={(e) => setDeptSearch(e.target.value)}
                  placeholder={isEn ? 'Filter department...' : 'جستجوی دپارتمان...'}
                  className={`w-full ps-8 pe-3 py-1.5 rounded-lg text-xs ${inputCls}`}
                />
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
                {filteredDeptOptions.map((d) => {
                  const active = selectedDepartments.includes(d.name);
                  const label = formatDeptLabel(d.name, d.isUnspecified);
                  return (
                    <button
                      key={d.name}
                      type="button"
                      onClick={() => toggleDept(d.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : isLightMode
                          ? 'bg-white border-slate-200 text-slate-700 hover:border-sky-400'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-sky-500/50'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{label}</span>
                      <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-sky-100' : textMuted}`}>
                        {fmt(d.totalCount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Error State */}
      {error && (
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">
              {isEn
                ? 'Could not load Department Involvement analytics'
                : 'خطا در دریافت داده‌های زنده تحلیل دپارتمان‌ها'}
            </div>
            <div>{error}</div>
          </div>
        </div>
      )}

      {/* Loading Skeleton State */}
      {loading && !report && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-4 h-24 animate-pulse ${surfaceBg}`}
              />
            ))}
          </div>
          <div className={`rounded-xl border p-6 h-56 animate-pulse ${surfaceBg}`} />
        </div>
      )}

      {report && (
        <>
          {/* Warnings Banner (only real API/budget notices) */}
          {report.warnings.length > 0 && (
            <div
              className={`rounded-xl border p-3 text-xs space-y-1 ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
              }`}
            >
              {report.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Tickets in Window' : 'کل تیکت‌های بازه'}
              </div>
              <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {fmt(report.inRangeCount)}
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {isEn ? 'Resolved:' : 'حل‌شده:'}{' '}
                <strong className="font-mono tabular-nums text-emerald-500">
                  {fmt(report.resolvedCount)}
                </strong>
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {selectedDepartments.length > 0
                  ? isEn
                    ? 'Team Dept Involvement'
                    : 'درصد درگیری کل با دپارتمان‌های منتخب'
                  : isEn
                  ? 'Selected Staff Resolved'
                  : 'تیکت‌های حل‌شده نیروهای منتخب'}
              </div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-teal-500">
                {selectedDepartments.length > 0
                  ? `${fmt(combinedTeamInvolvement.pct, 1)}%`
                  : fmt(combinedTeamInvolvement.totalResolved)}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {selectedDepartments.length > 0
                  ? `${fmt(combinedTeamInvolvement.resolvedSelected)} / ${fmt(
                      combinedTeamInvolvement.totalResolved
                    )}`
                  : isEn
                  ? `${involvementRows.length} staff included`
                  : `${fmt(involvementRows.length)} نیرو در محاسبه`}
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Active Departments' : 'دپارتمان‌های دارای تیکت'}
              </div>
              <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                {fmt(report.departments.filter((d) => !d.isUnspecified).length)}
              </div>
              <div className={`mt-1 text-[11px] ${textMuted}`}>
                {isEn ? 'Dept coverage:' : 'شناسایی دپارتمان:'}{' '}
                <span className="font-mono tabular-nums">
                  {report.inRangeCount > 0
                    ? `${fmt((report.departmentsResolvedCount / report.inRangeCount) * 100, 1)}%`
                    : '0%'}
                </span>
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Top Requester Volume' : 'نفر اول ثبت تیکت'}
              </div>
              <div className={`mt-1 text-lg font-bold truncate ${textPrimary}`}>
                {top10Requesters[0]?.requesterName || '—'}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {top10Requesters[0]
                  ? `${fmt(top10Requesters[0].totalSubmittedCount)} ${
                      isEn ? 'tickets' : 'تیکت'
                    } (${fmt(top10Requesters[0].shareOfAllPct, 1)}%)`
                  : '—'}
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceBg}`}>
              <div className={`text-[11px] font-medium ${textMuted}`}>
                {isEn ? 'Top Access Follow-Up Tag' : 'پرتکرارترین تگ پیگیری دسترسی'}
              </div>
              <div className={`mt-1 text-lg font-bold truncate text-sky-500`}>
                {displayedAccessIssueTags[0]?.tagName || (isEn ? 'No Tags' : 'بدون تگ')}
              </div>
              <div className={`mt-1 text-[11px] font-mono tabular-nums ${textMuted}`}>
                {displayedAccessIssueTags[0]
                  ? `${fmt(displayedAccessIssueTags[0].totalCount)} ${
                      isEn ? 'tickets' : 'تیکت'
                    } · ${fmt(displayedAccessIssueTags[0].shareOfAllTicketsPct, 1)}%`
                  : `${fmt(report.taggedTicketsPct, 1)}% ${isEn ? 'tagged' : 'تیکت تگ‌دار'}`}
              </div>
            </div>
          </div>

          {/* SECTION 1: Technician Involvement % in Selected (or All) Departments */}
          <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-500 shrink-0" />
                <div>
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Technician Resolution Involvement by Department'
                      : 'درصد درگیری هر نیرو بر اساس تیکت‌های حل‌شده برای دپارتمان‌ها'}
                  </h3>
                  <p className={`text-[11px] ${textMuted}`}>
                    {selectedDepartments.length > 0
                      ? isEn
                        ? `Showing percentage of each technician's resolved tickets belonging to selected department(s): ${selectedDepartments
                            .map((d) => formatDeptLabel(d, d === UNSPECIFIED_DEPT_TOKEN))
                            .join(', ')}.`
                        : `نسبت تیکت‌های حل‌شده هر کارشناس برای دپارتمان(های) منتخب (${selectedDepartments
                            .map((d) => formatDeptLabel(d, d === UNSPECIFIED_DEPT_TOKEN))
                            .join('، ')}) به کل تیکت‌های حل‌شده همان کارشناس.`
                      : isEn
                      ? 'Showing full department involvement share per technician across all departments (click any department chip above to isolate specific departments).'
                      : 'نمایش سهم تفکیکی همه دپارتمان‌ها از تیکت‌های حل‌شده هر نیرو (برای تمرکز روی دپارتمان‌های خاص، از بخش بالا دپارتمان را انتخاب کنید).'}
                  </p>
                </div>
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                {isEn
                  ? `${involvementRows.length} technician(s)`
                  : `${fmt(involvementRows.length)} نیرو`}
              </span>
            </div>

            {involvementRows.length === 0 ? (
              <div className={`p-8 text-center text-xs ${textMuted}`}>
                {isEn
                  ? 'No technician resolution records found in this date range.'
                  : 'در این بازه زمانی رکوردی برای نیروها ثبت نشده است.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2.5 px-3 text-start">{isEn ? 'Technician' : 'نام نیرو'}</th>
                      <th className="py-2.5 px-3 text-end font-mono">
                        {isEn ? 'Total Resolved' : 'کل تیکت حل‌شده'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-mono">
                        {selectedDepartments.length > 0
                          ? isEn
                            ? 'Resolved (Selected Depts)'
                            : 'حل‌شده دپارتمان منتخب'
                          : isEn
                          ? 'Active / Assigned'
                          : 'کل / در جریان'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-mono">
                        {selectedDepartments.length > 0
                          ? isEn
                            ? 'Involvement %'
                            : 'درصد درگیری'
                          : isEn
                          ? 'Top Dept Share'
                          : 'بالاترین درگیری'}
                      </th>
                      <th className="py-2.5 px-3 text-start">
                        {isEn ? 'Department Breakdown' : 'توزیع درگیری بین دپارتمان‌ها'}
                      </th>
                      <th className="py-2.5 px-3 text-start">
                        {isEn ? 'Sample #IDs' : 'نمونه تیکت‌ها'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {involvementRows.map((row) => {
                      const topDept = row.departmentBreakdown[0];
                      const primaryPct =
                        selectedDepartments.length > 0
                          ? row.involvementPct
                          : topDept?.resolvedPct || 0;
                      const isExpanded = expandedTechKey === row.technicianName;

                      return (
                        <React.Fragment key={row.technicianId || row.technicianName}>
                          <tr
                            className={`transition ${
                              isLightMode ? 'hover:bg-slate-50/70' : 'hover:bg-slate-800/30'
                            }`}
                          >
                            <td className="py-3 px-3">
                              <div className={`font-bold ${textPrimary}`}>
                                {formatTechLabel(row.technicianName, row.isUnassigned)}
                              </div>
                              {row.email && (
                                <div className={`text-[10px] ${textMuted}`}>{row.email}</div>
                              )}
                            </td>

                            <td className="py-3 px-3 text-end font-mono tabular-nums">
                              <span className={`font-bold text-sm ${textPrimary}`}>
                                {fmt(row.totalResolvedCount)}
                              </span>
                              <div className={`text-[10px] ${textMuted}`}>
                                {isEn ? 'of' : 'از'} {fmt(row.totalAssignedCount)}{' '}
                                {isEn ? 'assigned' : 'ثبت‌شده'}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-end font-mono tabular-nums">
                              {selectedDepartments.length > 0 ? (
                                <span className="font-bold text-sm text-teal-500">
                                  {fmt(row.resolvedInSelectedDepts)}
                                </span>
                              ) : (
                                <span className={textMuted}>
                                  {fmt(row.totalAssignedCount)} · {fmt(row.totalActiveCount)}{' '}
                                  {isEn ? 'open' : 'باز'}
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-end font-mono tabular-nums min-w-[140px]">
                              <div className="inline-flex flex-col items-end gap-1 w-full">
                                <span className="text-sm font-bold text-teal-500">
                                  {fmt(primaryPct, 1)}%
                                </span>
                                {selectedDepartments.length === 0 && topDept && (
                                  <span className={`text-[10px] ${textMuted}`}>
                                    {formatDeptLabel(topDept.department, topDept.isUnspecified)}
                                  </span>
                                )}
                                <div
                                  className={`h-1.5 w-28 rounded-full overflow-hidden ${
                                    isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                                  }`}
                                >
                                  <div
                                    className="h-full rounded-full bg-teal-500"
                                    style={{
                                      width: `${Math.min(100, Math.max(primaryPct > 0 ? 4 : 0, primaryPct))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-3 min-w-[260px]">
                              {row.selectedBreakdown.length === 0 ? (
                                <span className={`text-[11px] ${textMuted}`}>
                                  {isEn ? '0 resolved tickets' : 'بدون تیکت حل‌شده'}
                                </span>
                              ) : (
                                <div className="space-y-1.5">
                                  {/* Stacked proportional bar */}
                                  <div
                                    className={`h-2 w-full rounded-full overflow-hidden flex ${
                                      isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                                    }`}
                                  >
                                    {row.selectedBreakdown.slice(0, 6).map((d, di) => (
                                      <div
                                        key={d.department}
                                        style={{
                                          width: `${Math.max(0, d.resolvedPct)}%`,
                                          backgroundColor: DEPT_PALETTE[di % DEPT_PALETTE.length],
                                        }}
                                        title={`${formatDeptLabel(
                                          d.department,
                                          d.isUnspecified
                                        )}: ${d.resolvedCount} (${d.resolvedPct}%)`}
                                      />
                                    ))}
                                  </div>

                                  {/* Unboxed typographic breakdown lines */}
                                  <div className={`text-[11px] leading-relaxed ${textPrimary}`}>
                                    {row.selectedBreakdown.slice(0, 3).map((d, di) => (
                                      <span key={d.department}>
                                        {di > 0 && (
                                          <span className={`mx-1.5 ${textMuted}`} aria-hidden="true">
                                            ·
                                          </span>
                                        )}
                                        <span
                                          className="inline-block w-2 h-2 rounded-full me-1 align-middle"
                                          style={{
                                            backgroundColor: DEPT_PALETTE[di % DEPT_PALETTE.length],
                                          }}
                                        />
                                        <span className="font-medium">
                                          {formatDeptLabel(d.department, d.isUnspecified)}
                                        </span>
                                        :{' '}
                                        <span className="font-mono tabular-nums font-bold">
                                          {fmt(d.resolvedCount)}
                                        </span>{' '}
                                        <span className={`font-mono tabular-nums ${textMuted}`}>
                                          ({fmt(d.resolvedPct, 1)}%)
                                        </span>
                                      </span>
                                    ))}
                                    {row.selectedBreakdown.length > 3 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedTechKey(
                                            isExpanded ? null : row.technicianName
                                          )
                                        }
                                        className="ms-2 text-teal-500 font-semibold hover:underline cursor-pointer"
                                      >
                                        {isExpanded
                                          ? isEn
                                            ? 'Hide'
                                            : 'بستن'
                                          : isEn
                                          ? `+${row.selectedBreakdown.length - 3} more`
                                          : `+${fmt(row.selectedBreakdown.length - 3)} دپارتمان دیگر`}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3 text-[11px] font-mono">
                              <div className="flex flex-wrap items-center gap-1.5 max-w-[230px]">
                                {row.selectedTicketsIds.slice(0, 4).map((id) => (
                                  <button
                                    key={`${row.technicianName}-${id}`}
                                    type="button"
                                    onClick={() => onOpenTicketById(id)}
                                    className="text-teal-500 hover:underline cursor-pointer"
                                  >
                                    #{id}
                                  </button>
                                ))}
                                {row.resolvedInSelectedDepts > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openTechResolvedTicketsModal(
                                        row.technicianName,
                                        row.isUnassigned
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-sans text-[10px] font-semibold transition cursor-pointer ${
                                      isLightMode
                                        ? 'bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100'
                                        : 'bg-teal-950/60 border-teal-500/30 text-teal-300 hover:bg-teal-900/60'
                                    }`}
                                  >
                                    <span>
                                      {isEn
                                        ? `View All (${row.resolvedInSelectedDepts})`
                                        : `مشاهده همه (${fmt(row.resolvedInSelectedDepts)})`}
                                    </span>
                                  </button>
                                )}
                                {row.resolvedInSelectedDepts === 0 &&
                                  row.selectedTicketsIds.length === 0 && (
                                    <span className={textMuted}>—</span>
                                  )}
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr
                              className={
                                isLightMode ? 'bg-slate-50/90' : 'bg-slate-950/60'
                              }
                            >
                              <td colSpan={6} className="px-4 py-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {row.selectedBreakdown.map((d) => (
                                    <div
                                      key={d.department}
                                      className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs ${surfaceBg}`}
                                    >
                                      <span className={`font-medium truncate ${textPrimary}`}>
                                        {formatDeptLabel(d.department, d.isUnspecified)}
                                      </span>
                                      <span className="font-mono tabular-nums shrink-0">
                                        <strong className="text-teal-500">
                                          {fmt(d.resolvedPct, 1)}%
                                        </strong>{' '}
                                        <span className={textMuted}>
                                          ({fmt(d.resolvedCount)} {isEn ? 'res' : 'حل'})
                                        </span>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* SECTION 1B: Technician × All Departments Percentage Matrix */}
          {involvementRows.length > 0 && report.departments.length > 0 && (
            <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <BarChart3 className="w-4 h-4 text-indigo-500 shrink-0" />
                  <div>
                    <span className={`font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Staff × Department Resolution Share Matrix (%)'
                        : 'ماتریس درصد درگیری نیروها به تفکیک هر دپارتمان (٪ از تیکت‌های حل‌شده نیرو)'}
                    </span>
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? `Showing all ${matrixDepartments.length} department column(s) — scroll horizontally for wide reports or export Matrix CSV.`
                        : `نمایش کامل تمامی ${fmt(matrixDepartments.length)} ستون دپارتمان (برای گزارش‌های گسترده اسکرول افقی کنید یا خروجی CSV ماتریس بگیرید).`}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-44">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2 start-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={matrixDeptFilter}
                      onChange={(e) => setMatrixDeptFilter(e.target.value)}
                      placeholder={isEn ? 'Filter dept columns...' : 'فیلتر ستون دپارتمان...'}
                      className={`w-full ps-8 pe-2.5 py-1 rounded-lg text-[11px] ${inputCls}`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadMatrixCsv}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{isEn ? 'Export Matrix CSV' : 'خروجی CSV ماتریس'}</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold sticky top-0 z-20 ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th
                        className={`py-2.5 px-3 text-start whitespace-nowrap sticky start-0 z-30 border-e ${
                          isLightMode
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        {isEn ? 'Technician' : 'نیرو'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-mono whitespace-nowrap">
                        {isEn ? 'Resolved' : 'کل حل‌شده'}
                      </th>
                      {matrixDepartments.map((md) => (
                        <th
                          key={md.name}
                          className="py-2.5 px-3 text-end whitespace-nowrap min-w-[115px]"
                          title={formatDeptLabel(md.name, md.isUnspecified)}
                        >
                          {formatDeptLabel(md.name, md.isUnspecified)}
                        </th>
                      ))}
                      <th
                        className={`py-2.5 px-3 text-end whitespace-nowrap min-w-[125px] border-s ${
                          isLightMode
                            ? 'bg-indigo-50/80 border-slate-200 text-indigo-800'
                            : 'bg-indigo-950/40 border-slate-800 text-indigo-300'
                        }`}
                        title={
                          isEn
                            ? 'Sum of preceding department percentages in this row'
                            : 'جمع درصد ستون‌های دپارتمان در همین ردیف'
                        }
                      >
                        {isEn ? 'Row Sum (%)' : 'جمع درصد ستون‌ها'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-mono tabular-nums">
                    {involvementRows.map((row) => {
                      const byDept = new Map<string, SdpDeptBreakdownCount>(
                        row.departmentBreakdown.map((d) => [d.department, d])
                      );
                      const rowKey = row.technicianId || row.technicianName;
                      const rowMeta = matrixTotals.byRow.get(rowKey) || {
                        rowPctSum: 0,
                        rowResolvedCount: 0,
                      };
                      return (
                        <tr key={`mat-${row.technicianName}`}>
                          <td
                            className={`py-2.5 px-3 font-sans font-semibold whitespace-nowrap sticky start-0 z-10 border-e ${
                              isLightMode
                                ? 'bg-white border-slate-200 text-slate-900'
                                : 'bg-slate-900 border-slate-800 text-slate-100'
                            }`}
                          >
                            {formatTechLabel(row.technicianName, row.isUnassigned)}
                          </td>
                          <td className={`py-2.5 px-3 text-end font-bold ${textPrimary}`}>
                            {fmt(row.totalResolvedCount)}
                          </td>
                          {matrixDepartments.map((md) => {
                            const hit = byDept.get(md.name);
                            const pctVal = hit?.resolvedPct || 0;
                            return (
                              <td
                                key={`${row.technicianName}-${md.name}`}
                                className="py-2.5 px-3 text-end whitespace-nowrap"
                              >
                                {hit && hit.resolvedCount > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openTechResolvedTicketsModal(
                                        row.technicianName,
                                        row.isUnassigned,
                                        md.name
                                      )
                                    }
                                    title={
                                      isEn
                                        ? `View ${hit.resolvedCount} resolved ticket(s)`
                                        : `مشاهده ${fmt(hit.resolvedCount)} تیکت حل‌شده`
                                    }
                                    className={`hover:underline cursor-pointer ${
                                      pctVal >= 25
                                        ? 'text-teal-500 font-bold'
                                        : pctVal >= 10
                                        ? 'text-sky-500 font-semibold'
                                        : textPrimary
                                    }`}
                                  >
                                    {fmt(pctVal, 1)}%{' '}
                                    <span className={`text-[10px] font-normal ${textMuted}`}>
                                      ({fmt(hit.resolvedCount)})
                                    </span>
                                  </button>
                                ) : (
                                  <span className={textMuted}>0%</span>
                                )}
                              </td>
                            );
                          })}
                          <td
                            className={`py-2.5 px-3 text-end whitespace-nowrap border-s font-bold ${
                              isLightMode
                                ? 'bg-indigo-50/40 border-slate-200 text-indigo-700'
                                : 'bg-indigo-950/20 border-slate-800 text-indigo-300'
                            }`}
                          >
                            {fmt(rowMeta.rowPctSum, 1)}%{' '}
                            <span className={`text-[10px] font-normal ${textMuted}`}>
                              ({fmt(rowMeta.rowResolvedCount)})
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {matrixDepartments.length === 0 && (
                      <tr>
                        <td colSpan={3} className={`py-6 px-4 text-center font-sans ${textMuted}`}>
                          {isEn ? 'No departments match filter.' : 'دپارتمانی با این فیلتر یافت نشد.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {matrixDepartments.length > 0 && (
                    <tfoot
                      className={`sticky bottom-0 z-20 border-t-2 font-mono tabular-nums text-[11px] font-bold ${
                        isLightMode
                          ? 'bg-slate-100 border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    >
                      <tr>
                        <td
                          className={`py-2.5 px-3 font-sans whitespace-nowrap sticky start-0 bottom-0 z-30 border-e ${
                            isLightMode
                              ? 'bg-slate-100 border-slate-300 text-slate-900'
                              : 'bg-slate-950 border-slate-700 text-slate-100'
                          }`}
                        >
                          <div>{isEn ? 'Dept Column Totals' : 'جمع کل درصد دپارتمان‌ها'}</div>
                          <div className={`text-[10px] font-normal ${textMuted}`}>
                            {isEn
                              ? `${involvementRows.length} staff`
                              : `${fmt(involvementRows.length)} نیرو`}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-end whitespace-nowrap">
                          {fmt(matrixTotals.grandTotalResolved)}
                        </td>
                        {matrixDepartments.map((md) => {
                          const colMeta = matrixTotals.byDept.get(md.name) || {
                            colPctSum: 0,
                            colResolvedCount: 0,
                            teamSharePct: 0,
                          };
                          return (
                            <td
                              key={`mat-tot-${md.name}`}
                              className="py-2.5 px-3 text-end whitespace-nowrap"
                              title={
                                isEn
                                  ? `Column sum: ${colMeta.colPctSum}% · Team share: ${colMeta.teamSharePct}% (${colMeta.colResolvedCount} resolved)`
                                  : `جمع درصد ستون: ${fmt(colMeta.colPctSum, 1)}٪ · سهم کل تیم: ${fmt(colMeta.teamSharePct, 1)}٪ (${fmt(colMeta.colResolvedCount)} تیکت)`
                              }
                            >
                              <div className="text-teal-500">
                                {fmt(colMeta.colPctSum, 1)}%{' '}
                                <span className={`text-[10px] font-normal ${textMuted}`}>
                                  ({fmt(colMeta.colResolvedCount)})
                                </span>
                              </div>
                              <div className={`text-[10px] font-normal ${textMuted}`}>
                                {isEn
                                  ? `Team: ${fmt(colMeta.teamSharePct, 1)}%`
                                  : `سهم کل: ${fmt(colMeta.teamSharePct, 1)}٪`}
                              </div>
                            </td>
                          );
                        })}
                        <td
                          className={`py-2.5 px-3 text-end whitespace-nowrap border-s ${
                            isLightMode
                              ? 'bg-indigo-100/80 border-slate-300 text-indigo-800'
                              : 'bg-indigo-950/60 border-slate-700 text-indigo-200'
                          }`}
                        >
                          <div>
                            {fmt(matrixTotals.grandColPctSum, 1)}%{' '}
                            <span className={`text-[10px] font-normal ${textMuted}`}>
                              ({fmt(matrixTotals.grandMatrixResolved)})
                            </span>
                          </div>
                          <div className={`text-[10px] font-normal ${textMuted}`}>
                            {isEn
                              ? `Team: ${fmt(matrixTotals.grandTeamSharePct, 1)}%`
                              : `سهم کل: ${fmt(matrixTotals.grandTeamSharePct, 1)}٪`}
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* SECTION 2: Submitted Tickets per Department */}
          <div className={`rounded-xl border overflow-hidden ${surfaceBg}`}>
            <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
                <div>
                  <h3 className={`text-sm font-bold ${textPrimary}`}>
                    {isEn
                      ? 'Tickets Submitted by Department'
                      : 'تعداد تیکت‌های ثبت‌شده به تفکیک هر دپارتمان'}
                  </h3>
                  <p className={`text-[11px] ${textMuted}`}>
                    {isEn
                      ? 'Total incoming requests per department, resolution status, top handlers, and primary Access Follow-Up tags. Click any department to toggle it as a filter above.'
                      : 'مجموع تیکت‌های ثبت‌شده توسط هر دپارتمان، وضعیت حل، بیشترین نیروی پاسخگو و بیشترین مشکل ثبت‌شده (کلیک روی نام دپارتمان آن را به فیلتر بالا اضافه/حذف می‌کند).'}
                  </p>
                </div>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={deptTableSearch}
                  onChange={(e) => setDeptTableSearch(e.target.value)}
                  placeholder={isEn ? 'Search departments...' : 'جستجو در دپارتمان‌ها...'}
                  className={`w-full ps-8 pe-3 py-1.5 rounded-lg text-xs ${inputCls}`}
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-semibold uppercase sticky top-0 z-10 ${
                      isLightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <th className="py-2.5 px-3 text-start font-mono">#</th>
                    <th className="py-2.5 px-3 text-start">{isEn ? 'Department' : 'نام دپارتمان'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">
                      {isEn ? 'Submitted' : 'تعداد تیکت'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Share %' : 'سهم ٪'}</th>
                    <th className="py-2.5 px-3 text-end font-mono">
                      {isEn ? 'Resolved / Active' : 'حل‌شده / باز'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-mono">
                      {isEn ? 'Requesters' : 'کاربران'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Top Staff Handler' : 'بیشترین نیروی پاسخگو'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {isEn ? 'Primary Access Tag / Category' : 'بیشترین مشکل (پیگیری دسترسی)'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {displayedDeptVolumes.map((d, idx) => {
                    const isSelected = selectedDepartments.includes(d.department);
                    const topTag = d.topTags[0];
                    const topCat = d.topCategories[0];
                    return (
                      <tr
                        key={d.department}
                        className={`transition ${
                          isSelected
                            ? isLightMode
                              ? 'bg-sky-50/70'
                              : 'bg-sky-500/10'
                            : isLightMode
                            ? 'hover:bg-slate-50'
                            : 'hover:bg-slate-800/30'
                        }`}
                      >
                        <td className={`py-2.5 px-3 font-mono tabular-nums ${textMuted}`}>
                          {fmt(idx + 1)}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => toggleDept(d.department)}
                            className={`text-start font-bold hover:underline cursor-pointer ${
                              d.isUnspecified ? 'text-amber-500' : textPrimary
                            }`}
                          >
                            {formatDeptLabel(d.department, d.isUnspecified)}
                          </button>
                        </td>
                        <td className={`py-2.5 px-3 text-end font-mono tabular-nums font-bold ${textPrimary}`}>
                          <button
                            type="button"
                            onClick={() => openDepartmentTicketsModal(d.department, d.isUnspecified)}
                            title={
                              isEn
                                ? `View all ${d.totalSubmittedCount} tickets from this department`
                                : `مشاهده تمام ${fmt(d.totalSubmittedCount)} تیکت این دپارتمان`
                            }
                            className="inline-flex items-center gap-1.5 font-mono font-bold text-sky-500 hover:underline cursor-pointer"
                          >
                            <span>{fmt(d.totalSubmittedCount)}</span>
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums min-w-[110px]">
                          <div className="inline-flex items-center gap-2 justify-end">
                            <span className="text-sky-500 font-semibold">{fmt(d.sharePct, 1)}%</span>
                            <div
                              className={`h-1.5 w-14 rounded-full overflow-hidden ${
                                isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                              }`}
                            >
                              <div
                                className="h-full rounded-full bg-sky-500"
                                style={{ width: `${Math.min(100, Math.max(4, d.sharePct))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                          <span className="text-emerald-500 font-semibold">{fmt(d.resolvedCount)}</span>
                          <span className={`mx-1 ${textMuted}`}>/</span>
                          <span className={d.activeCount > 0 ? 'text-amber-500' : textMuted}>
                            {fmt(d.activeCount)}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-end font-mono tabular-nums ${textMuted}`}>
                          {fmt(d.uniqueRequestersCount)}
                        </td>
                        <td className={`py-2.5 px-3 text-[11px] ${textMuted}`}>
                          {d.topTechnicians.length > 0
                            ? d.topTechnicians
                                .slice(0, 2)
                                .map((t) => `${t.technicianName} (${fmt(t.resolvedCount)})`)
                                .join(' · ')
                            : '—'}
                        </td>
                        <td className={`py-2.5 px-3 text-[11px] ${textPrimary}`}>
                          {topTag ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: topTag.color || '#0ea5e9' }}
                              />
                              <span className="font-semibold">{topTag.tagName}</span>
                              <span className={`font-mono tabular-nums ${textMuted}`}>
                                ({fmt(topTag.count)} · {fmt(topTag.sharePct, 1)}%)
                              </span>
                            </span>
                          ) : topCat ? (
                            <span className={textMuted}>
                              {topCat.category} ({fmt(topCat.count)})
                            </span>
                          ) : (
                            <span className={textMuted}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {displayedDeptVolumes.length === 0 && (
                    <tr>
                      <td colSpan={8} className={`py-8 text-center ${textMuted}`}>
                        {isEn ? 'No departments match search.' : 'دپارتمانی مطابق جستجو یافت نشد.'}
                      </td>
                    </tr>
                  )}
                </tbody>
                {displayedDeptVolumes.length > 0 && (
                  <tfoot
                    className={`sticky bottom-0 z-10 border-t-2 text-xs font-bold ${
                      isLightMode
                        ? 'bg-slate-100 border-slate-300 text-slate-900'
                        : 'bg-slate-950 border-slate-700 text-slate-100'
                    }`}
                  >
                    <tr>
                      <td className={`py-2.5 px-3 font-mono ${textMuted}`}>Σ</td>
                      <td className="py-2.5 px-3">
                        {isEn
                          ? `Total (${displayedDeptVolumes.length} depts)`
                          : `جمع کل (${fmt(displayedDeptVolumes.length)} دپارتمان)`}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-sky-500">
                        {fmt(deptVolumeTotals.submitted)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-sky-500">
                        {fmt(deptVolumeTotals.sharePct, 1)}%
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                        <span className="text-emerald-500">{fmt(deptVolumeTotals.resolved)}</span>
                        <span className={`mx-1 ${textMuted}`}>/</span>
                        <span className={deptVolumeTotals.active > 0 ? 'text-amber-500' : textMuted}>
                          {fmt(deptVolumeTotals.active)}
                        </span>
                      </td>
                      <td className={`py-2.5 px-3 text-end font-mono tabular-nums ${textPrimary}`}>
                        {fmt(deptVolumeTotals.requesters)}
                      </td>
                      <td className={`py-2.5 px-3 text-[11px] font-normal ${textMuted}`}>—</td>
                      <td className={`py-2.5 px-3 text-[11px] font-normal ${textMuted}`}>—</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* SECTION 3 & 4: Top 10 Requesters + Access Follow-Up Problems */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Top-N Requesters & Primary Problem (7 cols on XL) */}
            <div className={`xl:col-span-7 rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-teal-500 shrink-0" />
                  <div>
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? topRequesterLimit > 0
                          ? `Top ${topRequesterLimit} Requesters & Their Primary Issues (Access Follow-Up)`
                          : `All Requesters (${top10Requesters.length}) & Their Primary Issues (Access Follow-Up)`
                        : topRequesterLimit > 0
                        ? `${fmt(topRequesterLimit)} نفری که بیشترین تیکت را زده‌اند و بیشترین مشکل آن‌ها (پیگیری دسترسی)`
                        : `فهرست کامل کاربران پرتیکت (${fmt(top10Requesters.length)} نفر) و بیشترین مشکل (پیگیری دسترسی)`}
                    </h3>
                    <p className={`text-[11px] ${textMuted}`}>
                      {isEn
                        ? `Showing top ${top10Requesters.length} submitters in range; primary problem is derived from Access Follow-Up tags.`
                        : `نمایش ${fmt(top10Requesters.length)} کاربر پرتیکت در بازه زمانی به همراه دپارتمان، تعداد تیکت و بیشترین مشکل از تگ‌های پیگیری دسترسی.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Configurable Top-N Presets & Custom Count */}
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    <span className={textMuted}>{isEn ? 'Count:' : 'تعداد:'}</span>
                    {[10, 25, 50, 100, 0].map((n) => {
                      const active = topRequesterLimit === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTopRequesterLimit(n)}
                          className={`px-2 py-1 rounded-md border font-mono font-semibold cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-teal-600 text-white border-teal-600'
                              : isLightMode
                              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {n === 0 ? (isEn ? 'All' : 'همه') : fmt(n)}
                        </button>
                      );
                    })}
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={topRequesterLimit === 0 ? '' : topRequesterLimit}
                      placeholder={isEn ? 'Custom' : 'دلخواه'}
                      aria-label={isEn ? 'Custom top requester count' : 'تعداد دلخواه کاربران پرتیکت'}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (!raw) {
                          setTopRequesterLimit(0);
                          return;
                        }
                        const val = Math.max(1, Math.min(1000, Math.floor(Number(raw) || 10)));
                        setTopRequesterLimit(val);
                      }}
                      className={`w-16 px-2 py-1 rounded-md text-xs font-mono tabular-nums ${inputCls}`}
                    />
                  </div>

                  {selectedDepartments.length > 0 && (
                    <div
                      className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                        isLightMode
                          ? 'bg-slate-100 border-slate-200'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setTopReqScope('all')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                          topReqScope === 'all'
                            ? 'bg-teal-600 text-white'
                            : textMuted
                        }`}
                      >
                        {isEn ? 'All Depts' : 'کل سازمان'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopReqScope('selected_depts')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                          topReqScope === 'selected_depts'
                            ? 'bg-sky-600 text-white'
                            : textMuted
                        }`}
                      >
                        {isEn ? 'Selected Depts' : 'دپارتمان‌های منتخب'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold uppercase ${
                        isLightMode
                          ? 'bg-slate-50 border-slate-200 text-slate-500'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <th className="py-2.5 px-3 text-start font-mono">#</th>
                      <th className="py-2.5 px-3 text-start">{isEn ? 'Requester' : 'نام کاربر'}</th>
                      <th className="py-2.5 px-3 text-start">{isEn ? 'Department' : 'دپارتمان'}</th>
                      <th className="py-2.5 px-3 text-end font-mono">{isEn ? 'Tickets' : 'تعداد'}</th>
                      <th className="py-2.5 px-3 text-start">
                        {isEn
                          ? 'Most Frequent Problem (Access Follow-Up)'
                          : 'بیشترین مشکل (پیگیری دسترسی)'}
                      </th>
                      <th className="py-2.5 px-3 text-start">{isEn ? '#IDs' : 'تیکت‌ها'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {top10Requesters.map((req, idx) => (
                      <tr
                        key={req.requesterKey}
                        className={isLightMode ? 'hover:bg-slate-50/70' : 'hover:bg-slate-800/30'}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-teal-500 tabular-nums">
                          {fmt(idx + 1)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`font-bold ${textPrimary}`}>{req.requesterName}</span>
                            {onInspectRequesterHistory && (
                              <button
                                type="button"
                                onClick={() =>
                                  onInspectRequesterHistory(req.requesterName || req.email)
                                }
                                title={
                                  isEn
                                    ? 'Inspect all-time ticket history & profile for this user'
                                    : 'مشاهده کامل تمام تیکت‌های این کاربر تا امروز و پرونده عملیاتی'
                                }
                                className="text-[10px] font-semibold text-teal-500 hover:underline cursor-pointer"
                              >
                                {isEn ? '(All History)' : '(سابقه کل)'}
                              </button>
                            )}
                          </div>
                          {req.email && (
                            <div className={`text-[10px] truncate max-w-[160px] ${textMuted}`}>
                              {req.email}
                            </div>
                          )}
                        </td>
                        <td className={`py-2.5 px-3 text-[11px] ${textMuted}`}>
                          {formatDeptLabel(req.department, req.isUnspecifiedDept)}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                          <span className={`font-bold text-sm ${textPrimary}`}>
                            {fmt(req.totalSubmittedCount)}
                          </span>
                          <div className={`text-[10px] ${textMuted}`}>
                            {fmt(req.shareOfAllPct, 1)}% · {fmt(req.resolvedCount)}{' '}
                            {isEn ? 'res' : 'حل'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {req.topProblemTag ? (
                            <div className="space-y-0.5">
                              <div className={`inline-flex items-center gap-1.5 font-bold ${textPrimary}`}>
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: req.topProblemTag.color || '#0ea5e9',
                                  }}
                                />
                                <span>{req.topProblemTag.tagName}</span>
                                <span className="font-mono tabular-nums text-sky-500">
                                  ({fmt(req.topProblemTag.count)} · {fmt(req.topProblemTag.sharePct, 1)}%)
                                </span>
                              </div>
                              {req.topTags.length > 1 && (
                                <div className={`text-[10px] ${textMuted}`}>
                                  {req.topTags
                                    .slice(1, 3)
                                    .map((t) => `${t.tagName} (${fmt(t.count)})`)
                                    .join(' · ')}
                                </div>
                              )}
                            </div>
                          ) : req.topCategory ? (
                            <div className={`text-[11px] ${textMuted}`}>
                              <span>{isEn ? 'No access tag · Category:' : 'بدون تگ پیگیری · دسته:'}</span>{' '}
                              <strong className={textPrimary}>{req.topCategory}</strong>
                            </div>
                          ) : (
                            <span className={`text-[11px] ${textMuted}`}>
                              {isEn ? 'No Access Follow-Up tag recorded' : 'بدون تگ پیگیری دسترسی'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] font-mono">
                          <div className="flex flex-wrap items-center gap-1 max-w-[190px]">
                            {req.sampleTicketIds.slice(0, 3).map((id) => (
                              <button
                                key={`${req.requesterKey}-${id}`}
                                type="button"
                                onClick={() => onOpenTicketById(id)}
                                className="text-teal-500 hover:underline cursor-pointer"
                              >
                                #{id}
                              </button>
                            ))}
                            {req.totalSubmittedCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openRequesterTicketsModal(req.requesterKey, req.requesterName)
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-sans text-[10px] font-semibold transition cursor-pointer ${
                                  isLightMode
                                    ? 'bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100'
                                    : 'bg-teal-950/60 border-teal-500/30 text-teal-300 hover:bg-teal-900/60'
                                }`}
                              >
                                {isEn
                                  ? `View All (${req.totalSubmittedCount})`
                                  : `مشاهده همه (${fmt(req.totalSubmittedCount)})`}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {top10Requesters.length === 0 && (
                      <tr>
                        <td colSpan={6} className={`py-8 text-center ${textMuted}`}>
                          {isEn
                            ? 'No requester ticket activity in this scope.'
                            : 'در این محدوده و بازه زمانی کاربری یافت نشد.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Most Frequent Issues via Access Follow-Up Tags (5 cols on XL) */}
            <div className={`xl:col-span-5 rounded-xl border overflow-hidden ${surfaceBg}`}>
              <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-sky-500 shrink-0" />
                  <div>
                    <h3 className={`text-sm font-bold ${textPrimary}`}>
                      {isEn
                        ? 'Most Frequent Problems (Access Follow-Up)'
                        : 'بیشترین مشکلات ثبت‌شده (تگ‌های پیگیری دسترسی)'}
                    </h3>
                    <p className={`text-[11px] ${textMuted}`}>
                      {issuesScope === 'top10'
                        ? isEn
                          ? `Issues specifically submitted by the displayed Top ${top10Requesters.length} Requesters.`
                          : `فقط مشکلات و تگ‌های پیگیری دسترسی در تیکت‌های ${fmt(top10Requesters.length)} نفر نمایش‌داده‌شده.`
                        : isEn
                        ? 'Top Access Follow-Up tags across the active date & department scope.'
                        : 'فراوانی تگ‌های پیگیری دسترسی در بازه و دپارتمان‌های منتخب.'}
                    </p>
                  </div>
                </div>

                <div
                  className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                    isLightMode
                      ? 'bg-slate-100 border-slate-200'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setIssuesScope('scope')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                      issuesScope === 'scope' ? 'bg-teal-600 text-white' : textMuted
                    }`}
                  >
                    {isEn ? 'All Scope' : 'کل محدوده'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssuesScope('top10')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                      issuesScope === 'top10' ? 'bg-sky-600 text-white' : textMuted
                    }`}
                  >
                    {isEn
                      ? `Top ${topRequesterLimit > 0 ? top10Requesters.length : 'All'} Only`
                      : topRequesterLimit > 0
                      ? `فقط ${fmt(top10Requesters.length)} نفر اول`
                      : 'فقط کاربران جدول'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                {displayedAccessIssueTags.length === 0 ? (
                  <div className={`p-8 text-center text-xs ${textMuted}`}>
                    {isEn
                      ? 'No Access Follow-Up tags recorded on the matching ServiceDesk Plus tickets.'
                      : 'در تیکت‌های این بازه، تگی در بخش پیگیری دسترسی ثبت نشده است.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {displayedAccessIssueTags.slice(0, 15).map((tg, idx) => (
                      <div key={tg.tagName} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`font-mono text-[11px] tabular-nums ${textMuted}`}>
                              {fmt(idx + 1)}.
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: tg.color || '#0ea5e9' }}
                            />
                            <span className={`font-bold text-xs truncate ${textPrimary}`}>
                              {tg.tagName}
                            </span>
                          </div>
                          <div className="font-mono text-xs tabular-nums shrink-0">
                            <strong className="text-sky-500">{fmt(tg.totalCount)}</strong>{' '}
                            <span className={textMuted}>
                              ({fmt(tg.shareOfAllTicketsPct, 1)}%)
                            </span>
                          </div>
                        </div>

                        <div
                          className={`h-1.5 w-full rounded-full overflow-hidden ${
                            isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                          }`}
                        >
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{
                              width: `${Math.min(100, Math.max(4, tg.shareOfAllTicketsPct))}%`,
                            }}
                          />
                        </div>

                        <div className={`text-[11px] leading-relaxed ${textMuted}`}>
                          {tg.topDepartments.length > 0 && (
                            <span>
                              {isEn ? 'Depts:' : 'دپارتمان‌ها:'}{' '}
                              <span className={textPrimary}>
                                {tg.topDepartments
                                  .slice(0, 3)
                                  .map(
                                    (d) =>
                                      `${formatDeptLabel(
                                        d.department,
                                        d.department === UNSPECIFIED_DEPT_TOKEN
                                      )} (${fmt(d.count)})`
                                  )
                                  .join(' · ')}
                              </span>
                            </span>
                          )}
                          {tg.topRequesters.length > 0 && (
                            <span className="ms-2">
                              · {isEn ? 'Top Users:' : 'کاربران:'}{' '}
                              {tg.topRequesters
                                .slice(0, 2)
                                .map((u) => `${u.requesterName} (${fmt(u.count)})`)
                                .join('، ')}
                            </span>
                          )}
                        </div>

                        {tg.sampleTicketIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                            {tg.sampleTicketIds.slice(0, 5).map((id) => (
                              <button
                                key={`${tg.tagName}-${id}`}
                                type="button"
                                onClick={() => onOpenTicketById(id)}
                                className="text-teal-500 hover:underline cursor-pointer"
                              >
                                #{id}
                              </button>
                            ))}
                            {tg.totalCount > 0 && (
                              <button
                                type="button"
                                onClick={() => openTagTicketsModal(tg.tagName)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-sans text-[10px] font-semibold transition cursor-pointer ${
                                  isLightMode
                                    ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                    : 'bg-sky-950/60 border-sky-500/30 text-sky-300 hover:bg-sky-900/60'
                                }`}
                              >
                                {isEn
                                  ? `View All (${tg.totalCount})`
                                  : `مشاهده همه (${fmt(tg.totalCount)})`}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <ManageEngineSdpRelatedTicketsModal
        descriptor={activeRelatedModal}
        isLightMode={isLightMode}
        isEn={isEn}
        tagColors={report?.tagColors || {}}
        onClose={() => setActiveRelatedModal(null)}
        onOpenTicketById={onOpenTicketById}
      />
    </div>
  );
};
