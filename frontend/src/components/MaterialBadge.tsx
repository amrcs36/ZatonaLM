import React from 'react';
import type { DocType } from '../types';

interface DocTypeBadgeProps {
  docType: DocType;
  compact?: boolean;
}

export const DocTypeBadge: React.FC<DocTypeBadgeProps> = ({ docType, compact = false }) => {
  const isExam = docType === 'Past Exam';
  return (
    <span
      className={`inline-flex items-center border border-outline rounded-full whitespace-nowrap shrink-0 ${
        compact ? 'px-2.5 py-0.5' : 'px-3 py-0.5'
      } ${
        isExam
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-secondary-container text-on-secondary-container'
      }`}
    >
      <span className="font-label text-label-md">{docType}</span>
    </span>
  );
};
