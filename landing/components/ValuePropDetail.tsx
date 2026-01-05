
import React from 'react';
import { Zap, Shield, Layout, RefreshCw } from 'lucide-react';

export const ValuePropDetail: React.FC = () => {
  const points = [
    {
      title: "One Dashboard. Unlimited Screens.",
      description: "Control all your TVs from a single dashboard. Update content instantly across individual screens, locations, or your entire network.",
      icon: <Layout className="h-6 w-6 text-blue-600" />
    },
    {
      title: "Instant Content Updates",
      description: "Upload images, videos, menus, or announcements and push updates in seconds — no USB drives or site visits required.",
      icon: <Zap className="h-6 w-6 text-amber-500" />
    },
    {
      title: "Enterprise-Grade Reliability",
      description: "Offline playback ensures your content keeps playing even if the internet drops. Screens store media locally for zero interruptions.",
      icon: <Shield className="h-6 w-6 text-emerald-500" />
    }
  ];

  return (
    <section className="pt-8 pb-24 bg-transparent relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
          {points.map((point, i) => (
            <div key={i} className="group p-8 rounded-3xl bg-white/80 backdrop-blur-md border border-gray-100 shadow-sm transition-all hover:shadow-xl hover:-translate-y-1">
              <div className="h-12 w-12 rounded-2xl bg-gray-50 flex items-center justify-center mb-6 transition-transform group-hover:scale-110 group-hover:rotate-3">
                {point.icon}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-4">{point.title}</h3>
              <p className="text-gray-600 leading-relaxed font-medium">{point.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
