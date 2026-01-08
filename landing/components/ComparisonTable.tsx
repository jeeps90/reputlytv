
import React from 'react';
import { Check, X } from 'lucide-react';

interface ComparisonTableProps {
  onViewLite?: () => void;
  onViewPro?: () => void;
}

export const ComparisonTable: React.FC<ComparisonTableProps> = ({ onViewLite, onViewPro }) => {
  const features = [
    { name: "Images & slides", lite: true, pro: true },
    { name: "Simple video playback", lite: true, pro: true },
    { name: "PowerPoint exports", lite: true, pro: true },
    { name: "Offline playback", lite: true, pro: true },
    { name: "Cloud dashboard", lite: true, pro: true },
    { name: "Animated content", lite: false, pro: true },
    { name: "Motion graphics", lite: false, pro: true },
    { name: "Complex visual layouts", lite: false, pro: true },
    { name: "4K UHD playback", lite: false, pro: true },
    { name: "24/7 enterprise reliability", lite: false, pro: true },
  ];

  return (
    <section className="py-24 bg-gray-50/50 relative">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl tracking-tight">Compare ExiBit Players</h2>
          <p className="mt-4 text-lg text-gray-600 font-medium">
            Choose the right player for your content needs.
          </p>
        </div>

        <div className="bg-white rounded-[32px] border border-gray-200 overflow-hidden shadow-lg">
          {/* Header */}
          <div className="grid grid-cols-3 bg-gray-50 border-b border-gray-200">
            <div className="p-6">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Feature</span>
            </div>
            <div className="p-6 text-center border-l border-gray-200">
              <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 px-4 py-2 rounded-full">
                <span className="text-sm font-black uppercase tracking-wide">ExiBit Lite</span>
              </div>
              <p className="mt-2 text-xs text-gray-500 font-medium">Static signage</p>
            </div>
            <div className="p-6 text-center border-l border-gray-200 bg-blue-50">
              <div className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-full">
                <span className="text-sm font-black uppercase tracking-wide">ExiBit Pro</span>
              </div>
              <p className="mt-2 text-xs text-blue-600 font-medium">Advanced signage</p>
            </div>
          </div>

          {/* Features */}
          {features.map((feature, index) => (
            <div 
              key={index} 
              className={`grid grid-cols-3 ${index !== features.length - 1 ? 'border-b border-gray-100' : ''}`}
            >
              <div className="p-5 flex items-center">
                <span className="text-gray-700 font-semibold">{feature.name}</span>
              </div>
              <div className="p-5 flex items-center justify-center border-l border-gray-100">
                {feature.lite ? (
                  <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
                    <Check className="h-4 w-4 text-green-600" strokeWidth={3} />
                  </div>
                ) : (
                  <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <X className="h-4 w-4 text-gray-400" strokeWidth={3} />
                  </div>
                )}
              </div>
              <div className="p-5 flex items-center justify-center border-l border-gray-100 bg-blue-50/30">
                {feature.pro ? (
                  <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                    <Check className="h-4 w-4 text-blue-600" strokeWidth={3} />
                  </div>
                ) : (
                  <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <X className="h-4 w-4 text-gray-400" strokeWidth={3} />
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Hardware comparison */}
          <div className="grid grid-cols-3 border-t border-gray-200 bg-gray-50">
            <div className="p-5 flex items-center">
              <span className="text-gray-700 font-bold">Hardware power</span>
            </div>
            <div className="p-5 text-center border-l border-gray-200">
              <span className="text-gray-600 font-semibold">Basic</span>
            </div>
            <div className="p-5 text-center border-l border-gray-200 bg-blue-50">
              <span className="text-blue-700 font-bold">High Performance</span>
            </div>
          </div>

          {/* Recommended usage */}
          <div className="grid grid-cols-3 border-t border-gray-200">
            <div className="p-5 flex items-center">
              <span className="text-gray-700 font-bold">Recommended for</span>
            </div>
            <div className="p-5 text-center border-l border-gray-200">
              <span className="text-gray-600 font-medium text-sm">Static signage & menus</span>
            </div>
            <div className="p-5 text-center border-l border-gray-200 bg-blue-50">
              <span className="text-blue-700 font-medium text-sm">Advanced animated signage</span>
            </div>
          </div>
        </div>

        {/* CTA buttons */}
        {(onViewLite || onViewPro) && (
          <div className="mt-12 flex flex-col sm:flex-row gap-4 justify-center">
            {onViewLite && (
              <button 
                onClick={onViewLite}
                className="px-8 py-4 rounded-2xl bg-white border-2 border-gray-200 text-gray-700 font-bold text-lg hover:border-green-500 hover:text-green-600 transition-all"
              >
                View ExiBit Lite
              </button>
            )}
            {onViewPro && (
              <button 
                onClick={onViewPro}
                className="px-8 py-4 rounded-2xl bg-blue-600 text-white font-bold text-lg hover:bg-blue-700 transition-all shadow-lg"
              >
                View ExiBit Pro
              </button>
            )}
          </div>
        )}

        {/* Note about CMS */}
        <div className="mt-12 text-center">
          <p className="text-sm text-gray-500 font-medium max-w-xl mx-auto">
            Features available depend on the ExiBit player selected. 
            ExiBit Lite is optimised for static content. 
            ExiBit Pro supports advanced layouts and animations.
          </p>
        </div>
      </div>
    </section>
  );
};
