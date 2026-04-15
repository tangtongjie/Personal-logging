import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home as HomeIcon, PieChart, User as UserIcon, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  const navItems = [
    { icon: HomeIcon, label: '首页', path: '/' },
    { icon: PieChart, label: '统计', path: '/stats' },
    { icon: UserIcon, label: '我的', path: '/profile' },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      <main className="flex-1 w-full max-w-md mx-auto p-4 pb-32">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-xl border-t border-zinc-100 px-6 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] flex justify-around items-center z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={cn(
              "flex flex-col items-center gap-1 transition-all duration-300",
              location.pathname === item.path 
                ? "text-zinc-900 scale-110" 
                : "text-zinc-400 hover:text-zinc-600"
            )}
          >
            <item.icon className={cn("w-6 h-6", location.pathname === item.path && "fill-zinc-900/10")} />
            <span className="text-[10px] font-bold tracking-tight">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
