import React from 'react';
import type { NavScreen, StudyMaterial, Subject } from '../types';
import { DocTypeBadge } from '../components/MaterialBadge';
import { EmptyMaterialsState } from '../components/EmptyMaterialsState';
import { MaterialIcon } from '../components/MaterialIcon';

interface OverviewScreenProps {
  subjects: Subject[];
  activeSubjectId: string;
  onSubjectChange: (subjectId: string) => void;
  materials: StudyMaterial[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (screen: NavScreen) => void;
}

export const OverviewScreen: React.FC<OverviewScreenProps> = ({
  subjects,
  activeSubjectId,
  onSubjectChange,
  materials,
  isLoading,
  error,
  onRetry,
  onNavigate,
}) => {
  const subjectMaterials = activeSubjectId
    ? materials.filter((m) => m.subjectId === activeSubjectId)
    : materials;
  const recentMaterials = subjectMaterials.slice(0, 3);

  return (
    <main className="flex-1 px-4 py-6 md:px-12 md:py-10 pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto flex flex-col gap-8 md:gap-10">
        {/* 1. Welcome Section */}
        <section
          aria-labelledby="welcome-heading"
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 pb-6 md:pb-8 border-b-2 border-outline"
        >
          <div className="flex flex-col gap-1 md:gap-2">
            <h1
              id="welcome-heading"
              className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance"
            >
              Welcome to ZatonaLM
            </h1>
            <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
              Your personal study companion.
            </p>
          </div>

          <div className="w-full md:w-72">
            <label htmlFor="overview-subject" className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Active Subject
              </span>
              <select
                id="overview-subject"
                value={activeSubjectId}
                disabled={subjects.length === 0}
                onChange={(e) => onSubjectChange(e.target.value)}
                className="w-full bg-surface-container-low text-on-surface font-headline text-label-lg border-2 border-outline rounded px-3.5 py-3 md:py-2.5 brutal-shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {subjects.length === 0 ? (
                  <option value="">No subjects yet</option>
                ) : (
                  subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>
        </section>

        {/* 2. Quick Actions */}
        <section aria-labelledby="quick-actions-heading" className="flex flex-col gap-3 md:gap-4">
          <h2 id="quick-actions-heading" className="font-headline text-headline-sm text-on-surface">
            Quick Actions
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 md:gap-5 items-stretch">
            <button
              type="button"
              onClick={() => onNavigate('materials')}
              className="h-full text-left bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 brutal-shadow hover:bg-primary-container hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out flex flex-row md:flex-col items-center md:items-stretch justify-between gap-4 md:gap-5 cursor-pointer"
            >
              <div className="flex items-center md:justify-between gap-3.5 flex-1 md:flex-initial">
                <div className="w-11 h-11 bg-primary border-2 border-outline rounded flex items-center justify-center shrink-0">
                  <MaterialIcon name="upload_file" size={24} className="text-on-primary" />
                </div>
                <div className="flex flex-col md:hidden">
                  <h3 className="font-headline text-title-md text-on-surface">Upload Materials</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Add lecture PDFs or past exams.
                  </p>
                </div>
                <span className="hidden md:inline-flex">
                  <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
                </span>
              </div>
              <div className="hidden md:flex flex-col gap-1">
                <h3 className="font-headline text-title-lg text-on-surface">Upload Materials</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Add lecture PDFs or past exams to your subject.
                </p>
              </div>
              <span className="md:hidden shrink-0">
                <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="h-full text-left bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 brutal-shadow hover:bg-secondary-container hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out flex flex-row md:flex-col items-center md:items-stretch justify-between gap-4 md:gap-5 cursor-pointer"
            >
              <div className="flex items-center md:justify-between gap-3.5 flex-1 md:flex-initial">
                <div className="w-11 h-11 bg-secondary border-2 border-outline rounded flex items-center justify-center shrink-0">
                  <MaterialIcon name="chat_bubble" size={24} className="text-on-secondary" />
                </div>
                <div className="flex flex-col md:hidden">
                  <h3 className="font-headline text-title-md text-on-surface">Ask AI Tutor</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Understand lectures step by step.
                  </p>
                </div>
                <span className="hidden md:inline-flex">
                  <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
                </span>
              </div>
              <div className="hidden md:flex flex-col gap-1">
                <h3 className="font-headline text-title-lg text-on-surface">Ask AI Tutor</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Get step-by-step explanations from your lectures.
                </p>
              </div>
              <span className="md:hidden shrink-0">
                <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('exam')}
              className="h-full text-left bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 brutal-shadow hover:bg-primary-container hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out flex flex-row md:flex-col items-center md:items-stretch justify-between gap-4 md:gap-5 cursor-pointer"
            >
              <div className="flex items-center md:justify-between gap-3.5 flex-1 md:flex-initial">
                <div className="w-11 h-11 bg-surface-container border-2 border-outline rounded flex items-center justify-center shrink-0">
                  <MaterialIcon name="quiz" size={24} className="text-on-surface" />
                </div>
                <div className="flex flex-col md:hidden">
                  <h3 className="font-headline text-title-md text-on-surface">Practice an Exam</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Test yourself with custom questions.
                  </p>
                </div>
                <span className="hidden md:inline-flex">
                  <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
                </span>
              </div>
              <div className="hidden md:flex flex-col gap-1">
                <h3 className="font-headline text-title-lg text-on-surface">Practice an Exam</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Test yourself with custom questions and feedback.
                </p>
              </div>
              <span className="md:hidden shrink-0">
                <MaterialIcon name="arrow_forward" size={20} className="text-on-surface" />
              </span>
            </button>
          </div>
        </section>

        {/* 3. Recent Materials */}
        <section aria-labelledby="recent-materials-heading" className="flex flex-col gap-3 md:gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="recent-materials-heading"
              className="font-headline text-headline-sm text-on-surface"
            >
              Recent Materials
            </h2>
            {materials.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className="font-headline text-label-lg text-secondary hover:underline cursor-pointer whitespace-nowrap"
              >
                <span className="hidden sm:inline">View all materials</span>
                <span className="sm:hidden">View all</span>
              </button>
            )}
          </div>

