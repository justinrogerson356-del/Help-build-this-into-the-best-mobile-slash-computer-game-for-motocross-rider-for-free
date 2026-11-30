import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let msg = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(msg) as { error?: string; path?: string; operationType?: string };
      if (parsed && parsed.error) {
        msg = `Sync error (${parsed.operationType ?? 'read'} ${parsed.path ?? ''}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: msg };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('APEX MX Boundary:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10] text-slate-100 p-6">
          <div className="max-w-md w-full rounded-xl border border-white/15 bg-[#12161E] p-6 shadow-2xl space-y-4">
            <div className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400">
              APEX MX Recovery
            </div>
            <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
              Session Interrupted
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="w-full py-2.5 px-4 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider text-sm transition cursor-pointer"
            >
              Return to Paddock
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
