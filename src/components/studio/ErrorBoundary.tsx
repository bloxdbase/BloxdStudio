import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-[#f2f3f5] text-[#1f2328] p-6 font-sans">
          <div className="max-w-md w-full bg-white border border-[#d4d4d8] rounded-lg shadow-lg p-6 text-center space-y-4">
            <h1 className="text-lg font-bold text-[#111827]">Bloxd Studio hit an error</h1>
            <p className="text-sm text-[#4b5563] break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#0078d4] hover:bg-[#006abc] text-white text-sm font-medium rounded cursor-pointer"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
