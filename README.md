# Gather — Event Ticket Booking

Gather is a full-stack event discovery and ticket booking app. Browse upcoming events, search by name or venue, filter by date and price, book tickets, and manage cancellations. Administrators can publish and maintain event listings.

![Gather home page](./screenshots/gather-home.png)

## Stack

- **Frontend:** React, Vite, Tailwind CSS, Axios, Lucide icons
- **API:** Node.js, Express
- **Database:** MongoDB with Mongoose
- **Authentication:** bcrypt password hashing and signed JWT bearer tokens
- **Tests:** Jest, Supertest, MongoDB Memory Server (test database only)

## Features

- Register and log in; credentials are stored as bcrypt hashes.
- Browse upcoming events and search by event name or venue, category, date range, and price range.
- Book one or more tickets; available inventory is decremented atomically, and booking totals use the ticket price at the time of booking.
- View personal bookings and cancel a confirmed booking before the event starts. Cancellation returns its seats to inventory.
- Admin-only event creation, editing, deletion, and seat additions.
- Unique event codes, input validation, clear API errors, responsive layouts, and mobile-friendly booking controls.
- Admin registration is an explicit option. Local development can allow key-free admin signup with `ALLOW_PUBLIC_ADMIN_REGISTRATION=true`; the API only honors this setting in development/test environments. Production always requires the private `ADMIN_REGISTRATION_KEY`. Regular registrations never receive admin privileges.

## Run locally

Requirements: Node.js 20.19 or later, npm, and a running MongoDB server.

1. Copy `backend/.env.example` to `backend/.env`. Set `MONGODB_URI`, a private random `JWT_SECRET`, and `ADMIN_EMAIL`/`ADMIN_PASSWORD` for the optional bootstrap account. The example sets `NODE_ENV=development` and enables key-free admin registration only there; production must set `NODE_ENV=production` and use a private `ADMIN_REGISTRATION_KEY`.
2. Install and start the API:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

   The API listens on `http://localhost:5000` by default. `npm start` starts it without the development file watcher.

3. In a second terminal, install and start the SPA:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The frontend API base defaults to `http://localhost:5000/api`; set `VITE_API_URL` in `frontend/.env` to override it.

4. To register as an administrator locally, choose **Register as administrator** in the registration form. Local Vite development hides the key field; the backend permits this only with `ALLOW_PUBLIC_ADMIN_REGISTRATION=true` and a development/test `NODE_ENV`. In production, the registration form requires the backend's `ADMIN_REGISTRATION_KEY`; keep it private and share it only with trusted administrators. Regular users should leave the option unchecked.

   Or bootstrap/update the account in `ADMIN_EMAIL` directly with the password in `ADMIN_PASSWORD`:

   ```powershell
   cd backend
   npm run create-admin
   ```

   Register a separate regular account to exercise customer booking flows. Administrator-only controls appear under **Manage events** after an administrator signs in.

## API overview

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create an account and receive a token |
| POST | `/api/auth/login` | Public | Sign in and receive a token |
| GET | `/api/events` | Public | List upcoming events |
| GET | `/api/events/search` | Public | Search with `q`, `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` |
| POST | `/api/events` | Admin | Create an event |
| PUT | `/api/events/:id` | Admin | Update event details |
| DELETE | `/api/events/:id` | Admin | Delete an event |
| POST | `/api/events/:id/book` | Signed-in user | Book `{ "tickets": 2 }` |
| POST | `/api/events/:id/add-seats` | Admin | Add `{ "seats": 50 }` |
| GET | `/api/bookings/me` | Signed-in user | List the caller's bookings |
| POST | `/api/bookings/:id/cancel` | Booking owner | Cancel a booking before the event starts |

Send protected requests with `Authorization: Bearer <token>`. Event creation requires `code`, `name`, `venue`, `category`, `date`, `price`, and `seatsAvailable`. Valid categories are `concert`, `conference`, `sports`, `theatre`, `festival`, and `other`.

## Tests and checks

Run backend tests and frontend checks from their respective directories:

```powershell
cd backend
npm test

cd ..\frontend
npm run lint
npm run build
```

The backend tests cover authentication and core event/booking rules, using MongoDB Memory Server for an isolated test database. **Current environment report:** frontend ESLint and production build pass. The backend Jest suite could not complete here because Windows Application Control blocked execution of the MongoDB test binary (`spawn UNKNOWN` / “An Application Control policy has blocked this file”). Run `npm test` on a machine where MongoDB binaries are permitted to obtain the backend test report.

## Screenshots

- [Gather home page](./screenshots/gather-home.png)

The event list is empty until an administrator creates events.

## My AI Usage

- **Tool:** GitHub Copilot (Copilot SDK in VS Code).
- **How I used it:** I used the assistant to inspect the starter project, implement the REST API and React interface, add backend business-rule tests, and check the frontend with its build and linter. I reviewed the generated changes and used the available test output to identify environment-specific validation blockers.
- **Reflection:** AI accelerated scaffolding and helped connect the API and UI workflows. I still needed to review authorization boundaries, inventory updates, validation behavior, and whether the checks actually ran; the MongoDB executable restriction is documented rather than reported as a passing test.

### AI chat history

The Copilot SDK interface used for this work does not provide a session export tool in this environment. Before submitting, add the complete, unedited Copilot session export to `prompts/` (or a public share link) so the assessment includes the required original conversation history. Do not treat this README description as a substitute for that transcript.
