interface LoadingStateProps {
  text?: string;
  size?: number;
}

export default function LoadingState({ text = 'Loading…', size = 22 }: LoadingStateProps) {
  return (
    <div className='loading-state'>
      <svg
        className='spin'
        width={size}
        height={size}
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
        role='status'
        aria-label={text}
      >
        <circle cx='12' cy='12' r='10' />
        <path d='M12 2a10 10 0 0 1 10 10' />
      </svg>
      <span>{text}</span>
    </div>
  );
}
