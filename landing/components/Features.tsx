
import React from 'react';
import { Smartphone, WifiOff, Globe, Layers, Settings, MessageSquare } from 'lucide-react';

export const Features: React.FC = () => {
  const features = [
    {
      title: "Android TV Stick",
      description: "Plug-and-play simplicity. Our hardware is optimized for reliable media playback.",
      icon: <Smartphone className="text-blue-500 group-hover:rotate-12 transition-transform duration-300" />,
      tier: "both"
    },
    {
      title: "Local Smart Storage",
      description: "Media is cached locally on the stick. Your content stays live even during network outages.",
      icon: <WifiOff className="text-amber-500 group-hover:scale-110 transition-transform duration-300" />,
      tier: "both"
    },
    {
      title: "Global Management",
      description: "Organize screens by location, city, or floor. One click to update thousands of screens simultaneously.",
      icon: <Globe className="text-emerald-500 group-hover:-rotate-12 transition-transform duration-300" />,
      tier: "both"
    },
    {
      title: "Visual Layers",
      description: "Compose screens with multi-zone layouts. Combine live weather, news feeds, and your own custom media.",
      icon: <Layers className="text-purple-500 group-hover:translate-y-[-4px] transition-transform duration-300" />,
      tier: "pro"
    },
    {
      title: "Automated Schedules",
      description: "Dayparting made easy. Show breakfast menus in the morning and dinner specials after 5 PM automatically.",
      icon: <Settings className="text-gray-500 group-hover:rotate-90 transition-transform duration-500" />,
      tier: "both"
    },
    {
      title: "4K Motion Graphics",
      description: "Smooth animated content and rich video playback for professional branded displays.",
      icon: <MessageSquare className="text-indigo-500 group-hover:scale-x-[-1] transition-transform duration-300" />,
      tier: "pro"
    }
  ];

  return (
    <section id="features" className="py-24 bg-gray-50/30 relative">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-20">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-5xl tracking-tight">Built for scale. Designed for speed.</h2>
          <p className="mt-4 text-lg text-gray-600 max-w-2xl mx-auto">Everything you need to manage your business's visual footprint without the enterprise complexity.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, i) => (
            <div key={i} className="group relative bg-white p-10 rounded-[32px] border border-gray-100 shadow-sm transition-all duration-300 hover:shadow-2xl hover:shadow-blue-200/20 hover:-translate-y-2">
              {feature.tier === "pro" && (
                <div className="absolute top-6 right-6">
                  <span className="bg-blue-100 text-blue-700 text-[10px] font-black px-2 py-1 rounded-full uppercase tracking-widest">Pro</span>
                </div>
              )}
              <div className="mb-6 h-12 w-12 rounded-2xl bg-gray-50 flex items-center justify-center transition-colors group-hover:bg-blue-50">
                {React.cloneElement(feature.icon as React.ReactElement, { size: 24 })}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-4 group-hover:text-blue-600 transition-colors">{feature.title}</h3>
              <p className="text-gray-600 leading-relaxed font-medium opacity-80">{feature.description}</p>
              
              <div className="absolute inset-0 rounded-[32px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-blue-100" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
