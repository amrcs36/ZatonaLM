import React from 'react';

interface EmptyMaterialsStateProps {
  actionLabel: string;
  onAction: () => void;
}

export const EmptyMaterialsState: React.FC<EmptyMaterialsStateProps> = ({
  actionLabel,
  onAction,
}) => {
  return (
    <div className="bg-surface-container-low border-2 border-outline rounded-md p-8 md:p-10 brutal-shadow flex flex-col items-center text-center gap-5">
      {/* Simple Neo-Brutalist Empty Library Illustration */}
      <svg
        width="88"
        height="72"
        viewBox="0 0 88 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="16"
          width="60"
          height="46"
          rx="6"
          fill="#EBE7DF"
          stroke="#111111"
          strokeWidth="2.5"
        />
        <path
          d="M14 22C14 18.6863 16.6863 16 20 16H36L42 23H68C71.3137 23 74 25.6863 74 29V56C74 59.3137 71.3137 62 68 62H20C16.6863 62 14 59.3137 14 56V22Z"
          fill="#F5F2EC"
          stroke="#111111"
          strokeWidth="2.5"
        />
        <rect
          x="30"
          y="6"
          width="28"
          height="34"
          rx="4"
          fill="#FFFFFF"
          stroke="#111111"
          strokeWidth="2.5"
        />
        <line x1="36" y1="15" x2="52" y2="15" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="36" y1="22" x2="48" y2="22" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="64" cy="48" r="12" fill="#D6FF36" stroke="#111111" strokeWidth="2.5" />
        <path
          d="M64 43V53M59 48H69"
          stroke="#111111"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>

      <div className="flex flex-col gap-1.5 max-w-md">
        <h3 className="font-headline text-headline-sm text-on-surface">No materials yet</h3>
        <p className="font-body text-body-md text-on-surface-variant">
          Your study library is empty. Upload your first lecture or past exam to get started.
        </p>
      </div>

      <button
        type="button"
        onClick={onAction}
        className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary border-2 border-outline rounded px-5 py-2.5 brutal-shadow-sm hover:translate-x-[2px] hover:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-transform duration-state-change ease-out cursor-pointer"
      >
        <span className="font-headline text-label-lg whitespace-nowrap">{actionLabel}</span>
      </button>
    </div>
  );
};
