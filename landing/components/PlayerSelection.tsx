
import React from 'react';
import { ArrowRight, Image, Video, Layers, Sparkles, LayoutGrid, Zap } from 'lucide-react';

interface PlayerSelectionProps {
  onViewLite: () => void;
  onViewPro: () => void;
}

export const PlayerSelection: React.FC<PlayerSelectionProps> = ({ onViewLite, onViewPro }) => {
  return (
    <section className="py-24 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-blue-50/30 rounded-full blur-[150px] -z-10" />
      
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-5xl tracking-tight">Choose Your ExiBit Player</h2>
          <p className="mt-4 text-lg text-gray-600 font-medium max-w-2xl mx-auto">
            Pick the right hardware for your content. Simple slides or advanced animations — we've got you covered.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {/* ExiBit Lite Card */}
          <div className="group relative bg-white rounded-[32px] border border-gray-200 p-10 transition-all duration-300 hover:shadow-2xl hover:shadow-gray-200/50 hover:-translate-y-2">
            <div className="absolute top-6 right-6">
              <span className="bg-green-100 text-green-700 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">Lowest Cost</span>
            </div>
            
            <div className="mb-8">
              <div className="h-16 w-16 rounded-3xl bg-green-50 flex items-center justify-center mb-6">
                <Image className="h-8 w-8 text-green-600" />
              </div>
              <h3 className="text-2xl font-black text-gray-900 tracking-tight mb-2">ExiBit Lite</h3>
              <p className="text-gray-600 font-medium">Perfect for static content and simple presentations.</p>
            </div>

            <div className="space-y-3 mb-8">
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-green-100 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                </div>
                <span className="text-gray-700 font-medium">Static image slides</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-green-100 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                </div>
                <span className="text-gray-700 font-medium">PowerPoint-style loops</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-green-100 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                </div>
                <span className="text-gray-700 font-medium">Simple video playback</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-green-100 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                </div>
                <span className="text-gray-700 font-medium">Menus, notices & promotions</span>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-100">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4">Best for</p>
              <p className="text-sm text-gray-600 font-medium">Restaurants, retail displays, information boards, and simple promotional content.</p>
            </div>

            <button 
              onClick={onViewLite}
              className="mt-8 w-full py-4 rounded-2xl bg-green-600 text-white font-bold text-lg hover:bg-green-700 transition-all flex items-center justify-center gap-2 group-hover:shadow-lg"
            >
              View ExiBit Lite
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* ExiBit Pro Card */}
          <div className="group relative bg-gradient-to-br from-blue-600 to-blue-700 rounded-[32px] p-10 text-white transition-all duration-300 hover:shadow-2xl hover:shadow-blue-300/50 hover:-translate-y-2">
            <div className="absolute top-6 right-6">
              <span className="bg-white/20 backdrop-blur-sm text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">High Performance</span>
            </div>
            
            <div className="mb-8">
              <div className="h-16 w-16 rounded-3xl bg-white/10 flex items-center justify-center mb-6">
                <Sparkles className="h-8 w-8 text-white" />
              </div>
              <h3 className="text-2xl font-black tracking-tight mb-2">ExiBit Pro</h3>
              <p className="text-blue-100 font-medium">Built for animated content and professional signage.</p>
            </div>

            <div className="space-y-3 mb-8">
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-white" />
                </div>
                <span className="text-white font-medium">Animated videos & motion graphics</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-white" />
                </div>
                <span className="text-white font-medium">Complex visual compositions</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-white" />
                </div>
                <span className="text-white font-medium">Rich media layouts</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-white" />
                </div>
                <span className="text-white font-medium">24/7 reliable performance</span>
              </div>
            </div>

            <div className="pt-6 border-t border-white/20">
              <p className="text-[10px] font-black text-blue-200 uppercase tracking-widest mb-4">Best for</p>
              <p className="text-sm text-blue-100 font-medium">Branded video displays, animated menus, advertising networks, and professional installations.</p>
            </div>

            <button 
              onClick={onViewPro}
              className="mt-8 w-full py-4 rounded-2xl bg-white text-blue-600 font-bold text-lg hover:bg-blue-50 transition-all flex items-center justify-center gap-2 shadow-lg"
            >
              View ExiBit Pro
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
