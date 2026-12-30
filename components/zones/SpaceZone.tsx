'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import TopBlackHole from '@/components/TopBlackHole';
import { scrollToPosition } from '@/components/SmoothScroll';
import InfiniteArchive, { Viewer, type OpenExhibit } from './InfiniteArchive';
import type { Exhibit } from './archive';
import dynamic from 'next/dynamic';

// The world inside the black hole is switched off for now. Set this to true to
// bring it back; its code and assets are untouched and only load when enabled.
export const CORRIDOR_ENABLED = false;

// Without the corridor, touching the black hole warps the page into it and
// reloads, landing the visitor back on the hero.
function warpHome() {
  const hole = document.querySelector('.bh-stage')?.getBoundingClientRect();
  import('@/components/blackHoleWarp').then(({ runWarp }) =>
    runWarp(hole ? hole.left+hole.width/2 : innerWidth/2, hole ? hole.top+hole.height/2 : 0, '/'));
}
const Corridor = dynamic(() => import('./Corridor'), { ssr: false });
import Sketchbook, { BookCover } from './Sketchbook';
import bookStyles from './Sketchbook.module.css';
import { flyPrint } from './paperFlight';
import type { ModelName } from './storyObjects';
import type { FlightPose } from './shuttle';
import { infall, infallPace, type Infall } from './infall';
import { FALL_SECONDS, createFlightPath, createStoryGlide, orbitalTrack, portalPass, returnPass, type TrackPose } from './flightPath';
import LinkedInCarousel, { type LinkedInPost } from '@/components/LinkedInCarousel';

const LINKEDIN_POSTS: LinkedInPost[] = [
  {
    src: 'https://www.linkedin.com/embed/feed/update/urn:li:share:7443376111138471937?collapsed=1', height: 670,
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:7443376112241451008',
    preview: '/assets/linkedin/7443376111138471937.webp',
    description: 'Sameer Kapil on the DIGIES award for transparent pricing at VIRGIO',
  },
  {
    src: 'https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7446922702390738944?collapsed=1', height: 550,
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:7446923010168561664',
    preview: '/assets/linkedin/7446922702390738944.webp',
    description: 'Sameer Kapil on building the Econic Fair recap landing page with Claude Code',
  },
  {
    src: 'https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7469722987051630593?collapsed=1', height: 550,
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:7469723101371678720',
    preview: '/assets/linkedin/7469722987051630593.webp',
    description: 'Sameer Kapil on building a Figma plugin to automate repetitive work',
  },
  {
    src: 'https://www.linkedin.com/embed/feed/update/urn:li:share:7389905231989485568?collapsed=1', height: 670,
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:7389905233264599058',
    preview: '/assets/linkedin/7389905231989485568.webp',
    description: 'Sameer Kapil on receiving the High Ownership Award at VIRGIO',
  },
  {
    src: 'https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7434941930649763840?collapsed=1', height: 874,
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:7434941958986526720',
    preview: '/assets/linkedin/7434941930649763840.webp',
    description: 'Sameer Kapil on making time for art alongside engineering and design',
  },
];

// One strip of paper, read bottom to top. Each chapter is a small cluster:
// a note anchored at [x %, altitude in steps, width] and its prints offset
// from that note in print units, so a group stays together at every size.
// Prints marked `front` sit nearer the camera than the shuttle; the rest lie
// further away, so the shuttle can pass over them.
type Anchor = readonly [x: number, altitude: number, width: number];
type Offset = readonly [dx: number, dy: number, width: number];
type Print = {
  file: string;
  alt: string;
  desktop: Offset;
  phone: Offset;
  tilt: number;
  caption: string;
  stack?: 'college' | 'designathon';
  front?: boolean;
  href?: string;
  story?: string;
};
type Toy = { kind: 'controller' | 'football' | 'shuttlecock'; label: string; desktop: Offset; phone: Offset; tilt: number; front?: boolean };
type Memory = {
  chapter: string;
  text: string;
  desktop: Anchor;
  phone: Anchor;
  prints: Print[];
  detail?: string;
  extras?: Exhibit[];
  logo?: string;
  book?: { desktop: Offset; phone: Offset };
  podcast?: { desktop: Offset; phone: Offset };
  toys?: Toy[];
  link?: { label: string; href: string };
};

