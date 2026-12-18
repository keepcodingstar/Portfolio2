export type StoryCopy = { title: string; description: string };

// Public copy stays at capability level. Orion's internal implementation is confidential.
export const orion = {
  name: 'Orion',
  title: 'Building an in-house workspace for AI image creation',
  description: 'I designed and built Orion end to end, bringing image generation, visual workflows and a studio experience into one in-house tool.',
  overview: {
    title: 'Taking an image tool from idea to implementation',
    description: 'Orion gives our team a workspace to create and work with AI images. I owned the product experience and its implementation, connecting the interface, generation APIs and saved media. The work brought product design and full-stack development into the same project.',
  },
  api: {
    title: 'Connect an interaction to an image',
    description: 'An image request takes time to complete. I connected the interface to generation services through APIs and made the request state visible, so people could understand when their work was running, when a result was ready and when something needed attention.',
  },
  concurrency: {
    title: 'Generate several images in one run',
    description: 'Exploring several directions should not require starting every image separately. I implemented concurrent image generation so independent requests could run together. This lets the team work with multiple outputs in one workflow, with progress and results handled as they arrive.',
  },
  studio: {
    title: 'Make creative choices easier to control',
    description: 'The studio experience brings model, pose and background choices into the interface. I designed and built these controls so people could assemble a visual direction before generating, with the selected references and output settings visible in one place.',
  },
  stack: {
    title: 'Build the experience across the stack',
    description: 'I used Next.js, React and TypeScript for the interface, with NestJS for application APIs. AI services handle generation, while MongoDB and Azure Blob Storage support saved work and images. Each technology supports a part of the product people actually use.',
  },
  reflection: {
    title: 'The experience includes the waiting',
    description: 'Building Orion end to end made progress, completion and failure part of the product design. A useful image tool needs to communicate what is happening as clearly as it presents the result. For future iterations, I’d evaluate that experience alongside image quality and request cost.',
  },
} satisfies Record<string, string | StoryCopy>;

export const flip = {
  name: 'Flip 7',
  title: 'Bringing Flip 7 to a shared online table',
  description: 'I built a browser-based version of Flip 7, connecting multiplayer rooms, card-game logic and animated feedback into one playable experience.',
  overview: {
    title: 'Keep the tension of one more card',
    description: 'Flip 7 asks players to choose between drawing another card and keeping their points. I brought that experience to the browser, building the lobby, game interface and supporting APIs. Players can join a shared room and see the round unfold together.',
  },
  rules: {
    title: 'Give every move a clear state',
    description: 'A draw, a duplicate card and a decision to stop each change what a player can do next. I separated the game rules from the interface and used explicit round states to check actions. The screen then reflects the outcome through cards, scores and feedback.',
  },
  sync: {
    title: 'Keep players looking at the same round',
    description: 'A multiplayer game needs changes to reach everyone at the table. I connected game actions to APIs and used Supabase Realtime to share updates between players. Periodic state checks provide another way to refresh the game when an update is missed.',
  },
  feedback: {
    title: 'Make the outcome of a move visible',
    description: 'A card arriving, a player busting and a freeze action need different feedback. I connected card movement and event messages to those game states, helping players follow what happened and where their attention should go next.',
  },
  stack: {
    title: 'Connect the table to the backend',
    description: 'Next.js and React handle the screens and interactions. API routes process lobby and game actions, while Supabase provides PostgreSQL storage and realtime messaging. Keeping the rules in their own module lets the interface focus on presenting the current game.',
  },
  reflection: {
    title: 'A playful interface needs predictable rules',
    description: 'Building Flip 7 connected interaction design with state management: each animation has to agree with what the game allows. In a future iteration, I’d focus testing on simultaneous actions and reconnecting players, where a shared game is hardest to keep consistent.',
  },
} satisfies Record<string, string | StoryCopy>;
