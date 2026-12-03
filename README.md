# havenora

Website for Havenora, a short-stay home in Mambourin, VIC. Phase 1 is a static
Next.js site that presents the property and links guests to the booking
platforms. The prospectus and development plan live in `docs/`, which is
kept out of git because this repository is public.

## Commands

```bash
pnpm install       # install dependencies
pnpm dev           # start the dev server at http://localhost:3000
pnpm build         # production build
pnpm lint          # ESLint
pnpm format        # format every file with Prettier
pnpm format:check  # check formatting without writing
pnpm photos        # rebuild src/assets/photos from assets-raw/photos
```

## Content

- `src/content/property.ts` holds every property fact the pages show. Details
  still to come from the owner are `null`.
- `src/content/photos.ts` lists the photos with their area and alt text.
- To update the photos, unzip the originals into `assets-raw/photos/`, adjust
  the list in `scripts/process-photos.mjs` if needed, and run `pnpm photos`.
  It renames each photo, removes its metadata, paints out the house number and
  caps the size at 2400 px.

## Rules

- **Suburb only.** The street address never goes in the repository: not in
  file names, alt text, page text, metadata or structured data.
- **Raw photos stay in `assets-raw/`.** It is git-ignored because the original
  file names contain the address. Only renamed, cleaned photos go in
  `src/assets/photos/`.
