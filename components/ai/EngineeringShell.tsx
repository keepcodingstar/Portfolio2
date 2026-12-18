import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import HomeLink from '@/components/HomeTransition';
import styles from '@/app/ai-engineer/engineering.module.css';

export function Header({ study = false }: { study?: boolean }) {
  return <header className={styles.header}>
    <a className={styles.skip} href="#main-content">Skip to content</a>
    {study
      ? <Link className={styles.back} href="/ai-engineer#projects"><span aria-hidden>←</span> Engineering work</Link>
      : <Link className={styles.brand} href="/ai-engineer"><Image src="/brand/sameer-logo.svg" alt="" width={30} height={30} />Sameer Kapil</Link>}
    <nav className={styles.nav} aria-label={study ? 'Case study navigation' : 'Portfolio navigation'}>
      {study ? <><a href="#overview">Overview</a><a href="#engineering">Engineering</a><a href="#reflection">Reflection</a></> : <><a href="#projects">Projects</a><HomeLink href="/#zone-sky">Product design <span aria-hidden>↗</span></HomeLink></>}
    </nav>
    <a className={styles.contactLink} href="mailto:sameerkapildesigns@gmail.com">Let’s talk <span aria-hidden>↗</span></a>
  </header>;
}

export function StorySection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return <section className={styles.storySection} id={id} aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`}>{title}</h2>
    <p className={styles.description}>{description}</p>
    <div className={styles.visual}>{children}</div>
  </section>;
}

export function Scope({ items }: { items: readonly (readonly [string, string])[] }) {
  return <dl className={styles.scope}>{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function TechnologyMap({ rows }: { rows: readonly (readonly [string, string, string])[] }) {
  return <div className={styles.techMap}>
    <table>
      <caption className={styles.srOnly}>Technologies and their role in the product</caption>
      <thead><tr><th scope="col">Product layer</th><th scope="col">Technologies</th><th scope="col">What they support</th></tr></thead>
      <tbody>{rows.map(([layer, technology, purpose]) => <tr key={layer}><th scope="row">{layer}</th><td>{technology}</td><td>{purpose}</td></tr>)}</tbody>
    </table>
  </div>;
}

export function ConceptFlow({ items, caption }: { items: readonly (readonly [string, string])[]; caption: string }) {
  return <figure className={styles.concept}>
    <ol className={styles.flow}>{items.map(([title, detail], index) => <li key={title}>
      <span className={styles.flowIndex} aria-hidden>{String(index + 1).padStart(2, '0')}</span>
      <strong>{title}</strong><span>{detail}</span>
      {index < items.length - 1 && <span className={styles.flowArrow} aria-hidden>→</span>}
    </li>)}</ol>
    <figcaption>{caption}</figcaption>
  </figure>;
}

export function NextProject({ name, description, href, image }: { name: string; description: string; href: string; image: string }) {
  return <nav className={styles.nextProject} aria-label="Next engineering project">
    <Link href={href}><div><span>Explore the next project</span><h2>{name}</h2><p>{description}</p></div><Image src={image} alt="" width={240} height={135} sizes="200px" /><span className={styles.nextArrow} aria-hidden>↗</span></Link>
  </nav>;
}

export function Footer() {
  return <footer className={styles.footer}><span>Sameer Kapil</span><HomeLink href="/#zone-sky">Back to the design portfolio <span aria-hidden>↗</span></HomeLink><a href="https://www.linkedin.com/in/sameerkapil/" target="_blank" rel="noreferrer">LinkedIn <span aria-hidden>↗</span></a></footer>;
}
