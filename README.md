# Orbitly

Orbitly is an all-in-one social entertainment and discovery platform.

## Current MVP

- Responsive mobile-first website.
- Supabase email/password sign-up and sign-in.
- Profile creation for new accounts.
- Creator video upload from an existing phone-gallery file only.
- Public video feed with signed playback URLs.
- Private Supabase Storage bucket protected by Row Level Security.

## Architecture

- Frontend: HTML, CSS and JavaScript modules.
- Backend: Supabase.
- Video storage: private `orbitly-videos` bucket.
- Hosting: GitHub Pages deployment workflow.

## Video upload constraints

The initial browser uploader accepts MP4, WebM and MOV files up to 50 MB. It does not record video inside the app.

## Security

The frontend uses the Supabase publishable key. Never put a service-role key or other privileged secret in browser code. Database and Storage access must remain protected by Row Level Security policies.

## Planned modules

Football scores and fixtures, Market, Discover messaging, communities, follows, likes, comments, creator-owned music uploads, payments and monetization are planned modules and are not yet implemented in this MVP.
