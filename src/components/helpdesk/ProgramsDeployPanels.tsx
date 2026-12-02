import React, { useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Lock,
  Package,
  RefreshCw,
  Search,
  Upload,
  Globe,
  HardDrive,
  ShieldCheck,
  X,
  Play,
  FileCode2,
} from 'lucide-react';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { TimeoutAntivirusHint } from './TimeoutAntivirusHint';

export interface ProgramsDeployCommonProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  canInstallSoftware: boolean;
  canExecuteActions: boolean;
  canViewSecurityAvTab: boolean;
  onGoToSecurityAv: () => void;
  surfaceBg: string;
  subSurfaceBg: string;
  textPrimary: string;
  textMuted: string;
  inputCls: string;
  deployingProgram: boolean;
  programDeployResult: any | null;
  programDeployError: string | null;
  onClearDeployResult: () => void;
  onClearDeployError: () => void;
  onDeploySoftware: (payload: {
    sourceType: 'winget' | 'unc_or_url' | 'uploaded_file';
    wingetAction?: 'install' | 'upgrade';
    packageId?: string;
    packageIds?: string[];
    upgradeAll?: boolean;
    scope?: 'machine' | 'user' | 'default';
    sourceUrlOrUnc?: string;
    fileName?: string;
    fileContentBase64?: string;
    installerType?: 'auto' | 'msi' | 'exe' | 'msix' | 'deb' | 'rpm';
    silentArgs?: string;
    expectedSha256?: string;
  }) => Promise<void>;
}

interface DeployResultBannerProps {
  isLightMode: boolean;
  isEn: boolean;
  subSurfaceBg: string;
  textMuted: string;
  programDeployResult: any | null;
  programDeployError: string | null;
  canViewSecurityAvTab: boolean;
  canExecuteActions: boolean;
  onGoToSecurityAv: () => void;
  onClearDeployResult: () => void;
  onClearDeployError: () => void;
}

