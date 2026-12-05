import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, ExternalLink, Moon, Sun, Globe } from 'lucide-react';
import { ModalHeaderControls } from './ModalHeaderControls';
import { FieldInfoTooltip } from './FieldInfoTooltip';
import { HttpErrorPage, HttpErrorCode, ORDERED_ERROR_CODES } from './HttpErrorPage';
import { useModalDock } from '../../context/ModalDockContext';

interface ErrorPagesPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: HttpErrorCode;
  isLightMode?: boolean;
  isEn?: boolean;
}

const DOCK_ID = 'http_error_pages_preview';

export const ErrorPagesPreviewModal: React.FC<ErrorPagesPreviewModalProps> = ({
  isOpen,
  onClose,
  initialCode = 404,
  isLightMode = false,
  isEn = true,
}) => {
  const { dockModal, undockModal } = useModalDock();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [previewCode, setPreviewCode] = useState<HttpErrorCode>(initialCode);
  const [previewThemeLight, setPreviewThemeLight] = useState<boolean>(isLightMode);
  const [previewLang, setPreviewLang] = useState<'en' | 'fa'>(isEn ? 'en' : 'fa');

  useEffect(() => {
    if (isOpen) {
      setIsMinimized(false);
      setPreviewThemeLight(isLightMode);
      setPreviewLang(isEn ? 'en' : 'fa');
    }
  }, [isOpen, isLightMode, isEn]);

  const handleClose = useCallback(() => {
    undockModal(DOCK_ID);
    setIsMinimized(false);
    onClose();
  }, [undockModal, onClose]);

  const handleMinimize = useCallback(() => {
    setIsMinimized(true);
    dockModal({
      id: DOCK_ID,
      labelEn: `Error Pages (${previewCode})`,
      labelFa: `صفحات خطا (${previewCode})`,
      badge: 'HTTP UI',
      category: 'system',
      keepCurrentTab: true,
      onRestore: () => {
        setIsMinimized(false);
      },
      onClose: () => {
        setIsMinimized(false);
        onClose();
      },
    });
  }, [dockModal, previewCode, onClose]);

  if (!isOpen || isMinimized || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex flex-col items-center justify-center transition-all duration-200 ${
        isMaximized ? 'p-0' : 'p-3 sm:p-6 bg-black/75 backdrop-blur-sm'
      }`}
      dir={isEn ? 'ltr' : 'rtl'}
    >
      <div
        className={`flex flex-col overflow-hidden transition-all duration-200 ${
          isMaximized
            ? 'w-full h-full max-w-none max-h-full rounded-none border-none'
            : 'w-full max-w-5xl max-h-[88vh] rounded-2xl border shadow-2xl'
        } ${
          isLightMode
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-950 border-slate-800 text-slate-100'
        }`}
      >
        {/* Standard Modal Header with Close, Minimize, Maximize Controls */}
        <div
          className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className={`text-sm font-bold truncate ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                  {isEn ? 'HTTP & Gateway Error Pages Gallery' : 'گالری صفحات خطای HTTP و دروازه شبکه'}
                </h2>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Custom HTTP & NGINX Error Suite' : 'مجموعه صفحات خطای سفارشی و دروازه'}
                  infoWhatEn="Interactive animated screens for HTTP 404, 502 Bad Gateway, 503 Service Unavailable, 500 Internal Error, 403 Forbidden, and 504 Timeout."
                  infoWhatFa="صفحات تعاملی و انیمیشنی برای خطاهای ۴۰۴، ۵۰۲ Bad Gateway، ۵۰۳، ۵۰۰، ۴۰۳ و ۵۰۴."
                  infoWhyEn="Provides immediate diagnostic feedback, live /api/health recovery probing, and consistent UX even when NGINX reverse proxy catches an upstream restart."
                  infoWhyFa="در زمان ریبوت سرویس یا مسیرهای نامعتبر، به جای خطای خشک مرورگر/NGINX، صفحه زیبا با قابلیت تست زنده سلامت نمایش داده می‌شود."
                  infoExampleEn="/error/404, /error/502, /_errors/502.html"
                  infoExampleFa="/error/404 یا /error/502 یا /_errors/502.html"
                />
              </div>
              <p className={`text-[11px] truncate ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn
                  ? 'Synced across React Router fallback, ErrorBoundary, Express, and NGINX 502/503/504 upstream handlers.'
                  : 'یکپارچه در لایه React، ErrorBoundary، سرور Express و صفحات خطای مستقل NGINX.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Preview Theme Switch */}
            <button
              type="button"
              onClick={() => setPreviewThemeLight((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border flex items-center gap-1.5 cursor-pointer transition-colors ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
              title={isEn ? 'Toggle Light/Dark preview' : 'تغییر پیش‌نمایش روشن/تیره'}
            >
              {previewThemeLight ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{previewThemeLight ? (isEn ? 'Light' : 'روشن') : (isEn ? 'Dark' : 'تیره')}</span>
            </button>

            {/* Preview Language Switch */}
            <button
              type="button"
              onClick={() => setPreviewLang((l) => (l === 'en' ? 'fa' : 'en'))}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{previewLang.toUpperCase()}</span>
            </button>

            <ModalHeaderControls
              onClose={handleClose}
              onMinimize={handleMinimize}
              onMaximizeToggle={() => setIsMaximized((v) => !v)}
              isMaximized={isMaximized}
              isLightMode={isLightMode}
              isEn={isEn}
            />
          </div>
        </div>

        {/* Live Interactive Error Stage */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          <HttpErrorPage
            statusCode={previewCode}
            requestedPath={`/error/${previewCode}`}
            isLightMode={previewThemeLight}
            forceLanguage={previewLang}
            showCodeSwitcher={true}
            onSelectStatusCode={(c) => setPreviewCode(c)}
            onGoHome={handleClose}
            onGoBack={() => {
              const idx = ORDERED_ERROR_CODES.indexOf(previewCode);
              const prevIdx = (idx - 1 + ORDERED_ERROR_CODES.length) % ORDERED_ERROR_CODES.length;
              setPreviewCode(ORDERED_ERROR_CODES[prevIdx]);
            }}
            compactMode={true}
          />
        </div>

        {/* Server Endpoint Quick Reference Footer */}
        <div
          className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0 min-w-0 ${
            isLightMode
              ? 'bg-slate-50 border-slate-200 text-slate-600'
              : 'bg-slate-900/80 border-slate-800 text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2 font-mono min-w-0 flex-1">
            <ExternalLink className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
              {isEn
                ? `Standalone Server / NGINX URL: /error/${previewCode} · Static: /_errors/${previewCode}.html`
                : `آدرس مستقیم سرور / NGINX: /error/${previewCode} · فایل استاتیک: /_errors/${previewCode}.html`}
            </span>
          </div>
          <span className="font-mono opacity-80 shrink-0">HTTP {previewCode}</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