const memories: Memory[] = [
  {
    chapter: 'VIT Vellore', logo: 'vit.webp',
    detail: 'I was studying Information Technology at VIT Vellore when a designathon got me curious about design.',
    text: 'I was studying IT at VIT Vellore when a designathon pulled me towards design.',
    desktop: [37, 0, 22], phone: [50, 0, 74],
    prints: [
      { caption: 'That’s me', file: 'portrait.jpg', alt: 'Sameer Kapil', desktop: [0, 18, 15], phone: [0, 43, 32], tilt: 3 },
      { caption: 'Hall', file: 'vit-auditorium.webp', alt: 'Selfie with a friend in the VIT auditorium', stack: 'college', desktop: [-22, -10, 11.4], phone: [-27, 79, 25], tilt: -5 },
      { caption: 'Class', file: 'vit-class.webp', alt: 'Selfie with a friend in a VIT classroom', stack: 'college', desktop: [-20, 4, 11.4], phone: [-23, 110, 25], tilt: 5 },
      { caption: 'Lab day', file: 'vit-lab.webp', alt: 'Selfie with a friend in a VIT lab, both with sunglasses filters', stack: 'college', desktop: [-22, 18, 11.4], phone: [-27, 141, 25], tilt: -5 },
      { caption: 'Squad', file: 'vit-squad.webp', alt: 'Selfie with two friends in a VIT classroom', stack: 'college', desktop: [-20, 31, 13], phone: [-23, 170, 30], tilt: 4 },
      { caption: 'Palette', file: 'designathon-palette.gif', alt: 'Palette, my project from the designathon', stack: 'designathon', desktop: [21, -7, 13], phone: [14, 85, 31], tilt: 5 },
      { caption: 'Working hard at the designathon', file: 'designathon-work.webp', alt: 'Me at my laptop during the designathon', stack: 'designathon', desktop: [23, 8, 16], phone: [17, 119, 34], tilt: -4 },
      { caption: 'Saptarshi’s design talk', file: 'design-talk.webp', alt: 'Saptarshi giving a talk on design at VIT; I am in the orange shirt', stack: 'designathon', desktop: [21.5, 23, 17], phone: [13, 153, 36], tilt: 4 },
    ],
  },
  {
    chapter: 'Vinnovate IT', logo: 'vinnovate.svg',
    text: 'I joined Vinnovate IT, a student club, and made poster after poster until I became its UI/UX Head.',
    desktop: [51, 1.32, 25], phone: [50, 1.33, 74],
    toys: [{ kind: 'controller', label: 'Video games', desktop: [-7, 17, 9], phone: [-24, 104, 24], tilt: 9 }],
    prints: [
      { caption: 'User research', file: 'daily-news.jpg', alt: 'Me conducting very serious user research', desktop: [-27, 4, 17], phone: [-14, 60, 44], tilt: -6,
        story: 'Sample size of one. I interviewed myself and, surprisingly, we agreed on everything.' },
    ],
    extras: [
      { src: '/journey/vinnovate.svg', title: 'UI/UX Head at Vinnovate IT', story: 'I made posters and graphics for the core committee. As a board member, I taught UX and mentored new designers.' },
    ],
  },
  {
    chapter: 'My sketchbook',
    text: 'I learned to sketch while preparing for CEED. In 2024, I took the exam and finished my BTech. I didn’t get into MDes.',
    desktop: [30, 2.27, 27], phone: [50, 2.31, 74],
    book: { desktop: [24, 2, 20], phone: [-6, 63, 53] },
    prints: [],
  },
  {
    chapter: 'NextLeap',
    text: 'I joined NextLeap’s Product Design Fellowship and graduated as a Top Fellow. Later, they invited me on their podcast to share how I landed my first design job.',
    desktop: [69, 3.25, 29], phone: [50, 3.29, 78],
    link: { href: 'https://www.youtube.com/watch?v=RpjpdOSCeds', label: 'Watch the podcast ↗' },
    podcast: { desktop: [-28, 2, 23], phone: [10, 94, 53] },
    prints: [
      { caption: 'Top Fellow', file: 'fellow.webp', alt: 'NextLeap Top Fellow', desktop: [-47, -4, 16], phone: [-20, 54, 34], tilt: -5 },
    ],
  },
  {
    chapter: 'VIRGIO', logo: 'virgio.svg',
    text: 'I started at VIRGIO as a design intern. My first project went viral.',
    desktop: [35, 4.21, 24], phone: [50, 4.27, 74],
    prints: [
      { caption: 'First days at VIRGIO', file: 'virgio-desk.jpg', front: true, alt: 'At my desk when I joined VIRGIO', desktop: [34, 1, 18], phone: [1, 61, 50], tilt: -5,
        story: 'For my first project, I designed a little receipt that showed shoppers what went into the price of a garment.' },
    ],
    extras: [{ src: '/journey/lift.jpg', title: 'In the lift' }],
  },
  {
    chapter: 'Fair Pricing',
    text: 'I designed a receipt that showed where every rupee went. A shopper’s post about it crossed 500,000 views. Then it won Silver at DIGIES.',
    detail: 'I designed a receipt that showed where every rupee went. Fair Pricing won Silver at DIGIES for Best E-commerce Design.',
    desktop: [72, 5.21, 25], phone: [50, 5.25, 74],
    prints: [
      { caption: '551.9K views', file: '/work/fair-pricing/viral-tweet.jpg', alt: 'The shopper’s post', desktop: [-51, 4, 19], phone: [16, 51, 42], tilt: -4, front: true,
        story: '“Love this. Makes me trust the brand more.” A shopper posted our price breakdown alongside the garment. Their post reached 551,900 views.' },
      { caption: 'We won Silver!', file: '/work/fair-pricing/award-digies.jpg', alt: 'The Silver DIGIES trophy', href: LINKEDIN_POSTS[0].url, desktop: [-33, -3, 16], phone: [-15, 95, 40], tilt: 5 },
    ],
  },
  {
    chapter: 'Hackathon',
    detail: 'I was nervous about entering. Mum encouraged me to give it a shot. My team built an AI stylist and we won.',
    text: 'I was nervous about VIRGIO’s hackathon. Mum told me to give it a shot. My team built an AI stylist and won.',
    desktop: [23, 6.23, 25], phone: [50, 6.27, 74],
    toys: [{ kind: 'football', label: 'Football', desktop: [12, -13, 9], phone: [26, 100, 22], tilt: 0 }],
    prints: [
      { caption: 'Hackathon day!', file: 'hackathon.webp', front: true, alt: 'Our winning project at the VIRGIO hackathon', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7353036059775029248/', desktop: [40, 4, 16], phone: [-17, 57, 40], tilt: -5 },
      { caption: 'Hackathon crew', file: 'discussion.webp', alt: 'Talking with the team at the VIRGIO hackathon', desktop: [54, -2, 15], phone: [15, 99, 37], tilt: 5 },
    ],
  },
  {
    chapter: 'Building at VIRGIO',
    text: 'Today I’m a product designer at VIRGIO, where I received the High Ownership Award.',
    desktop: [67, 7.25, 27], phone: [50, 7.27, 74],
    prints: [
      { caption: 'High Ownership', file: '/assets/linkedin/7389905231989485568.webp', alt: 'My High Ownership Award at VIRGIO', desktop: [-40, 1, 25], phone: [-5, 61, 60], tilt: -4,
        story: 'I received VIRGIO’s High Ownership Award.', href: LINKEDIN_POSTS[3].url },
    ],
  },
  {
    chapter: 'Community',
    extras: [{ src: '/journey/session.webp', title: 'Sharing ideas at a design session' }],
    text: 'In Bengaluru, I found my people at design meetups like Designare. In October 2025, my lettering made Fontober’s top 21.',
    desktop: [73, 8.25, 24], phone: [50, 8.29, 74],
    toys: [{ kind: 'shuttlecock', label: 'Badminton', desktop: [-12, 13, 8], phone: [-32, 13, 13], tilt: -22, front: true }],
    prints: [
      { caption: 'Top 21!', file: 'fontober.webp', alt: 'My lettering made the top 21 at Fontober', desktop: [-55, 7, 18], phone: [16, 44, 38], tilt: -5 },
      { caption: 'Designare', file: 'designare.jpg', alt: 'With a fellow designer at Designare in Bengaluru', desktop: [-35, 1, 19], phone: [-23, 55, 38], tilt: 4 },
      { caption: 'At Myntra', file: 'myntra.webp', alt: 'Myntra design conference', desktop: [-55, -8, 17], phone: [4, 86, 38], tilt: 4, front: true },
    ],
  },
];

function anchor({ desktop, phone }: Pick<Memory, 'desktop' | 'phone'>) {
  return {
    '--x': desktop[0]+'%', '--altitude': desktop[1], '--w': desktop[2],
    '--mx': phone[0]+'%', '--mobile-altitude': phone[1], '--mw': phone[2],
  } as React.CSSProperties;
}

function offset(memory: Memory, { desktop, phone }: { desktop: Offset; phone: Offset }, tilt: number) {
  return {
    ...anchor(memory),
    '--dx': desktop[0], '--dy': desktop[1], '--w': desktop[2],
    '--mdx': phone[0], '--mdy': phone[1], '--mw': phone[2],
    '--angle': tilt+'deg',
  } as React.CSSProperties;
}

const source = (file: string) => file.startsWith('/') ? file : '/journey/'+file;


function CanvasModel({name}:{name:ModelName}){
  return <canvas aria-hidden width={name==='book'?352:224} height={name==='book'?352:224}/>;
}

function PodcastPrint({href}:{href:string}) {
  const clip=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    const video=clip.current!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false;
    const sync=()=>{
      if(!visible || document.hidden || reduce.matches) video.pause();
      else video.play().catch(()=>{ /* The poster remains a working episode link. */ });
    };
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      sync();
    });
    observer.observe(video);
    document.addEventListener('visibilitychange',sync);
    reduce.addEventListener('change',sync);
    return ()=>{
      video.pause();
      observer.disconnect();
      document.removeEventListener('visibilitychange',sync);
      reduce.removeEventListener('change',sync);
    };
  },[]);
  return (
    <figure className="paper">
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Watch the full NextLeap podcast on YouTube">
        <video ref={clip} muted loop playsInline preload="none" aria-hidden
          width={840} height={478} poster="/journey/nextleap-still.jpg" src="/journey/nextleap-clip.mp4" />
      </a>
      <figcaption>Back at NextLeap ↗</figcaption>
    </figure>
  );
}

