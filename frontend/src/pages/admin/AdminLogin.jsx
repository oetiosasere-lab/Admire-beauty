import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldCheck, Lock, Mail, Eye, EyeOff, AlertCircle } from 'lucide-react';

export const AdminLogin = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const loggedUser = await login(email, password);
      if (loggedUser.role !== 'admin') {
        setError('Access denied: This account does not possess administrator privileges.');
      }
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials. Please verify your email and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F3ED] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-espresso-950 text-gold-400 shadow-luxury mb-2">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-espresso-950">
            Admire Beauty
          </h1>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold-600">
            Administrative Portal
          </p>
          <p className="text-xs text-taupe-600 font-light max-w-xs mx-auto pt-1">
            Secure access restricted to authorized studio management and lead artists.
          </p>
        </div>

        {/* Card */}
        <div className="bg-cream-50 border border-champagne-300 rounded-3xl p-8 shadow-luxury">
          {error && (
            <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-espresso-900 mb-1.5 uppercase tracking-wider">
                Admin Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-taupe-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@admirebeauty.com"
                  className="w-full pl-10 pr-4 py-3 bg-cream-100/70 border border-champagne-300 rounded-xl text-sm text-espresso-950 placeholder:text-taupe-400 focus:outline-none focus:ring-2 focus:ring-gold-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-espresso-900 mb-1.5 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-taupe-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-11 py-3 bg-cream-100/70 border border-champagne-300 rounded-xl text-sm text-espresso-950 placeholder:text-taupe-400 focus:outline-none focus:ring-2 focus:ring-gold-500 focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-taupe-400 hover:text-espresso-900"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-full bg-espresso-950 text-cream-50 text-xs font-semibold uppercase tracking-widest hover:bg-espresso-900 active:scale-[0.99] disabled:opacity-50 transition-all shadow-md flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-gold-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                'Authenticate & Access Portal'
              )}
            </button>
          </form>

          {/* Quick Helper for Admin Access */}
          <div className="mt-6 pt-5 border-t border-champagne-200 text-center">
            <p className="text-[11px] text-taupe-500">
              Default administrative credentials: <br />
              <code className="text-espresso-900 font-mono text-[10px] bg-champagne-200/50 px-1.5 py-0.5 rounded">
                admin@admirebeauty.com
              </code>{' '}
              / <code className="text-espresso-900 font-mono text-[10px] bg-champagne-200/50 px-1.5 py-0.5 rounded">adminpassword123</code>
            </p>
          </div>
        </div>

        {/* Return to website */}
        <div className="text-center mt-6">
          <Link
            to="/"
            className="text-xs text-taupe-500 hover:text-espresso-950 transition-colors inline-flex items-center gap-1.5 font-medium"
          >
            ← Return to public website
          </Link>
        </div>
      </div>
    </div>
  );
};
