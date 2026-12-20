// Prepend new projects here. Use an image path under public/ and an optional destination.
export type Exhibit = { src: string; title: string; story?: string; href?: string };

export const projects: Exhibit[] = [
  { src: '/journey/race.jpg', title: 'NIGHTGRID' },
  { src: '/work/amodira/thumb.jpg', title: 'Sound of the Scent' },
  { src: '/journey/vision.webp', title: 'A spatial music library' },
  { src: '/journey/lettering.webp', title: 'Letterform study' },
  { src: '/journey/amazon.webp', title: 'Amazon support concept' },
  { src: '/journey/xlr8.webp', title: 'XLR8' },
  { src: '/assets/linkedin/7469722987051630593.webp', title: 'Figma automation', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7469723101371678720/' },
  { src: '/work/econic/thumb-fair-25.webp', title: 'The Econic Fair' },
  { src: '/journey/screens.webp', title: 'Mobile interface explorations' },
  { src: '/work/econic/redesign/recap-final.webp', title: 'Econic Fair recap', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7446923010168561664/' },
  { src: '/journey/spotify.webp', title: 'Spotify on Vision Pro' },
  { src: '/journey/trip.webp', title: 'Planning a trip with AI' },
  { src: '/work/amodira/collection.webp', title: 'Amodira collection' },
  { src: '/journey/poster.webp', title: 'Type poster' },
  { src: '/work/checkout/thumb.jpg', title: 'VIRGIO checkout' },
  { src: '/journey/fontober.webp', title: 'Fontober' },
  { src: '/journey/expedia.webp', title: 'Expedia concept' },
  { src: '/work/fair-pricing/thumb-trust.webp', title: 'Transparent pricing' },
  { src: '/work/amodira/raya-notes.webp', title: 'Raya fragrance notes' },
];

// Add an entry here to extend the gallery. Reels play on hover or focus.
export type ProjectWindow = Exhibit & { color: string; film?: string; action: string; kind: string };
export const windows: ProjectWindow[] = [
  { title: 'NIGHTGRID', kind:'Racing game', src: '/journey/race.jpg', color: '#ff764c', film: '/journey/reel.mp4', action: 'Watch gameplay' },
  { title: 'This portfolio', kind:'Interactive portfolio', src: '/journey/portfolio.jpg', color: '#80bfff', film:'/journey/climb.mp4', href: '#zone-sky', action: 'Return to the clouds' },
  { title: 'LaserFlow', kind:'Light study', src: '/journey/laser.jpg', color: '#ff77c9', film:'/journey/laser.mp4', href: '/laser-flow', action: 'Try the interaction' },
  { title: 'Event Horizon', kind:'WebGL experiment', src: '/journey/apex.jpg', color: '#ffb960', href:'/black-hole', action: 'Explore the black hole' },
  { title: 'Figma automation', kind:'Plugin', src: '/assets/linkedin/7469722987051630593.webp', color: '#ff9952', href: 'https://www.linkedin.com/feed/update/urn:li:activity:7469723101371678720', action: 'See the plugin on LinkedIn' },
  { title: 'Fontober', kind:'Visual experiments', src: '/journey/fontober.webp', color: '#86c8ba', href: 'https://sameerxfontober.framer.website/', action: 'Visit Fontober' },
];
