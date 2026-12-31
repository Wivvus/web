# Sport sites: run.wivvus.com, cycle.wivvus.com and padel.wivvus.com

run.wivvus.com shows only runs, cycle.wivvus.com only rides and padel.wivvus.com only padel events. wivvus.com shows the events of all sports. All four are the same app, which reads the sport from the hostname. Each sport site has its own switch in `src/environments/environment.ts`, and all are off to begin with.

| | Site off | Site on |
|---|---|---|
| Every page on it | Goes to the same page on wivvus.com (302), and the home page to the sport's tab | Shows the app, for that sport only |
| Share links | `run.wivvus.com/7`, `wivvus.com/ride/7`, `wivvus.com/padel/7` | `run.wivvus.com/7`, `cycle.wivvus.com/7`, `padel.wivvus.com/7` |

Login and account pages are always on wivvus.com, so **Google needs no changes**: its redirect address stays `https://wivvus.com/auth/google/callback`. Links in emails, search results and the sitemap also stay on wivvus.com, so the API's `APP_URL` and the web app's `CANONICAL_URL` stay `https://wivvus.com`.

---

## Switching a site on

Do the steps in this order, for one site at a time. Nothing changes for visitors until step 4. The examples are for cycle.wivvus.com. All three sites already have a domain, so check steps 1 and 2 rather than repeating them.

### 1. Add the domain to the web app

In DigitalOcean, open the App that runs **web** (not the API), go to its **Domains** settings and add `cycle.wivvus.com` as an extra domain. Keep `wivvus.com` as the primary one.

### 2. Add the DNS record

If DigitalOcean manages the DNS of wivvus.com, it can add the record for you. Otherwise add the CNAME record that it shows, at your DNS provider. DigitalOcean then gets the TLS certificate by itself, which can take a while.

Check, once the domain is shown as active:

```bash
curl -sI https://cycle.wivvus.com/ | grep -iE '^(HTTP|location)'
```

This should show a `302` to `https://wivvus.com/?sport=ride`, without a certificate error.

### 3. Let the site use the API

In the App that runs the **API**, add the site to the `ALLOWED_ORIGINS` environment variable and save, which redeploys it:

```
https://wivvus.com,https://run.wivvus.com,https://cycle.wivvus.com
```

Keep any other addresses that are already there. Use commas **without spaces**, and no slash at the end: the API doesn't start if there is a space before an address, and doesn't recognise one with a slash.

Check:

```bash
curl -si -X OPTIONS https://api.wivvus.com/events -H 'Origin: https://cycle.wivvus.com' \
  -H 'Access-Control-Request-Method: GET' | grep -i access-control-allow-origin
curl -s https://api.wivvus.com/health
```

The first should print `access-control-allow-origin: https://cycle.wivvus.com`. If it prints nothing, don't go on: the site would open but fail to load events or join.

### 4. Switch it on

In `src/environments/environment.ts`, set `enabled: true` for the site, and push to `main`:

```ts
ride: { url: 'https://cycle.wivvus.com', enabled: true },
```

### 5. Check it

```bash
curl -sI https://cycle.wivvus.com/ | head -1               # 200
curl -s https://cycle.wivvus.com/ | grep -o 'rel="canonical"[^>]*'   # https://wivvus.com
curl -sI https://cycle.wivvus.com/sitemap.xml | grep -i '^location'  # https://wivvus.com/sitemap.xml
curl -sI https://cycle.wivvus.com/login | grep -i '^location'        # https://wivvus.com/login?returnUrl=...
```

Then in a browser:

1. Open cycle.wivvus.com. It lists only rides, has no All/Runs/Rides/Padel tabs, and links to all events on wivvus.com.
2. Log out, open a ride and press "Join this ride". Log in on wivvus.com, once by email and once with Google. Each time you should come back to the ride and have joined it.
3. Open wivvus.com and run.wivvus.com in other tabs. You should be logged in there too. Log out in one, and the others follow when you go back to them.
4. Delete the browser's data for wivvus.com and its sites, then open wivvus.com, run.wivvus.com and cycle.wivvus.com. Each asks about optional cookies. Accept on one, and the others stop asking when you go back to them. Reject on the Cookies page of another, and the first one's Cookies page says so too.
5. Open a run on cycle.wivvus.com, such as `cycle.wivvus.com/run/` and its number. It opens on the runs site if that is on, or else on wivvus.com.

---

## Switching a site off again

Set `enabled: false` and push. Everything on the site goes back to wivvus.com, and nobody is logged out.

Leave the DNS record, the domain and `ALLOWED_ORIGINS` as they are, because links to the site that people have shared only keep working while the domain does.

---

## Good to know

- **The login is a cookie for wivvus.com and everything under it.** Each server with an address that ends in `.wivvus.com` gets it from logged-in visitors, and scripts on those pages can read it. Don't point such an address at a service that other people control, and delete DNS records that are no longer used.
- **The choice about optional cookies is shared too**, in a cookie that works the same way. Accepting or rejecting on one site counts for all of them, and for 12 months. Pages that are already open follow at once in browsers that report cookie changes, and otherwise when someone goes back to them or before they send anything. Someone who chose on wivvus.com before this cookie existed is asked again on a sport site if they go there first. If a browser blocks cookies, each site asks for itself.
- **Old redirects.** Before the sport sites, `run.wivvus.com/7` was a permanent redirect, which browsers remember. Someone who opened a short link then may still go to wivvus.com for that link. That works, and clears up when their browser forgets it.
- **Trying it out locally.** The login isn't shared between `localhost` addresses. To test the sites together, use made-up names with HTTPS, such as `wivvus.test` and `run.wivvus.test`, and set them in a copy of the environment file.
