
import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { ValuePropDetail } from './components/ValuePropDetail';
import { DashboardInsight } from './components/DashboardInsight';
import { Features } from './components/Features';
import { HowItWorks } from './components/HowItWorks';
import { Testimonials } from './components/Testimonials';
import { Pricing } from './components/Pricing';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { ContactUs } from './components/ContactUs';
import { LegalPage } from './components/LegalPage';
import { OrderPage } from './components/OrderPage';
import { ParticleBackground } from './components/effects/ParticleBackground';

type View = 'home' | 'contact' | 'privacy' | 'terms' | 'cookies' | 'order';

const getInitialView = (): View => {
  const path = window.location.pathname;
  if (path === '/order') return 'order';
  if (path === '/contact') return 'contact';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  if (path === '/cookies') return 'cookies';
  return 'home';
};

const App: React.FC = () => {
  const [view, setView] = useState<View>(getInitialView);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (cursorRef.current) {
        cursorRef.current.style.left = `${e.clientX}px`;
        cursorRef.current.style.top = `${e.clientY}px`;
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const openAuth = () => setIsAuthOpen(true);
  const closeAuth = () => setIsAuthOpen(false);

  return (
    <div className="relative min-h-screen selection:bg-blue-100 cursor-default flex flex-col bg-white">
      <div ref={cursorRef} className="cursor-glow hidden lg:block" />
      <ParticleBackground />
      <Header 
        onAuthClick={openAuth} 
        onContactClick={() => setView('contact')} 
        onOrderClick={() => setView('order')}
        onLogoClick={() => setView('home')}
      />
      
      <main className="relative z-10 flex-grow">
        {view === 'home' && (
          <>
            <Hero onAuthClick={() => setView('order')} />
            <ValuePropDetail />
            <DashboardInsight />
            <Features />
            <HowItWorks />
            <Testimonials />
            <Pricing onAuthClick={() => setView('order')} />
          </>
        )}
        {view === 'order' && <OrderPage onAuthClick={openAuth} />}
        {view === 'contact' && <ContactUs onBack={() => setView('home')} />}
        {(view === 'privacy' || view === 'terms' || view === 'cookies') && (
          <LegalPage type={view} onBack={() => setView('home')} />
        )}
      </main>

      <Footer 
        onAuthClick={openAuth} 
        onViewChange={setView}
      />

      <AuthModal isOpen={isAuthOpen} onClose={closeAuth} />
    </div>
  );
};

export default App;
