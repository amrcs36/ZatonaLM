import React, { useEffect, useState } from 'react';
import type {
  ExamAnswerRecord,
  ExamQuestion,
  ExamResult,
  QuestionType,
  StudyMaterial,
  Subject,
} from '../types';
import { EmptyMaterialsState } from '../components/EmptyMaterialsState';
import { MaterialIcon } from '../components/MaterialIcon';
import { errorMessage } from '../apiError';

interface ExamLabScreenProps {
  subjects: Subject[];
  activeSubjectId: string;
  onSubjectChange: (subjectId: string) => void;
  materials: StudyMaterial[];
  onReviewInTutor: (prompt: string) => void;
  onStageTitleChange?: (title: string) => void;
  onNavigateToMaterials: () => void;
}

type ExamStage = 'setup' | 'take' | 'results';

export const ExamLabScreen: React.FC<ExamLabScreenProps> = ({
  subjects,
  activeSubjectId,
  onSubjectChange,
  materials,
  onReviewInTutor,
  onStageTitleChange,
  onNavigateToMaterials,
}) => {
  const [stage, setStage] = useState<ExamStage>('setup');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [includeMcq, setIncludeMcq] = useState<boolean>(true);
  const [includeShortAnswer, setIncludeShortAnswer] = useState<boolean>(true);

  const [examTitle, setExamTitle] = useState<string>('');
  const [examId, setExamId] = useState<string>('');
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, ExamAnswerRecord>>({});
  const [examResult, setExamResult] = useState<ExamResult | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const subjectMaterials = activeSubjectId
    ? materials.filter((m) => m.subjectId === activeSubjectId)
    : [];
  // Only lecture notes contain the facts an exam can be generated from, so past
  // exams are not offered as selectable sources here.
  const lectureMaterials = subjectMaterials.filter((m) => m.docType === 'Lecture / Notes');
  const activeSubject = subjects.find((s) => s.id === activeSubjectId) || subjects[0];

  useEffect(() => {
    const lectures = (activeSubjectId
      ? materials.filter((m) => m.subjectId === activeSubjectId)
      : []
    ).filter((m) => m.docType === 'Lecture / Notes');
    setSelectedMaterialIds(lectures.map((m) => m.id));
    // Re-run when the subject changes or the library itself is refreshed.
  }, [activeSubjectId, materials]);

  useEffect(() => {
    onStageTitleChange?.(stage === 'results' ? 'Exam Results' : 'Exam Lab');
  }, [stage, onStageTitleChange]);

  const toggleMaterial = (id: string) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleGenerateExam = async () => {
    if (selectedMaterialIds.length === 0) {
      setErrorMsg('Please select at least one uploaded document.');
      return;
    }

    const types: QuestionType[] = [];
    if (includeMcq) types.push('mcq');
    if (includeShortAnswer) types.push('short_answer');

    if (types.length === 0) {
      setErrorMsg('Please select at least one question type (MCQ or Short Answer).');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const response = await fetch('/api/exam/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: activeSubjectId,
          materialIds: selectedMaterialIds,
          questionCount,
          questionTypes: types,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        examId?: string;
        examTitle?: string;
        questions?: ExamQuestion[];
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.questions || data.questions.length === 0) {
        throw new Error(errorMessage(data, 'Failed to generate practice exam.'));
      }

      if (!data.examId) throw new Error('The backend did not return an exam ID. Please try again.');
      setExamId(data.examId);
      setExamTitle(data.examTitle || `${activeSubject?.name || 'Practice'} Exam`);
      setQuestions(data.questions);
      setAnswers({});
      setExamResult(null);
      setStage('take');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate practice exam.');
    } finally {
      setIsGenerating(false);
    }
  };

  const answeredCount = questions.filter((q) => {
    const rec = answers[q.id];
    if (!rec) return false;
    if (q.type === 'mcq') return typeof rec.selectedOptionIndex === 'number';
    return Boolean(rec.textAnswer && rec.textAnswer.trim().length > 0);
  }).length;

  // Grades are point-based (MCQ = 1 pt, short answer = 3 pts), so the number
  // of correct answers must come from the breakdown, not from score totals.
  const gradedCount = examResult?.breakdown.length ?? 0;
  const correctCount = examResult?.breakdown.filter((item) => item.isCorrect).length ?? 0;
  const reviewCount = gradedCount - correctCount;

  const handleSubmitExam = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/exam/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId,
          subjectId: activeSubjectId,
          subjectName: activeSubject?.name || '',
          questions,
          answers,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        result?: ExamResult;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.result) {
        throw new Error(errorMessage(data, 'Failed to grade exam.'));
      }

      setExamResult(data.result);
      setStage('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit exam.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex-1 px-4 py-6 md:px-12 md:py-10 pb-24 md:pb-12">
      <div className="max-w-3xl mx-auto flex flex-col gap-6 md:gap-8">
        {/* Stage 1: Exam Setup */}
        {stage === 'setup' && (
          <section aria-labelledby="exam-setup-heading" className="flex flex-col gap-6 md:gap-8">
            <header className="flex flex-col gap-1">
              <h1
                id="exam-setup-heading"
                className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface"
              >
                Exam Lab
              </h1>
              <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
                Build a practice exam from your uploaded lectures and past papers.
              </p>
            </header>

            {materials.length === 0 ? (
              <EmptyMaterialsState
                actionLabel="Upload your first PDF"
                onAction={onNavigateToMaterials}
              />
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleGenerateExam();
                }}
                className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-8 brutal-shadow flex flex-col gap-5 md:gap-6"
              >
                {/* Subject */}
                <label className="flex flex-col gap-1.5 md:gap-2">
                  <span className="font-label text-label-md text-on-surface">Subject</span>
                  <select
                    value={activeSubjectId}
                    disabled={subjects.length === 0}
                    onChange={(e) => onSubjectChange(e.target.value)}
                    className="w-full bg-surface-container-low text-on-surface font-body text-body-md border-2 border-outline rounded px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer disabled:opacity-60"
                  >
                    {subjects.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Lectures to Include */}
                <fieldset className="flex flex-col gap-2 md:gap-2.5">
                  <legend className="font-label text-label-md text-on-surface mb-1">
                    Lectures to include
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3">
                    {lectureMaterials.map((mat) => (
                      <label
                        key={mat.id}
                        className="flex items-center gap-3 border-2 border-outline rounded p-3 bg-surface cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedMaterialIds.includes(mat.id)}
                          onChange={() => toggleMaterial(mat.id)}
                          className="w-4 h-4 text-secondary border-2 border-outline rounded-sm focus:ring-secondary shrink-0"
                        />
                        <span className="font-body text-body-sm text-on-surface truncate">
                          {mat.shortTitle}
                        </span>
                      </label>
                    ))}
                  </div>
                  {lectureMaterials.length === 0 && (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      This subject has no lecture notes yet. Upload a lecture PDF to generate an
                      exam.
                    </p>
                  )}
                </fieldset>

                {/* Number of Questions & Question Types */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
                  <fieldset className="flex flex-col gap-2">
                    <legend className="font-label text-label-md text-on-surface mb-1">
                      Number of questions
                    </legend>
                    <div className="grid grid-cols-3 gap-2 md:gap-2.5">
                      {[5, 10, 15].map((count) => (
                        <label key={count} className="cursor-pointer">
                          <input
                            type="radio"
                            name="q-count"
                            value={count}
                            checked={questionCount === count}
                            onChange={() => setQuestionCount(count)}
                            className="peer sr-only"
                          />
                          <div className="border-2 border-outline rounded py-2.5 text-center bg-surface-container-low peer-checked:bg-primary peer-checked:text-on-primary transition-colors duration-state-change">
                            <span className="font-headline text-label-lg tabular-nums">{count}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className="flex flex-col gap-2">
                    <legend className="font-label text-label-md text-on-surface mb-1">
                      Question types
                    </legend>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex items-center gap-2 border-2 border-outline rounded px-2.5 md:px-3 py-2.5 bg-surface-container-low cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeMcq}
                          onChange={(e) => setIncludeMcq(e.target.checked)}
                          className="w-4 h-4 text-secondary border-2 border-outline rounded-sm focus:ring-secondary shrink-0"
                        />
                        <span className="font-headline text-label-lg whitespace-nowrap">MCQ</span>
                      </label>
                      <label className="flex items-center gap-2 border-2 border-outline rounded px-2.5 md:px-3 py-2.5 bg-surface-container-low cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeShortAnswer}
                          onChange={(e) => setIncludeShortAnswer(e.target.checked)}
                          className="w-4 h-4 text-secondary border-2 border-outline rounded-sm focus:ring-secondary shrink-0"
                        />
                        <span className="font-headline text-label-lg whitespace-nowrap">
                          Short Answer
                        </span>
                      </label>
                    </div>
                  </fieldset>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-error-container text-on-error-container border-2 border-outline rounded p-3 flex items-center gap-2"
                  >
                    <MaterialIcon name="error" size={18} className="shrink-0" />
                    <span className="font-body text-body-sm">{errorMsg}</span>
                  </div>
                )}

                {/* Single Primary Action */}
                <div className="pt-1 md:pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isGenerating || selectedMaterialIds.length === 0}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary text-on-primary border-2 border-outline rounded px-6 py-3 brutal-shadow hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isGenerating && (
                      <MaterialIcon name="progress_activity" size={18} className="animate-spin" />
                    )}
                    <span className="font-headline text-label-lg whitespace-nowrap">
                      {isGenerating ? 'Generating Practice Exam...' : 'Generate Practice Exam'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* Stage 2: Take Exam */}
        {stage === 'take' && (
          <section aria-labelledby="take-exam-heading" className="flex flex-col gap-6">
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-outline">
              <div className="flex flex-col gap-1">
                <h1
                  id="take-exam-heading"
                  className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface"
                >
                  {examTitle}
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Answer at your own pace. You will see full explanations after submitting.
                </p>
              </div>
              <span className="font-label text-label-md bg-surface-container-low border-2 border-outline rounded-full px-3.5 py-1 tabular-nums self-start sm:self-center whitespace-nowrap">
                {answeredCount} of {questions.length} answered
              </span>
            </header>

            {questions.map((q, index) => (
              <article
                key={q.id}
                className="bg-surface-container-low border-2 border-outline rounded-md p-5 md:p-6 brutal-shadow flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-secondary">
                    Question {index + 1} ·{' '}
                    {q.type === 'mcq' ? 'Multiple Choice' : 'Short Answer'}
                  </span>
                </div>

                {q.type === 'mcq' ? (
                  <>
                    <h2 className="font-headline text-title-lg text-on-surface">{q.prompt}</h2>
                    <div className="flex flex-col gap-2.5">
                      {(q.options || []).map((option, optIdx) => {
                        const isSelected = answers[q.id]?.selectedOptionIndex === optIdx;
                        return (
                          <label
                            key={optIdx}
                            className={`flex items-center gap-3 border-2 border-outline rounded p-3.5 cursor-pointer transition-colors ${
                              isSelected ? 'bg-primary-container' : 'hover:bg-primary-container'
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={isSelected}
                              onChange={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: { questionId: q.id, selectedOptionIndex: optIdx },
                                }))
                              }
                              className="w-4 h-4 text-secondary border-2 border-outline focus:ring-secondary shrink-0"
                            />
                            <span className="font-body text-body-md text-on-surface">{option}</span>
                          </label>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <label
                      htmlFor={`answer-${q.id}`}
                      className="font-headline text-title-lg text-on-surface"
                    >
                      {q.prompt}
                    </label>
                    <textarea
                      id={`answer-${q.id}`}
                      rows={4}
                      value={answers[q.id]?.textAnswer || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: { questionId: q.id, textAnswer: e.target.value },
                        }))
                      }
                      placeholder="Write your explanation here..."
                      className="w-full bg-surface text-on-surface placeholder:text-on-surface-variant font-body text-body-md border-2 border-outline rounded p-3.5 focus:outline-none focus:ring-2 focus:ring-secondary"
                    />
                  </>
                )}
              </article>
            ))}

            {errorMsg && (
              <div
                role="alert"
                className="bg-error-container text-on-error-container border-2 border-outline rounded p-3 flex items-center gap-2"
              >
                <MaterialIcon name="error" size={18} className="shrink-0" />
                <span className="font-body text-body-sm">{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStage('setup');
                }}
                disabled={isSubmitting}
                className="font-headline text-label-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Back to setup
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitExam()}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary border-2 border-outline rounded px-6 py-3 brutal-shadow hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out cursor-pointer disabled:opacity-60"
              >
                {isSubmitting && (
                  <MaterialIcon name="progress_activity" size={18} className="animate-spin" />
                )}
                <span className="font-headline text-label-lg whitespace-nowrap">
                  {isSubmitting ? 'Grading Exam...' : 'Submit Exam'}
                </span>
              </button>
            </div>
          </section>
        )}

        {/* Stage 3: Exam Results */}
        {stage === 'results' && examResult && (
          <div className="flex flex-col gap-6 md:gap-8">
            {/* Final Score Summary */}
            <section
              aria-labelledby="results-heading"
              className="bg-surface-container-low border-2 border-outline rounded-md p-5 md:p-8 brutal-shadow flex flex-col gap-4 md:flex-row md:items-center justify-between md:gap-6"
            >
              <div className="flex items-center md:items-start justify-between gap-3 w-full">
                <div className="flex flex-col gap-1 md:gap-2">
                  <span className="font-label text-label-md text-on-surface-variant">
                    {examResult.subjectName}
                  </span>
                  <h1
                    id="results-heading"
                    className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface"
                  >
                    {examResult.percentage >= 70 ? 'Nice work! ' : ''}You scored {examResult.score}{' '}
                    / {examResult.total}
                  </h1>
                  <p className="hidden md:block font-body text-body-md text-on-surface-variant">
                    {correctCount} correct answer{correctCount === 1 ? '' : 's'} ·{' '}
                    {reviewCount} question{reviewCount === 1 ? '' : 's'} need a quick review.
                  </p>
                </div>

                {/* Mobile compact score box */}
                <div className="md:hidden bg-primary border-2 border-outline rounded px-4 py-2 brutal-shadow-sm text-center shrink-0">
                  <span className="font-headline text-headline-md text-on-primary tabular-nums">
                    {examResult.percentage}%
                  </span>
                </div>

                {/* Desktop score box */}
                <div className="hidden md:block bg-primary border-2 border-outline rounded-md px-6 py-4 brutal-shadow-sm text-center shrink-0">
                  <span className="font-headline text-display-lg text-on-primary tabular-nums block">
                    {examResult.percentage}%
                  </span>
                  <span className="font-label text-label-md text-on-primary">Final Score</span>
                </div>
              </div>

              <p className="md:hidden font-body text-body-sm text-on-surface-variant">
                {correctCount} correct answer{correctCount === 1 ? '' : 's'} · {reviewCount}{' '}
                question{reviewCount === 1 ? '' : 's'} need review.
              </p>
            </section>

            {/* Topics to Revise & Next Step */}
            <section
              aria-labelledby="revision-heading"
              className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 md:gap-5"
            >
              <div className="flex flex-col gap-2">
                <h2
                  id="revision-heading"
                  className="font-headline text-title-md md:text-title-lg text-on-surface"
                >
                  Topics to revise next
                </h2>
                {examResult.topicsToRevise.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {examResult.topicsToRevise.map((topic) => (
                      <span
                        key={topic}
                        className="bg-tertiary-container text-on-tertiary-container border border-outline rounded-full px-3 py-0.5 font-label text-label-md"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Every question answered accurately—great mastery across all selected topics!
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const topicsText =
                    examResult.topicsToRevise.length > 0
                      ? examResult.topicsToRevise.join(', ')
                      : examResult.subjectName;
                  onReviewInTutor(
                    `I just finished a practice exam in ${examResult.subjectName} and scored ${examResult.score}/${examResult.total}. Can you help me review these topics step by step: ${topicsText}?`,
                  );
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary text-on-primary border-2 border-outline rounded px-5 py-3 brutal-shadow hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out shrink-0 cursor-pointer"
              >
                <span className="font-headline text-label-lg whitespace-nowrap">
                  Review with AI Tutor
                </span>
              </button>
            </section>

            {/* Question-by-Question Review */}
            <section aria-labelledby="review-list-heading" className="flex flex-col gap-3 md:gap-4">
              <div className="flex items-center justify-between gap-4">
                <h2 id="review-list-heading" className="font-headline text-headline-sm text-on-surface">
                  Answer Breakdown
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setStage('setup');
                    setErrorMsg(null);
                  }}
                  className="font-headline text-label-lg text-secondary hover:underline cursor-pointer whitespace-nowrap"
                >
                  New Practice Exam
                </button>
              </div>

              {examResult.breakdown.map((item) =>
                item.isCorrect ? (
                  <article
                    key={item.questionId}
                    className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 flex flex-col gap-3"
                  >
                    <header className="flex items-start justify-between gap-3">
                      <h3 className="font-headline text-title-md text-on-surface">
                        {item.number}. {item.prompt}
                      </h3>
                      <span className="inline-flex items-center bg-success-container text-on-success-container border border-outline rounded-full px-3 py-0.5 shrink-0 font-label text-label-md">
                        Correct
                      </span>
                    </header>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Your answer: {item.userAnswer}
                    </p>
                    <footer className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
                      <span className="hidden sm:inline font-label text-label-md text-on-surface-variant mr-1">
                        Reference:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewInTutor(
                            `Can you explain "${item.prompt}" and how it connects to ${item.sourceRef}?`,
                          )
                        }
                        className="inline-flex items-center gap-1 bg-secondary-container text-on-secondary-container border border-outline rounded-full px-3 py-0.5 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer font-label text-label-md"
                      >
                        {item.sourceRef}
                      </button>
                    </footer>
                  </article>
                ) : (
                  <article
                    key={item.questionId}
                    className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-6 flex flex-col gap-3 md:gap-4"
                  >
                    <header className="flex items-start justify-between gap-3">
                      <h3 className="font-headline text-title-md text-on-surface">
                        {item.number}. {item.prompt}
                      </h3>
                      <span className="inline-flex items-center bg-tertiary text-on-tertiary border border-outline rounded-full px-3 py-0.5 shrink-0 font-label text-label-md">
                        Needs Review
                      </span>
                    </header>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-body-sm">
                      <div className="bg-surface border border-outline-variant rounded p-3">
                        <span className="font-label text-label-md text-on-surface-variant block mb-1">
                          Your Answer
                        </span>
                        <p className="font-body text-body-sm text-on-surface">{item.userAnswer}</p>
                      </div>
                      <div className="bg-success-container border border-outline rounded p-3">
                        <span className="font-label text-label-md text-on-success-container block mb-1">
                          Key Idea
                        </span>
                        <p className="font-body text-body-sm text-on-success-container">
                          {item.keyIdea}
                        </p>
                      </div>
                    </div>

                    <p className="font-body text-body-sm md:text-body-md text-on-surface-variant max-w-prose">
                      <strong>Explanation:</strong> {item.explanation}
                    </p>

                    <footer className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
                      <span className="hidden sm:inline font-label text-label-md text-on-surface-variant mr-1">
                        Where to revise:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewInTutor(
                            `I missed this exam question: "${item.prompt}". Can you explain the key idea ("${item.keyIdea}") step by step based on ${item.sourceRef}?`,
                          )
                        }
                        className="inline-flex items-center gap-1 bg-secondary-container text-on-secondary-container border border-outline rounded-full px-3 py-0.5 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer font-label text-label-md"
                      >
                        {item.sourceRef}
                      </button>
                    </footer>
                  </article>
                ),
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
};
