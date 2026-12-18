'use client';

import { useEffect, useRef, useState } from 'react';
import TopBlackHole from '@/components/TopBlackHole';
import { scrollToPosition } from '@/components/SmoothScroll';
import InfiniteArchive, { Viewer, type OpenExhibit } from './InfiniteArchive';
import type { Exhibit } from './archive';
import Corridor from './Corridor';
import Sketchbook, { BookCover } from './Sketchbook';
import bookStyles from './Sketchbook.module.css';
import type { FlightPose } from './shuttle';
import { createFlightPath, orbitalTrack, portalPass, returnPass, storyPass, type TrackPose } from './flightPath';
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
  toys?: Toy[];
  link?: { label: string; href: string };
};

const memories: Memory[] = [
  {
    chapter: 'VIT Vellore', logo: 'vit.webp',
    detail: 'I was studying Information Technology at VIT Vellore when a designathon got me curious about design.',
    text: 'I was studying IT at VIT Vellore when a designathon pulled me towards design.',
    desktop: [25, 0, 26], phone: [50, 0, 74],
    prints: [
      { caption: 'That’s me', file: 'portrait.jpg', alt: 'Sameer Kapil', desktop: [26, 2, 15], phone: [8, 52, 40], tilt: 5 },
    ],
  },
  {
    chapter: 'Vinnovate IT', logo: 'vinnovate.svg',
    text: 'I joined Vinnovate IT, a student club, and made poster after poster until I became its UI/UX Head.',
    desktop: [52, .97, 25], phone: [50, .98, 74],
    prints: [
      { caption: 'User research', file: 'daily-news.jpg', alt: 'Me conducting very serious user research', desktop: [-26, 4, 12], phone: [-14, 54, 36], tilt: -7,
        story: 'Sample size of one. I interviewed myself and, surprisingly, we agreed on everything.' },
    ],
    extras: [
      { src: '/journey/vinnovate.svg', title: 'UI/UX Head at Vinnovate IT', story: 'I made posters and graphics for the core committee. As a board member, I taught UX and mentored new designers.' },
    ],
  },
  {
    chapter: 'My sketchbook',
    text: 'After my BTech, I chose design and learned to sketch for the entrance exams. The lettering stuck: it later made Fontober’s top 21.',
    desktop: [21, 1.92, 27], phone: [50, 1.96, 74],
    book: { desktop: [27, 5, 15], phone: [-18, 58, 38] },
    prints: [
      { caption: 'Top 21!', file: 'fontober.webp', alt: 'My lettering made the top 21 at Fontober', desktop: [42, -9, 14], phone: [22, 78, 38], tilt: 7, front: true },
    ],
  },
  {
    chapter: 'NextLeap',
    detail: 'NextLeap’s Product Design Fellowship helped me land my first UX job.',
    text: 'I didn’t get into MDes. So I joined NextLeap’s product design fellowship and finished as a Top Fellow.',
    desktop: [71, 2.9, 25], phone: [50, 2.94, 74],
    prints: [
      { caption: 'Top Fellow', file: 'fellow.webp', alt: 'NextLeap Top Fellow', desktop: [-29, 5, 11], phone: [-16, 50, 30], tilt: -6 },
      { caption: 'A little pause', file: 'cafe.jpg', alt: 'Sameer at a café', desktop: [-20, -6, 10], phone: [18, 60, 28], tilt: 8 },
    ],
  },
  {
    chapter: 'VIRGIO', logo: 'virgio.svg',
    text: 'That got me an internship at VIRGIO. My very first project went viral.',
    desktop: [36, 3.86, 24], phone: [50, 3.92, 74],
    prints: [
      { caption: 'First days at VIRGIO', file: 'virgio-desk.jpg', alt: 'At my desk when I joined VIRGIO', desktop: [25, 1, 13], phone: [12, 52, 36], tilt: -6,
        story: 'For my first project, I designed a little receipt that showed shoppers what went into the price of a garment.' },
    ],
    extras: [{ src: '/journey/lift.jpg', title: 'In the lift' }],
  },
  {
    chapter: 'Fair Pricing',
    text: 'I designed a receipt that showed where every rupee went. A shopper’s post about it crossed 500,000 views. Then it won Silver at DIGIES.',
    detail: 'I designed a receipt that showed where every rupee went. Fair Pricing won Silver at DIGIES for Best E-commerce Design.',
    desktop: [72, 4.86, 25], phone: [50, 4.9, 74],
    prints: [
      { caption: 'The breakdown', file: '/work/fair-pricing/widget-v2.png', alt: 'An early Fair Pricing design', desktop: [-29, 6, 12], phone: [-22, 48, 32], tilt: -8 },
      { caption: '551.9K views', file: '/work/fair-pricing/viral-tweet.jpg', alt: 'The shopper’s post', desktop: [-43, -2, 12], phone: [20, 54, 32], tilt: -5, front: true,
        story: '“Love this. Makes me trust the brand more.” A shopper posted our price breakdown alongside the garment. Their post reached 551,900 views.' },
      { caption: 'We won Silver!', file: '/work/fair-pricing/award-digies.jpg', alt: 'The Silver DIGIES trophy', href: LINKEDIN_POSTS[0].url, desktop: [-26, -11, 10], phone: [-2, 92, 28], tilt: 7 },
    ],
  },
  {
    chapter: 'Hackathon',
    detail: 'I was nervous about entering. Mum encouraged me to give it a shot. My team built an AI stylist and we won.',
    text: 'I was nervous about VIRGIO’s hackathon. Mum told me to give it a shot. My team built an AI stylist and won.',
    desktop: [26, 5.88, 25], phone: [50, 5.92, 74],
    prints: [
      { caption: 'Hackathon day!', file: 'hackathon.webp', alt: 'Our winning project at the VIRGIO hackathon', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7353036059775029248/', desktop: [28, 3, 14], phone: [-10, 56, 38], tilt: -5 },
    ],
  },
  {
    chapter: 'Building at VIRGIO',
    text: 'Today I’m a product designer at VIRGIO. I redesign checkouts, build my own Figma plugins and even wrote code for Strings, our community platform.',
    desktop: [67, 6.9, 27], phone: [50, 6.92, 74],
    link: { href: 'https://www.linkedin.com/feed/update/urn:li:activity:7500144431136665601/', label: 'See Strings ↗' },
    prints: [
      { caption: 'Checkout', file: '/work/checkout/thumb.jpg', alt: 'Bringing checkout in-house', desktop: [-41, 6, 15], phone: [-20, 46, 38], tilt: -6,
        story: 'A sale exposed a bottleneck at checkout. I redesigned how shoppers choose an address and pay.' },
      { caption: 'Econic Fair', file: '/work/econic/redesign/recap-final.webp', alt: 'The Econic Fair recap', desktop: [-25, 9, 11], phone: [22, 52, 32], tilt: 6, front: true,
        story: 'I built the recap page with Claude Code. My favourite detail was the little stain each bubble left behind when you popped it. Our engineers helped me get it live.', href: LINKEDIN_POSTS[1].url },
      { caption: 'My Figma plugin', file: '/assets/linkedin/7469722987051630593.webp', alt: 'Automating a repetitive Figma task', desktop: [-31, -8, 11], phone: [-22, 96, 30], tilt: 4,
        story: 'I caught myself repeating the same steps in Figma, so I made a plugin to do them for me.', href: LINKEDIN_POSTS[2].url },
      { caption: 'High Ownership', file: '/assets/linkedin/7389905231989485568.webp', alt: 'My High Ownership Award at VIRGIO', desktop: [-19, -12, 10], phone: [20, 102, 28], tilt: -8,
        story: 'I received VIRGIO’s High Ownership Award.', href: LINKEDIN_POSTS[3].url },
    ],
  },
  {
    chapter: 'The podcast',
    extras: [{ src: '/journey/studio-chair.jpg', title: 'Before we hit record' }],
    text: 'NextLeap invited me back to tell new fellows how I landed that first job.',
    desktop: [24, 7.92, 25], phone: [50, 7.96, 74],
    link: { href: 'https://www.youtube.com/watch?v=RpjpdOSCeds', label: 'Watch the podcast ↗' },
    prints: [
      { caption: 'Back at NextLeap', file: 'podcast.webp', alt: 'Sameer on the NextLeap Alumni Podcast', desktop: [31, 5, 17], phone: [-6, 52, 52], tilt: 4 },
      { caption: 'The studio', file: 'studio.jpg', alt: 'Recording set with softbox lights', desktop: [46, -5, 11], phone: [-22, 92, 32], tilt: -6, front: true },
      { caption: 'Mic check', file: 'mic-full.jpg', alt: 'Microphone at the recording studio', desktop: [31, -10, 9], phone: [22, 96, 26], tilt: 9 },
    ],
  },
  {
    chapter: 'Community',
    extras: [{ src: '/journey/session.webp', title: 'Sharing ideas at a design session' }],
    text: 'In Bengaluru, I found my people at design meetups like Designare.',
    desktop: [73, 8.9, 24], phone: [50, 8.94, 74],
    prints: [
      { caption: 'Designare', file: 'designare.jpg', alt: 'With a fellow designer at Designare in Bengaluru', desktop: [-30, 5, 15], phone: [-12, 50, 44], tilt: -5 },
      { caption: 'At Myntra', file: 'myntra.webp', alt: 'Myntra design conference', desktop: [-44, -5, 11], phone: [24, 84, 32], tilt: 8, front: true },
      { caption: 'Talking design', file: 'discussion.webp', alt: 'Design discussion', desktop: [-25, -10, 9], phone: [-22, 98, 26], tilt: -9 },
    ],
  },
  {
    chapter: 'Side projects',
    link: { href: 'https://www.linkedin.com/feed/update/urn:li:activity:7515396920731791360/', label: 'See Winter ARC ↗' },
    detail: 'I built a racing game in a couple of days for Fun Friday at VIRGIO. Then I got to play it with the people I made it for.',
    text: 'The builder in me never switched off. I made Winter ARC to track my habits and NIGHTGRID to race my teammates.',
    desktop: [25, 9.9, 26], phone: [50, 9.94, 74],
    prints: [
      { caption: 'NIGHTGRID', file: 'race.jpg', alt: 'NIGHTGRID gameplay', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7531629000817991680/', desktop: [32, 4, 19], phone: [0, 50, 56], tilt: -4 },
      { caption: 'Light study', file: 'laser.jpg', alt: 'LaserFlow experiment', story: 'An experiment with light and motion for this portfolio.', desktop: [46, -8, 11], phone: [20, 88, 32], tilt: 6, front: true },
    ],
  },
  {
    chapter: 'Off the clock',
    text: 'When I log off, I’m gaming, playing football or on a badminton court, chasing a very different kind of shuttle.',
    desktop: [71, 10.86, 25], phone: [50, 10.9, 74],
    prints: [],
    toys: [
      { kind: 'controller', label: 'Video games', desktop: [-31, 4, 11], phone: [-20, 50, 32], tilt: -9 },
      { kind: 'football', label: 'Football', desktop: [-41, -5, 7], phone: [18, 58, 24], tilt: 0 },
      { kind: 'shuttlecock', label: 'Badminton', desktop: [-21, -7, 5], phone: [-2, 90, 18], tilt: 22, front: true },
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

const pictures = memories.flatMap(memory => [
  ...memory.prints.map(print => ({
    src: source(print.file), title: print.alt, href: print.href, story: print.story ?? memory.detail ?? memory.text,
  })),
  ...(memory.extras ?? []),
]);

// A short, physical reaction instead of a lightbox. The class restarts the
// keyframes on every press; reduced motion leaves the sticker still.
function play(event: React.MouseEvent<HTMLButtonElement>) {
  const toy = event.currentTarget;
  toy.classList.remove('is-playing');
  void toy.offsetWidth;
  toy.classList.add('is-playing');
}

function Scrapbook({ open, openBook }: { open: OpenExhibit; openBook: () => void }) {
  const layer = (front: boolean) => memories.map(memory => (
    <div key={memory.chapter} className="story-chapter">
      {front && <p className="story-note" style={anchor(memory)}>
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
          <button className="paper" aria-label={'Enlarge '+print.alt}
            onClick={() => open(pictures, pictures.findIndex(item=>item.title===print.alt))}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={source(print.file)} alt={print.alt} loading="lazy" decoding="async" />
            <span>{print.caption}</span>
          </button>
        </div>
      ))}
      {!front && memory.book && <div className="story-sticker" style={offset(memory, memory.book, -7)}>
        <button className={bookStyles.launch} aria-label="Open sketchbook cover" onClick={openBook}>
          <BookCover />
        </button>
      </div>}
      {memory.toys?.filter(toy => !!toy.front === front).map(toy => (
        <div className="story-sticker story-toy" data-toy={toy.kind} key={toy.kind} style={offset(memory, toy, toy.tilt)}>
          <button aria-label={toy.label} title={toy.label} onClick={play}
            onAnimationEnd={event => event.currentTarget.classList.remove('is-playing')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={'/journey/'+toy.kind+'.svg'} alt="" loading="lazy" decoding="async" />
          </button>
        </div>
      ))}
    </div>
  ));
  return <>
    <h2 className="sr-only">My journey</h2>
    <div className="scrapbook scrapbook--far">{layer(false)}</div>
    {/* The shuttle's own sticky layer sits between the two sheets. */}
    <div className="story-flight" aria-hidden><div className="rocket"><i/><i/><i/></div></div>
    <div className="scrapbook scrapbook--near">{layer(true)}</div>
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
    const prints = Array.from(strip.querySelectorAll<HTMLElement>('.story-sticker'), node => ({
      node, altitude: 0, placed: false, press: 0,
    }));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const notes = Array.from(strip.querySelectorAll<HTMLElement>('.story-note'));
    const timeline = stage.querySelector<HTMLElement>('.story-timeline')!;
    const portal = stage.querySelector<HTMLButtonElement>('.bh-caution')!;
    const stops = timeline.querySelectorAll('button');
    let altitudes: number[] = [];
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
      import('./shuttle').then(({mountShuttle})=>mountShuttle(ship,controller.signal))
        .then(render=>{ if (!controller.signal.aborted) { fly=render; update(); } })
        .catch(()=>{ /* Use the illustrated shuttle if WebGL is unavailable. */ });
    },{rootMargin:'500px'});
    near.observe(strip);
    let frame = 0;
    let width = 0;
    let height = 0;
    let length = 0;
    const hole = stage.querySelector<HTMLElement>('.bh-stage')!;
    let holeY = 0;
    let origin = 0;
    let step = 1;
    let portrait = false;
    function measure() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      length = strip.offsetHeight;
      portrait = matchMedia('(max-width:699px) and (orientation:portrait)').matches;
      holeY = hole.offsetHeight * (width <= 1024 ? .20 : .08) / height;
      // Read the layout's bottom anchors once per resize, independent of
      // text wrapping, the print's tilt and its entrance animation.
      origin = parseFloat(getComputedStyle(notes[0]).bottom);
      const layout = portrait ? 'phone' : 'desktop';
      const lastNote = notes.length - 1;
      step = (parseFloat(getComputedStyle(notes[lastNote]).bottom) - origin) / memories[lastNote][layout][1];
      altitudes = notes.map(note => length - note.offsetTop - note.offsetHeight/2);
      for (const print of prints) print.altitude = length - print.node.offsetTop;
      update();
    }

    let inRange = false;
    let turnOrigin: (TrackPose & { altitude: number }) | undefined;
    let fallVisibility = 1;
    let pendingEntry=false;
    let lastApproach = 1;
    function requestEntry(event:MouseEvent) {
      if (!reduce.matches && ship.dataset.diving==='true') {
        // A fast click should still see the shuttle arrive before the page folds.
        event.stopPropagation();
        pendingEntry=true;
      }
    }
    portal.addEventListener('click',requestEntry);

    function paint() {
      frame = 0;
      const bottom = strip.getBoundingClientRect().bottom;
      if (!height) return;
      const showHole = bottom > length - .95*height && bottom < length+height;
      if (showHole!==inRange) { inRange=showHole; setNearHole(showHole); }
      const altitude = clamp(bottom/height);
      field?.style.setProperty('--climb',String(smooth(altitude)));
      field?.style.setProperty('--shade',String(smooth((bottom/height-.72)/.47)));
      const still = reduce.matches;
      const distance = Math.max(0,bottom-height);
      const finale = height*(portrait ? .40 : .54);
      const climb = Math.max(1,length-height-finale);
      const progress = clamp(distance/climb);
      const scenery = still ? 0 : progress;
      const launch = altitude;
      const capture = clamp((distance-climb)/finale);
      const css = stage.style;
      const craft = flightLayer.style;

      const path = advance(Math.max(0,bottom/height),progress,capture,performance.now(),still);
      const { phase, turn, separation, captured, failed, state } = path;
      if (ship.dataset.flight !== state) ship.dataset.flight = state;
      const diving = captured && phase < 1;
      if (ship.dataset.diving !== String(diving)) ship.dataset.diving = String(diving);
      if (path.animating) update();
      if (pendingEntry && phase === 1) { pendingEntry=false; setCorridor(true); }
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
      if (!captured) lastApproach = (path.altitude*height-height-climb)/(.84*finale);
      const entry = captured
        ? 1 - (1-Math.max(-.55,lastApproach))*(1-smooth(phase/.32))
        : lastApproach;
      const approachHole = clamp(entry);
      const traveled = height + climb + Math.min(0,entry)*.84*finale;
      const flight = still ? 0 : clamp((traveled-height)/climb);
      const lift = clamp(path.altitude);
      const lane = portrait ? 88 : 72;
      const dive = phase*phase;
      const stretch = Math.sin(Math.PI*smooth((phase-.34)/.63));
      const impact = Math.sin(Math.PI*smooth((phase-.78)/.22));
      const rise = smooth(capture/.78);
      const arc = Math.sin(Math.PI*dive);
      const { heading, climbY } = orbitalTrack(path.altitude, flight, portrait, width < height);
      const cloudY = .255 + .30*smooth(lift);
      const baseY = 1-launch + cloudY - climbY;
      // Keep the flight on the same physical strip as the Polaroids. Its
      // sticky layer sits beneath the paper so each pass occludes the hull.
      const chapter = (traveled - (.555-climbY)*height - origin) / step;
      const pass = storyPass(chapter, portrait, width/step);
      const orbit = portalPass(
        heading + (pass.x-heading)*pass.blend,
        baseY + pass.heave*step/height,
        -8 + (pass.bank+8)*pass.blend,
        portrait, width/height, holeY, approachHole, dive,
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
      } else turnOrigin = undefined;
      if (failed) {
        // Cancel the sticky stage's own motion. The arc lives in screen
        // coordinates, with only the cloud occlusion tied to the scenery.
        pose = { x:(portrait?90:76)+failed.offset, y:1-launch+failed.y,
          bank:failed.bank, depth:failed.scale };
      }
      if (still) pose = { x:lane, y:.24, bank:0, depth:1 };
      const { x, y, bank } = pose;
      css.setProperty('--space-stars',String(smooth((progress-.085)/.18)));
      css.setProperty('--stars-y',(scenery*1140+capture*360)+'px');
      css.setProperty('--near-y',(scenery*2680+capture*870)+'px');
      css.setProperty('--dark',String(.06+.94*smooth(progress/.72)));
      css.setProperty('--sky-in',String(smooth((launch-.05)/.75)));
      css.setProperty('--seam',Math.max(0,30*(1-smooth((launch-.55)/.45)))+'%');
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
        : clearOfClouds*(1-smooth((phase-.88)/.11))*(1-turn*(1-veil));
      if (visibility > 0) {
        fly?.({progress:flight,bank,still,capture:dive,launch:lift,turn:signedTurn,
          release:path.release,separation,stall:failed});
      }
      craft.setProperty('--visible',String(visibility));
      craft.setProperty('--thrust',String(still?0:(separation>0 || turn>0?0:1-smooth((flight-.20)/.025))+arc));
      craft.setProperty('--ship-x',x+'%');
      craft.setProperty('--ship-y',y*100+'%');
      craft.setProperty('--depth',String(pose.depth*(1-.985*Math.pow(dive,1.65))));
      craft.setProperty('--stretch',String(stretch));
      css.setProperty('--impact',String(impact));
      craft.setProperty('--impact',String(impact));
      craft.setProperty('--bank',bank+'deg');
      craft.setProperty('--turn',(-180*signedTurn)+'deg');
      css.setProperty('--sat',String(clamp((scenery-.21)/.22)));
      css.setProperty('--moon',String(clamp((scenery-.55)/.45)));
      css.setProperty('--apex-shift',(still?0:-32*(1-rise))+'%');

      css.setProperty('--hole-size',String(still?1:.18+.82*smooth(capture/.9)));
      css.setProperty('--hole-in',String(smooth(capture/.3)));
      css.setProperty('--enter',String(smooth((capture-.69)/.26)));
      portal.disabled=capture<.84;
      timeline.inert=launch<.95 || capture>.18;
      const nearest = altitudes.reduce((best,a,i) =>
        Math.abs(bottom-a-height*.5)<Math.abs(bottom-altitudes[best]-height*.5)?i:best,0);
      if (nearest!==last) {
        stops[last]?.removeAttribute('aria-current');
        stops[nearest].setAttribute('aria-current','step');
        last=nearest;
      }

      // The browser scrolls the entire scrapbook. Only the brief curl on
      // first arrival is animated. Reversing never unpastes a landed print.
      for (const print of prints) {
        if (print.placed) continue;
        const center = (bottom-print.altitude)/height;
        const t = still ? 1 : smooth((center+.09)/.26);
        if (t===print.press) continue;
        print.node.style.setProperty('--press',String(t));
        print.press=t;
        print.placed=t===1;
      }
    }
    function update(){ if(!frame) frame=requestAnimationFrame(paint); }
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
      controller.abort();
      near.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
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
            <div className="moon-pass" />
            <div className="satellite-pass" />
          </div>
          <TopBlackHole near={nearHole && !corridor} enter={()=>setCorridor(true)} />
          <nav className="story-timeline" aria-label="Story chapters">
            {memories.map(({chapter},i) => <button key={chapter} aria-label={chapter} onClick={()=>{
              const rect=rail.current!.querySelectorAll('.story-note')[i].getBoundingClientRect();
              scrollToPosition(window.scrollY+rect.top+rect.height/2-innerHeight*.5);
            }}><span>{chapter}</span></button>)}
          </nav>
        </div>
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
