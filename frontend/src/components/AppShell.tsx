import React from 'react';
import type { NavScreen, Subject } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface AppShellProps {
  activeScreen: NavScreen;
  mobileTitle: string;
  onNavigate: (screen: NavScreen) => void;
  subjects?: Subject[];
  activeSubjectId?: string;
  onSubjectChange?: (subjectId: string) => void;
  isTutorScreen?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavScreen;
  label: string;
  mobileLabel: string;
  icon: string;
}> = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: 'home' },
  { id: 'materials', label: 'My Materials', mobileLabel: 'Materials', icon: 'folder_open' },
  { id: 'tutor', label: 'AI Tutor', mobileLabel: 'AI Tutor', icon: 'chat_bubble' },
  { id: 'exam', label: 'Exam Lab', mobileLabel: 'Exam Lab', icon: 'quiz' },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  mobileTitle,
  onNavigate,
  subjects = [],
  activeSubjectId,
  onSubjectChange,
  isTutorScreen = false,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-surface text-on-surface font-body">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 bg-surface-container-low border-r-2 border-outline min-h-screen flex-col justify-between p-6 sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded cursor-pointer"
          >
            <div className="w-9 h-9 bg-primary border-2 border-outline rounded brutal-shadow-sm flex items-center justify-center shrink-0">
              <span className="font-headline text-title-md text-on-primary">Z</span>
            </div>
            <span className="font-headline text-headline-sm text-on-surface whitespace-nowrap">
              ZatonaLM
            </span>
          </button>

          <nav aria-label="Main navigation" className="flex flex-col gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded px-3.5 py-2.5 text-left cursor-pointer transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                    isActive
                      ? 'bg-primary text-on-primary border-2 border-outline brutal-shadow-md'
                      : 'text-on-surface hover:bg-surface-container border-2 border-transparent'
                  }`}
                >
                  <MaterialIcon name={item.icon} size={20} filled={isActive} />
                  <span className="font-headline text-label-lg whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

      <div className="pt-4 border-t border-outline-variant">
  <span
    dir="rtl"
    lang="ar"
    className="font-arabic text-[16px] leading-relaxed font-semibold text-on-surface block"
  >
  يعم صل على النبي 😘
  </span>
    </div>

      {/* Mobile Top Bar */}
      {isTutorScreen ? (
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-surface-container-low border-b-2 border-outline">
          <div className="flex flex-col">
            <h1 className="font-headline text-title-lg text-on-surface">AI Tutor</h1>
            <span className="font-body text-body-sm text-on-surface-variant">
              Your personal study companion
            </span>
          </div>
          {subjects.length > 0 && onSubjectChange && activeSubjectId && (
            <select
              aria-label="Select subject"
              value={activeSubjectId}
              onChange={(e) => onSubjectChange(e.target.value)}
              className="bg-surface text-on-surface font-headline text-label-md border-2 border-outline rounded px-2.5 py-1.5 cursor-pointer"
            >
              {subjects.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.shortName}
                </option>
              ))}
            </select>
          )}
        </header>
      ) : (
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-surface-container-low border-b-2 border-outline">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 bg-primary border-2 border-outline rounded brutal-shadow-sm flex items-center justify-center shrink-0">
              <span className="font-headline text-title-md text-on-primary">Z</span>
            </div>
            <span className="font-headline text-title-lg text-on-surface">ZatonaLM</span>
          </button>
          <span className="font-label text-label-md text-on-surface-variant">{mobileTitle}</span>
        </header>
      )}

      {/* Main Content */}
      {children}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-low border-t-2 border-outline grid grid-cols-4"
      >
        {NAV_ITEMS.map((item, idx) => {
          const isActive = activeScreen === item.id;
          const isLast = idx === NAV_ITEMS.length - 1;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 cursor-pointer ${
                isActive
                  ? `bg-primary text-on-primary ${isLast ? '' : 'border-r border-outline'}`
                  : `text-on-surface ${isLast ? '' : 'border-r border-outline-variant'}`
              }`}
            >
              <MaterialIcon name={item.icon} size={20} filled={isActive} />
              <span className="font-label text-label-sm whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
