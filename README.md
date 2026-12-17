# Home

Our household app. Recipes first; more of what lived in Airtable later.

- **Frontend:** Preact + Vite, installable PWA. Hosted on GitHub Pages (`.github/workflows/deploy.yml`).
- **Backend:** Supabase project `home` (us-east-1). Tables are scoped by `household_id` with Row Level Security.
- **Fast by design:** everything is cached in IndexedDB on the device. The app renders from the cache first, then pulls only rows whose `updated_at` changed since the last sync. Edits apply locally at once and are queued if offline. Photos are stored at 1600 px with 480 px thumbnails and cached as blobs.

## Develop

```sh
npm install
npm run dev
```

## Data model

`households`, `household_members`, `recipes`, `recipe_photos`, `recipe_links`, `events`, `event_items`.
Deletes are soft (`deleted_at`) so other devices see them on their next sync.
New accounts join the household automatically if their email is in `private.household_invites`.

The one-time Airtable import (base "Recipes") ran on 2026-12-17. Airtable was left untouched.
