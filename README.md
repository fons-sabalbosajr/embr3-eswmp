# EMBR3 ESWMP — Ecological Solid Waste Management Pipeline

![ESWMP — Ecological Solid Waste Management Pipeline](docs/screenshots/banner.jpg)

A web-based **Sanitary Landfill (SLF) monitoring system** for the **Environmental Management Bureau (EMB) Region III**. It combines a public-facing **SLF Generators Portal** for disposal reporting with an **Admin dashboard** for review, monitoring, and oversight.

> Version 1.13.4

[![CI](https://github.com/fons-sabalbosajr/embr3-eswmp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fons-sabalbosajr/embr3-eswmp/actions/workflows/ci.yml)

---

## Description

The Ecological Solid Waste Management Pipeline (ESWMP) centralizes how sanitary-landfill disposal activity is reported and monitored. SLF operators submit disposal records through the portal; EMB personnel review, acknowledge, or return them for correction; and dashboards, maps, and calendars keep everyone's view current in real time.

- **Non-technical overview:** [docs/SYSTEM_PROJECT_OVERVIEW.md](docs/SYSTEM_PROJECT_OVERVIEW.md)
- **Technical overview:** [docs/TECHNICAL_OVERVIEW.md](docs/TECHNICAL_OVERVIEW.md)

---

## Overview Video

A 5-minute narrated walkthrough: how an SLF operator logs disposal in the SLF Portal, how EMB reviews it, and how the monitoring views update. It uses sample data only.

[![Watch the ESWMP overview video](docs/screenshots/overview-video.jpg)](docs/video/ESWMP_Overview.mp4?raw=true)

[▶ Watch the overview (MP4, 720p, 18 MB)](docs/video/ESWMP_Overview.mp4?raw=true)

---

## Main Features

- SLF Portal disposal submissions with a guided data-entry workflow.
- Group submissions, drafts, and scheduled submissions.
- Admin review workflow: acknowledge, revert, and resubmit.
- Interactive SLF location mapping and a disposal activity calendar.
- Cell infrastructure monitoring (capacity, fill levels, status).
- LGU and private-sector client monitoring and relationship views.
- Portal messaging, announcements (with scheduling and email), and grouped admin notifications.
- Real-time updates across admin and portal views (Socket.IO).
- Application settings, a developer-controlled sensitive-value masking toggle, and an optional read-only Automation Agent.

---

## Screenshots

> Stills from the [product demo](docs/demo/), rendered with sample data only (`SLF ABC (Sample)`, `Green Haul Services (Sample)`). They contain no real production data, credentials, or personal information.

![The ESWMP pipeline: SLF Portal, EMB Review, Monitoring](docs/screenshots/pipeline.jpg)

| SLF Portal — Data Entry | SLF Portal — Smart Checks |
|---|---|
| ![Disposal entry form with unit conversion and cell placement](docs/screenshots/portal-data-entry.jpg) | ![Name matching, backlog upload, and capacity gate](docs/screenshots/portal-smart-checks.jpg) |
| **Admin — Review Queue** | **Admin — Cell Infrastructure** |
| ![Portal submissions with acknowledge or return for correction](docs/screenshots/admin-review-queue.jpg) | ![Live cell capacity gauges](docs/screenshots/admin-cell-capacity.jpg) |
| **Admin — Map & Calendar** | **VERA Assistant** |
| ![SLF map of Region III and disposal activity calendar](docs/screenshots/admin-map-calendar.jpg) | ![VERA answering a capacity question and declining a credential request](docs/screenshots/vera-assistant.jpg) |

### From the field

Aerial drone photos of sanitary landfill sites in Region III.

| | |
|---|---|
| ![Lined leachate ponds at a sanitary landfill](docs/screenshots/aerial-1.jpg) | ![Leachate ponds and drainage channel beside a landfill cell](docs/screenshots/aerial-2.jpg) |
| ![Sanitary landfill with an active cell and a lined pond](docs/screenshots/aerial-3.jpg) | ![Active landfill cell with liner and daily cover](docs/screenshots/aerial-4.jpg) |

To regenerate the stills after changing the demo, render the frames with `node docs/demo/render/render-video.cjs --no-captions --test 25,86,115,147,166,201,218,246` (see the script header for setup), then copy them from `docs/demo/video/.work/`.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, React Router 7 |
| UI | Ant Design 6, Recharts, Leaflet / React-Leaflet, FullCalendar, SweetAlert2 |
| Backend | Node.js, Express 5 |
| Database | MongoDB (Mongoose 9) |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` |
| Real-time | Socket.IO 4 |
| Storage | Google Drive (`googleapis`) + local fallback, Multer |
| Email | Nodemailer |
| Security | Helmet, `express-rate-limit` |
| AI (optional) | `@anthropic-ai/sdk`, `@google/genai` (Automation Agent) |

Full versions and rationale: [docs/TECHNICAL_OVERVIEW.md](docs/TECHNICAL_OVERVIEW.md#technology-stack).

---

## Project Structure

```
embr3-eswmp/
├── .github/workflows/  # CI (tests, lint, build) and Deploy pipelines
├── front-end/          # React + Vite SPA (Admin dashboard + SLF Portal)
│   └── src/            # pages/, components/, utils/, api.js, App.jsx
├── server/             # Express REST API
│   └── ...             # routes/, models/, middleware/, utils/, tests/, server.js, .env.example
├── scripts/deploy/     # Server-side deploy script used by the Deploy workflow
├── docs/               # Documentation
├── CHANGELOG.md
└── README.md
```

---

## Requirements

- Node.js (LTS) and npm
- A reachable MongoDB instance
- (Optional) SMTP/Gmail, Google Drive, and an AI provider key for email, file storage, and the Automation Agent

---

## Installation

```bash
# Clone
git clone <your-repo-url> embr3-eswmp
cd embr3-eswmp

# Backend
cd server
npm install

# Frontend
cd ../front-end
npm install
```

---

## Environment Setup

Copy the template and fill in your own values (never commit real secrets):

```bash
cd server
cp .env.example .env
```

Required core variables (names only — see `server/.env.example` and [docs/TECHNICAL_OVERVIEW.md](docs/TECHNICAL_OVERVIEW.md#environment-variables) for the full list):

```env
PORT=
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<generate-a-secure-secret>
NODE_ENV=
CLIENT_URL=http://localhost:5173/eswm-pipeline
```

> Do not commit `.env`. AI provider keys, if used, must be your own funded keys.

---

## Running Locally

Run the backend and frontend in separate terminals:

```bash
# Backend (auto-reload)
cd server
npm run dev        # or: npm start

# Frontend
cd front-end
npm run dev
```

The frontend is served under the base path `/eswm-pipeline/`. By default the Vite dev server proxies API calls to the backend.

---

## Build Instructions

```bash
cd front-end
npm run build      # outputs static assets to front-end/dist/
npm run preview    # optional: preview the production build
```

Serve `front-end/dist/` with a web server and run the backend as a Node.js process. The full deployment procedure is maintained in an internal runbook (not published in this repository).

---

## Testing & CI/CD

```bash
cd server && npm test            # API test suite (no database or .env needed)
cd front-end && npm test         # front-end unit tests
cd front-end && npm run lint     # lint
```

Every pull request and every push to `main` runs these checks plus a production build on GitHub Actions. When CI passes on `main`, the **Deploy** workflow ships the commit to the server, health-checks it, and rolls back automatically on failure. Setup, secrets and rollback are covered in [docs/CI_CD.md](docs/CI_CD.md).

---

## User Roles

| Role | Access |
|---|---|
| `developer` | Full access, including developer-only settings. |
| `admin` | EMB administrator: review, monitoring, records. |
| `user` | Standard admin-side account (permission-gated). |
| SLF portal user | Submits disposal data; scoped to their own facility. |

---

## Documentation

- [System Project Overview](docs/SYSTEM_PROJECT_OVERVIEW.md) — non-technical briefing.
- [Technical Overview](docs/TECHNICAL_OVERVIEW.md) — architecture, models, API, security.
- [Admin Guide](docs/ADMIN_GUIDE.md)
- [Developer Guide](docs/DEVELOPER_GUIDE.md)
- [CI/CD](docs/CI_CD.md): test, build and deploy pipelines
- [VERA Official Mark](docs/VERA_MARK.md): the assistant's icon, states and usage rules
- Deployment Guide — *internal document, maintained separately and not published in this repository*
- Google Drive Credential Update — *internal document, maintained separately and not published in this repository*
- JWT Secret Rotation — *internal document, maintained separately and not published in this repository*
- [Changelog](CHANGELOG.md)

---

## Security Notes

- Never commit `.env`, credential JSON files, private keys, or certificates. These are covered by `.gitignore`.
- Secrets are read from environment variables; database-stored config secrets are encrypted at rest.
- Use a strong `JWT_SECRET` and a dedicated `SECRET_ENCRYPTION_KEY` in production, and set `NODE_ENV=production`.
- If a secret is ever committed, **rotate it** — removing it from the current file does not remove it from Git history.
- Do not place real secrets, internal URLs, private contact details, or production credentials in documentation.

---

## Contribution Guidelines

- Create a feature branch off the main branch for your changes.
- Keep changes focused; do not commit secrets or `.env` files.
- Match the existing code style and conventions.
- Update relevant documentation when behavior changes.
- Open a pull request describing the change and its rationale. CI must pass before merging.

---

## License

Licensed under **ISC** (see `server/package.json`). If a different license applies to this repository, replace this section accordingly. *(License placeholder — confirm with the maintainers.)*

---

## Maintainer

Maintained by the **EMB Region III — ESWMP** project team. For access, deployment, or support, contact the project maintainers through your organization's approved channels.

> Contact details are intentionally omitted from this public document. Use approved internal channels rather than personal contact information.
