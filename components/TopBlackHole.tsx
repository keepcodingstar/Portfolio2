'use client';

import dynamic from 'next/dynamic';

// three.js and the shader load only when the reader nears the apex.
const BlackHoleLaser = dynamic(() => import('@/components/BlackHoleLaser'), { ssr: false });

export default function TopBlackHole({near,enter}:{near:boolean;enter:()=>void}) {
  return (
    <section id="zone-blackhole" className="bh-section" aria-label="Black hole">
      <p className="bh-eyebrow">
        <span aria-hidden>&#8627;</span> Apex · point of no return
      </p>

      <div className="bh-stage">
        {near && <BlackHoleLaser
          color="#f0c886"
          ringRadius={0.1}
          thickness={0.022}
          wispIntensity={10.5}
          flowSpeed={0.22}
          fogIntensity={2.4}
          zoom={1.32} dpr={.62} lensStars
        />}
      </div>

      {/* Scribbled margin note nudging visitors away from the hole, with a
          hand-drawn arrow curving up toward it. Decorative only. */}
      <div className="bh-note" aria-hidden>
        <span className="bh-note__text">don&rsquo;t touch it</span>
        <svg className="bh-note__arrow" viewBox="0 0 120 90" fill="none" preserveAspectRatio="xMidYMid meet">
          <path
            d="M14 84 C 2 52, 22 20, 58 12 C 78 7, 96 12, 110 10"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M110 10 L 97 4 M110 10 L 101 21"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Hazard barricade — caution tape stretched edge-to-edge across the page,
          crossing over the hole. The whole band is the trigger: pressing warps. */}
      <button
        type="button"
        className="bh-caution"
        onClick={enter}
        aria-label="Enter the black hole to explore my AI engineering work"
      >
        <span className="bh-tape bh-tape--a" aria-hidden>
          <span className="bh-tape__text">
            caution · do not approach · caution · do not approach · caution · do not approach · caution · do not approach ·
          </span>
        </span>
        <span className="bh-tape bh-tape--b" aria-hidden>
          <span className="bh-tape__text">
            danger · event horizon · danger · event horizon · danger · event horizon · danger · event horizon ·
          </span>
        </span>
      </button>
    </section>
  );
}
