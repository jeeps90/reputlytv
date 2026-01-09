import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { 
  Tv, 
  WifiOff, 
  Cloud, 
  MapPin, 
  Check, 
  Star, 
  Smartphone, 
  FileText,
  Monitor,
  Upload,
  Play,
  Menu,
  X,
  Coffee,
  ShoppingBag,
  Dumbbell,
  Building2,
  Users,
  Shield,
  RefreshCw,
  Tablet
} from "lucide-react";
import { useState } from "react";
import HeroTV from "@/components/HeroTV";

function FeatureSection({ 
  title, 
  copy, 
  cta, 
  imagePlaceholder, 
  reverse = false 
}: { 
  title: string; 
  copy: string; 
  cta: string; 
  imagePlaceholder: string;
  reverse?: boolean;
}) {
  return (
    <div className={`flex flex-col ${reverse ? 'lg:flex-row-reverse' : 'lg:flex-row'} gap-8 lg:gap-16 items-center`}>
      <div className="flex-1 space-y-4">
        <div>
          <h3 className="text-2xl lg:text-4xl font-semibold text-slate-900 dark:text-white">{title}</h3>
          <div className="w-16 h-1 bg-blue-600 mt-3"></div>
        </div>
        <p className="text-lg text-gray-500 dark:text-gray-400">{copy}</p>
        <a 
          href="#pricing" 
          className="text-blue-600 dark:text-blue-400 font-medium hover:underline inline-block" 
          data-testid={`link-feature-${title.toLowerCase().replace(/\s+/g, '-')}`}
        >
          {cta}
        </a>
      </div>
      <div className="flex-1 w-full">
        <div className="aspect-video rounded-lg bg-slate-200 dark:bg-slate-700 border-2 border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center">
          <span className="text-slate-500 dark:text-slate-400 text-sm">{imagePlaceholder}</span>
        </div>
      </div>
    </div>
  );
}

