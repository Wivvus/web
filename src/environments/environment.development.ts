export const environment = {
  production: false,
  googleClientId: '75848640307-hk2ci78nrtooe11qkbnqtsqrsq1glrfr.apps.googleusercontent.com',
  apiUrl: 'http://localhost:8080',
  appUrl: 'http://localhost:4000',
  // The sites for a single sport. Before switching one on, see docs/sport-sites.md.
  sportSites: {
    run: { url: 'http://run.localhost:4000', enabled: false },
    ride: { url: 'http://cycle.localhost:4000', enabled: false },
    padel: { url: 'http://padel.localhost:4000', enabled: false },
  },
  posthogKey: '',
  posthogHost: 'https://app.posthog.com'
};