import React, { Component, ErrorInfo, ReactNode } from 'react';
import { HttpErrorPage } from './common/HttpErrorPage';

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
  }

  public handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      window.location.reload();
    }
  };

  public handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      const resolvedLang: 'en' | 'fa' | undefined =
        this.props.isEn !== undefined ? (this.props.isEn ? 'en' : 'fa') : undefined;
      const details = [
        this.state.error ? `${this.state.error.name}: ${this.state.error.message}` : '',
        this.state.error?.stack || '',
        this.state.errorInfo?.componentStack || '',
      ]
        .filter(Boolean)
        .join('\n\n');

      return (
        <HttpErrorPage
          statusCode={500}
          forceLanguage={resolvedLang}
          errorTitle={this.props.fallbackTitle}
          errorMessage={this.state.error?.message}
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
