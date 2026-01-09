
import React, { useState } from 'react';
import { Check, ArrowRight } from 'lucide-react';

interface PricingProps {
  onAuthClick: () => void;
}

export const Pricing: React.FC<PricingProps> = ({ onAuthClick }) => {
  const [isAnnual, setIsAnnual] = useState(true);

  const perks = [
    "Full access to the ExiBit dashboard",
    "Manage unlimited content and playlists",
    "Instant content updates across screens",
    "Offline playback supported",
    "Android TV stick compatible",
    "Multi-location screen management",
    "Ongoing updates and improvements"
  ];

  return (
    <section id="pricing" className="py-24 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-50/50 rounded-full blur-[120px] -z-10" />
      
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-5xl tracking-tighter">Simple, Per-Screen Pricing</h2>
          <p className="mt-4 text-lg text-gray-600 font-medium">Scale your communication as you grow.</p>
          
          <div className="mt-10 flex items-center justify-center gap-4">
            <span className={`text-xs font-black uppercase tracking-widest ${!isAnnual ? 'text-gray-900' : 'text-gray-400'}`}>Pay Monthly</span>
            <button 
              onClick={() => setIsAnnual(!isAnnual)}
              className="relative w-14 h-7 rounded-full bg-gray-900 transition-colors p-1"
            >
              <div className={`w-5 h-5 rounded-full bg-white transition-transform ${isAnnual ? 'translate-x-7' : 'translate-x-0'}`} />
            </button>
            <span className={`text-xs font-black uppercase tracking-widest ${isAnnual ? 'text-gray-900' : 'text-gray-400'}`}>Pay Yearly</span>
            <span className="bg-green-100 text-green-700 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-widest">Save 20%</span>
          </div>
        </div>

        <div className="mx-auto max-w-5xl">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-0 rounded-[40px] overflow-hidden border border-gray-200 bg-white/80 backdrop-blur-md shadow-2xl">
            {/* Price Column */}
            <div className="lg:col-span-2 bg-blue-600 p-12 text-white flex flex-col justify-center">
               <h3 className="text-2xl font-black mb-2 uppercase tracking-tighter">Professional</h3>
               <p className="text-blue-100 mb-8 font-medium">Designed for businesses that want reliable, scalable screen management.</p>
               
               <div className="mb-8">
                  <div className="flex items-baseline gap-1">
                    <span className="text-6xl font-black tracking-tighter">${isAnnual ? '7.50' : '9.99'}</span>
                    <span className="text-blue-100 text-lg font-bold">/ screen / mo</span>
                  </div>
                  <p className="text-[10px] text-blue-200 mt-2 font-black uppercase tracking-widest">
                    {isAnnual ? 'Billed annually ($90/yr per screen)' : 'Billed monthly'}
                  </p>
               </div>

               <a 
                 href="/app/signup"
                 className="w-full bg-white text-blue-600 py-5 rounded-2xl font-black text-lg hover:bg-gray-50 transition-all shadow-xl shadow-black/10 active:scale-[0.98] block text-center"
               >
                 Get started for free
               </a>
               <p className="text-center text-[10px] text-blue-200/60 mt-4 font-black uppercase tracking-[0.2em]">No credit card required</p>
            </div>

            {/* Features Column */}
            <div className="lg:col-span-3 p-12 flex flex-col justify-center">
               <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-8">What's included</p>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-8">
                  {perks.map((perk, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="mt-1 h-5 w-5 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shadow-sm">
                        <Check size={12} strokeWidth={4} />
                      </div>
                      <span className="text-gray-700 text-sm leading-tight font-semibold">{perk}</span>
                    </div>
                  ))}
               </div>
               
               <div className="mt-12 pt-8 border-t border-gray-100 flex items-center justify-between">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Need 50+ screens? <a href="#" className="text-blue-600 font-black hover:underline underline-offset-4">Contact sales</a></p>
                  <div className="flex -space-x-2">
                    {[1,2,3].map(i => (
                      <img key={i} className="h-8 w-8 rounded-full border-2 border-white shadow-sm" src={`https://picsum.photos/seed/${i*20}/40/40`} alt="user" />
                    ))}
                    <div className="h-8 w-8 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center text-[10px] font-bold text-gray-500">+1k</div>
                  </div>
               </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
