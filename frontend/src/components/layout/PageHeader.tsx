import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, X } from 'lucide-react';

type PageHeaderProps = {
  title?: string;
  subtitle?: string;
  backTo?: string;
  onBack?: () => void;
  /** Show an X instead of a chevron when using onBack. */
  close?: boolean;
  right?: React.ReactNode;
  children?: React.ReactNode;
};

const backBtnClass =
  'w-9 h-9 -ml-1 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center flex-shrink-0 transition-colors';

const PageHeader = ({
  title,
  subtitle,
  backTo,
  onBack,
  close,
  right,
  children,
}: PageHeaderProps) => {
  const showBack = Boolean(backTo || onBack);
  const BackIcon = close ? X : ChevronLeft;

  return (
    <header className="sticky top-0 z-30 flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      {children ? (
        children
      ) : (
        <div className="flex items-center gap-2 min-h-9">
          {showBack &&
            (backTo ? (
              <Link to={backTo} aria-label="Back" className={backBtnClass}>
                <BackIcon className="w-5 h-5 text-gray-600" />
              </Link>
            ) : (
              <button type="button" onClick={onBack} aria-label={close ? 'Close' : 'Back'} className={backBtnClass}>
                <BackIcon className="w-5 h-5 text-gray-600" />
              </button>
            ))}

          <div className="flex-1 min-w-0">
            {title && (
              <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight truncate">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="text-[12px] text-gray-400 leading-snug truncate">{subtitle}</p>
            )}
          </div>

          {right && <div className="flex items-center gap-1 flex-shrink-0">{right}</div>}
        </div>
      )}
    </header>
  );
};

export default PageHeader;
