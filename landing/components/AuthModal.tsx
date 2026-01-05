
import React, { useEffect } from 'react';
import { Monitor, X, ArrowRight, LogIn } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSignUp = () => {
    window.location.href = '/app/signup';
  };

  const handleLogin = () => {
    window.location.href = '/app/login';
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      
      {/* Modal Container */}
      <div className="relative w-full max-w-lg overflow-hidden rounded-[32px] bg-white shadow-2xl animate-in zoom-in duration-300">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-900 transition-all"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-900 p-8 text-white text-center relative overflow-hidden">
          <div className="absolute inset-0 grid-pattern opacity-10" />
          <div className="relative z-10">
            <div className="flex items-center justify-center gap-2 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md">
                <Monitor size={22} className="text-white" />
              </div>
            </div>
            <h2 className="text-2xl font-black mb-2">Welcome to ExiBit</h2>
            <p className="text-blue-100/80 text-sm font-medium">Digital signage made simple</p>
          </div>
        </div>

        {/* Actions */}
        <div className="p-8 space-y-4">
          <button 
            onClick={handleSignUp}
            className="w-full py-4 rounded-2xl bg-blue-600 text-white font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 active:scale-[0.98] flex items-center justify-center gap-2"
          >
            Create Free Account <ArrowRight size={18} />
          </button>
          
          <button 
            onClick={handleLogin}
            className="w-full py-4 rounded-2xl border border-gray-200 bg-white text-gray-700 font-bold hover:bg-gray-50 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <LogIn size={18} /> Sign In to Dashboard
          </button>

          <p className="text-[11px] text-gray-400 text-center leading-relaxed font-medium pt-4">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </div>
    </div>
  );
};
