import React, { Component, ErrorInfo, ReactNode } from 'react';
import { HttpErrorPage } from './common/HttpErrorPage';
import {
  forceHardReload,
  isChunkLoadError,
  triggerChunkRecoveryReload,
} from '../utils/lazyWithRetry';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  isEn?: boolean;
  compactMode?: boolean;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary caught error]:', error, errorInfo);
    this.setState({ errorInfo });
    if (isChunkLoadError(error)) {
      triggerChunkRecoveryReload();
    }
  }

  public handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      forceHardReload();
    }
  };

  public handleReset = () => {
    if (isChunkLoadError(this.state.error)) {
      forceHardReload();
      return;
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      let resolvedLang: 'en' | 'fa' | undefined =
        this.props.isEn !== undefined ? (this.props.isEn ? 'en' : 'fa') : undefined;
      if (!resolvedLang && typeof window !== 'undefined') {
        const storedLang = window.localStorage.getItem('app_language');
        if (storedLang === 'en' || storedLang === 'fa') {
          resolvedLang = storedLang;
        }
      }
      const isEnLang = resolvedLang === 'en';
      const chunkErr = isChunkLoadError(this.state.error);

      const details = [
        this.state.error ? `${this.state.error.name}: ${this.state.error.message}` : '',
        this.state.error?.stack || '',
        this.state.errorInfo?.componentStack || '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const chunkTitle = isEnLang
        ? 'Updated Application Modules Detected'
        : 'نیاز به بارگذاری مجدد ماژول‌های جدید پنل';
      const chunkMessage = isEnLang
        ? 'The panel assets on the server changed or a module chunk could not be loaded cleanly. Click Retry to reload the latest interface files.'
        : 'فایل‌ها و ماژول‌های پنل روی سرور بروزرسانی شده‌اند یا یک ماژول بارگذاری نشد. برای دریافت نسخه جدید روی دکمه تلاش مجدد کلیک کنید.';

      return (
        <HttpErrorPage
          statusCode={500}
          forceLanguage={resolvedLang}
          errorTitle={this.props.fallbackTitle || (chunkErr ? chunkTitle : undefined)}
          errorMessage={chunkErr ? `${chunkMessage}${this.state.error?.message ? ` (${this.state.error.message})` : ''}` : this.state.error?.message}
          errorDetails={details}
          onRetry={this.handleReset}
          onGoHome={this.handleGoHome}
          compactMode={this.props.compactMode}
        />
      );
    }

    return this.props.children;
  }
}
