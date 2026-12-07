import React, { useEffect, useRef, useState } from 'react';
import type {
  StudyMaterial,
  Subject,
  TutorMessage,
  TutorSource,
  TutorStructuredResponse,
} from '../types';
import { EmptyMaterialsState } from '../components/EmptyMaterialsState';
import { MaterialIcon } from '../components/MaterialIcon';
import { errorMessage } from '../apiError';

interface AiTutorScreenProps {
  subjects: Subject[];
  activeSubjectId: string;
  onSubjectChange: (subjectId: string) => void;
  materials: StudyMaterial[];
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onNavigateToMaterials: () => void;
}

// `crypto.randomUUID` is only available in secure contexts (https/localhost).
// Fall back to a simple unique id so the app does not crash when served from a
// plain http:// LAN address.
const createSessionId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const AiTutorScreen: React.FC<AiTutorScreenProps> = ({
  subjects,
  activeSubjectId,
  onSubjectChange,
  materials,
  pendingPrompt,
  onClearPendingPrompt,
  onNavigateToMaterials,
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [sessionId, setSessionId] = useState<string>(createSessionId);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSourcesByMsg, setActiveSourcesByMsg] = useState<Record<string, TutorSource | null>>(
    {},
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const previousSubjectRef = useRef(activeSubjectId);
  const sessionIdRef = useRef(sessionId);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  // The backend keeps per-session conversation memory keyed by sessionId.
  // Starting a fresh session on subject change prevents answers for a new
  // subject from being polluted by an unrelated conversation's history.
  useEffect(() => {
    if (previousSubjectRef.current === activeSubjectId) return;
    previousSubjectRef.current = activeSubjectId;
    setMessages([]);
    setSessionId(createSessionId());
    setActiveSourcesByMsg({});
    setErrorMsg(null);
  }, [activeSubjectId]);

  const subjectMaterials = activeSubjectId
    ? materials.filter((m) => m.subjectId === activeSubjectId)
    : materials;

  const suggestedPrompts = subjectMaterials.slice(0, 3).map((mat) => ({
    prompt: `Summarize and explain the key ideas from ${mat.shortTitle}.`,
    sourceLabel: mat.docType,
  }));

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const studentMsg: TutorMessage = {
      id: `msg-student-${Date.now()}`,
      role: 'student',
      text: trimmed,
    };

    setMessages((prev) => [...prev, studentMsg]);
    setInputText('');
    setErrorMsg(null);
    setIsLoading(true);

    // Ignore a late response if the conversation was reset (new chat / subject
    // switch) while the request was in flight.
    const requestSessionId = sessionId;

    try {
      const response = await fetch('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: activeSubjectId,
          message: trimmed,
          sessionId,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: TutorStructuredResponse;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.reply) {
        throw new Error(errorMessage(data, 'Could not get an answer from AI Tutor.'));
      }

      const tutorMsg: TutorMessage = {
        id: `msg-tutor-${Date.now()}`,
        role: 'tutor',
        structured: data.reply,
      };
      if (sessionIdRef.current !== requestSessionId) return;
      setMessages((prev) => [...prev, tutorMsg]);
    } catch (err) {
      if (sessionIdRef.current === requestSessionId) {
        setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt) {
      const prompt = pendingPrompt;
      onClearPendingPrompt();
      void sendMessage(prompt);
    }
  }, [pendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleNewChat = () => {
    setMessages([]);
    setSessionId(createSessionId());
    setErrorMsg(null);
    setActiveSourcesByMsg({});
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputText);
  };

  const showEmptyState = messages.length === 0 && !isLoading;

  return (
    <main className="flex-1 flex flex-col min-h-[calc(100vh-58px)] md:min-h-screen pb-32 md:pb-0">
      {/* Desktop Tutor Header */}
      <header className="hidden md:flex px-6 py-5 md:px-10 bg-surface-container-low border-b-2 border-outline flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-headline text-headline-md text-on-surface">AI Tutor</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Your personal study companion
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="tutor-subject" className="sr-only">
            Select subject
          </label>
          <select
            id="tutor-subject"
            value={activeSubjectId}
            disabled={subjects.length === 0}
            onChange={(e) => onSubjectChange(e.target.value)}
            className="bg-surface text-on-surface font-headline text-label-lg border-2 border-outline rounded px-3.5 py-2 brutal-shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleNewChat}
              className="bg-surface-container-low text-on-surface font-headline text-label-lg border-2 border-outline rounded px-3.5 py-2 hover:bg-surface-container transition-colors duration-state-change cursor-pointer whitespace-nowrap shrink-0"
            >
              New chat
            </button>
          )}
        </div>
      </header>

      {/* Mobile New Chat button when conversation active */}
      {messages.length > 0 && (
        <div className="md:hidden flex items-center justify-end px-4 pt-3">
          <button
            type="button"
            onClick={handleNewChat}
            className="bg-surface-container-low text-on-surface font-headline text-label-md border-2 border-outline rounded px-3 py-1.5 cursor-pointer"
          >
            New chat
          </button>
        </div>
      )}

      {/* Conversation Area */}
      <div className="flex-1 px-4 py-5 md:px-10 md:py-8 overflow-y-auto">
        <div className="max-w-3xl mx-auto flex flex-col gap-5 md:gap-6">
          {materials.length === 0 && messages.length === 0 ? (
            <div className="py-4 md:py-8">
              <EmptyMaterialsState
                actionLabel="Upload your first PDF"
                onAction={onNavigateToMaterials}
              />
            </div>
          ) : showEmptyState ? (
            <section className="py-6 md:py-10 flex flex-col items-center text-center gap-6 md:gap-8">
              <div className="flex flex-col gap-2 max-w-md">
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                  What are you struggling with?
                </h2>
                <p className="font-body text-body-md text-on-surface-variant text-pretty">
                  Ask anything about your lectures. I&apos;ll help you understand it step by step.
                </p>
              </div>

              {suggestedPrompts.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full text-left">
                  {suggestedPrompts.map((item) => (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="bg-surface-container-low border-2 border-outline rounded-md p-4 brutal-shadow-sm hover:bg-primary-container transition-colors text-left cursor-pointer flex flex-col justify-between gap-2"
                    >
                      <span className="font-headline text-title-md text-on-surface block">
                        {item.prompt}
                      </span>
                      <span className="font-label text-label-md text-on-surface-variant">
                        {item.sourceLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <div className="flex flex-col gap-5 md:gap-6">
              {messages.map((msg) => {
                if (msg.role === 'student') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="bg-primary text-on-primary border-2 border-outline rounded-md px-4 py-3 md:px-5 md:py-3.5 brutal-shadow-sm max-w-[85%] md:max-w-xl">
                        <p className="font-body text-body-md">{msg.text}</p>
                      </div>
                    </div>
                  );
                }

                const s = msg.structured;
                if (!s) return null;
                const activeSource = activeSourcesByMsg[msg.id] || null;

                return (
                  <article
                    key={msg.id}
                    className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-7 brutal-shadow flex flex-col gap-4 md:gap-5"
                  >
                    <div className="flex flex-col gap-3">
                      <h2 className="font-headline text-title-lg md:text-headline-sm text-on-surface">
                        {s.title}
                      </h2>
                      <p className="font-body text-body-md text-on-surface max-w-prose text-pretty">
                        {s.intro}
                      </p>

                      {s.formula && s.formula.trim().length > 0 && (
                        <div className="bg-surface border-2 border-outline rounded px-3 py-2.5 md:px-4 md:py-3 font-label text-label-md text-on-surface overflow-x-auto">
                          {s.formula}
                        </div>
                      )}

                      {s.bullets && s.bullets.length > 0 && (
                        <ul className="list-disc pl-5 flex flex-col gap-1.5 font-body text-body-md text-on-surface">
                          {s.bullets.map((b, i) => (
                            <li key={i}>
                              <strong>{b.label}</strong> {b.description}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {(s.followUpHeading || s.followUpBody || s.codeExample) && (
                      <div className="flex flex-col gap-2.5">
                        {s.followUpHeading && s.followUpHeading.trim().length > 0 && (
                          <h3 className="font-headline text-title-md text-on-surface">
                            {s.followUpHeading}
                          </h3>
                        )}
                        {s.followUpBody && s.followUpBody.trim().length > 0 && (
                          <p className="font-body text-body-md text-on-surface max-w-prose text-pretty">
                            {s.followUpBody}
                          </p>
                        )}
                        {s.codeExample && s.codeExample.trim().length > 0 && (
                          <pre className="bg-surface border-2 border-outline rounded p-3.5 md:p-4 font-label text-label-md text-on-surface overflow-x-auto">
                            <code>{s.codeExample}</code>
                          </pre>
                        )}
                      </div>
                    )}

                    {s.sources && s.sources.length > 0 && (
                      <footer className="pt-3 md:pt-4 border-t border-outline-variant flex flex-col gap-2.5">
                        <span className="font-label text-label-md text-on-surface-variant">
                          Sources
                        </span>
                        <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
                          {s.sources.map((src, idx) => {
                            const isSelected = activeSource?.title === src.title;
                            return (
                              <button
                                key={`${src.title}-${idx}`}
                                type="button"
                                onClick={() =>
                                  setActiveSourcesByMsg((prev) => ({
                                    ...prev,
                                    [msg.id]: isSelected ? null : src,
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 border border-outline rounded-full px-3 py-1 md:px-3.5 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-primary text-on-primary'
                                    : 'bg-secondary-container text-on-secondary-container hover:bg-primary hover:text-on-primary'
                                }`}
                              >
                                <MaterialIcon name="menu_book" size={16} />
                                <span className="font-label text-label-md">{src.title}</span>
                              </button>
                            );
                          })}
                        </div>

                        {activeSource && (
                          <div className="mt-2 bg-surface border-2 border-outline rounded p-3.5 flex items-start justify-between gap-3">
                            <div className="flex flex-col gap-1">
                              <span className="font-headline text-label-lg text-on-surface">
                                {activeSource.title}
                              </span>
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {activeSource.excerpt}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label="Close source preview"
                              onClick={() =>
                                setActiveSourcesByMsg((prev) => ({
                                  ...prev,
                                  [msg.id]: null,
                                }))
                              }
                              className="text-on-surface hover:text-secondary cursor-pointer shrink-0"
                            >
                              <MaterialIcon name="close" size={20} />
                            </button>
                          </div>
                        )}
                      </footer>
                    )}
                  </article>
                );
              })}

              {isLoading && (
                <article className="bg-surface-container-low border-2 border-outline rounded-md p-5 md:p-6 brutal-shadow flex items-center gap-3">
                  <MaterialIcon
                    name="progress_activity"
                    size={22}
                    className="text-secondary animate-spin shrink-0"
                  />
                  <span className="font-body text-body-md text-on-surface-variant">
                    Reading your lecture materials and preparing a step-by-step explanation...
                  </span>
                </article>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="bg-error-container text-on-error-container border-2 border-outline rounded-md p-4 flex items-center gap-3"
                >
                  <MaterialIcon name="error" size={20} className="shrink-0" />
                  <span className="font-body text-body-sm">{errorMsg}</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Chat Input Bar */}
      <div className="fixed md:sticky bottom-[58px] md:bottom-0 inset-x-0 z-20 px-4 py-2.5 md:px-10 md:py-4 bg-surface-container-low border-t-2 border-outline">
        <form onSubmit={handleFormSubmit} className="max-w-3xl mx-auto flex items-end gap-2 md:gap-3">
          <label htmlFor="chat-input" className="sr-only">
            Ask anything about your syllabus
          </label>
          <textarea
            id="chat-input"
            rows={1}
            value={inputText}
            disabled={materials.length === 0}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(inputText);
              }
            }}
            placeholder={
              materials.length === 0
                ? 'Upload a material first to start asking questions...'
                : 'Ask anything about your syllabus...'
            }
            className="flex-1 resize-none bg-surface text-on-surface placeholder:text-on-surface-variant font-body text-body-md border-2 border-outline rounded px-3.5 py-2.5 md:px-4 md:py-3 focus:outline-none focus:ring-2 focus:ring-secondary disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isLoading || !inputText.trim() || materials.length === 0}
            aria-label="Send message"
            className="inline-flex items-center justify-center w-11 h-11 md:w-12 md:h-12 shrink-0 bg-primary text-on-primary border-2 border-outline rounded brutal-shadow-sm md:brutal-shadow-md hover:translate-x-[1px] hover:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <MaterialIcon name="arrow_upward" size={22} />
          </button>
        </form>
      </div>
    </main>
  );
};
