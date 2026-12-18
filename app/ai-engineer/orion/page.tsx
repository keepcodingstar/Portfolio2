import type { Metadata } from 'next';
import Image from 'next/image';
import { ConceptFlow, Footer, Header, NextProject, Scope, StorySection, TechnologyMap } from '@/components/ai/EngineeringShell';
import { ConcurrentGeneration } from '@/components/ai/ConceptDemos';
import Walkthrough from '@/components/ai/Walkthrough';
import { orion } from '../content';
import styles from '../engineering.module.css';

export const metadata: Metadata = {
  title: 'Orion: an in-house AI image workspace', description: orion.description,
  alternates: { canonical: '/ai-engineer/orion' },
  openGraph: { title: orion.title, description: orion.description, url: '/ai-engineer/orion', type: 'article', images: ['/work/orion/node-poster.webp'] },
  twitter: { card: 'summary_large_image', title: orion.title, description: orion.description, images: ['/work/orion/node-poster.webp'] },
};

export default function OrionCaseStudy() {
  return <><Header study /><main id="main-content" className={styles.main}>
    <section className={styles.caseHero} aria-labelledby="orion-title">
      <span className={styles.caseLabel}>Orion / AI product engineering</span>
      <h1 id="orion-title">{orion.title}</h1>
      <p className={styles.description}>{orion.description}</p>
      <div className={styles.visual}><Walkthrough src="/work/orion/node-walkthrough.mp4" poster="/work/orion/node-poster.webp" title="Orion node canvas walkthrough" caption="Connect a prompt, run a generation and work with the resulting image." loop autoPlay /></div>
    </section>
    <p className={styles.nda}>Orion is an in-house project under NDA. This case study shares the product experience and high-level engineering concepts.</p>
    <StorySection id="overview" {...orion.overview}>
      <Scope items={[
        ['My role', 'End-to-end design & development'], ['Product', 'In-house AI image workspace'], ['Scope', 'Interface, APIs & saved media'], ['Demonstration', 'Node canvas & studio workflows'],
      ]} />
    </StorySection>
    <StorySection id="engineering" {...orion.api}>
      <ConceptFlow items={[
        ['Make a request', 'Choose the input and settings'], ['Call the API', 'Send the generation request'], ['Follow the progress', 'Show the request state'], ['Use the result', 'Review the generated image'],
      ]} caption="A simplified request lifecycle. Internal services and implementation details are omitted." />
    </StorySection>
    <StorySection id="concurrency" {...orion.concurrency}><ConcurrentGeneration /></StorySection>
    <StorySection id="studio" {...orion.studio}>
      <Walkthrough src="/work/orion/studio-walkthrough.mp4" poster="/work/orion/studio-poster.webp" title="Orion studio walkthrough" caption="Studio controls bring visual references and output settings into one composition workflow." loop autoPlay />
    </StorySection>
    <StorySection id="technologies" {...orion.stack}>
      <TechnologyMap rows={[
        ['Interface', 'Next.js · React · TypeScript', 'Product screens and interactions'],
        ['Visual workspace', 'React Flow · Zustand', 'Canvas controls and interface state'],
        ['Application', 'NestJS · Node.js', 'Application APIs'],
        ['AI services', 'Azure OpenAI · Anthropic', 'Image generation and language capabilities'],
        ['Saved work', 'MongoDB · Azure Blob Storage', 'Project data and image storage'],
      ]} />
    </StorySection>
    <StorySection id="reflection" {...orion.reflection}>
      <figure className={styles.outputFigure}><Image src="/work/orion/aurora.webp" alt="An aurora over a frozen lake, the example image used in Orion’s node walkthrough." width={1280} height={720} sizes="(max-width: 767px) 90vw, 1120px" /><figcaption>The example output from the node-canvas walkthrough.</figcaption></figure>
    </StorySection>
    <NextProject name="Flip 7" description="Building a shared card-game experience in the browser." href="/ai-engineer/flip-7" image="/work/flip-7/poster.webp" />
  </main><Footer /></>;
}
