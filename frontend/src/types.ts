export type NavScreen = 'overview' | 'materials' | 'tutor' | 'exam';

export type DocType = 'Lecture / Notes' | 'Past Exam';

export interface Subject {
  id: string;
  name: string;
  shortName: string;
}

export interface StudyMaterial {
  id: string;
  title: string;
  shortTitle: string;
  subjectId: string;
  subjectName: string;
  docType: DocType;
  uploadedAt: string;
  uploadedAtShort: string;
  summary?: string;
}

export interface TutorSource {
  title: string;
  excerpt: string;
}

export interface TutorBullet {
  label: string;
  description: string;
}

export interface TutorStructuredResponse {
  title: string;
  intro: string;
  formula?: string;
  bullets?: TutorBullet[];
  followUpHeading?: string;
  followUpBody?: string;
  codeExample?: string;
  sources: TutorSource[];
}

export interface TutorMessage {
  id: string;
  role: 'student' | 'tutor';
  text?: string;
  structured?: TutorStructuredResponse;
}

export type QuestionType = 'mcq' | 'short_answer';

export interface ExamQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctOptionIndex?: number;
  keyIdea: string;
  explanation: string;
  topic: string;
  sourceRef: string;
}

export interface ExamAnswerRecord {
  questionId: string;
  selectedOptionIndex?: number;
  textAnswer?: string;
}

export interface QuestionReviewItem {
  questionId: string;
  number: number;
  type: QuestionType;
  prompt: string;
  isCorrect: boolean;
  userAnswer: string;
  keyIdea: string;
  explanation: string;
  topic: string;
  sourceRef: string;
}

export interface ExamResult {
  subjectId: string;
  subjectName: string;
  score: number;
  total: number;
  percentage: number;
  topicsToRevise: string[];
  breakdown: QuestionReviewItem[];
}