function Scrapbook({ openBook, open }: { openBook: () => void; open: OpenExhibit }) {
  const layer = (front: boolean) => memories.map(memory => (
    <div key={memory.chapter} className="story-chapter" data-chapter={memories.indexOf(memory)}>
      {front && <p className="story-note" style={anchor({
        ...memory,
        // Give the shuttle an uninterrupted corridor between prints and copy.
        desktop: memory.desktop[0] > 60 ? [memory.chapter==='NextLeap'?74:72, memory.desktop[1], 24] : memory.desktop,
        phone: [47, memory.phone[1], 69],
      })}>
        <span className="chapter">{String(memories.indexOf(memory)+1).padStart(2,'0')} &nbsp; / &nbsp; {memory.logo
          ? <span role="img" aria-label={memory.chapter} className="chapter-logo" data-logo={memory.logo}
              style={{backgroundImage: 'url(/journey/'+memory.logo+')'}} />
          : memory.chapter}</span>
        {memory.text}
        {memory.book && <button className={bookStyles.link} onClick={openBook}>Open sketchbook ↗</button>}
        {memory.link && <a href={memory.link.href} target="_blank" rel="noopener noreferrer">{memory.link.label}</a>}
      </p>}
      {memory.prints.filter(print => !!print.front === front).map(print => (
        <div className="story-sticker" data-file={print.file} key={print.file} style={offset(memory, print, print.tilt)}>
          <figure className="paper">
            <button className="photo-hit" aria-label={'View '+print.caption}
              onClick={() => {
                // Stacks are painted back to front. Browse from the cover inward.
                const photos = print.stack
                  ? memory.prints.filter(photo => photo.stack === print.stack).reverse()
                  : memory.prints;
                open(photos.map(image => ({
                  src: source(image.file), title: image.caption, story: image.story, href: image.href,
                })), photos.indexOf(print));
              }}/>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img draggable={false} src={source(print.file)} alt={print.alt} loading="lazy" decoding="async" />
            <figcaption>{print.caption}</figcaption>
          </figure>
        </div>
      ))}
      {front && memory.podcast && memory.link &&
        <div className="story-sticker podcast-print" data-pasted="instant" style={offset(memory,memory.podcast,4)}>
          <PodcastPrint href={memory.link.href}/>
        </div>}
      {!front && memory.book && <>
        <div className="story-sticker story-toy" style={offset(memory,memory.book,-7)}>
          <button data-float="book" data-model="book" aria-label="Open sketchbook cover" onClick={openBook}>
            <CanvasModel name="book"/><BookCover/>
          </button>
        </div>
        <div className="story-sticker story-toy" style={offset(memory,{desktop:[35,1,10],phone:[26,62,32]},-17)}>
          <button data-float="pencil" data-model="pencil" aria-label="Spin the pencil">
            <CanvasModel name="pencil"/><span aria-hidden>✎</span>
          </button>
        </div>
      </>}
      {memory.toys?.filter(toy => !!toy.front === front).map(toy => (
        <div className="story-sticker story-toy" key={toy.kind} style={offset(memory,toy,toy.tilt)}>
          <button data-float={toy.kind} data-model={toy.kind} aria-label={toy.label} title={toy.label}>
            <CanvasModel name={toy.kind}/>
            <img src={'/journey/'+toy.kind+'.svg'} alt="" loading="lazy" decoding="async" />
          </button>
        </div>
      ))}
    </div>
  ));
  return <>
    <div className="scrapbook scrapbook--far">{layer(false)}</div>
    {/* The shuttle's own sticky layer sits between the two sheets. */}
    <div className="story-flight" aria-hidden><div className="rocket"><i/><i/><i/></div></div>
    <div className="scrapbook scrapbook--near">
      {/* A quiet way in, below the first chapter. */}
      <header className="story-title" style={anchor({desktop:[40,-.68,33],phone:[50,-.42,74]})}>
        <h2>My story so far</h2>
        <p>A few moments that got me into design.</p>
      </header>
      {layer(true)}
    </div>
  </>;
}


