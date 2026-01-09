
import React from 'react';
import { Smartphone, WifiOff, Globe, Layers, Settings, MessageSquare } from 'lucide-react';

export const Features: React.FC = () => {
  const features = [
    {
      title: "Android TV Stick",
      description: "Plug-and-play simplicity. Our hardware is optimized for continuous 4K playback and low thermal output.",
      icon: <Smartphone className="text-blue-500 group-hover:rotate-12 transition-transform duration-300" />
    },
    {
      title: "Local Smart Storage",
      description: "Media is cached locally on the stick. Your content stays live even during network outages.",
      icon: <WifiOff className="text-amber-500 group-hover:scale-110 transition-transform duration-300" />
    },
    {
      title: "Global Management",
      description: "Organize screens by location, city, or floor. One click to update thousands of screens simultaneously.",
      icon: <Globe className="text-emerald-500 group-hover:-rotate-12 transition-transform duration-300" />
    },
    {
      title: "Visual Layers",
      description: "Compose screens with multi-zone layouts. Combine live weather, news feeds, and your own custom media.",
      icon: <Layers className="text-purple-500 group-hover:translate-y-[-4px] transition-transform duration-300" />
    },
    {
      title: "Automated Schedules",
      description: "Dayparting made easy. Show breakfast menus in the morning and dinner specials after 5 PM automatically.",
      icon: <Settings className="text-gray-500 group-hover:rotate-90 transition-transform duration-500" />
    },
    {
      title: "Developer API",
      description: "Integrate with your own POS or internal tools. Push data to your screens programmatically.",
      icon: <MessageSquare className="text-indigo-500 group-hover:scale-x-[-1] transition-transform duration-300" />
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
