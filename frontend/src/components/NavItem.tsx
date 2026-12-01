import { type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

interface NavItemProps {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}

export default function NavItem({ active, icon, label, onClick }: NavItemProps) {
  return (
    <button
      className={`nav-item ${active ? 'active' : ''}`}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      type='button'
    >
      {icon}
      <span>{label}</span>
      {active && <ChevronRight size={15} className='nav-chevron' />}
    </button>
  );
}
