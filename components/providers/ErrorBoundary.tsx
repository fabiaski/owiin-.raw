'use client';

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Ha ocurrido un error inesperado.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-[#8F001A] bg-[#540012]/60 p-8 rounded-2xl space-y-4">
            <p className="font-mono text-xs tracking-wider text-[#FF6B7A]">owiin.raw</p>
            <h2 className="text-2xl font-semibold">Ocurrió un problema con la sesión o permisos</h2>
            <p className="text-sm text-[#FFE7EA]/80 break-words font-mono">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg bg-[#D4193C] text-[#FFE7EA] text-sm font-medium hover:bg-[#FF6B7A] hover:text-[#2B010B] transition-colors"
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
