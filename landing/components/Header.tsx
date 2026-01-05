
import React from 'react';
import { Monitor, Menu, ShoppingCart } from 'lucide-react';

interface HeaderProps {
  onAuthClick: () => void;
  onContactClick: () => void;
  onOrderClick: () => void;
  onLogoClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onAuthClick, onContactClick, onOrderClick, onLogoClick }) => {
  const handleSignIn = () => {
    window.location.href = '/app/login';
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-gray-100 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div 
          className="flex items-center gap-2 cursor-pointer group"
          onClick={onLogoClick}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-lg shadow-blue-200 transition-transform group-hover:scale-105">
            <Monitor size={18} strokeWidth={2.5} />
          </div>
          <span className="text-xl font-bold tracking-tight text-gray-900">ExiBit</span>
        </div>
        
        <nav className="hidden md:flex items-center space-x-8">
          <a href="#features" onClick={onLogoClick} className="text-sm font-medium text-gray-600 transition-colors hover:text-blue-600">Features</a>
          <button onClick={onOrderClick} className="text-sm font-medium text-gray-600 transition-colors hover:text-blue-600">Product</button>
          <a href="#pricing" onClick={onLogoClick} className="text-sm font-medium text-gray-600 transition-colors hover:text-blue-600">Pricing</a>
          <button onClick={onContactClick} className="text-sm font-medium text-gray-600 transition-colors hover:text-blue-600">Contact</button>
        </nav>

        <div className="flex items-center gap-4">
          <button 
            onClick={onOrderClick}
            className="hidden items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700 md:flex"
          >
            <ShoppingCart size={18} />
            Order Now
          </button>
          <button 
            onClick={handleSignIn}
            className="rounded-full bg-gray-900 px-5 py-2 text-sm font-medium text-white transition-all hover:bg-gray-800 hover:shadow-xl active:scale-95"
          >
            Sign In
          </button>
          <button className="md:hidden">
            <Menu className="h-6 w-6 text-gray-600" />
          </button>
        </div>
      </div>
    </header>
  );
};
