import { type ReactNode } from 'react';

interface NoticeProps {
  children: ReactNode;
  type?: 'success' | 'error' | 'warning' | 'info';
  onDismiss: () => void;
}

export default function Notice({ children, type = 'success', onDismiss }: NoticeProps) {
  const className = `notice-${type}`;
  const urgent = type === 'error' || type === 'warning';
  return (
    <div role={urgent ? 'alert' : 'status'} className={`notice ${className}`}>
      <span>{children}</span>
      <button onClick={onDismiss} aria-label='Dismiss notification'>
        <svg
          width='16'
          height='16'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
        >
          <line x1='18' y1='6' x2='6' y2='18' />
          <line x1='6' y1='6' x2='18' y2='18' />
        </svg>
      </button>
    </div>
  );
}
