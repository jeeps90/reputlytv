
import React, { useState } from 'react';
import { 
  Layout, Monitor, Film, BarChart3, HelpCircle, CreditCard, 
  ChevronRight, Activity, Zap, CheckCircle, Database, 
  Clock, Users, Trash2, Edit2, Play, Plus, MessageSquare,
  TrendingUp, HardDrive, MapPin, ScreenShare, Globe, Eye
} from 'lucide-react';

export const DashboardInsight: React.FC = () => {
  const [activeTab, setActiveTab] = useState('Dashboard');

  const tabs = [
    { id: 'Dashboard', icon: <Layout size={18} />, title: 'Real-time Overview' },
    { id: 'Screens', icon: <Monitor size={18} />, title: 'Screen Management' },
    { id: 'Media', icon: <Film size={18} />, title: 'Content Library' },
    { id: 'Analytics', icon: <BarChart3 size={18} />, title: 'Insight Reports' },
    { id: 'Support', icon: <HelpCircle size={18} />, title: 'Help & Support' },
    { id: 'Subscription', icon: <CreditCard size={18} />, title: 'Billing & Plans' },
  ];

  const renderDashboardPreview = () => (
    <div className="grid grid-cols-2 gap-4 animate-in fade-in zoom-in duration-500">
      <div className="p-6 rounded-2xl bg-blue-50/50 border border-blue-100">
        <Activity className="text-blue-600 mb-3" size={24} />
        <div className="text-4xl font-black text-gray-900">3</div>
        <div className="text-sm font-bold text-gray-500 uppercase tracking-tighter">Active Screens</div>
      </div>
      <div className="p-6 rounded-2xl bg-green-50/50 border border-green-100">
        <Zap className="text-green-600 mb-3" size={24} />
        <div className="text-4xl font-black text-gray-900">3</div>
        <div className="text-sm font-bold text-gray-500 uppercase tracking-tighter">Online Status</div>
      </div>
      <div className="p-6 rounded-2xl bg-purple-50/50 border border-purple-100">
        <Database className="text-purple-600 mb-3" size={24} />
        <div className="text-4xl font-black text-gray-900">84</div>
        <div className="text-sm font-bold text-gray-500 uppercase tracking-tighter">Media Assets</div>
      </div>
      <div className="p-6 rounded-2xl bg-amber-50/50 border border-amber-100">
        <Clock className="text-amber-600 mb-3" size={24} />
        <div className="text-4xl font-black text-gray-900">100%</div>
        <div className="text-sm font-bold text-gray-500 uppercase tracking-tighter">Weekly Uptime</div>
      </div>
    </div>
  );

  const renderScreensPreview = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-500">
      {[
        { name: "Main Entrance Display", status: "Online", active: true, location: "London" },
        { name: "Bar Area TV", status: "Online", active: true, location: "Manchester" },
        { name: "Staff Lounge", status: "Online", active: false, location: "Bristol" }
      ].map((screen, idx) => (
        <div key={idx} className="flex items-center justify-between p-4 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-white transition-all group">
          <div className="flex items-center gap-4">
            <div className={`h-3 w-3 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]`} />
            <div>
              <div className="font-bold text-gray-900 text-sm">{screen.name}</div>
              <div className="text-[10px] text-gray-500 font-bold uppercase tracking-tight">
                {screen.location} • {screen.active ? 'Playing: Global_Promo_4K' : 'Ready'}
              </div>
            </div>
          </div>
          <button className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-[10px] font-black uppercase tracking-widest text-gray-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all opacity-0 group-hover:opacity-100">
            View Live
          </button>
        </div>
      ))}
      <button className="w-full py-3 rounded-xl border-2 border-dashed border-gray-200 text-gray-400 font-bold text-sm hover:border-blue-300 hover:text-blue-500 transition-all flex items-center justify-center gap-2">
        <Plus size={16} /> Add New Screen
      </button>
    </div>
  );

  const renderMediaPreview = () => (
    <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {[
        { title: "Summer_Menu_4K.mp4", size: "124MB", icon: <Play size={14} /> },
        { title: "Price_List_V2.png", size: "2.4MB", icon: <Film size={14} /> },
        { title: "Live_Weather_Feed", size: "Dynamic", icon: <Zap size={14} /> },
        { title: "Store_Intro.mov", size: "88MB", icon: <Play size={14} /> }
      ].map((item, idx) => (
        <div key={idx} className="p-3 rounded-xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition-all cursor-pointer">
          <div className="aspect-video bg-gray-100 rounded-lg mb-3 flex items-center justify-center text-gray-400">
            {item.icon}
          </div>
          <div className="text-xs font-bold text-gray-900 truncate">{item.title}</div>
          <div className="text-[10px] text-gray-400 font-bold uppercase mt-1">{item.size}</div>
        </div>
      ))}
    </div>
  );

  const renderAnalyticsPreview = () => (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
         <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest">Manage your network with precision</h4>
         <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[9px] font-black uppercase tracking-tighter">
            <TrendingUp size={10} /> Live Reports
         </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <div className="p-3 rounded-2xl border border-gray-100 bg-gray-50/50">
           <Clock size={16} className="text-blue-600 mb-2" />
           <div className="text-xl font-black text-gray-900">164h</div>
           <div className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">Screen Time</div>
        </div>
        <div className="p-3 rounded-2xl border border-gray-100 bg-gray-50/50">
           <Play size={16} className="text-green-600 mb-2" />
           <div className="text-xl font-black text-gray-900">98%</div>
           <div className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">Playback</div>
        </div>
        <div className="p-3 rounded-2xl border border-gray-100 bg-gray-50/50">
           <Monitor size={16} className="text-purple-600 mb-2" />
           <div className="text-xl font-black text-gray-900">3</div>
           <div className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">Screens</div>
        </div>
        <div className="p-3 rounded-2xl border border-gray-100 bg-gray-50/50">
           <MapPin size={16} className="text-amber-600 mb-2" />
           <div className="text-xl font-black text-gray-900">3</div>
           <div className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">Locations</div>
        </div>
      </div>

      <div className="space-y-3">
         <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Weekly Performance</div>
         <div className="flex items-end justify-between gap-1 h-20 px-1">
           {[45, 60, 40, 95, 75, 85, 50].map((h, i) => (
             <div key={i} className="w-full bg-blue-50 rounded-t-md relative group">
               <div 
                 className="absolute bottom-0 left-0 right-0 bg-blue-600 rounded-t-md transition-all duration-1000" 
                 style={{ height: `${h}%` }} 
               />
               <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[8px] font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                 {h}%
               </div>
             </div>
           ))}
         </div>
         <div className="flex justify-between text-[8px] font-black text-gray-300 uppercase px-1">
            <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
         </div>
      </div>

      <div className="p-4 rounded-2xl border border-gray-100 bg-white shadow-sm flex items-center justify-between">
         <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
               <Eye size={20} />
            </div>
            <div>
               <div className="text-xs font-bold text-gray-900 uppercase">Total Impressions</div>
               <div className="text-lg font-black text-blue-600 tracking-tighter">12,482</div>
            </div>
         </div>
         <div className="text-right">
            <div className="text-[10px] font-black text-green-500 uppercase tracking-widest">+12.5%</div>
            <div className="text-[9px] text-gray-400 font-medium">vs Last Week</div>
         </div>
      </div>
    </div>
  );

  const renderSupportPreview = () => (
    <div className="flex flex-col h-full animate-in fade-in duration-500">
      <div className="flex-1 space-y-4 mb-4">
        <div className="flex items-start gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-[10px] font-bold">EX</div>
          <div className="p-3 rounded-2xl rounded-tl-none bg-gray-100 text-xs text-gray-700 font-medium">
            Hello! How can I help you with your screens today?
          </div>
        </div>
        <div className="flex items-start gap-3 flex-row-reverse">
          <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 text-[10px] font-bold">ME</div>
          <div className="p-3 rounded-2xl rounded-tr-none bg-blue-600 text-xs text-white font-medium">
            One of my sticks is offline.
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <input 
          type="text" 
          placeholder="Type your message..." 
          className="flex-1 bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-100"
        />
        <button className="h-8 w-8 rounded-full bg-gray-900 text-white flex items-center justify-center hover:bg-black transition-colors">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );

  const renderSubscriptionPreview = () => (
    <div className="animate-in fade-in zoom-in duration-500">
      <div className="p-6 rounded-2xl bg-gradient-to-br from-gray-900 to-gray-800 text-white mb-6 shadow-xl">
        <div className="flex justify-between items-start mb-8">
          <div>
            <div className="text-blue-400 text-[10px] font-black uppercase tracking-widest mb-1">Current Plan</div>
            <div className="text-2xl font-black tracking-tight">Professional</div>
          </div>
          <div className="px-3 py-1 rounded-full bg-green-500 text-[10px] font-black tracking-widest shadow-lg shadow-green-500/20">ACTIVE</div>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <div className="text-3xl font-black tracking-tighter">$29.97<span className="text-sm text-gray-400 font-medium">/mo</span></div>
            <div className="text-[9px] text-gray-400 font-bold uppercase mt-1">3 Screens x $9.99 Monthly</div>
          </div>
          <div className="text-right">
             <div className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Next Billing</div>
             <div className="text-sm font-bold">March 15, 2026</div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 mb-6">
         <div className="p-4 rounded-xl border border-gray-100 bg-white flex items-center gap-3">
            <CreditCard size={18} className="text-gray-400" />
            <div>
               <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Payment Method</div>
               <div className="text-xs font-bold text-gray-900">Visa •••• 4242</div>
            </div>
         </div>
         <div className="p-4 rounded-xl border border-gray-100 bg-white flex items-center gap-3">
            <CheckCircle size={18} className="text-green-500" />
            <div>
               <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Support Access</div>
               <div className="text-xs font-bold text-gray-900">Priority Tier</div>
            </div>
         </div>
      </div>
      <button className="w-full py-4 rounded-xl border border-gray-200 font-black text-xs uppercase tracking-[0.2em] text-gray-700 hover:bg-gray-50 transition-all flex items-center justify-center gap-2">
        Manage Billing Details <ChevronRight size={16} />
      </button>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard': return renderDashboardPreview();
      case 'Screens': return renderScreensPreview();
      case 'Media': return renderMediaPreview();
      case 'Analytics': return renderAnalyticsPreview();
      case 'Support': return renderSupportPreview();
      case 'Subscription': return renderSubscriptionPreview();
      default: return renderDashboardPreview();
    }
  };

  return (
    <section id="dashboard" className="py-24 relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center mb-16 relative z-10">
        <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl tracking-tight">The Dashboard for Modern Signage</h2>
        <p className="mt-4 text-lg text-gray-600 max-w-2xl mx-auto font-medium">Enterprise control, simplified for everyone. Manage everything from high-level stats to granular hardware settings.</p>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="relative flex flex-col md:flex-row min-h-[500px] overflow-hidden rounded-[40px] border border-gray-200 bg-white/70 backdrop-blur-xl shadow-2xl shadow-blue-500/5">
          {/* Sidebar */}
          <div className="w-full md:w-64 bg-gray-50/50 backdrop-blur-sm border-r border-gray-100 p-6">
            <div className="flex items-center gap-2 mb-10 px-2">
              <div className="flex h-6 w-6 rounded-md bg-blue-600 items-center justify-center text-white">
                <Monitor size={14} />
              </div>
              <span className="font-black text-gray-900 text-[10px] tracking-widest uppercase">EXIBIT CMS</span>
            </div>
            <nav className="space-y-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3 py-3 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${
                    activeTab === tab.id 
                    ? 'bg-white text-blue-600 shadow-xl shadow-blue-500/5 border border-gray-100' 
                    : 'text-gray-400 hover:bg-white hover:text-gray-900'
                  }`}
                >
                  {React.cloneElement(tab.icon as React.ReactElement, { size: 16 })}
                  {tab.id}
                </button>
              ))}
            </nav>
          </div>

          {/* Main Stage */}
          <div className="flex-1 p-8 md:p-12 flex flex-col justify-center relative">
            <div className="absolute top-0 right-0 p-8">
               <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-50 border border-green-100 text-green-700 text-[10px] font-black tracking-widest uppercase">
                  <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                  LIVE SYNC
               </div>
            </div>

            <div className="mb-10">
               <h3 className="text-3xl font-black text-gray-900 mb-2 tracking-tighter">{tabs.find(t => t.id === activeTab)?.title}</h3>
               <p className="text-gray-500 font-medium text-sm">Real-time performance metrics for Exhibit TV network.</p>
            </div>

            <div className="max-w-2xl w-full">
              {renderContent()}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
