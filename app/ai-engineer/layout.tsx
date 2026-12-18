import type { Metadata } from 'next';
import RevealBody from '@/components/RevealBody';
import styles from './engineering.module.css';

export const metadata: Metadata = {
  title: { default: 'AI & Product Engineer | Sameer Kapil', template: '%s | Sameer Kapil' },
};

export default function EngineeringLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.page}><RevealBody />{children}</div>;
}
