import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
      errorMessage: error.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-3 text-red-700 mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-bold text-slate-900">
                ডেটা লোড বা সংরক্ষণে সমস্যা হয়েছে
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              নিরাপত্তা বা নেটওয়ার্ক সংক্রান্ত একটি ত্রুটির কারণে এই অপারেশনটি সম্পন্ন করা যায়নি। অনুগ্রহ করে পৃষ্ঠাটি রিলোড করুন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-6 overflow-x-auto">
              <code className="text-xs font-mono text-slate-700 break-all">
                {this.state.errorMessage}
              </code>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