          {error ? (
            <div
              role="alert"
              className="bg-error-container text-on-error-container border-2 border-outline rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <MaterialIcon name="error" size={20} className="shrink-0" />
                <span className="font-body text-body-sm">{error}</span>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="bg-surface-container-low text-on-surface font-headline text-label-lg border-2 border-outline rounded px-4 py-2 brutal-shadow-sm cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          ) : isLoading ? (
            <div className="bg-surface-container-low border-2 border-outline rounded-md p-6 flex items-center gap-3">
              <MaterialIcon
                name="progress_activity"
                size={20}
                className="text-secondary animate-spin shrink-0"
              />
              <span className="font-body text-body-md text-on-surface-variant">
                Loading your study materials...
              </span>
            </div>
          ) : recentMaterials.length === 0 ? (
            <EmptyMaterialsState
              actionLabel="Upload your first PDF"
              onAction={() => onNavigate('materials')}
            />
          ) : (
            <div className="bg-surface-container-low border-2 border-outline rounded-md divide-y divide-outline-variant">
              {recentMaterials.map((mat) => (
                <div
                  key={mat.id}
                  className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MaterialIcon
                      name={mat.docType === 'Past Exam' ? 'assignment' : 'description'}
                      size={22}
                      className="hidden sm:inline-block text-on-surface-variant shrink-0"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-title-md text-on-surface truncate">
                        {mat.title}
                      </span>
                      <span className="hidden sm:block font-body text-body-sm text-on-surface-variant">
                        {mat.subjectName}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto shrink-0">
                    <DocTypeBadge docType={mat.docType} compact />
                    <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                      {mat.uploadedAtShort}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