function UseCaseCard({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-gray-200 dark:border-slate-700 hover-elevate" data-testid={`card-usecase-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <Icon className="w-8 h-8 text-blue-600 dark:text-blue-400 mb-4" />
      <h4 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">{title}</h4>
      <p className="text-gray-500 dark:text-gray-400 text-sm">{description}</p>
    </div>
  );
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: "Features", href: "#features" },
    { label: "Pricing", href: "#pricing" },
    { label: "Use Cases", href: "#use-cases" },
    { label: "Devices", href: "#devices" },
    { label: "Help", href: "#help" },
  ];

  const includedFeatures = [
    "Video, image, PDF & slide uploads",
    "Offline playback",
    "Unlimited playlists",
    "Scheduling",
    "Screen grouping",
    "Auto sync",
    "Remote updates",
    "Device health monitoring",
  ];

  const pricingFeatures = [
    "Unlimited content uploads",
    "Offline playback",
    "Scheduling & playlists",
    "Remote management",
    "Device monitoring",
    "Email support",
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur supports-[backdrop-filter]:bg-white/60 dark:supports-[backdrop-filter]:bg-slate-900/60 border-b border-gray-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-8">
              <Link href="/" data-testid="link-logo">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">Exibit</span>
              </Link>
              <nav className="hidden md:flex items-center gap-6">
                {navLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    data-testid={`link-nav-${link.label.toLowerCase()}`}
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
            <div className="hidden md:flex items-center gap-4">
              <Link href="/login">
                <Button variant="ghost" data-testid="button-login">Login</Button>
              </Link>
              <Link href="/register">
                <Button className="bg-blue-600 hover:bg-blue-700 text-white border-blue-600" data-testid="button-get-started">
                  Get Started
                </Button>
              </Link>
            </div>
            <button
              className="md:hidden p-2"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              data-testid="button-mobile-menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-4 space-y-4">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="block text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
                onClick={() => setMobileMenuOpen(false)}
                data-testid={`link-mobile-nav-${link.label.toLowerCase().replace(/\s+/g, '-')}`}
              >
                {link.label}
              </a>
            ))}
            <div className="flex flex-col gap-2 pt-4 border-t border-gray-200 dark:border-slate-700">
              <Link href="/login">
                <Button variant="ghost" className="w-full" data-testid="button-login-mobile">Login</Button>
              </Link>
              <Link href="/register">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white border-blue-600" data-testid="button-get-started-mobile">
                  Get Started
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="py-16 lg:py-32 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-900">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row gap-12 lg:gap-16 items-center">
            <div className="flex-1 space-y-6">
              <h1 className="text-4xl lg:text-6xl font-bold text-slate-900 dark:text-white leading-tight">
                Turn any TV into digital signage.
              </h1>
              <p className="text-lg text-gray-500 dark:text-gray-400">
                Plug in the ExiBit Signage Stick and manage your screens from one powerful cloud dashboard.
              </p>
              <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                  <span>4.8/5 from businesses</span>
                </div>
                <div className="flex items-center gap-2">
                  <Tv className="w-4 h-4" />
                  <span>Plug-and-play hardware</span>
                </div>
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4" />
                  <span>Offline playback</span>
                </div>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  <span>No contracts</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <a href="#pricing">
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white border-blue-600" data-testid="button-hero-order">
                    Order Now
                  </Button>
                </a>
                <Link href="/register">
                  <Button variant="outline" data-testid="button-hero-trial">
                    Start Free Trial
                  </Button>
                </Link>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 pt-2">
                Trusted by businesses managing screens across retail, hospitality, and offices.
              </p>
            </div>
            <div className="flex-1 w-full">
              <HeroTV />
            </div>
          </div>
        </div>
      </section>

      {/* Trust/Compatibility Strip */}
      <section className="py-12 bg-slate-50 dark:bg-slate-800 border-y border-gray-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Tv className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-sm font-medium text-slate-900 dark:text-white">Works with Android TV</span>
            </div>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <WifiOff className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-sm font-medium text-slate-900 dark:text-white">Offline-first playback</span>
            </div>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Cloud className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-sm font-medium text-slate-900 dark:text-white">Cloud-managed</span>
            </div>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <MapPin className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-sm font-medium text-slate-900 dark:text-white">Multi-location ready</span>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Sections */}
      <section id="features" className="py-16 lg:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-16 lg:space-y-32">
        <FeatureSection
          title="One dashboard. Unlimited screens."
          copy="Manage all your screens from one place. Update content instantly across one location or hundreds."
          cta="Explore Dashboard →"
          imagePlaceholder="Dashboard Preview"
          reverse={false}
        />
        <FeatureSection
          title="Your screens never go dark."
          copy="Even if internet drops, ExiBit keeps content playing using offline-first technology."
          cta="Learn About Offline Mode →"
          imagePlaceholder="Offline Playback Demo"
          reverse={true}
        />
        <FeatureSection
          title="Right content. Right time. Automatically."
          copy="Schedule menus, promotions, or announcements by time and day with simple playlists."
          cta="See Scheduling Features →"
          imagePlaceholder="Scheduling Interface"
          reverse={false}
        />
        <FeatureSection
          title="Built to scale with your business."
          copy="Group screens by location, brand, or campaign — all from one account."
          cta="Explore Multi-Location →"
          imagePlaceholder="Multi-Location Management"
          reverse={true}
        />
      </section>

      {/* Everything Included Section */}
      <section className="py-16 lg:py-24 bg-slate-50 dark:bg-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 dark:text-white mb-4">
              Everything included. No hidden fees.
            </h2>
            <p className="text-lg text-gray-500 dark:text-gray-400">
              Everything you need to run digital signage — included as standard.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {includedFeatures.map((feature) => (
              <div key={feature} className="flex items-center gap-3 bg-white dark:bg-slate-900 rounded-lg p-5 border border-gray-200 dark:border-slate-700">
                <Check className="w-6 h-6 text-green-500 flex-shrink-0" />
                <span className="text-sm text-slate-900 dark:text-white">{feature}</span>
              </div>
            ))}
          </div>
          <p className="text-center text-gray-500 dark:text-gray-400 mt-8">
            There are no additional charges for these features.
          </p>
        </div>
      </section>

      {/* How It Works */}
      <section id="help" className="py-16 lg:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 dark:text-white">
            How it works
          </h2>
          <p className="text-lg text-gray-500 dark:text-gray-400 mt-4">
            Get started in minutes. No training required.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            { step: 1, icon: Monitor, title: "Install ExiBit on your TV" },
            { step: 2, icon: Upload, title: "Upload content via dashboard" },
            { step: 3, icon: FileText, title: "Assign playlists to screens" },
            { step: 4, icon: Play, title: "Content plays automatically" },
          ].map(({ step, icon: Icon, title }) => (
            <div key={step} className="flex flex-col items-center text-center gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full bg-blue-600 flex items-center justify-center">
                  <Icon className="w-7 h-7 text-white" />
                </div>
                <div className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold flex items-center justify-center">
                  {step}
                </div>
              </div>
              <span className="text-slate-900 dark:text-white font-medium">{title}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Use Cases */}
      <section id="use-cases" className="py-16 lg:py-24 bg-slate-50 dark:bg-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 dark:text-white mb-4">
              Built for every business
            </h2>
            <p className="text-lg text-gray-500 dark:text-gray-400">
              Designed for businesses that care about reliability and consistency.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <UseCaseCard icon={Coffee} title="Restaurants & Cafés" description="Digital menus and daily specials" />
            <UseCaseCard icon={ShoppingBag} title="Retail Stores" description="Promotions and product highlights" />
            <UseCaseCard icon={Dumbbell} title="Gyms & Studios" description="Class schedules and announcements" />
            <UseCaseCard icon={Building2} title="Offices & Receptions" description="Company news and welcome screens" />
            <UseCaseCard icon={Users} title="Agencies & Franchises" description="Centralized brand control" />
          </div>
        </div>
      </section>

      {/* Social Proof Strip */}
      <section className="py-12 bg-white dark:bg-slate-900 border-y border-gray-200 dark:border-slate-700">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-lg text-gray-600 dark:text-gray-300 italic">
            "Used by growing teams to manage menus, promotions, and announcements across multiple locations."
          </p>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16 lg:py-24 px-4 sm:px-6 lg:px-8 bg-gray-50 dark:bg-slate-800/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 dark:text-white mb-4">
              Simple pricing
            </h2>
            <p className="text-lg text-gray-500 dark:text-gray-400">
              No contracts. No hidden fees. Hardware + software, priced separately.
            </p>
          </div>
          
          {/* Hardware Pricing */}
          <div className="mb-16">
            <h3 className="text-2xl font-semibold text-slate-900 dark:text-white text-center mb-8">
              ExiBit Signage Stick Pro
            </h3>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-8">
              One-time hardware purchase. Plug into any TV with HDMI.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 max-w-4xl mx-auto">
              {[
                { units: 1, price: 89, perUnit: 89 },
                { units: 2, price: 170, perUnit: 85 },
                { units: 3, price: 249, perUnit: 83, popular: true },
                { units: 4, price: 324, perUnit: 81 },
                { units: 5, price: 395, perUnit: 79 },
              ].map(({ units, price, perUnit, popular }) => (
                <div 
                  key={units} 
                  className={`relative bg-white dark:bg-slate-800 rounded-lg border ${popular ? 'border-blue-600 ring-2 ring-blue-600' : 'border-gray-200 dark:border-slate-700'} p-6 text-center`}
                  data-testid={`card-hardware-${units}-unit`}
                >
                  {popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center bg-blue-600 text-white text-xs font-semibold px-3 py-1 rounded-full whitespace-nowrap">
                        Most Popular
                      </span>
                    </div>
                  )}
                  <div className={`${popular ? 'mt-2' : ''}`}>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
                      {units} {units === 1 ? 'Unit' : 'Units'}
                    </p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white">${price}</p>
                    {units > 1 && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">${perUnit}/unit</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-6">
              Free shipping on all orders. 30-day money-back guarantee.
            </p>
          </div>

          {/* CMS Subscription Pricing */}
          <div className="max-w-3xl mx-auto">
            <h3 className="text-2xl font-semibold text-slate-900 dark:text-white text-center mb-4">
              ExiBit Cloud Pricing
            </h3>
            <p className="text-center text-gray-500 dark:text-gray-400 mb-8">
              CMS subscription is purchased separately after device activation. Includes a 14-day free trial.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Monthly */}
              <div className="bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700 p-8">
                <h4 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Monthly</h4>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-slate-900 dark:text-white">$9.99</span>
                  <span className="text-gray-500 dark:text-gray-400"> / screen / month</span>
                </div>
                <ul className="space-y-3 mb-6">
                  {pricingFeatures.map((feature) => (
                    <li key={feature} className="flex items-center gap-3 text-sm text-slate-900 dark:text-white">
                      <Check className="w-4 h-4 text-green-500 flex-shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link href="/register">
                  <Button variant="outline" className="w-full" data-testid="button-pricing-monthly">
                    Start Free Trial
                  </Button>
                </Link>
              </div>
              {/* Annual */}
              <div className="bg-white dark:bg-slate-800 rounded-lg border border-blue-600 ring-2 ring-blue-600 p-8 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center bg-green-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                    Save 25%
                  </span>
                </div>
                <h4 className="text-lg font-semibold text-slate-900 dark:text-white mb-4 mt-2">Annual</h4>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-slate-900 dark:text-white">$7.50</span>
                  <span className="text-gray-500 dark:text-gray-400"> / screen / month</span>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Billed $90 yearly per screen</p>
                </div>
                <ul className="space-y-3 mb-6">
                  {pricingFeatures.map((feature) => (
                    <li key={feature} className="flex items-center gap-3 text-sm text-slate-900 dark:text-white">
                      <Check className="w-4 h-4 text-green-500 flex-shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link href="/register">
                  <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white border-blue-600" data-testid="button-pricing-annual">
                    Start Free Trial
                  </Button>
                </Link>
              </div>
            </div>
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-6">
              CMS subscription required for each active screen. Cancel anytime.
            </p>
          </div>
        </div>
      </section>

      {/* Device Section */}
      <section id="devices" className="py-16 lg:py-24 bg-slate-50 dark:bg-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 dark:text-white mb-4">
              The ExiBit Signage Stick Pro
            </h2>
            <p className="text-lg text-gray-500 dark:text-gray-400">
              A purpose-built Android TV device for reliable digital signage.
            </p>
          </div>
          <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-lg border border-gray-200 dark:border-slate-700 p-8">
            <div className="flex flex-wrap justify-center gap-6 mb-8">
              {[
                { icon: Tv, label: "HDMI plug-and-play" },
                { icon: WifiOff, label: "Offline-first playback" },
                { icon: RefreshCw, label: "Auto OTA updates" },
                { icon: Shield, label: "Enterprise-grade reliability" },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-3">
                  <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <span className="text-slate-900 dark:text-white font-medium">{label}</span>
                </div>
              ))}
            </div>
            <div className="text-center">
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                Works with any TV that has an HDMI port. No technical setup required.
              </p>
              <a 
                href="#pricing" 
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline" 
                data-testid="link-view-hardware-pricing"
              >
                View hardware pricing →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Privacy Section */}
      <section className="py-16 lg:py-24 bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-4">
              <Shield className="w-10 h-10 text-blue-400" />
              <h3 className="text-2xl font-semibold text-white">Privacy. Promised.</h3>
              <p className="text-gray-400">Your content is never sold or shared.</p>
            </div>
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-4">
              <RefreshCw className="w-10 h-10 text-blue-400" />
              <h3 className="text-2xl font-semibold text-white">Reliable by design.</h3>
              <p className="text-gray-400">Offline-first. Auto recovery. Background sync.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="py-16 lg:py-24 bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl lg:text-4xl font-semibold text-white mb-8">
            Ready to turn your TVs into powerful digital displays — without complexity?
          </h2>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/register">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white border-blue-600" data-testid="button-final-trial">
                Start Free Trial
              </Button>
            </Link>
            <Button variant="outline" className="text-white border-white/30 bg-white/10 hover:bg-white/20" data-testid="button-book-demo">
              Book a Demo
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-12">
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Product</h4>
              <ul className="space-y-2">
                <li><a href="#features" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Features</a></li>
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Dashboard</a></li>
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">TV App</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Pricing</h4>
              <ul className="space-y-2">
                <li><a href="#pricing" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Plans</a></li>
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Volume Discounts</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Use Cases</h4>
              <ul className="space-y-2">
                <li><a href="#use-cases" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Restaurants</a></li>
                <li><a href="#use-cases" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Retail</a></li>
                <li><a href="#use-cases" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Offices</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Support</h4>
              <ul className="space-y-2">
                <li><a href="#help" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Help Center</a></li>
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Contact Us</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Company</h4>
              <ul className="space-y-2">
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">About</a></li>
                <li><a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white">Blog</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-200 dark:border-slate-700 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">© 2026 Exibit. All rights reserved.</p>
            <div className="flex gap-6">
              <a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white" data-testid="link-terms">Terms</a>
              <a href="#" className="text-sm text-gray-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white" data-testid="link-privacy">Privacy</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
