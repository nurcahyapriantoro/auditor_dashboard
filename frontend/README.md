# ACC Frontend (Next.js 14)

Professional, clean, and corporate UI for Audit Command Center.

## Prerequisites
- Node.js 18+
- Backend running at `http://localhost:8000`

## Setup
```powershell
cd e:\Cahyo\AuditorDashboard\frontend
npm install
```

Create `.env.local`:
```
NEXT_PUBLIC_API_BASE=http://localhost:8000

# Optional: enable auth UX + route gating
NEXT_PUBLIC_AUTH_ENABLED=false
```

## Run
```powershell
npm run dev
```

## Optional: shadcn/ui setup
To use generated shadcn/ui components with Radix, initialize the project:
```powershell
npx shadcn-ui@latest init
npx shadcn-ui@latest add button card badge toast
```
We already ship Tailwind-based equivalents in `components/ui/`, but you can replace them with shadcn-generated components if preferred.

## Pages
- `/` Redirects to `/login` (default landing).
- `/dashboard` Dashboard: Stats cards, Aging donut, Directorate bar.
- `/upload`: Central card with drag/drop upload, progress bar, success/error message.
- `/findings`: Filter bar, data table with badges, pagination, shows aging days.
- `/login`: Admin login page (used when auth is enabled).

## Styling
- Tailwind CSS with Pertamina-inspired corporate theme (navy, white, soft gray).
- Components are simple and clean, with shadow, rounded borders, and readable text.
