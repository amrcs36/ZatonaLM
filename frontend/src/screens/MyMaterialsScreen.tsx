import React, { useEffect, useRef, useState } from 'react';
import type { DocType, StudyMaterial, Subject } from '../types';
import { errorMessage } from '../apiError';
import { DocTypeBadge } from '../components/MaterialBadge';
import { EmptyMaterialsState } from '../components/EmptyMaterialsState';
import { MaterialIcon } from '../components/MaterialIcon';

type UploadStage = 'initial' | 'selected' | 'uploading' | 'processing' | 'success' | 'error';

interface MyMaterialsScreenProps {
  subjects: Subject[];
  materials: StudyMaterial[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onMaterialUploaded: (subjectId: string) => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
}

export const MyMaterialsScreen: React.FC<MyMaterialsScreenProps> = ({
  subjects,
  materials,
  isLoading,
  error,
  onRetry,
  onMaterialUploaded,
  onRefreshLibrary,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<DocType>('Lecture / Notes');
  const [subjectInput, setSubjectInput] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadStage>('initial');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<string | null>(null);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);
  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState<boolean>(false);
  const [isDeletingSubject, setIsDeletingSubject] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (filterSubjectId !== 'all' && !subjects.some((s) => s.id === filterSubjectId)) {
      setFilterSubjectId('all');
      setConfirmDeleteSubject(false);
    }
  }, [subjects, filterSubjectId]);

  const handleFileSelected = (file: File | undefined | null) => {
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setSelectedFile(null);
      setUploadStage('error');
      setStatusMessage('Please choose a valid PDF file (.pdf).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setSelectedFile(null);
      setUploadStage('error');
      setStatusMessage('File exceeds the 15 MB size limit.');
      return;
    }
    setSelectedFile(file);
    setUploadStage('selected');
    setStatusMessage(`Ready to upload "${file.name}".`);
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadStage('error');
      setStatusMessage('Select or drop a PDF file before uploading.');
      fileInputRef.current?.focus();
      return;
    }

    const trimmedSubject = subjectInput.trim();
    if (!trimmedSubject) {
      setUploadStage('error');
      setStatusMessage('Please enter or select a subject before uploading.');
      return;
    }

    setUploadStage('uploading');
    setStatusMessage(`Uploading ${selectedFile.name}...`);

    try {
      const fileBase64 = await readFileAsBase64(selectedFile);
      setUploadStage('processing');
      setStatusMessage('Processing your document...');

      const response = await fetch('/api/materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: selectedFile.name,
          docType,
          subjectName: trimmedSubject,
          fileBase64,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        material?: StudyMaterial;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.material) {
        throw new Error(errorMessage(data, 'Failed to upload material.'));
      }

      await onMaterialUploaded(data.material.subjectId);
      const uploadedTitle = data.material.title;
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadStage('success');
      setStatusMessage(`${uploadedTitle} uploaded and ready to study.`);
    } catch (err) {
      setUploadStage('error');
      setStatusMessage(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    }
  };

  const handleDeleteMaterial = async (id: string) => {
    setDeleteError(null);
    setDeletingMaterialId(id);
    try {
      const response = await fetch(`/api/materials/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!response.ok) {
        throw new Error(errorMessage(data, 'Failed to delete document.'));
      }
      setConfirmDeleteMaterialId(null);
      await onRefreshLibrary();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete document.');
    } finally {
      setDeletingMaterialId(null);
    }
  };

  const handleDeleteSubject = async (subjectId: string) => {
    setDeleteError(null);
    setIsDeletingSubject(true);
    try {
      const response = await fetch(`/api/subjects/${encodeURIComponent(subjectId)}`, {
        method: 'DELETE',
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!response.ok) {
        throw new Error(errorMessage(data, 'Failed to delete subject materials.'));
      }
      setConfirmDeleteSubject(false);
      setFilterSubjectId('all');
      await onRefreshLibrary();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete subject.');
    } finally {
      setIsDeletingSubject(false);
    }
  };

  const scrollToUploadArea = () => {
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    fileInputRef.current?.focus();
  };

  const isBusy = uploadStage === 'uploading' || uploadStage === 'processing';
  const filteredMaterials =
    filterSubjectId === 'all'
      ? materials
      : materials.filter((m) => m.subjectId === filterSubjectId);
  const selectedFilterSubject = subjects.find((s) => s.id === filterSubjectId);

  return (
    <main className="flex-1 px-4 py-6 md:px-12 md:py-10 pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto flex flex-col gap-8 md:gap-10">
        <header className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Your Study Materials
          </h1>
          <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
            Upload lecture slides, course notes, or past exams so ZatonaLM can help you study.
          </p>
        </header>

        {/* Upload Form Card */}
        <section
          ref={uploadSectionRef}
          aria-label="Upload study material"
          className="bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-8 brutal-shadow flex flex-col gap-5 md:gap-6"
        >
          {/* Drag and Drop Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed border-outline rounded-md p-6 md:p-8 flex flex-col items-center justify-center text-center gap-3 transition-colors duration-state-change ${
              isDragging ? 'bg-primary-container' : 'bg-surface'
            }`}
          >
            <div className="w-11 h-11 md:w-12 md:h-12 bg-primary border-2 border-outline rounded flex items-center justify-center">
              <MaterialIcon name="picture_as_pdf" size={26} className="text-on-primary" />
            </div>
            <div className="flex flex-col gap-0.5 md:gap-1">
              <p className="font-headline text-title-md md:text-title-lg text-on-surface">
                Drop your PDF here
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                PDF files only · Up to 15 MB
              </p>
            </div>
            <label
              htmlFor="pdf-file-input"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-surface-container-low text-on-surface border-2 border-outline rounded px-4 py-2.5 md:py-2 hover:bg-surface-container cursor-pointer transition-colors duration-state-change"
            >
              <span className="font-headline text-label-lg">Browse files</span>
              <input
                ref={fileInputRef}
                id="pdf-file-input"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
            {selectedFile && (
              <p className="font-label text-label-md text-secondary">
                Selected: {selectedFile.name}
              </p>
            )}
          </div>

          {/* Document Type & Subject */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
            <fieldset className="flex flex-col gap-2">
              <legend className="font-label text-label-md text-on-surface mb-1">
                Document Type
              </legend>
              <div className="grid grid-cols-2 gap-2.5 md:gap-3">
                {(['Lecture / Notes', 'Past Exam'] as DocType[]).map((type) => (
                  <label key={type} className="cursor-pointer">
                    <input
                      type="radio"
                      name="doc-type"
                      value={type}
                      checked={docType === type}
                      onChange={() => setDocType(type)}
                      className="peer sr-only"
                    />
                    <div className="border-2 border-outline rounded px-3 md:px-4 py-2.5 text-center bg-surface-container-low peer-checked:bg-primary peer-checked:text-on-primary peer-checked:brutal-shadow-sm transition-colors duration-state-change">
                      <span className="font-headline text-label-lg whitespace-nowrap">{type}</span>
                    </div>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex flex-col gap-2">
              <span className="font-label text-label-md text-on-surface">Subject</span>
              <div className="relative flex items-center">
                <MaterialIcon
                  name="search"
                  size={20}
                  className="text-on-surface-variant absolute left-3 pointer-events-none"
                />
                <input
                  id="subject-search"
                  type="search"
                  list="subject-options"
                  value={subjectInput}
                  onChange={(e) => setSubjectInput(e.target.value)}
                  placeholder="Enter or select a subject"
                  className="w-full bg-surface-container-low text-on-surface placeholder:text-on-surface-variant font-body text-body-md border-2 border-outline rounded pl-10 pr-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-secondary"
                />
                <datalist id="subject-options">
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.name} />
                  ))}
                </datalist>
              </div>
            </label>
          </div>

          {/* Upload Status & Primary Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1 md:pt-2">
            <div className="flex-1 min-w-0" role="status" aria-live="polite">
              {uploadStage === 'selected' && (
                <div className="flex items-center gap-2 text-on-surface-variant">
                  <MaterialIcon name="description" size={20} className="shrink-0" />
                  <span className="font-body text-body-sm truncate">{statusMessage}</span>
                </div>
              )}
              {(uploadStage === 'uploading' || uploadStage === 'processing') && (
                <div className="flex items-center gap-2 text-secondary">
                  <MaterialIcon
                    name="progress_activity"
                    size={20}
                    className="animate-spin shrink-0"
                  />
                  <span className="font-body text-body-sm">{statusMessage}</span>
                </div>
              )}
              {uploadStage === 'success' && (
                <div className="flex items-center gap-2 text-success">
                  <MaterialIcon name="check_circle" size={20} className="shrink-0" />
                  <span className="font-body text-body-sm">{statusMessage}</span>
                </div>
              )}
              {uploadStage === 'error' && (
                <div className="flex flex-wrap items-center gap-2 text-error">
                  <MaterialIcon name="error" size={20} className="shrink-0" />
                  <span className="font-body text-body-sm">{statusMessage}</span>
                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => void handleUpload()}
                      className="font-headline text-label-md underline cursor-pointer ml-1"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={isBusy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary text-on-primary border-2 border-outline rounded px-6 py-3 brutal-shadow hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out cursor-pointer shrink-0 disabled:opacity-60"
            >
              <span className="font-headline text-label-lg whitespace-nowrap">
                {uploadStage === 'uploading'
                  ? 'Uploading...'
                  : uploadStage === 'processing'
                    ? 'Processing...'
                    : 'Upload Material'}
              </span>
            </button>
          </div>
        </section>

        {/* Uploaded Documents */}
        <section aria-labelledby="uploaded-docs-heading" className="flex flex-col gap-3 md:gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 id="uploaded-docs-heading" className="font-headline text-headline-sm text-on-surface">
              Uploaded Documents
            </h2>

            {subjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor="materials-subject-filter" className="sr-only">
                  Filter by subject
                </label>
                <select
                  id="materials-subject-filter"
                  value={filterSubjectId}
                  onChange={(e) => {
                    setFilterSubjectId(e.target.value);
                    setConfirmDeleteSubject(false);
                    setDeleteError(null);
                  }}
                  className="bg-surface-container-low text-on-surface font-headline text-label-md border-2 border-outline rounded px-3 py-1.5 brutal-shadow-sm focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer"
                >
                  <option value="all">All Subjects ({materials.length})</option>
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))}
                </select>

                {selectedFilterSubject && !confirmDeleteSubject && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSubject(true)}
                    className="inline-flex items-center gap-1.5 bg-tertiary-container text-on-tertiary-container border-2 border-outline rounded px-3 py-1.5 font-headline text-label-md hover:bg-tertiary cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <MaterialIcon name="delete" size={16} />
                    <span>Delete Subject</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Inline Subject Delete Confirmation */}
          {confirmDeleteSubject && selectedFilterSubject && (
            <div className="bg-tertiary-container text-on-tertiary-container border-2 border-outline rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="font-body text-body-sm">
                Delete <strong>{selectedFilterSubject.name}</strong> and all{' '}
                {filteredMaterials.length} uploaded document
                {filteredMaterials.length === 1 ? '' : 's'} in it?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSubject(false)}
                  disabled={isDeletingSubject}
                  className="bg-surface-container-low text-on-surface font-headline text-label-md border-2 border-outline rounded px-3 py-1.5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSubject(selectedFilterSubject.id)}
                  disabled={isDeletingSubject}
                  className="bg-error text-on-error font-headline text-label-md border-2 border-outline rounded px-3 py-1.5 brutal-shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isDeletingSubject ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}

          {deleteError && (
            <div
              role="alert"
              className="bg-error-container text-on-error-container border-2 border-outline rounded-md p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <MaterialIcon name="error" size={18} className="shrink-0" />
                <span className="font-body text-body-sm">{deleteError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteError(null)}
                aria-label="Dismiss error"
                className="cursor-pointer"
              >
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
          )}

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
                Loading your uploaded documents...
              </span>
            </div>
          ) : filteredMaterials.length === 0 ? (
            <EmptyMaterialsState
              actionLabel="Upload your first PDF"
              onAction={scrollToUploadArea}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:gap-5 items-stretch">
              {filteredMaterials.map((mat) => {
                const isConfirming = confirmDeleteMaterialId === mat.id;
                const isDeleting = deletingMaterialId === mat.id;
                return (
                  <article
                    key={mat.id}
                    className="h-full bg-surface-container-low border-2 border-outline rounded-md p-4 md:p-5 flex flex-col justify-between gap-3 md:gap-4"
                  >
                    <header className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-0.5 md:gap-1 min-w-0">
                        <h3 className="font-headline text-title-md text-on-surface">{mat.title}</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {mat.subjectName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <MaterialIcon
                          name={mat.docType === 'Past Exam' ? 'assignment' : 'description'}
                          size={22}
                          className="text-on-surface-variant"
                        />
                        {!isConfirming && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setConfirmDeleteMaterialId(mat.id);
                            }}
                            aria-label={`Delete ${mat.title}`}
                            title="Delete document"
                            className="p-1.5 rounded border border-transparent hover:border-outline hover:bg-tertiary-container text-on-surface-variant hover:text-on-tertiary-container transition-colors cursor-pointer"
                          >
                            <MaterialIcon name="delete" size={18} />
                          </button>
                        )}
                      </div>
                    </header>

                    {isConfirming ? (
                      <div className="pt-2.5 md:pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-error">
                          Delete this file?
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMaterialId(null)}
                            disabled={isDeleting}
                            className="bg-surface text-on-surface font-headline text-label-md border-2 border-outline rounded px-2.5 py-1 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMaterial(mat.id)}
                            disabled={isDeleting}
                            className="bg-error text-on-error font-headline text-label-md border-2 border-outline rounded px-2.5 py-1 cursor-pointer disabled:opacity-60"
                          >
                            {isDeleting ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <footer className="flex items-center justify-between pt-2.5 md:pt-3 border-t border-outline-variant">
                        <DocTypeBadge docType={mat.docType} />
                        <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                          {mat.uploadedAt}
                        </span>
                      </footer>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
