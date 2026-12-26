import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';

export default function InviteSignup() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-slate-900">Invitation unavailable</h1>
        <p className="text-sm text-slate-600 mt-3">
          Task invitations are no longer available. Contact your administrator for access.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
        >
          Go to Sign In
        </Link>
      </div>
    </div>
  );
}
