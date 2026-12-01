import { type ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}

export default function EmptyState({ icon, title, body, action, onAction }: EmptyStateProps) {
  return (
    <div className='empty-state'>
      <div className='empty-icon'>{icon}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && onAction && (
        <button className='button button-primary' onClick={onAction}>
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
            <line x1='12' y1='5' x2='12' y2='19' />
            <line x1='5' y1='12' x2='19' y2='12' />
          </svg>
          {action}
        </button>
      )}
    </div>
  );
}
