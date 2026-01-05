
import React from 'react';
import { Monitor, Twitter, Linkedin, Github } from 'lucide-react';

interface FooterProps {
  onAuthClick: () => void;
  onViewChange: (view: 'home' | 'contact' | 'privacy' | 'terms' | 'cookies') => void;
}

export const Footer: React.FC<FooterProps> = ({ onAuthClick, onViewChange }) => {
  return (
    <footer className="bg-white/50 backdrop-blur-md border-t border-gray-100 pt-24 pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-24">
          <h2 className="text-4xl font-black text-gray-900 mb-8 tracking-tighter">Ready to transform your screens?</h2>
          <div className="flex flex-wrap justify-center gap-4">
            <a 
              href="/app/signup"
              className="rounded-full bg-gray-900 px-10 py-5 text-lg font-black text-white shadow-2xl transition-all hover:bg-black hover:scale-105 active:scale-95"
            >
              Start your free trial
            </a>
            <button 
              onClick={() => onViewChange('contact')}
              className="rounded-full border border-gray-200 bg-white px-10 py-5 text-lg font-black text-gray-900 transition-all hover:border-gray-300 hover:bg-gray-50 active:scale-95"
            >
              Contact Sales
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-12 mb-16 pt-16 border-t border-gray-100">
          <div className="col-span-2">
            <div 
              className="flex items-center gap-2 mb-6 cursor-pointer group"
              onClick={() => onViewChange('home')}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white transition-transform group-hover:scale-105">
                <Monitor size={18} strokeWidth={2.5} />
              </div>
              <span className="text-xl font-black tracking-tight text-gray-900">ExiBit</span>
            </div>
            <p className="text-gray-500 max-w-xs mb-8 font-medium">
              Empowering businesses to communicate better through smart digital signage technology.
            </p>
            <div className="text-[10px] text-gray-400 font-black uppercase tracking-[0.3em] mb-8">
              Exhibit TV
            </div>
            <div className="flex gap-4">
              <Twitter className="h-5 w-5 text-gray-400 hover:text-blue-400 cursor-pointer" />
              <Linkedin className="h-5 w-5 text-gray-400 hover:text-blue-700 cursor-pointer" />
              <Github className="h-5 w-5 text-gray-400 hover:text-black cursor-pointer" />
            </div>
          </div>
          
          <div>
            <h4 className="font-black text-gray-900 mb-6 text-xs uppercase tracking-widest">Product</h4>
            <ul className="space-y-4 text-sm text-gray-500 font-medium">
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">Features</button></li>
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">CMS</button></li>
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">Android Stick</button></li>
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">Pricing</button></li>
            </ul>
          </div>

          <div>
            <h4 className="font-black text-gray-900 mb-6 text-xs uppercase tracking-widest">Resources</h4>
            <ul className="space-y-4 text-sm text-gray-500 font-medium">
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">Documentation</button></li>
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">API</button></li>
              <li><button onClick={() => onViewChange('contact')} className="hover:text-blue-600">Guides</button></li>
              <li><button onClick={() => onViewChange('contact')} className="hover:text-blue-600">Support</button></li>
            </ul>
          </div>

          <div>
            <h4 className="font-black text-gray-900 mb-6 text-xs uppercase tracking-widest">Company</h4>
            <ul className="space-y-4 text-sm text-gray-500 font-medium">
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">About</button></li>
              <li><button onClick={() => onViewChange('home')} className="hover:text-blue-600">Careers</button></li>
              <li><button onClick={() => onViewChange('contact')} className="hover:text-blue-600">Contact</button></li>
              <li><button onClick={() => onViewChange('terms')} className="hover:text-blue-600">Legal</button></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-center gap-4 pt-8 border-t border-gray-100 text-[10px] font-black uppercase tracking-widest text-gray-400">
          <p>© 2026 Exhibit TV. All rights reserved.</p>
          <div className="flex gap-8">
            <button onClick={() => onViewChange('privacy')} className="hover:text-gray-900 transition-colors">Privacy Policy</button>
            <button onClick={() => onViewChange('terms')} className="hover:text-gray-900 transition-colors">Terms of Service</button>
            <button onClick={() => onViewChange('cookies')} className="hover:text-gray-900 transition-colors">Cookies</button>
          </div>
        </div>
      </div>
    </footer>
  );
};
