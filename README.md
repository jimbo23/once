# Once — Digital disposable camera

Guests scan a QR code, enter a first name and get a roll of photos. The camera opens at the scheduled time. Everyone with the event link can see and download the shared album after the reveal.

## Set up an event

1. Connect a dedicated HTTPS hostname for each event. Settings, guests, photos and downloads are separate for each hostname, even on a shared deployment. Open `/host` on that exact hostname. The host secret controls **all** events on the deployment. Keep it with the operator. Use separate deployments and secrets if clients need their own host access.
2. Run `supabase/schema.sql` in Supabase before deploying. For an existing installation, check the original hostname in the two `event_host` defaults before the first upgrade. This keeps earlier guests and photos together and starts each new domain with an empty roll.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and a long, random `HOST_SECRET`. Connect a public Vercel Blob store with `BLOB_STORE_ID` and Vercel OIDC, or use `BLOB_READ_WRITE_TOKEN` in `.env.local`. Keep all keys and the host secret server-side. Without a host secret, host access is disabled.
4. Run `bun install --frozen-lockfile` and `bun dev`, or deploy on Vercel. Use HTTPS for phone camera access. Run `bun run lint`, `bun test tests/film.test.ts` and `bun run build` before release.
5. Open `/host` and enter the host secret. Set the event name, times, time zone, film and shots per guest. Times are entered in the host device’s time zone. The guest time zone controls how the schedule is displayed. Check these settings before printing the QR card.
6. Print a table card or copy the guest link. Test it on a phone. The first photo locks the start, shot limit and film. Hosts can moderate photos before reveal and download the film or originals in ZIP volumes of up to 100 photos each.

## Photos and access

- The default event is Kiefer & Caryin, January 2, 2027, 10 am to midnight in Kuala Lumpur. The album opens January 3 at 10 am. Guests can join early. **Try camera** before the event makes a private test photo. It does not upload or use a shot.
- After joining and loading a roll, guests can take photos during a signal outage. Keep the page open or return to the same browser **before the reveal** for pending uploads. If an upload is blocked, save the pending files from the roll page before clearing browser data.
- The unfiltered capture is a full-frame JPEG, up to 4,032 pixels on the long side, 12.5 MP and 4 MB. The browser removes metadata and may recompress or resize the file. Actual resolution depends on the phone and browser. Previously filtered uploads cannot be converted back into originals.
- The host chooses Flash 400, Gold 200, Mono 100 or Original. Previewing with a personal photo and editing a copy stay on the device. Saved edits do not change the album. The sample photo is [Toast by Al Elmes](https://unsplash.com/photos/ULHxWq8reao) under the [Unsplash License](https://unsplash.com/license).
- Keep the event link within the guest list. The album is link-accessible, not account-protected. Files use unlisted public Blob URLs, so anyone with a file URL can open it. Host deletion removes the stored files, not copies people have already saved.
