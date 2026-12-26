# Argora

**Anonymous debates. No profiles, no followers. Just ideas and arguments.**

- **Live website:** https://argora.onrender.com
- **GitHub repository:** https://github.com/DeveloperPuneet/Argora

Argora is a lightweight anonymous discussion platform. Visitors can publish text posts without accounts, browse a randomized feed, vote on ideas, and report content.

## Features

- Free-form anonymous text posting without required titles or categories
- Server-enforced 500-word post limit
- Randomized public feed
- Agree / disagree voting
- Report flow with automatic temporary hiding after repeated reports
- Admin moderation console at `/admin`
- Basic bot/spam controls: request rate limits, hidden honeypot field, input limits, and excessive-link rejection
- Privacy, Terms, and Community Guidelines pages
- MongoDB persistence and Render deployment blueprint

## Requirements

- Node.js 20+
- MongoDB database (MongoDB Atlas works)

## Local setup

1. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and set `MONGODB_URI` and a long random `ADMIN_TOKEN`.

3. Start the server:

   ```bash
   npm run dev
   ```

4. Open http://localhost:3000

Never commit your real `.env` file or share your admin token.

## Admin moderation

Open `/admin` and enter the value of `ADMIN_TOKEN`. The token is held in the page's memory for that session and sent only in the Authorization header. Review posts and keep or remove them.

## Deploy on Render

1. Push this repository to GitHub.
2. In Render, choose **New + → Blueprint** and select this repository (or create a Web Service with `npm install` and `npm start`).
3. Add a MongoDB connection string as the `MONGODB_URI` environment variable.
4. Add a strong, unique `ADMIN_TOKEN` environment variable.
5. Deploy. Render uses `render.yaml` and checks `/api/health`.

The app exits at startup if `MONGODB_URI` is missing. Keep secrets in Render's environment settings, not in Git.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/posts` | Random published posts |
| POST | `/api/posts` | Publish a post |
| POST | `/api/posts/:id/vote` | Vote agree/disagree |
| POST | `/api/posts/:id/report` | Report a post |
| GET | `/api/admin/posts` | List posts (admin token required) |
| PATCH | `/api/admin/posts/:id` | Moderate a post (admin token required) |

## Important launch notes

- Anonymous does not mean untraceable. Hosting providers and network infrastructure may process connection metadata.
- The current protections are a basic starting point, not a guarantee against coordinated abuse. Consider adding a CAPTCHA provider, stronger per-device abuse controls, moderation queue workflows, backups, and monitoring before a large public launch.
- The legal pages are starter templates, not legal advice. Add a real operator contact and have the notices reviewed for the laws that apply to your service.
- Each post accepts one vote per anonymous browser cookie. Clearing cookies or switching browsers/devices can create a new voter identity; this is a lightweight anti-duplication measure, not identity verification.
- Set up MongoDB backups and restrict database network access before production use.

## License

GPL-3.0. See [LICENSE](LICENSE).


## Search engine visibility

- Public pages use canonical URLs, page-specific titles and descriptions, social metadata, and structured site information.
- `/robots.txt` describes crawler access and points to `/sitemap.xml`; the sitemap lists the public pages intended for indexing.
- The moderation console and API responses send `X-Robots-Tag: noindex` and are excluded from the sitemap.
- User-submitted posts are not individually listed in the sitemap. They are public and may be visible to visitors, but they are not guaranteed to be indexed. Individual post indexing should wait for a moderation and removal workflow that is safe for user-generated content.
- After deployment, verify the domain in Google Search Console and submit `https://argora.onrender.com/sitemap.xml`. Indexing and rankings are controlled by search engines and are never guaranteed.
