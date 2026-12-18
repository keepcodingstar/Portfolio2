'use client';

import { useEffect, useState } from 'react';

const presets = [
  { id: 'dawn', label: 'Dawn', hour: 6.5 },
  { id: 'day', label: 'Day', hour: 13 },
  { id: 'sunset', label: 'Sunset', hour: 17.75 },
  { id: 'meadow', label: 'Meadow', hour: 18.35 },
  { id: 'twilight', label: 'Twilight', hour: 19 },
  { id: 'night', label: 'Night', hour: 22 },
];

function readPreset() {
  const id = new URLSearchParams(location.search).get('sky');
  return presets.find(option => option.id === id)?.id ?? '';
}

export default function SkyEffects() {
  const [preset, setPreset] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setPreset(readPreset());
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function preview(id: string) {
    const url = new URL(location.href);
    if (id) url.searchParams.set('sky', id);
    else url.searchParams.delete('sky');
    // Preserve the altitude controller's history entry and current scroll position.
    history.replaceState(history.state, '', url);
    setPreset(id);
  }

  useEffect(() => {
    const root = document.documentElement;
    if (preset === null) return;
    // Local clock keyframes: zenith, upper sky, horizon, star visibility.
    const stops = [
      [0,0x061135,0x344d86,0xacc8ef,1],
      [5,0x061135,0x344d86,0xacc8ef,1],
      [6.5,0x898fd9,0xffb59a,0xffe3be,.08],
      [9,0x60b4ef,0x8dd5fc,0xc3eafa,0],
      [13,0x2f86d6,0x57a6e6,0x8ec8f1,0],
      [16,0x2f86d6,0x57a6e6,0x8ec8f1,0],
      [17.75,0x5085c6,0xa6bce1,0xffc9aa,0],
      [19,0x453b85,0xb286be,0xffbd96,.34],
      [20.5,0x061135,0x344d86,0xacc8ef,1],
      [24,0x061135,0x344d86,0xacc8ef,1],
    ];
    // Shareable lighting previews. Normal visits follow the local clock.
    const previewHour = presets.find(option => option.id === preset)?.hour;
    function time() {
      const now = new Date();
      const hour = previewHour ?? (now.getHours() + now.getMinutes()/60);
      const index = stops.findIndex(stop => stop[0] > hour);
      const a = stops[index-1], b = stops[index];
      const t = (hour-a[0])/(b[0]-a[0]);
      const mix = (x:number,y:number) => x+(y-x)*t;
      ['zenith','upper','horizon'].forEach((name,i)=>{
        const rgb = [16,8,0].map(n=> Math.round(mix((a[i+1]>>n)&255,(b[i+1]>>n)&255)));
        root.style.setProperty('--'+name,'rgb('+rgb.join(',')+')');
      });
      const stars = mix(a[4],b[4]);
      root.style.setProperty('--stars',String(stars));
      root.style.setProperty('--sunset',String(Math.max(0,1-Math.abs(hour-17.75)/1.65)));
      root.dataset.light = stars > .55 ? 'night' : stars > .23 ? 'dusk' : 'day';
      if (preset === 'meadow') root.dataset.field = 'meadow';
      else if (root.dataset.light === 'night') root.dataset.field = 'night';
      else if (hour < 7) root.dataset.field = 'dawn';
      else if (root.dataset.light === 'dusk') root.dataset.field = 'twilight';
      else root.dataset.field = hour >= 17 ? 'sunset' : 'day';
    }
    time();
    const clock = preset ? undefined : window.setInterval(time, 60000);
    return () => {
      window.clearInterval(clock);
      delete root.dataset.light;
      delete root.dataset.field;
    };
  }, [preset]);

  useEffect(() => {
    const hero = document.getElementById('zone-sky')!;
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    function scroll() {
      const top = hero.getBoundingClientRect().top;
      if (Math.abs(top) <= innerHeight) {
        hero.style.setProperty('--drift', motion.matches ? -top * .09 + 'px' : '0px');
      }
    }
    window.addEventListener('scroll', scroll, { passive: true });
    motion.addEventListener('change', scroll);
    return () => {
      window.removeEventListener('scroll', scroll);
      motion.removeEventListener('change', scroll);
    };
  }, []);

  return (
    <label className="sky-switcher glass" title="Preview time of day">
      <select aria-label="Time of day" value={preset ?? ''} onChange={event => preview(event.target.value)}>
        <option value="">Auto</option>
        {presets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
  );
}