const clamp = (n: number) => Math.max(0, Math.min(1,n));
const smooth = (v: number) => { const x=clamp(v); return x*x*(3-2*x); };

// Survive client-side trips to case studies. Reloading the document creates
// a fresh module and launch stack, with no storage shared between tabs.
const advance = createFlightPath();

export default function SpaceZone() {
  const [viewer,setViewer] = useState<{items: Exhibit[];start:number}>();
  const open: OpenExhibit = (items,start) => setViewer({items,start});
  const [corridor,setCorridor] = useState(false);
  const [bookOpen,setBookOpen] = useState(false);
  const [nearHole,setNearHole] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = rail.current!;
    const stage = strip.querySelector<HTMLElement>('.story-stage')!;
    const prints = Array.from(strip.querySelectorAll<HTMLElement>('.story-sticker[data-file]'), node => ({
      node, image: node.querySelector('img')!, altitude: 0, width: 0, side: 1,
      finish: undefined as (() => void) | undefined,
    }));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const notes = Array.from(strip.querySelectorAll<HTMLElement>('.story-note'));
    // Each chapter lives in two wrappers, one per paper layer.
    const chapters = memories.map((_,i) => Array.from(strip.querySelectorAll<HTMLElement>(
      `.story-chapter[data-chapter="${i}"]`)));
    const timeline = stage.querySelector<HTMLElement>('.story-timeline')!;
    const apex = strip.querySelector<HTMLElement>('#zone-blackhole')!;
    const portal = apex.querySelector<HTMLButtonElement>('.bh-caution')!;
    const stops = timeline.querySelectorAll('button');
    let altitudes: number[] = [];
    let chapterTops: number[] = [];
    let last = -1;
    const clouds = document.querySelector<HTMLElement>('.sky-cloud-bank');
    const field = document.querySelector<HTMLElement>('.cloudfield');
    const ship = strip.querySelector<HTMLElement>('.rocket')!;
    const flightLayer = ship.parentElement!;
    const controller = new AbortController();
    let fly: ((pose: FlightPose) => void) | undefined;
    const near = new IntersectionObserver(([entry])=>{
      if (!entry.isIntersecting) return;
      near.disconnect();
      import('./floatMotion').then(({mountFloatMotion})=>{
        if (!controller.signal.aborted) mountFloatMotion(strip,controller.signal);
      });
      import('./shuttle').then(({mountShuttle})=>mountShuttle(ship,controller.signal))
        .then(render=>{ if (!controller.signal.aborted) { fly=render; update(); } })
        .catch(()=>{ /* Use the illustrated shuttle if WebGL is unavailable. */ });
    },{rootMargin:'500px'});
    near.observe(strip);
    let frame = 0;
    let width = 0;
    let height = 0;
    let length = 0;
    const hole = apex.querySelector<HTMLElement>('.bh-stage')!;
    let holeY = 0, shipWidth = 1;
    let origin = 0;
    let step = 1;
    let portrait = false;
    function measure() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      length = strip.offsetHeight;
      portrait = matchMedia('(max-width:699px) and (orientation:portrait)').matches;
      shipWidth = ship.offsetWidth;
      holeY = hole.offsetHeight * (width <= 1024 ? .20 : .08) / height;
      // Read the layout's bottom anchors once per resize, independent of
      // text wrapping, the print's tilt and its entrance animation.
      origin = parseFloat(getComputedStyle(notes[0]).bottom);
      const layout = portrait ? 'phone' : 'desktop';
      const lastNote = notes.length - 1;
      step = (parseFloat(getComputedStyle(notes[lastNote]).bottom) - origin) / memories[lastNote][layout][1];
      altitudes = notes.map(note => length - note.offsetTop - note.offsetHeight/2);
      chapterTops = [...altitudes];
      for (const print of prints) {
        print.altitude = length - print.node.offsetTop;
        const index = Number(print.node.parentElement?.dataset.chapter);
        if (portrait || index === 0) {
          chapterTops[index] = Math.max(chapterTops[index], print.altitude);
        }
        print.width = print.node.offsetWidth;
        print.side = print.node.offsetLeft < width/2 ? -1 : 1;
      }
      update();
    }

    const glide = createStoryGlide();
    let inRange = false;
    let turnOrigin: (TrackPose & { altitude: number }) | undefined;
    let fallVisibility = 1;
    const moon = strip.querySelector<HTMLElement>('.moon-pass')!;
    let lunarStart: number | undefined;
    let pendingEntry=false;
    let lastApproach = 1;
    // Where the shuttle was last seen flying on its own, and its fall from there.
    let caught: { x: number; y: number; bank: number; depth: number; wing: number; time: number; speed: number } | undefined;
    let fall: { path: Infall; scale: number; pace: number; wing: number; top: number } | undefined;
    // The hole's pull while the reader has stopped scrolling: the shuttle keeps
    // gliding in on its own instead of hanging there.
    let creep = 0, creepTime = 0;
    // Shy shuttle: when the cursor touches it, it eases a short way in the
    // opposite direction and stays there. No chase, no return trip.
    let cursor: { x: number; y: number } | undefined;
    const nudge = { x: 0, y: 0, toX: 0, toY: 0, t: performance.now() };
    const fine = matchMedia('(pointer: fine)');
    window.addEventListener('pointermove', event => {
      if (!fine.matches || event.pointerType === 'touch') return;
      cursor = { x: event.clientX, y: event.clientY };
      update();
    }, { passive: true, signal: controller.signal });
    document.documentElement.addEventListener('pointerleave', () => { cursor = undefined; },
      { signal: controller.signal });
    function requestEntry(event:MouseEvent) {
      if (!CORRIDOR_ENABLED) return; // the tape plays the warp and reloads instead
      if (reduce.matches || (ship.dataset.flight === 'CONSUMED' && ship.dataset.diving !== 'true')) return;
      event.stopPropagation();
      if (pendingEntry) return;
      pendingEntry = true;
      update();
    }
    portal.addEventListener('click',requestEntry);

    function placePrints(bottom: number, still: boolean) {
      let delay = 0;
      for (const print of prints) {
        if (print.node.dataset.pasted) continue;
        const center = (bottom-print.altitude)/height;
        if (still || center > 1.15) {
          print.finish?.();
          print.node.dataset.pasted = 'instant';
        } else if (!print.finish && center >= .095 && print.image.complete) {
          print.finish = flyPrint(print.node, print.width, print.side, delay, () => {
            print.finish = undefined;
          });
          delay = Math.min(delay+75, 150);
        }
      }
    }
    function paint() {
      frame = 0;
      const bottom = strip.getBoundingClientRect().bottom;
      const layer = flightLayer.getBoundingClientRect();
      if (!height) return;
      const showHole = bottom > length - .95*height && bottom < length+height;
      if (showHole!==inRange) { inRange=showHole; setNearHole(showHole); }
      const altitude = clamp(bottom/height);
      field?.style.setProperty('--climb',String(smooth(altitude)));
      field?.style.setProperty('--shade',String(smooth((bottom/height-.56)/.48)));
      const still = reduce.matches;
      placePrints(bottom, still);
      const distance = Math.max(0,bottom-height);
      const finale = height*(portrait ? .40 : .54);
      const climb = Math.max(1,length-height-finale);
      const progress = clamp(distance/climb);
      const scenery = still ? 0 : progress;
      const launch = altitude;
      const capture = clamp((distance-climb)/finale);
      const css = stage.style;
      const craft = flightLayer.style;

      const now = performance.now();
      // The top consumes the shuttle once. Opening the archive still requires
      // an explicit click. A small tolerance handles fractional scroll pixels.
      const atApex = length-bottom <= 2;
      // Once the shuttle drifts close to the hole, it gets pulled in on its own.
      const flying = ship.dataset.flight === 'ORBITING' || ship.dataset.flight === 'ASCENDING';
      const creepStep = Math.min(50,now-creepTime)/1000;
      creepTime = now;
      if (!still && flying && capture > .02) { creep = Math.min(.5,creep+creepStep*(.15+creep)); update(); }
      else creep *= Math.exp(-creepStep/.3);
      // A fall that has begun plays out unless the reader leaves the hole behind.
      const falling = ship.dataset.diving === 'true' && capture > 0;
      const pull = pendingEntry || (!still && (atApex || falling || capture+creep >= .42)) ? 1 : Math.min(.83,capture);
      const path = advance(Math.max(0,bottom/height),progress,pull,now,still);
      const { phase, turn, separation, captured, failed, state } = path;
      if (ship.dataset.flight !== state) ship.dataset.flight = state;
      const diving = captured && phase < 1;
      if (ship.dataset.diving !== String(diving)) ship.dataset.diving = String(diving);
      if (path.animating) update();
      if (pendingEntry && (phase === 1 || failed || still || state==='GROUNDED')) { pendingEntry=false; if (CORRIDOR_ENABLED) setCorridor(true); }
      const wake = still || captured ? 0 : failed ? .32*failed.wake
        : smooth((path.altitude-.155)/.18)*(1-turn*.84);
      clouds?.style.setProperty('--wake',String(wake));
      if (bottom < 0) {
        craft.setProperty('--visible','0');
        timeline.inert=true;
        portal.disabled=true;
        return;
      }

      // Only the vehicle follows the turn. The scenery and timeline keep
      // tracking the page, even after the shuttle has crossed the horizon.
      // A fast fling can skip the entire approach. Complete that turn during
      // the start of the warp instead of teleporting to the mouth of the hole.
      if (!captured) lastApproach = (path.altitude*height-height-climb)/(.84*finale) + creep/.84;
      const entry = captured
        ? 1 - (1-Math.max(-.55,lastApproach))*(1-smooth(phase/.32))
        : lastApproach;
      const approachHole = clamp(entry);
      const traveled = height + climb + Math.min(0,entry)*.84*finale;
      const flight = still ? 0 : clamp((traveled-height)/climb);
      const lift = clamp(path.altitude);
      const lane = portrait ? 88 : 72;
      const dive = phase*phase;
      const { heading, climbY } = orbitalTrack(path.altitude, flight, portrait, width < height);
      const cloudY = .255 + .30*smooth(lift);
      const baseY = 1-launch + cloudY - climbY;
      // Keep the flight on the same physical strip as the Polaroids. Its
      // sticky layer sits beneath the paper so each pass occludes the hull.
      const chapter = (traveled - (.555-climbY)*height - origin) / step;
      const pass = glide(chapter, portrait, width/step, now,
        !still && !failed && !captured && !turn && approachHole===0);
      if (pass.moving) update();
      const focusY = holeY + (bottom-length)/height;
      const orbit = portalPass(
        heading + (pass.x-heading)*pass.blend,
        baseY + pass.heave*step/height,
        (portrait ? -2 : -8)*(1-pass.blend) + pass.bank*pass.blend,
        portrait, width/height, focusY, approachHole, dive,
      );
      const depth = (.44 + (portrait?.87:1.05)*smooth((lift-.06)/.94)
        - (portrait?.54:.75)*smooth((flight-.06)/.82))*pass.scale;
      let pose = { ...orbit, depth };
      let signedTurn = still ? 0 : turn;
      if (turn > 0 && !still) {
        const offset = 1-launch;
        turnOrigin ??= { ...pose, y:orbit.y-offset, altitude:path.altitude };
        const inbound = returnPass(turnOrigin,path.altitude,turn,flight,climbY,portrait);
        signedTurn *= inbound.side;
        // If the visitor changes direction midair, ease back onto the track.
        const weight = state === 'RETURNING' ? 1 : smooth(turn/.65);
        const blend = (a:number,b:number) => a+(b-a)*weight;
        pose = { x:blend(orbit.x,inbound.x), y:blend(orbit.y,inbound.y+offset),
          bank:blend(orbit.bank,inbound.bank), depth:blend(depth,inbound.depth) };
      } else {
        // Start a return from the last visible glide, including its momentum.
        turnOrigin = { ...pose, y:pose.y-(1-launch), altitude:path.altitude };
      }
      if (failed) {
        // Cancel the sticky stage's own motion. The arc lives in screen
        // coordinates, with only the cloud occlusion tied to the scenery.
        pose = { x:(portrait?90:76)+failed.offset, y:1-launch+failed.y,
          bank:failed.bank, depth:failed.scale };
      }
      if (still) pose = { x:lane, y:.24, bank:0, depth:1 };
      let { x, y } = pose;
      let { bank } = pose;
      // One powered flyby per ascent. Track the actual moon so a displaced
      // moon still works, and blend out if the visitor scrolls past quickly.
      const lunar = moon.getBoundingClientRect();
      const mx = lunar.left + lunar.width/2 - layer.left;
      const my = lunar.top + lunar.height/2 - layer.top;
      const radius = Math.min(lunar.width*.78, mx*.91, (width-mx)*.91);
      const eligible = !still && !failed && !captured && !turn && !approachHole &&
        state==='ORBITING' && radius>lunar.width*.54 && lunar.width>0;
      if (my < -height*.25 && !turn) lunarStart = undefined;
      if (eligible && lunarStart===undefined && my>height*.32 && my<height*.58) lunarStart=now;
      const elapsed = lunarStart===undefined ? Infinity : now-lunarStart;
      let eclipse=false, loop=0;
      if (elapsed<4000 && eligible) {
        const angle=clamp((elapsed-700)/2600)*Math.PI*2;
        loop=smooth(elapsed/700)*smooth((4000-elapsed)/700)
          *smooth(my/(height*.27))*smooth((height-my)/(height*.35));
        const cos=Math.cos(angle), sin=Math.sin(angle);
        x+=((mx-radius*cos)/width*100-x)*loop;
        y+=((my-radius*.46*sin)/height-y)*loop;
        bank+=(Math.atan2(sin,.46*cos)*180/Math.PI-bank)*loop;
        pose.depth+=(.74-.21*sin-pose.depth)*loop;
        eclipse=sin>0 && loop>.7;
        update();
      }
      moon.parentElement?.toggleAttribute('data-eclipse',eclipse);
      if (loop || still || captured || failed || state === 'GROUNDED') { nudge.toX = nudge.toY = 0; }
      else if (cursor && layer.width) {
        const cx = layer.left+x/100*layer.width+nudge.toX, cy = layer.top+y*layer.height+nudge.toY;
        const ax = cx-cursor.x, ay = cy-cursor.y, gap = Math.hypot(ax,ay);
        const reach = Math.max(70, shipWidth*.75);
        if (gap < reach) {
          const push = reach-gap, margin = Math.max(60, shipWidth*.8);
          const ux = gap ? ax/gap : 0, uy = gap ? ay/gap : -1;
          nudge.toX = Math.max(margin-cx+nudge.toX, Math.min(innerWidth-margin-cx+nudge.toX, nudge.toX+ux*push));
          nudge.toY = Math.max(margin-cy+nudge.toY, Math.min(innerHeight-margin-cy+nudge.toY, nudge.toY+uy*push));
        }
      }
      const ease = 1-Math.exp(-Math.min(100,now-nudge.t)/140);
      nudge.t = now;
      nudge.x += (nudge.toX-nudge.x)*ease;
      nudge.y += (nudge.toY-nudge.y)*ease;
      if (Math.abs(nudge.toX-nudge.x)+Math.abs(nudge.toY-nudge.y) > .3) update();
      if (layer.width && layer.height) { x += nudge.x/layer.width*100; y += nudge.y/layer.height; }
      // Stars come in with space; at night the sky already has them.
      const nightStars = parseFloat(document.documentElement.style.getPropertyValue('--stars')) || 0;
      css.setProperty('--space-stars',String(Math.max(nightStars*launch, smooth((bottom/height-1)/1.1))));
      css.setProperty('--stars-y',(scenery*1140+capture*360)+'px');
      css.setProperty('--near-y',(scenery*2680+capture*870)+'px');
      css.setProperty('--haze-y',(scenery*520+capture*160)+'px');
      // One chapter in focus at a time: the rest of the scrapbook recedes.
      chapters.forEach((wrappers,i) => {
        // Keep tall collections in focus while scrolling from the note to the last photo.
        const center = bottom - height * .5;
        const focusPoint = Math.min(chapterTops[i], Math.max(altitudes[i], center));
        const off = Math.abs(center - focusPoint) / height;
        const focus = (.42+.58*(1-smooth((off-.3)/.38))).toFixed(3);
        for (const wrapper of wrappers) if (wrapper.style.opacity!==focus) wrapper.style.opacity=focus;
      });
      // The sky goes from navy to pure black as the hole comes into view.
      css.setProperty('--void',String(smooth(capture/.7)));
      // Space starts only once the rail's bottom edge has left the screen, so
      // the dark layer never shows a horizontal edge over the hero's sky, then
      // covers the whole screen evenly over about a screen of scrolling.
      css.setProperty('--dark',String(smooth((bottom/height-1)/1.1)));
      css.setProperty('--sky-in',String(smooth((launch-.05)/.75)));
      // Feather the story sky into the hero wherever the rail ends on screen,
      // so the hero's own sky and clouds show through in every time of day.
      css.setProperty('--seam',(45*(1-smooth((bottom-height)/(.35*height))))+'%');
      const clearOfClouds = smooth((lift-.07-.08*turn)/(.12+.15*turn));
      // The foreground billows drift by -9% of the hero's offset. Fade
      // inside their volume before the model can peek out below the bank.
      const screenY = y+launch-1;
      const veil = smooth((.25+.91*launch-screenY)/.15);
      // Once a falling wing has crossed the cloud layer, another upward
      // gesture cannot uncover it or carry it through the scrapbook.
      if (state !== 'FALLING') fallVisibility = 1;
      else fallVisibility = Math.min(fallVisibility,veil);
      const skyVisibility = 1-smooth((bottom/height-.95)/.4);
      const visibility = failed ? failed.visible*Math.min(veil,fallVisibility)*skyVisibility
        : clearOfClouds*Number(phase < 1)*(1-turn*(1-veil));
      let shipDepth = pose.depth*(1-.18*dive);
      const holeX = layer.width/2, holeTop = focusY*height;
      if (!captured) {
        const at = { x:x/100*layer.width, y:y*layer.height };
        const dt = caught ? now-caught.time : 0;
        const speed = caught && dt > 0 && dt < 100
          ? caught.speed+(Math.hypot(at.x-caught.x,at.y-caught.y)/dt*1000-caught.speed)*(1-Math.exp(-dt/90)) : 0;
        caught = { ...at, bank, depth:shipDepth, wing:pass.roll*pass.blend, time:now, speed };
        fall = undefined;
      } else if (!fall && phase < 1) {
        // Start exactly where it was, unless a fast scroll left it off screen.
        const from = caught && caught.y > -.1*height && caught.y < 1.15*height ? caught
          : { x:x/100*layer.width, y:y*layer.height, bank, depth:shipDepth, wing:0, speed:0 };
        const angle = from.bank*Math.PI/180;
        const path = infall(from.x-holeX, holeTop-from.y, Math.sin(angle), Math.cos(angle), 1, 2, .15*hole.offsetHeight);
        fall = {
          path, scale: shipWidth*from.depth/30, wing: from.wing, top: holeTop,
          pace: infallPace(path, from.speed, FALL_SECONDS),
        };
      }
      const plunging = diving && fly ? fall : undefined;
      if (visibility > 0) {
        fly?.({progress:flight,bank:bank*(1-loop),wing:plunging ? plunging.wing*(1-smooth(phase/.4)) : pass.roll*pass.blend*(1-loop)+.42*loop,still,capture:phase,launch:lift,turn:signedTurn,
          // The page may still be scrolling. Ease from the screen onto the hole's own
          // movement, or the shuttle would stop dead or jump back as it is caught.
          dive: plunging ? { path:plunging.path, scale:plunging.scale, pace:plunging.pace, phase,
            width:layer.width, height:layer.height, x:holeX,
            y:holeTop+(plunging.top-holeTop)*(1-smooth(phase/.95)) } : undefined,
          release:path.release,separation,enginePower:path.enginePower,stall:failed});
      }
      if (plunging) { x = 50; y = .5; bank = 0; shipDepth = 1; } // the canvas draws the whole fall
      craft.setProperty('--visible',String(visibility));
      craft.setProperty('--thrust',String(path.enginePower));
      // Pixels, so the ship moves on the compositor (transform), not by layout.
      craft.setProperty('--ship-x',(x/100*layer.width).toFixed(1)+'px');
      craft.setProperty('--ship-y',(y*layer.height).toFixed(1)+'px');
      craft.setProperty('--depth',String(shipDepth));
      if (diving && !fly) {
        const pull = smooth((phase-.24)/.63);
        const vanish = 1-smooth((phase-.74)/.26);
        craft.setProperty('--fallback-width',String(1-pull));
        craft.setProperty('--fallback-length',String((1+pull*1.25)*vanish));
      }
      craft.setProperty('--bank',bank+'deg');
      craft.setProperty('--turn',(-180*signedTurn)+'deg');
      portal.disabled = bottom < length - height*.12;
      timeline.inert=launch<.95 || capture>.18;
      const nearest = altitudes.reduce((best,a,i) =>
        Math.abs(bottom-a-height*.5)<Math.abs(bottom-altitudes[best]-height*.5)?i:best,0);
      if (nearest!==last) {
        stops[last]?.removeAttribute('aria-current');
        stops[nearest].setAttribute('aria-current','step');
        last=nearest;
      }
    }
    // One clock for the page: Lenis moves the scroll first on the GSAP
    // ticker, then the story paints the same frame, so the ship never lags
    // a frame behind the scroll.
    let paintedY = NaN;
    function update(){ frame = 1; }
    const tick = () => { if (frame || scrollY!==paintedY) { paintedY = scrollY; paint(); } };
    gsap.ticker.add(tick);
    for (const {image} of prints) {
      image.addEventListener('load',update,{signal:controller.signal});
      image.addEventListener('error',update,{signal:controller.signal});
    }
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    observer.observe(stage);
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',measure);
    reduce.addEventListener('change',update);
    measure();
    return ()=>{
      clouds?.style.removeProperty('--wake');
      field?.style.removeProperty('--climb');
      field?.style.removeProperty('--shade');
      portal.removeEventListener('click',requestEntry);
      for (const print of prints) {
        print.finish?.();
        delete print.node.dataset.pasted;
      }
      controller.abort();
      near.disconnect();
      observer.disconnect();
      gsap.ticker.remove(tick);
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',measure);
      reduce.removeEventListener('change',update);
    };
  },[]);

  return (
    <section id="zone-space" aria-label="My journey">
      <div className="story-rail" ref={rail}>
        <div className="story-stage">
          <div className="ascent" aria-hidden>
            <div className="orbit" />
            <div className="haze" />
          </div>
          <nav className="story-timeline" aria-label="Story chapters">
            {memories.map(({chapter},i) => <button key={chapter} aria-label={chapter} onClick={()=>{
              const rect=rail.current!.querySelectorAll('.story-note')[i].getBoundingClientRect();
              const spread = i === 0 ? rail.current!.querySelector<HTMLElement>('[data-file="portrait.jpg"]') : null;
              const lift = spread ? Math.min(innerHeight * .32, spread.offsetWidth * (innerWidth < 700 ? 1.8 : .7)) : 0;
              scrollToPosition(window.scrollY+rect.top+rect.height/2-innerHeight*.5-lift);
            }}><span>{chapter}</span></button>)}
          </nav>
        </div>
        <div className="story-objects">
          <div data-orbit="moon"><button className="moon-pass" data-float="moon" aria-label="Nudge the Moon"/></div>
          <div data-orbit="satellite"><button className="satellite-pass" data-float="satellite" aria-label="Nudge the satellite"/></div>
          {(['telescope','station','capsule','probe'] as const).map(name=>(
            <div key={name} data-orbit={name}>
              <button data-float={name} data-model={name} aria-label={'Spin the '+name}><CanvasModel name={name}/></button>
            </div>
          ))}
        </div>
        <TopBlackHole near={nearHole && !corridor} enter={CORRIDOR_ENABLED ? ()=>setCorridor(true) : warpHome} />
        <Scrapbook open={open} openBook={()=>setBookOpen(true)} />
      </div>
      {bookOpen && <Sketchbook close={() => setBookOpen(false)} />}
      {viewer && <Viewer {...viewer} onClose={()=>setViewer(undefined)}/>}
      {corridor && <Corridor close={()=>setCorridor(false)}>
      <InfiniteArchive open={open}>
        <div className="space-projects">
          <div className="space-projects-stage space-projects-stage--li">
            <LinkedInCarousel posts={LINKEDIN_POSTS} />
          </div>
        </div>
      </InfiniteArchive>
      </Corridor>}
    </section>
  );
}