export const SoftwareDeployStatusBanner: React.FC<DeployResultBannerProps> = ({
  isLightMode,
  isEn,
  subSurfaceBg,
  textMuted,
  programDeployResult,
  programDeployError,
  canViewSecurityAvTab,
  canExecuteActions,
  onGoToSecurityAv,
  onClearDeployResult,
  onClearDeployError,
}) => {
  return (
    <>
      {programDeployError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-xs text-rose-500">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium break-words">{programDeployError}</span>
              <button
                type="button"
                onClick={onClearDeployError}
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <TimeoutAntivirusHint
              errorText={programDeployError}
              isEn={isEn}
              isLightMode={isLightMode}
              canViewSecurityAv={canViewSecurityAvTab}
              canControlAntivirus={canExecuteActions}
              onGoToAntivirus={onGoToSecurityAv}
            />
          </div>
        </div>
      )}

      {programDeployResult && (
        <div
          className={`rounded-xl border p-4 space-y-2.5 text-xs ${
            programDeployResult.success
              ? isLightMode
                ? 'border-emerald-300 bg-emerald-50/90 text-emerald-800'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : isLightMode
              ? 'border-amber-300 bg-amber-50/90 text-amber-800'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
          }`}
        >
          <div className="flex items-start justify-between gap-2 font-semibold">
            <div className="flex items-start gap-2">
              {programDeployResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{isEn ? programDeployResult.message : programDeployResult.messageFa}</span>
            </div>
            <button
              type="button"
              onClick={onClearDeployResult}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono" dir="ltr">
            {programDeployResult.details?.exitCode !== undefined && (
              <span
                className={`px-2 py-0.5 rounded border ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-900/70 border-slate-700 text-slate-200'
                }`}
              >
                Exit Code: {String(programDeployResult.details.exitCode)}
              </span>
            )}
            {programDeployResult.details?.rebootRequired && (
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  isLightMode
                    ? 'bg-amber-100 border-amber-300 text-amber-800'
                    : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                }`}
              >
                {isEn ? 'Reboot Required (3010/1641)' : 'نیاز به ری‌استارت (3010/1641)'}
              </span>
            )}
            {programDeployResult.details?.transferMethod && (
              <span
                className={`px-2 py-0.5 rounded border ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-900/70 border-slate-700 text-slate-200'
                }`}
              >
                Transfer: {String(programDeployResult.details.transferMethod)}
              </span>
            )}
            {programDeployResult.details?.sha256 && (
              <span
                className={`px-2 py-0.5 rounded border truncate max-w-xs ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-900/70 border-slate-700 text-slate-200'
                }`}
                title={String(programDeployResult.details.sha256)}
              >
                SHA256: {String(programDeployResult.details.sha256).slice(0, 16)}…
              </span>
            )}
          </div>

          {programDeployResult.rawOutput && (
            <pre
              dir="ltr"
              className={`p-2.5 rounded-lg border font-mono text-[11px] max-h-60 overflow-auto whitespace-pre-wrap break-words ${subSurfaceBg} ${textMuted}`}
            >
              {programDeployResult.rawOutput}
            </pre>
          )}
        </div>
      )}
    </>
  );
};

interface WingetUpdatesPanelProps extends ProgramsDeployCommonProps {
  wingetUpgradesData: any | null;
  loadingWingetUpgrades: boolean;
  wingetUpgradesError: string | null;
  wingetSearchData: any | null;
  loadingWingetSearch: boolean;
  wingetSearchError: string | null;
  onScanWingetUpgrades: () => Promise<void>;
  onSearchWingetCatalog: (query: string) => Promise<void>;
}

export const WingetUpdatesPanel: React.FC<WingetUpdatesPanelProps> = ({
  isLightMode,
  isEn,
  targetIp,
  canInstallSoftware,
  canExecuteActions,
  canViewSecurityAvTab,
  onGoToSecurityAv,
  subSurfaceBg,
  textPrimary,
  textMuted,
  inputCls,
  wingetUpgradesData,
  loadingWingetUpgrades,
  wingetUpgradesError,
  wingetSearchData,
  loadingWingetSearch,
  wingetSearchError,
  deployingProgram,
  programDeployResult,
  programDeployError,
  onClearDeployResult,
  onClearDeployError,
  onScanWingetUpgrades,
  onSearchWingetCatalog,
  onDeploySoftware,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmMode, setConfirmMode] = useState<
    | null
    | { kind: 'single_upgrade'; id: string; name: string }
    | { kind: 'batch_upgrade'; ids: string[] }
    | { kind: 'upgrade_all' }
    | { kind: 'catalog_install'; id: string; name: string }
  >(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogScope, setCatalogScope] = useState<'default' | 'machine' | 'user'>('default');

  const upgrades: any[] = Array.isArray(wingetUpgradesData?.upgrades)
    ? wingetUpgradesData.upgrades
    : [];
  const searchResults: any[] = Array.isArray(wingetSearchData?.results)
    ? wingetSearchData.results
    : [];

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : prev.length < 15 ? [...prev, id] : prev
    );
  };

  const allSelected =
    upgrades.length > 0 &&
    upgrades.slice(0, 15).every((item) => selectedIds.includes(String(item.id)));

  const handleToggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(upgrades.slice(0, 15).map((item) => String(item.id)));
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmMode) return;
    const mode = confirmMode;
    setConfirmMode(null);
    if (mode.kind === 'single_upgrade') {
      await onDeploySoftware({
        sourceType: 'winget',
        wingetAction: 'upgrade',
        packageId: mode.id,
        scope: catalogScope,
      });
    } else if (mode.kind === 'batch_upgrade') {
      await onDeploySoftware({
        sourceType: 'winget',
        wingetAction: 'upgrade',
        packageIds: mode.ids,
        scope: catalogScope,
      });
      setSelectedIds([]);
    } else if (mode.kind === 'upgrade_all') {
      await onDeploySoftware({
        sourceType: 'winget',
        wingetAction: 'upgrade',
        upgradeAll: true,
        scope: catalogScope,
      });
      setSelectedIds([]);
    } else if (mode.kind === 'catalog_install') {
      await onDeploySoftware({
        sourceType: 'winget',
        wingetAction: 'install',
        packageId: mode.id,
        scope: catalogScope,
      });
    }
  };

  return (
    <div className="space-y-5">
      {!canInstallSoftware && (
        <div
          className={`rounded-xl border p-3 flex items-center gap-2.5 text-xs ${
            isLightMode
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          }`}
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            {isEn
              ? 'Read-only access: Your Access Policy grants viewing installed apps and scanning Winget updates, but software install/upgrade actions (canInstallHelpdeskSoftware) are disabled.'
              : 'دسترسی فقط‌خواندنی: پالیسی شما امکان مشاهده برنامه‌ها و اسکن آپدیت‌ها را دارد اما مجوز نصب و ارتقای نرم‌افزار (canInstallHelpdeskSoftware) غیرفعال است.'}
          </span>
        </div>
      )}

      <SoftwareDeployStatusBanner
        isLightMode={isLightMode}
        isEn={isEn}
        subSurfaceBg={subSurfaceBg}
        textMuted={textMuted}
        programDeployResult={programDeployResult}
        programDeployError={programDeployError}
        canViewSecurityAvTab={canViewSecurityAvTab}
        canExecuteActions={canExecuteActions}
        onGoToSecurityAv={onGoToSecurityAv}
        onClearDeployResult={onClearDeployResult}
        onClearDeployError={onClearDeployError}
      />

      {/* Section A: Available Winget / APT / DNF Updates */}
      <div className={`rounded-xl border p-4 space-y-4 ${subSurfaceBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className={`text-xs font-bold flex items-center gap-2 ${textPrimary}`}>
              <ArrowUpCircle className="w-4 h-4 text-emerald-500" />
              <span>
                {isEn
                  ? 'Available Software Updates (Winget / Linux Package Manager)'
                  : 'بررسی و ارتقای نسخه‌های جدید نرم‌افزارها (Winget / APT / DNF)'}
              </span>
              <FieldInfoTooltip
                isLightMode={isLightMode}
                isEn={isEn}
                whatIsIt={
                  isEn
                    ? 'Queries the live package manager on the remote machine (winget upgrade on Windows, apt/dnf on Linux) without using cached or mock data.'
                    : 'مستقیماً مدیر بسته نصب‌شده روی سیستم مقصد (winget upgrade در ویندوز یا apt/dnf در لینوکس) را بدون داده آزمایشی استعلام می‌کند.'
                }
                whyNeeded={
                  isEn
                    ? 'Lets operations patch third-party browsers, PDF readers, runtimes, and utilities remotely with silent flags.'
                    : 'به تیم پشتیبانی امکان می‌دهد مرورگرها، ابزارهای اداری و کتابخانه‌ها را بدون حضور فیزیکی به‌روزرسانی کند.'
                }
                example={
                  isEn
                    ? 'Scan -> select Google.Chrome & 7zip.7zip -> Upgrade Selected.'
                    : 'ابتدا اسکن بزنید -> بسته‌های مورد نظر را تیک بزنید -> ارتقای انتخاب‌شده.'
                }
              />
            </div>
            {wingetUpgradesData && (
              <div className={`text-[11px] mt-1 flex flex-wrap items-center gap-3 ${textMuted}`}>
                <span>
                  {isEn ? 'Manager: ' : 'مدیر بسته: '}
                  <strong className={textPrimary} dir="ltr">
                    {wingetUpgradesData.packageManager}
                    {wingetUpgradesData.managerVersion ? ` (${wingetUpgradesData.managerVersion})` : ''}
                  </strong>
                </span>
                {wingetUpgradesData.managerPath && (
                  <span className="font-mono text-[10px] truncate max-w-md" dir="ltr">
                    {wingetUpgradesData.managerPath}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canInstallSoftware && upgrades.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={selectedIds.length === 0 || deployingProgram}
                  onClick={() => setConfirmMode({ kind: 'batch_upgrade', ids: [...selectedIds] })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {deployingProgram ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isEn
                      ? `Upgrade Selected (${selectedIds.length})`
                      : `ارتقای انتخاب‌شده (${selectedIds.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={deployingProgram}
                  onClick={() => setConfirmMode({ kind: 'upgrade_all' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-45 ${
                    isLightMode
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  }`}
                >
                  <span>{isEn ? 'Upgrade All (--all)' : 'ارتقای همه موارد'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onScanWingetUpgrades}
              disabled={loadingWingetUpgrades || !targetIp.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingWingetUpgrades ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Scan Winget / Repo Updates' : 'اسکن آپدیت‌های موجود'}</span>
            </button>
          </div>
        </div>

        {confirmMode && (
          <div
            className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              isLightMode
                ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
            }`}
          >
            <div className="font-medium">
              {confirmMode.kind === 'single_upgrade' &&
                (isEn
                  ? `Upgrade package "${confirmMode.name}" (${confirmMode.id}) silently on ${targetIp}?`
                  : `آیا بسته «${confirmMode.name}» (${confirmMode.id}) روی ${targetIp} به صورت سایلنت ارتقا یابد؟`)}
              {confirmMode.kind === 'batch_upgrade' &&
                (isEn
                  ? `Upgrade ${confirmMode.ids.length} selected package(s) silently on ${targetIp}?`
                  : `آیا ${confirmMode.ids.length} بسته انتخاب‌شده روی ${targetIp} به صورت سایلنت ارتقا یابند؟`)}
              {confirmMode.kind === 'upgrade_all' &&
                (isEn
                  ? `Run full package upgrade (--all) for all pending third-party software on ${targetIp}?`
                  : `آیا ارتقای یکپارچه همه بسته‌های قابل آپدیت روی ${targetIp} اجرا شود؟`)}
              {confirmMode.kind === 'catalog_install' &&
                (isEn
                  ? `Silently install "${confirmMode.name}" (${confirmMode.id}) on ${targetIp}?`
                  : `آیا بسته «${confirmMode.name}» (${confirmMode.id}) به صورت سایلنت روی ${targetIp} نصب شود؟`)}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deployingProgram}
                onClick={executeConfirmedAction}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                {isEn ? 'Confirm & Execute' : 'تأیید و اجرا'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                  isLightMode
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
            </div>
          </div>
        )}

        {wingetUpgradesError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{wingetUpgradesError}</span>
          </div>
        )}

        {wingetUpgradesData && !wingetUpgradesData.available && (
          <div
            className={`rounded-xl border p-3.5 space-y-2 text-xs ${
              isLightMode
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold break-words">
                  {isEn ? wingetUpgradesData.unavailableReason : wingetUpgradesData.unavailableReasonFa}
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  {isEn
                    ? 'Tip: You can still deploy any software directly using the "Push MSI / EXE / URL / UNC" sub-tab.'
                    : 'نکته: در این حالت همچنان می‌توانید از طریق تب «نصب از فایل، URL یا شبکه» فایل MSI یا EXE را مستقیماً نصب کنید.'}
                </div>
              </div>
            </div>
            {wingetUpgradesData.rawOutput && (
              <pre
                dir="ltr"
                className={`p-2 rounded-lg border font-mono text-[10px] max-h-36 overflow-auto whitespace-pre-wrap break-all ${
                  isLightMode
                    ? 'bg-white border-amber-200 text-slate-700'
                    : 'bg-slate-900/70 border-amber-500/20 text-slate-300'
                }`}
              >
                {wingetUpgradesData.rawOutput}
              </pre>
            )}
          </div>
        )}

        {wingetUpgradesData?.available && upgrades.length === 0 && (
          <div
            className={`rounded-xl border p-5 space-y-2.5 text-center text-xs ${
              isLightMode
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            <CheckCircle2 className="w-5 h-5 mx-auto" />
            <div>
              {isEn
                ? `No pending package updates reported by ${wingetUpgradesData.packageManager} on ${wingetUpgradesData.hostname}.`
                : `تمام بسته‌های تحت پوشش ${wingetUpgradesData.packageManager} روی ${wingetUpgradesData.hostname} به‌روز هستند.`}
            </div>
            {wingetUpgradesData.rawOutput && (
              <pre
                dir="ltr"
                className={`text-start p-2.5 rounded-lg border font-mono text-[10px] max-h-40 overflow-auto whitespace-pre-wrap break-words ${
                  isLightMode
                    ? 'bg-white border-emerald-200 text-slate-700'
                    : 'bg-slate-900/70 border-emerald-500/20 text-slate-300'
                }`}
              >
                {wingetUpgradesData.rawOutput}
              </pre>
            )}
          </div>
        )}

        {upgrades.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs border-collapse">
              <thead className={isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-900 text-slate-300'}>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 px-3 text-start w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={handleToggleAll}
                      disabled={!canInstallSoftware}
                      title={isEn ? 'Select up to 15 packages' : 'انتخاب تا حداکثر ۱۵ بسته'}
                    />
                  </th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Application' : 'نام برنامه'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Package ID' : 'شناسه بسته (ID)'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Installed Ver' : 'نسخه فعلی'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Available Ver' : 'نسخه جدید'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Source' : 'منبع'}</th>
                  <th className="py-2 px-3 text-end">{isEn ? 'Action' : 'عملیات'}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLightMode ? 'divide-slate-100 bg-white' : 'divide-slate-800/70'}`}>
                {upgrades.map((u: any) => {
                  const pkgId = String(u.id || u.name);
                  const checked = selectedIds.includes(pkgId);
                  return (
                    <tr key={pkgId} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/30'}>
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectId(pkgId)}
                          disabled={!canInstallSoftware || (!checked && selectedIds.length >= 15)}
                        />
                      </td>
                      <td className={`py-2 px-3 font-semibold ${textPrimary}`}>{u.name}</td>
                      <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                        {u.id}
                      </td>
                      <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                        {u.currentVersion || '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] font-semibold text-emerald-500" dir="ltr">
                        {u.availableVersion}
                      </td>
                      <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                        {u.source || 'winget'}
                      </td>
                      <td className="py-2 px-3 text-end">
                        <button
                          type="button"
                          disabled={!canInstallSoftware || deployingProgram}
                          onClick={() => setConfirmMode({ kind: 'single_upgrade', id: pkgId, name: u.name })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-[11px] font-semibold transition cursor-pointer"
                        >
                          <ArrowUpCircle className="w-3 h-3" />
                          <span>{isEn ? 'Upgrade' : 'ارتقا'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section B: Live Package Catalog Search (winget search / apt-cache / dnf) */}
      <div className={`rounded-xl border p-4 space-y-4 ${subSurfaceBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className={`text-xs font-bold flex items-center gap-2 ${textPrimary}`}>
              <Package className="w-4 h-4 text-sky-500" />
              <span>
                {isEn
                  ? 'Live Package Repository Search & Silent Install (Winget / APT / DNF)'
                  : 'جستجو در مخزن رسمی Winget / APT / DNF و نصب سایلنت از راه دور'}
              </span>
            </div>
            <p className={`text-[11px] mt-0.5 ${textMuted}`}>
              {isEn
                ? 'Search official Winget or Linux distro repositories directly from the endpoint and push silent installs.'
                : 'جستجوی زنده در مخزن رسمی مایکروسافت (Winget) یا مخازن لینوکس و نصب بی‌صدا روی سیستم کاربر.'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className={textMuted}>{isEn ? 'Install Scope:' : 'سطح نصب:'}</span>
            <select
              value={catalogScope}
              onChange={(e) => setCatalogScope(e.target.value as 'default' | 'machine' | 'user')}
              className={`px-2.5 py-1 rounded-lg border text-xs outline-none ${inputCls}`}
            >
              <option value="default">{isEn ? 'Default' : 'پیش‌فرض'}</option>
              <option value="machine">{isEn ? 'Machine-Wide' : 'همه کاربران (Machine)'}</option>
              <option value="user">{isEn ? 'Current User' : 'کاربر فعلی (User)'}</option>
            </select>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (catalogQuery.trim().length >= 2) {
              onSearchWingetCatalog(catalogQuery.trim());
            }
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative flex-1 min-w-[240px]">
            <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 ${textMuted}`} />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search e.g. Google.Chrome, 7zip, Notepad++, AnyDesk, VLC, Adobe...'
                  : 'جستجو مثلاً Google Chrome، 7zip، Notepad++، AnyDesk، VLC...'
              }
              className={`w-full ps-8 pe-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            />
          </div>
          <button
            type="submit"
            disabled={loadingWingetSearch || catalogQuery.trim().length < 2 || !targetIp.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
          >
            {loadingWingetSearch ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>{isEn ? 'Search Repository' : 'جستجو در مخزن'}</span>
          </button>
        </form>

        {wingetSearchError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{wingetSearchError}</span>
          </div>
        )}

        {wingetSearchData && !wingetSearchData.available && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
            {isEn ? wingetSearchData.unavailableReason : wingetSearchData.unavailableReasonFa}
          </div>
        )}

        {wingetSearchData?.available && searchResults.length === 0 && (
          <div className={`rounded-xl border p-4 text-center text-xs ${textMuted}`}>
            {isEn
              ? `No repository packages matched "${wingetSearchData.query}".`
              : `بسته‌ای مطابق عبارت «${wingetSearchData.query}» در مخزن یافت نشد.`}
          </div>
        )}

        {searchResults.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-96 overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className={`sticky top-0 ${isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-900 text-slate-300'}`}>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 px-3 text-start">{isEn ? 'Package Name' : 'نام برنامه'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Package ID' : 'شناسه بسته (ID)'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Latest Ver' : 'نسخه'}</th>
                  <th className="py-2 px-3 text-start">{isEn ? 'Source' : 'منبع'}</th>
                  <th className="py-2 px-3 text-end">{isEn ? 'Install' : 'نصب'}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLightMode ? 'divide-slate-100 bg-white' : 'divide-slate-800/70'}`}>
                {searchResults.map((item: any) => (
                  <tr key={item.id} className={isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/30'}>
                    <td className={`py-2 px-3 font-semibold ${textPrimary}`}>
                      <div>{item.name}</div>
                      {item.match && <div className={`text-[10px] font-normal truncate max-w-xs ${textMuted}`}>{item.match}</div>}
                    </td>
                    <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                      {item.id}
                    </td>
                    <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                      {item.version || '—'}
                    </td>
                    <td className={`py-2 px-3 font-mono text-[11px] ${textMuted}`} dir="ltr">
                      {item.source || 'winget'}
                    </td>
                    <td className="py-2 px-3 text-end">
                      <button
                        type="button"
                        disabled={!canInstallSoftware || deployingProgram}
                        onClick={() => setConfirmMode({ kind: 'catalog_install', id: String(item.id), name: String(item.name || item.id) })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-[11px] font-semibold transition cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>{isEn ? 'Install' : 'نصب'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const PushSoftwarePackagePanel: React.FC<ProgramsDeployCommonProps> = ({
  isLightMode,
  isEn,
  targetIp,
  canInstallSoftware,
  canExecuteActions,
  canViewSecurityAvTab,
  onGoToSecurityAv,
  subSurfaceBg,
  textPrimary,
  textMuted,
  inputCls,
  deployingProgram,
  programDeployResult,
  programDeployError,
  onClearDeployResult,
  onClearDeployError,
  onDeploySoftware,
}) => {
  const [sourceMode, setSourceMode] = useState<'uploaded_file' | 'unc_or_url' | 'winget'>('uploaded_file');
  const [installerType, setInstallerType] = useState<'auto' | 'msi' | 'exe' | 'msix' | 'deb' | 'rpm'>('auto');
  const [silentArgs, setSilentArgs] = useState('');
  const [expectedSha256, setExpectedSha256] = useState('');

  // Mode: uploaded_file
  const [pickedFileName, setPickedFileName] = useState('');
  const [pickedFileSizeMb, setPickedFileSizeMb] = useState(0);
  const [pickedFileBase64, setPickedFileBase64] = useState('');
  const [fileReadError, setFileReadError] = useState<string | null>(null);
  const [hashingFile, setHashingFile] = useState(false);

  // Mode: unc_or_url
  const [sourceUrlOrUnc, setSourceUrlOrUnc] = useState('');

  // Mode: winget direct ID
  const [directPkgId, setDirectPkgId] = useState('');
  const [directWingetAction, setDirectWingetAction] = useState<'install' | 'upgrade'>('install');
  const [directScope, setDirectScope] = useState<'default' | 'machine' | 'user'>('default');

  const [confirmReady, setConfirmReady] = useState(false);

  const MAX_CLIENT_BYTES = 70 * 1024 * 1024;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileReadError(null);
    setConfirmReady(false);
    const file = e.target.files?.[0];
    if (!file) {
      setPickedFileName('');
      setPickedFileSizeMb(0);
      setPickedFileBase64('');
      return;
    }
    const lower = file.name.toLowerCase();
    if (!/\.(msi|exe|msix|deb|rpm)$/i.test(lower)) {
      setFileReadError(
        isEn
          ? 'Unsupported file type. Allowed extensions: .msi, .exe, .msix, .deb, .rpm'
          : 'فرمت فایل مجاز نیست. پسوندهای مجاز: .msi, .exe, .msix, .deb, .rpm'
      );
      return;
    }
    if (file.size === 0 || file.size > MAX_CLIENT_BYTES) {
      setFileReadError(
        isEn
          ? 'Installer file must be between 1 byte and 70 MB. For larger packages, use a UNC network share path or internal HTTP(S) URL.'
          : 'حجم فایل ارسالی نباید بیشتر از ۷۰ مگابایت باشد. برای بسته‌های حجیم‌تر از مسیر شبکه (UNC) یا لینک HTTP/HTTPS استفاده کنید.'
      );
      return;
    }

    setHashingFile(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      // Compute SHA-256 checksum client-side so admin sees and enforces integrity automatically
      if (window.crypto?.subtle) {
        const hashBuf = await window.crypto.subtle.digest('SHA-256', arrayBuf);
        const hashHex = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        setExpectedSha256(hashHex);
      }

      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          const idx = str.indexOf(',');
          resolve(idx >= 0 ? str.slice(idx + 1) : str);
        };
        reader.onerror = () => reject(new Error('Failed to read selected installer file.'));
        reader.readAsDataURL(file);
      });

      setPickedFileName(file.name);
      setPickedFileSizeMb(Number((file.size / (1024 * 1024)).toFixed(2)));
      setPickedFileBase64(b64);
    } catch (err: any) {
      setFileReadError(String(err?.message || 'Could not process installer file.'));
    } finally {
      setHashingFile(false);
    }
  };

  const canPrepareDeploy =
    canInstallSoftware &&
    targetIp.trim().length > 0 &&
    !deployingProgram &&
    !hashingFile &&
    ((sourceMode === 'uploaded_file' && pickedFileName.length > 0 && pickedFileBase64.length > 0) ||
      (sourceMode === 'unc_or_url' && sourceUrlOrUnc.trim().length >= 5) ||
      (sourceMode === 'winget' && directPkgId.trim().length >= 2));

  const handleConfirmDeploy = async () => {
    setConfirmReady(false);
    if (sourceMode === 'uploaded_file') {
      await onDeploySoftware({
        sourceType: 'uploaded_file',
        fileName: pickedFileName,
        fileContentBase64: pickedFileBase64,
        installerType,
        silentArgs: silentArgs.trim() || undefined,
        expectedSha256: expectedSha256.trim() || undefined,
      });
    } else if (sourceMode === 'unc_or_url') {
      await onDeploySoftware({
        sourceType: 'unc_or_url',
        sourceUrlOrUnc: sourceUrlOrUnc.trim(),
        installerType,
        silentArgs: silentArgs.trim() || undefined,
        expectedSha256: expectedSha256.trim() || undefined,
      });
    } else {
      await onDeploySoftware({
        sourceType: 'winget',
        wingetAction: directWingetAction,
        packageId: directPkgId.trim(),
        scope: directScope,
        silentArgs: silentArgs.trim() || undefined,
      });
    }
  };

  const silentPresets = [
    { label: 'MSI (/qn /norestart)', value: '/qn /norestart' },
    { label: 'Inno (/VERYSILENT /NORESTART)', value: '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' },
    { label: 'NSIS (/S)', value: '/S' },
    { label: 'Generic (/quiet /norestart)', value: '/quiet /norestart' },
  ];

  return (
    <div className="space-y-4">
      {!canInstallSoftware && (
        <div
          className={`rounded-xl border p-3.5 flex items-center gap-2.5 text-xs ${
            isLightMode
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          }`}
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            {isEn
              ? 'Software push is locked by your Access Policy. Enable "Install & Upgrade Software (Winget / MSI / EXE Push)" (canInstallHelpdeskSoftware) in HelpDesk Tabs & Access.'
              : 'استقرار و نصب از راه دور نرم‌افزار توسط Access Policy شما قفل شده است. برای فعال‌سازی، دسترسی «نصب و ارتقای نرم‌افزار (Winget / MSI / EXE Push)» را در تب دسترسی‌های هلپ‌دسک فعال کنید.'}
          </span>
        </div>
      )}

      <SoftwareDeployStatusBanner
        isLightMode={isLightMode}
        isEn={isEn}
        subSurfaceBg={subSurfaceBg}
        textMuted={textMuted}
        programDeployResult={programDeployResult}
        programDeployError={programDeployError}
        canViewSecurityAvTab={canViewSecurityAvTab}
        canExecuteActions={canExecuteActions}
        onGoToSecurityAv={onGoToSecurityAv}
        onClearDeployResult={onClearDeployResult}
        onClearDeployError={onClearDeployError}
      />

      <div className={`rounded-xl border p-4 space-y-4 ${subSurfaceBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className={`text-xs font-bold flex items-center gap-2 ${textPrimary}`}>
              <Upload className="w-4 h-4 text-indigo-500" />
              <span>
                {isEn
                  ? 'Push Installer Package Remotely (MSI / EXE / MSIX / UNC / URL / Winget ID)'
                  : 'نصب و استقرار بی‌صدا از راه دور (فایل MSI/EXE، مسیر شبکه UNC، لینک HTTP یا شناسه Winget)'}
              </span>
            </div>
            <p className={`text-[11px] mt-0.5 ${textMuted}`}>
              {isEn
                ? 'Uploads installer bytes over SMB2 ADMIN$ or WinRM/SSH chunked stream, verifies optional SHA-256, runs silently, collects exit codes & MSI logs, and cleans temporary files.'
                : 'ارسال مستقیم بسته نصبی از طریق SMB2 ADMIN$ یا جریان امن WinRM/SSH، بررسی یکپارچگی SHA-256، اجرای سایلنت، ثبت کد خروج و پاک‌سازی فایل موقت پس از نصب.'}
            </p>
          </div>
        </div>

        {/* Source Mode Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setSourceMode('uploaded_file');
              setConfirmReady(false);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
              sourceMode === 'uploaded_file'
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isEn ? 'Upload Installer (≤70 MB)' : 'ارسال فایل نصاب (حداکثر ۷۰MB)'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSourceMode('unc_or_url');
              setConfirmReady(false);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
              sourceMode === 'unc_or_url'
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isEn ? 'UNC Share or HTTP(S) URL' : 'مسیر شبکه (UNC) یا لینک HTTP'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSourceMode('winget');
              setConfirmReady(false);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
              sourceMode === 'winget'
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : isLightMode
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>{isEn ? 'Direct Winget / Repo ID' : 'شناسه مستقیم Winget / مخزن'}</span>
          </button>
        </div>

        {/* Mode Specific Inputs */}
        {sourceMode === 'uploaded_file' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              <div className="md:col-span-8 space-y-1.5">
                <label className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                  <HardDrive className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{isEn ? 'Select Package File (.msi, .exe, .msix, .deb, .rpm)' : 'انتخاب فایل نصاب (.msi, .exe, .msix, .deb, .rpm)'}</span>
                  <FieldInfoTooltip
                    isLightMode={isLightMode}
                    isEn={isEn}
                    whatIsIt={
                      isEn
                        ? 'Uploads an installer package from your browser directly to the remote endpoint temporary directory (preferring fast SMB2 ADMIN$ binary transfer, with WinRM/SSH fallback).'
                        : 'فایل نصاب را از سیستم اپراتور به پوشه موقت سیستم کاربر منتقل کرده (با اولویت انتقال سریع باینری SMB2 ADMIN$ و فالبک خودکار WinRM/SSH) و بلافاصله نصب می‌کند.'
                    }
                    whyNeeded={
                      isEn
                        ? 'Ideal when deploying signed company installers or hotfixes without setting up an internal file share.'
                        : 'زمانی کاربرد دارد که فایل نصاب یا ابزار سازمانی روی سیستم ادمین قرار دارد و نمی‌خواهید سرور اشتراک فایل جداگانه تنظیم کنید.'
                    }
                    example={
                      isEn
                        ? 'Pick e.g. 7z2408-x64.msi (max 70 MB); SHA-256 is verified automatically before execution.'
                        : 'مثلاً انتخاب فایل 7z2408-x64.msi (حداکثر ۷۰ مگابایت)؛ کد SHA-256 به طور خودکار پیش از نصب راستی‌آزمایی می‌شود.'
                    }
                  />
                </label>
                <input
                  type="file"
                  accept=".msi,.exe,.msix,.deb,.rpm"
                  disabled={!canInstallSoftware || deployingProgram}
                  onChange={handleFileChange}
                  className={`block w-full text-xs rounded-lg border p-2 cursor-pointer ${inputCls}`}
                />
                {fileReadError && <div className="text-[11px] text-rose-500 font-medium">{fileReadError}</div>}
                {pickedFileName && (
                  <div className={`text-[11px] flex flex-wrap items-center gap-2 ${textMuted}`}>
                    <span className="font-mono font-semibold text-indigo-500" dir="ltr">
                      {pickedFileName}
                    </span>
                    <span dir="ltr">({pickedFileSizeMb} MB)</span>
                    {hashingFile && <Loader2 className="w-3 h-3 animate-spin" />}
                  </div>
                )}
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className={`text-xs font-semibold block ${textPrimary}`}>
                  {isEn ? 'Installer Engine' : 'نوع نصاب'}
                </label>
                <select
                  value={installerType}
                  onChange={(e) => setInstallerType(e.target.value as any)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                >
                  <option value="auto">{isEn ? 'Auto-detect from extension' : 'تشخیص خودکار از پسوند'}</option>
                  <option value="msi">MSI (msiexec /i /qn + verbose log)</option>
                  <option value="exe">EXE (Silent Setup Executable)</option>
                  <option value="msix">MSIX (Add-AppxPackage)</option>
                  <option value="deb">DEB (Debian/Ubuntu apt/dpkg)</option>
                  <option value="rpm">RPM (RHEL/CentOS dnf/rpm)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {sourceMode === 'unc_or_url' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-8 space-y-1.5">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                <Globe className="w-3.5 h-3.5 text-sky-500" />
                <span>{isEn ? 'UNC Network Share Path or HTTP(S) Download URL' : 'مسیر اشتراکی شبکه (UNC) یا لینک مستقیم HTTP/HTTPS'}</span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  whatIsIt={
                    isEn
                      ? 'Instructs the endpoint to pull an installer directly from a domain file server UNC share (\\\\filesrv\\software\\setup.msi) or an internal/vendor HTTP(S) package URL.'
                      : 'به سیستم مقصد دستور می‌دهد نصاب را مستقیماً از مسیر شبکه دامنه (\\\\filesrv\\software\\setup.msi) یا آدرس دانلود HTTP/HTTPS دریافت و نصب کند.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Supports large packages (>70 MB) such as Microsoft Office, AutoCAD, or VPN clients without streaming large binaries through the portal backend.'
                      : 'برای نرم‌افزارهای حجیم بالای ۷۰ مگابایت (مانند آفیس، اتوکد یا کلاینت‌های سازمانی) ایده‌آل است و ترافیکی به پنل تحمیل نمی‌کند.'
                  }
                  example={
                    isEn
                      ? '\\\\dc01\\netlogon\\installers\\AnyDesk.msi or https://packages.corp.local/chrome_enterprise_x64.msi'
                      : '\\\\fs01\\software\\ChromeStandaloneEnterprise64.msi یا https://packages.corp.local/app.msi'
                  }
                />
              </label>
              <input
                type="text"
                dir="ltr"
                value={sourceUrlOrUnc}
                onChange={(e) => {
                  setSourceUrlOrUnc(e.target.value);
                  setConfirmReady(false);
                }}
                placeholder="\\fileserver\software\setup.msi  or  https://repo.corp.local/app.msi"
                className={`w-full px-3 py-2 rounded-lg border font-mono text-xs outline-none ${inputCls}`}
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label className={`text-xs font-semibold block ${textPrimary}`}>
                {isEn ? 'Installer Engine' : 'نوع نصاب'}
              </label>
              <select
                value={installerType}
                onChange={(e) => setInstallerType(e.target.value as any)}
                className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              >
                <option value="auto">{isEn ? 'Auto-detect from URL/path' : 'تشخیص خودکار از مسیر'}</option>
                <option value="msi">MSI (msiexec)</option>
                <option value="exe">EXE (Silent EXE)</option>
                <option value="msix">MSIX (AppX)</option>
                <option value="deb">DEB (Linux apt/dpkg)</option>
                <option value="rpm">RPM (Linux dnf/rpm)</option>
              </select>
            </div>
          </div>
        )}

        {sourceMode === 'winget' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-6 space-y-1.5">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                <Package className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isEn ? 'Winget / APT / DNF Exact Package ID' : 'شناسه دقیق بسته در Winget / APT / DNF'}</span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  whatIsIt={
                    isEn
                      ? 'Exact repository package identifier passed directly to winget (--exact --id) or Linux apt-get / dnf.'
                      : 'شناسه دقیق بسته نرم‌افزاری که مستقیماً به دستور winget (--exact --id) یا apt/dnf ارسال می‌شود.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Prevents ambiguous partial matches and ensures repeatable, auditable deployments.'
                      : 'از نصب بسته‌های مشابه یا اشتباه جلوگیری کرده و استقرار دقیق و قابل ممیزی را تضمین می‌کند.'
                  }
                  example="Google.Chrome, Mozilla.Firefox, 7zip.7zip, Notepad++.Notepad++"
                />
              </label>
              <input
                type="text"
                dir="ltr"
                value={directPkgId}
                onChange={(e) => {
                  setDirectPkgId(e.target.value);
                  setConfirmReady(false);
                }}
                placeholder="e.g. Google.Chrome or 7zip.7zip or curl"
                className={`w-full px-3 py-2 rounded-lg border font-mono text-xs outline-none ${inputCls}`}
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className={`text-xs font-semibold block ${textPrimary}`}>
                {isEn ? 'Operation' : 'نوع عملیات'}
              </label>
              <select
                value={directWingetAction}
                onChange={(e) => setDirectWingetAction(e.target.value as 'install' | 'upgrade')}
                className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              >
                <option value="install">{isEn ? 'Install Package' : 'نصب بسته (Install)'}</option>
                <option value="upgrade">{isEn ? 'Upgrade Package' : 'ارتقای بسته (Upgrade)'}</option>
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className={`text-xs font-semibold block ${textPrimary}`}>
                {isEn ? 'Scope' : 'سطح نصب'}
              </label>
              <select
                value={directScope}
                onChange={(e) => setDirectScope(e.target.value as 'default' | 'machine' | 'user')}
                className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              >
                <option value="default">{isEn ? 'Default' : 'پیش‌فرض'}</option>
                <option value="machine">{isEn ? 'Machine (--scope machine)' : 'سیستمی (Machine)'}</option>
                <option value="user">{isEn ? 'User (--scope user)' : 'کاربری (User)'}</option>
              </select>
            </div>
          </div>
        )}

        {/* Silent Arguments + Optional SHA-256 Checksum */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pt-1 border-t border-slate-200 dark:border-slate-800">
          <div className={sourceMode === 'winget' ? 'md:col-span-12 space-y-1.5' : 'md:col-span-7 space-y-1.5'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {sourceMode === 'winget'
                    ? isEn
                      ? 'Optional Override Installer Arguments (--override)'
                      : 'آرگومان اختیاری نصاب (--override)'
                    : isEn
                    ? 'Silent Installer Arguments (Optional / Preset)'
                    : 'آرگومان‌های نصب سایلنت (اختیاری / پیش‌فرض هوشمند)'}
                </span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  whatIsIt={
                    isEn
                      ? 'Unattended command-line switches passed safely to msiexec or setup.exe so no GUI wizard blocks remote completion.'
                      : 'سوئیچ‌های خط فرمان برای نصب بی‌صدا (Unattended) بدون نمایش پنجره‌های نصب روی صفحه کاربر.'
                  }
                  whyNeeded={
                    isEn
                      ? 'MSI files default to "/qn /norestart"; EXE installers vary by vendor (Inno Setup uses /VERYSILENT, NSIS uses /S, InstallShield uses /quiet /norestart).'
                      : 'فایل‌های MSI به صورت پیش‌فرض با /qn /norestart نصب می‌شوند، اما فایل‌های EXE بر اساس سازنده به /VERYSILENT یا /S نیاز دارند.'
                  }
                  example="/VERYSILENT /SUPPRESSMSGBOXES /NORESTART"
                />
              </label>
            </div>
            <input
              type="text"
              dir="ltr"
              value={silentArgs}
              onChange={(e) => setSilentArgs(e.target.value)}
              placeholder={
                sourceMode === 'winget'
                  ? 'Optional e.g. /VERYSILENT'
                  : isEn
                  ? 'Leave blank for auto default (/qn /norestart for MSI, /VERYSILENT /NORESTART for EXE)'
                  : 'خالی بگذارید تا مقدار استاندارد خودکار اعمال شود (/qn برای MSI یا /VERYSILENT برای EXE)'
              }
              className={`w-full px-3 py-2 rounded-lg border font-mono text-xs outline-none ${inputCls}`}
            />
            {sourceMode !== 'winget' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {silentPresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSilentArgs(preset.value)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono transition cursor-pointer ${
                      silentArgs === preset.value
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : isLightMode
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {sourceMode !== 'winget' && (
            <div className="md:col-span-5 space-y-1.5">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${textPrimary}`}>
                <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
                <span>{isEn ? 'SHA-256 Checksum Verification' : 'کد کنترل یکپارچگی SHA-256'}</span>
                <FieldInfoTooltip
                  isLightMode={isLightMode}
                  isEn={isEn}
                  whatIsIt={
                    isEn
                      ? '64-character SHA-256 hash checked both on server upload and on the target endpoint right before executing the installer.'
                      : 'هش ۶۴ کاراکتری SHA-256 که پیش از اجرای فایل نصاب روی سیستم مقصد راستی‌آزمایی می‌شود تا از دستکاری یا خرابی فایل جلوگیری شود.'
                  }
                  whyNeeded={
                    isEn
                      ? 'Protects against corrupted downloads, MITM tampering, or partial SMB transfers before elevating installer execution.'
                      : 'تضمین می‌کند فایل نصاب حین انتقال شبکه خراب یا دستکاری نشده باشد.'
                  }
                  example="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
                />
              </label>
              <input
                type="text"
                dir="ltr"
                value={expectedSha256}
                onChange={(e) => setExpectedSha256(e.target.value)}
                placeholder={isEn ? 'Optional 64-char hex digest (auto-filled on file pick)' : 'اختیاری (هنگام انتخاب فایل خودکار پر می‌شود)'}
                className={`w-full px-3 py-2 rounded-lg border font-mono text-[11px] outline-none ${inputCls}`}
              />
            </div>
          )}
        </div>

        {/* Confirm / Deploy Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          {!confirmReady ? (
            <button
              type="button"
              disabled={!canPrepareDeploy}
              onClick={() => setConfirmReady(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-semibold transition cursor-pointer"
            >
              {deployingProgram ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isEn ? 'Review & Push Software Package' : 'بررسی و استقرار بسته نرم‌افزاری'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 w-full justify-between rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3">
              <div className={`text-xs font-medium ${textPrimary}`}>
                {isEn
                  ? `Confirm remote silent ${sourceMode === 'winget' && directWingetAction === 'upgrade' ? 'upgrade' : 'installation'} on ${targetIp} (${
                      sourceMode === 'uploaded_file'
                        ? pickedFileName
                        : sourceMode === 'unc_or_url'
                        ? sourceUrlOrUnc.trim()
                        : directPkgId.trim()
                    })?`
                  : `آیا عملیات نصب/ارتقای از راه دور روی ${targetIp} (${
                      sourceMode === 'uploaded_file'
                        ? pickedFileName
                        : sourceMode === 'unc_or_url'
                        ? sourceUrlOrUnc.trim()
                        : directPkgId.trim()
                    }) تأیید و اجرا شود؟`}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deployingProgram}
                  onClick={handleConfirmDeploy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {deployingProgram && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEn ? 'Confirm & Deploy Now' : 'تأیید و اجرای فوری'}</span>
                </button>
                <button
                  type="button"
                  disabled={deployingProgram}
                  onClick={() => setConfirmReady(false)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
