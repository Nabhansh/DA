import { type ReactNode } from 'react';

interface StatusPillProps {
  status: string;
  children?: ReactNode;
}

export default function StatusPill({ status, children }: StatusPillProps) {
  const readableStatus = (value: string): string => {
    return (value || 'unknown').replace(/_/g, ' ');
  };

  return (
    <span className={`status-pill status-${status}`}>{children ?? readableStatus(status)}</span>
  );
}
