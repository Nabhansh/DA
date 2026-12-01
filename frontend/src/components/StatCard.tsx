import { type ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  accent: string;
}

export default function StatCard({ label, value, icon, accent }: StatCardProps) {
  return (
    <div className='stat-card'>
      <div className={`stat-icon ${accent}`}>{icon}</div>
      <div>
        <div className='stat-value'>{value}</div>
        <div className='stat-label'>{label}</div>
      </div>
    </div>
  );
}
