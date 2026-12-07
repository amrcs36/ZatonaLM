import { useCallback, useEffect, useState } from 'react';
import type { NavScreen, StudyMaterial, Subject } from './types';
import { AppShell } from './components/AppShell';
import { OverviewScreen } from './screens/OverviewScreen';
import { MyMaterialsScreen } from './screens/MyMaterialsScreen';
import { AiTutorScreen } from './screens/AiTutorScreen';
import { ExamLabScreen } from './screens/ExamLabScreen';

export default function App() {
  const [activeScreen, setActiveScreen] = useState<NavScreen>('overview');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeSubjectId, setActiveSubjectId] = useState<string>('');
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<string | null>(null);
  const [examMobileTitle, setExamMobileTitle] = useState<string>('Exam Lab');

  const refreshLibrary = useCallback(async (preferredSubjectId?: string) => {
    setIsLoadingLibrary(true);
    setLibraryError(null);
    try {
      const [subjRes, matRes] = await Promise.all([
        fetch('/api/subjects'),
        fetch('/api/materials'),
      ]);

      if (!subjRes.ok) {
        throw new Error(`Failed to load subjects (HTTP ${subjRes.status}).`);
      }
      if (!matRes.ok) {
        throw new Error(`Failed to load study materials (HTTP ${matRes.status}).`);
      }

      const subjData = (await subjRes.json()) as { subjects?: Subject[] };
      const matData = (await matRes.json()) as {
        materials?: StudyMaterial[];
        allMaterials?: StudyMaterial[];
      };

      const nextSubjects = Array.isArray(subjData.subjects) ? subjData.subjects : [];
      const nextMaterials = Array.isArray(matData.allMaterials)
        ? matData.allMaterials
        : Array.isArray(matData.materials)
          ? matData.materials
          : [];

      setSubjects(nextSubjects);
      setMaterials(nextMaterials);
      setActiveSubjectId((current) => {
        if (preferredSubjectId && nextSubjects.some((s) => s.id === preferredSubjectId)) {
          return preferredSubjectId;
        }
        if (current && nextSubjects.some((s) => s.id === current)) {
          return current;
        }
        return nextSubjects[0]?.id ?? '';
      });
    } catch (err) {
      setSubjects([]);
      setMaterials([]);
      setLibraryError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the backend service. Please try again.',
      );
    } finally {
      setIsLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const handleNavigate = useCallback(
    (screen: NavScreen) => {
      setActiveScreen(screen);
      if (screen === 'materials' || screen === 'overview') {
        void refreshLibrary();
      }
    },
    [refreshLibrary],
  );

  const handleMaterialUploaded = useCallback(
    async (uploadedSubjectId: string) => {
      await refreshLibrary(uploadedSubjectId);
    },
    [refreshLibrary],
  );

  const handleReviewInTutor = useCallback((prompt: string) => {
    setPendingTutorPrompt(prompt);
    setActiveScreen('tutor');
  }, []);

  const mobileTitle =
    activeScreen === 'overview'
      ? 'Overview'
      : activeScreen === 'materials'
        ? 'My Materials'
        : activeScreen === 'tutor'
          ? 'AI Tutor'
          : examMobileTitle;

  return (
    <AppShell
      activeScreen={activeScreen}
      mobileTitle={mobileTitle}
      onNavigate={handleNavigate}
      subjects={subjects}
      activeSubjectId={activeSubjectId}
      onSubjectChange={setActiveSubjectId}
      isTutorScreen={activeScreen === 'tutor'}
    >
      {activeScreen === 'overview' && (
        <OverviewScreen
          subjects={subjects}
          activeSubjectId={activeSubjectId}
          onSubjectChange={setActiveSubjectId}
          materials={materials}
          isLoading={isLoadingLibrary}
          error={libraryError}
          onRetry={() => void refreshLibrary()}
          onNavigate={handleNavigate}
        />
      )}

      {activeScreen === 'materials' && (
        <MyMaterialsScreen
          subjects={subjects}
          materials={materials}
          isLoading={isLoadingLibrary}
          error={libraryError}
          onRetry={() => void refreshLibrary()}
          onMaterialUploaded={handleMaterialUploaded}
          onRefreshLibrary={() => refreshLibrary()}
        />
      )}

      {activeScreen === 'tutor' && (
        <AiTutorScreen
          subjects={subjects}
          activeSubjectId={activeSubjectId}
          onSubjectChange={setActiveSubjectId}
          materials={materials}
          pendingPrompt={pendingTutorPrompt}
          onClearPendingPrompt={() => setPendingTutorPrompt(null)}
          onNavigateToMaterials={() => handleNavigate('materials')}
        />
      )}

      {activeScreen === 'exam' && (
        <ExamLabScreen
          subjects={subjects}
          activeSubjectId={activeSubjectId}
          onSubjectChange={setActiveSubjectId}
          materials={materials}
          onReviewInTutor={handleReviewInTutor}
          onStageTitleChange={setExamMobileTitle}
          onNavigateToMaterials={() => handleNavigate('materials')}
        />
      )}
    </AppShell>
  );
}
