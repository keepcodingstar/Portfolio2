import type { Metadata } from 'next';
import Collage from '@/components/ai/Collage';
import Link from 'next/link';

import styles from './collage.module.css';

const description = 'Sameer Kapil, AI and product engineer with a product design background. Explore Orion, an in-house image generation tool, and Flip 7, a multiplayer browser game.';
export const metadata: Metadata = {
  title: { absolute: 'Sameer Kapil | AI Engineer' },
  description,
  alternates: { canonical: '/ai-engineer' },
  openGraph: { title: 'Sameer Kapil | AI Engineer', description, url: '/ai-engineer', images: ['/work/orion/node-poster.webp'] },
  twitter: { card: 'summary_large_image', title: 'Sameer Kapil | AI Engineer', description, images: ['/work/orion/node-poster.webp'] },
};

export default function EngineeringHome() {
  return <main id="main-content" className={styles.world}>
    <Collage />
    <section id="projects" className={styles.studies}>
      <h2>Behind the builds</h2>
      <Link href="/ai-engineer/orion"><strong>Orion</strong><span>Building an AI image workspace for my team</span>↗</Link>
      <Link href="/ai-engineer/flip-7"><strong>Flip 7</strong><span>Keeping a multiplayer card table in sync</span>↗</Link>
    </section>
  </main>;
}
