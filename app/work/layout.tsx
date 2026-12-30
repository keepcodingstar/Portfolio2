import type { ReactNode } from 'react';
import { NIGHT_SCRIPT } from '@/components/nightClock';
import WorkNight from '@/components/work/WorkNight';
import './night.css';

export default function WorkLayout({ children }: { children: ReactNode }) {
  return (
    <div className="work-pages">
      <script dangerouslySetInnerHTML={{ __html: NIGHT_SCRIPT }} />
      <WorkNight />
      {children}
    </div>
  );
}
