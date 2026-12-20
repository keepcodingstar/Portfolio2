import type { Metadata } from 'next';
import Image from 'next/image';
import { ConceptFlow, Footer, Header, NextProject, Scope, StorySection, TechnologyMap } from '@/components/ai/EngineeringShell';
import { GameStates } from '@/components/ai/ConceptDemos';
import Walkthrough from '@/components/ai/Walkthrough';
import { flip } from '../content';
import styles from '../engineering.module.css';

export const metadata: Metadata = {
  title: 'Flip 7: a multiplayer browser game', description: flip.description,
  alternates: { canonical: '/ai-engineer/flip-7' },
  openGraph: { title: flip.title, description: flip.description, url: '/ai-engineer/flip-7', type: 'article', images: ['/work/flip-7/poster.webp'] },
  twitter: { card: 'summary_large_image', title: flip.title, description: flip.description, images: ['/work/flip-7/poster.webp'] },
};

export default function FlipCaseStudy() {
  return <><Header study /><main id="main-content" className={styles.main}>
    <section className={styles.caseHero} aria-labelledby="flip-title">
      <span className={styles.caseLabel}>Flip 7 / Full-stack development</span>
      <h1 id="flip-title">{flip.title}</h1>
      <p className={styles.description}>{flip.description}</p>
      <div className={styles.visual}><Walkthrough src="/work/flip-7/walkthrough.mp4" poster="/work/flip-7/poster.webp" title="Flip 7 gameplay walkthrough" caption="Motion-design draft showing rooms, card actions and gameplay." /></div>
    </section>
    <StorySection id="overview" {...flip.overview}>
      <Scope items={[
        ['My role', 'Product design & development'], ['Platform', 'Multiplayer browser game'], ['Scope', 'Lobby, game logic & interactions'], ['Focus', 'Shared state & realtime feedback'],
      ]} />
    </StorySection>
    <StorySection id="engineering" {...flip.rules}><GameStates /></StorySection>
    <StorySection id="multiplayer" {...flip.sync}>
      <ConceptFlow items={[
        ['Player action', 'Draw, stop or use a card'], ['Game API', 'Process the move'], ['Saved state', 'Store the updated round'], ['Shared update', 'Refresh players’ views'],
      ]} caption="High-level game-state flow. Realtime broadcasts and periodic state checks keep the interface updated." />
    </StorySection>
    <StorySection id="feedback" {...flip.feedback}>
      <figure className={styles.outputFigure}><Image src="/work/flip-7/action.webp" alt="Flip 7’s freeze action asks the player to choose a target, showing the available players in a selection panel." width={1600} height={900} sizes="(max-width: 767px) 90vw, 1120px" /><figcaption>The freeze action directs attention to the next decision: choosing a player.</figcaption></figure>
    </StorySection>
    <StorySection id="technologies" {...flip.stack}>
      <TechnologyMap rows={[
        ['Interface', 'Next.js · React', 'Lobby, game screens and interactions'],
        ['Presentation', 'Tailwind CSS · CSS animation', 'Responsive layouts and game feedback'],
        ['Game logic', 'JavaScript · Next.js API routes', 'Rules, actions and round progression'],
        ['Storage', 'Supabase PostgreSQL', 'Lobby and game data'],
        ['Updates', 'Supabase Realtime · API polling', 'Shared game state between players'],
      ]} />
    </StorySection>
    <StorySection id="reflection" {...flip.reflection}>
      <div className={styles.playGame}><div className={styles.playGameArt}><Image src="/work/flip-7/logo.svg" alt="Flip 7" width={250} height={180} sizes="220px" /></div><a href="https://flip-7-game.vercel.app" target="_blank" rel="noreferrer">Play the browser game <span aria-hidden>↗</span></a></div>
    </StorySection>
    <NextProject name="Orion" description="Building an in-house AI image workspace, end to end." href="/ai-engineer/orion" image="/work/orion/node-poster.webp" />
  </main><Footer /></>;
}
