import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Footer, Header } from '@/components/ai/EngineeringShell';
import styles from './engineering.module.css';

const description = 'Sameer Kapil, AI and product engineer with a product design background. Explore Orion, an in-house image generation tool, and Flip 7, a multiplayer browser game.';
export const metadata: Metadata = {
  title: { absolute: 'Sameer Kapil | AI & Product Engineer' },
  description,
  alternates: { canonical: '/ai-engineer' },
  openGraph: { title: 'Sameer Kapil | AI & Product Engineer', description, url: '/ai-engineer', images: ['/work/orion/node-poster.webp'] },
  twitter: { card: 'summary_large_image', title: 'Sameer Kapil | AI & Product Engineer', description, images: ['/work/orion/node-poster.webp'] },
};

export default function EngineeringHome() {
  return <>
    <Header />
    <main id="main-content" className={styles.main}>
      <section className={styles.landingHero} aria-labelledby="engineering-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>AI &amp; product engineer</p>
          <h1 id="engineering-title">I design it.<br /><em>I build it.</em></h1>
          <p className={styles.heroDescription}>I’m Sameer. I bring a product designer’s eye to building AI tools and interactive products, end to end.</p>
          <a className={styles.heroAction} href="#projects">Explore my engineering work <span aria-hidden>↘</span></a>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <div className={styles.planet}><Image src="/work/orion/aurora.webp" alt="" fill sizes="(max-width: 767px) 85vw, 480px" priority /></div>
          <div className={styles.orbit} />
          <div className={styles.orbitTwo} />
          <Image className={styles.orbitCard} src="/work/flip-7/7.webp" alt="" width={115} height={165} sizes="115px" />
        </div>
      </section>

      <section id="projects" className={styles.projects} aria-labelledby="projects-title">
        <div className={styles.projectHeading}><h2 id="projects-title">Ideas turned into products.</h2><p>Two projects, from the experience on screen to the systems behind it.</p></div>
        <div className={styles.projectGrid}>
          <Link className={styles.project} href="/ai-engineer/orion">
            <div className={styles.projectTitle}><h3>Orion</h3><span aria-hidden>↗</span></div>
            <p>An in-house AI image workspace, designed and built end to end.</p>
            <div className={styles.projectCover}><Image src="/work/orion/node-poster.webp" alt="Orion’s node canvas connecting an image prompt to a generated aurora image." width={1600} height={900} sizes="(max-width: 767px) 90vw, 620px" /></div>
            <div className={styles.projectMeta}><span>AI product engineering</span><span>Read case study →</span></div>
          </Link>
          <Link className={`${styles.project} ${styles.flipProject}`} href="/ai-engineer/flip-7">
            <div className={styles.projectTitle}><h3>Flip 7</h3><span aria-hidden>↗</span></div>
            <p>A multiplayer card game, built for a shared table in the browser.</p>
            <div className={`${styles.projectCover} ${styles.flipCover}`}><Image src="/work/flip-7/logo.svg" alt="Flip 7" width={240} height={170} sizes="200px" /><div className={styles.coverCards} aria-hidden><Image src="/work/flip-7/3.webp" alt="" width={100} height={144} /><Image src="/work/flip-7/7.webp" alt="" width={100} height={144} /><Image src="/work/flip-7/12.webp" alt="" width={100} height={144} /></div></div>
            <div className={styles.projectMeta}><span>Full-stack product development</span><span>Read case study →</span></div>
          </Link>
        </div>
      </section>

      <section className={styles.approach} aria-labelledby="approach-title">
        <h2 id="approach-title">The same curiosity.<br /><span>A wider set of tools.</span></h2>
        <p>My product design background shapes how I build: start with what someone needs to do, make the interaction clear, then connect it to a working system. Orion and Flip 7 bring that approach into AI and full-stack development.</p>
      </section>
    </main>
    <Footer />
  </>;
}
