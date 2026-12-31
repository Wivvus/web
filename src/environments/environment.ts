export const environment = {
  production: true,
  googleClientId: '75848640307-4r2a0b3ifn804tfiamm8ccsnvd3qu3of.apps.googleusercontent.com',
  apiUrl: 'https://api.wivvus.com',
  appUrl: 'https://wivvus.com',
  // The sites for a single sport. Before switching one on, see docs/sport-sites.md.
  sportSites: {
    run: { url: 'https://run.wivvus.com', enabled: false },
    ride: { url: 'https://cycle.wivvus.com', enabled: false },
    padel: { url: 'https://padel.wivvus.com', enabled: false },
  },
  posthogKey: 'phc_vVksfmPZRSeioYMrgEUjgkvzXZ5C8EEMuxqBYkGi9bZK',
  posthogHost: 'https://eu.posthog.com'
};
