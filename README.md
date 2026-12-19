# WorkSphere

**Enterprise project and workforce management platform**

WorkSphere is a MERN application that connects organizational administration, project planning, task execution and role-based reporting in a single workspace. It was developed for the Frigga Cloud Software Developer Intern practical assessment.

## Features

- **Authentication:** administrator-provisioned accounts, password hashing, JWT-based sessions using HttpOnly cookies, protected routes and login rate limiting.
- **Organization management:** users, departments, teams, manager assignments and employee memberships.
- **Project management:** project creation, ownership, priority, lifecycle status, deadlines and derived task completion progress.
- **Task management:** employee assignments, priorities, deadlines, blocked reasons, review and approval, list views and Kanban board.
- **Dashboards:** live MongoDB-backed metrics, scoped to the authenticated role, including project progress, workload, reviews and deadlines where applicable.
- **Demo initialization:** repeatable development-only seed with persistent records and privately generated credentials.

## Screenshots

| Admin dashboard | Manager dashboard |
| --- | --- |
| ![Admin dashboard](docs/screenshots/admin-dashboard.png) | ![Manager dashboard](docs/screenshots/manager-dashboard.png) |
| **Employee dashboard** | **Kanban board** |
| ![Employee dashboard](docs/screenshots/employee-dashboard.png) | ![Kanban board](docs/screenshots/kanban-board.png) |

<details>
<summary>More application screenshots</summary>

### Sign in
![Login](docs/screenshots/login.png)

### User directory
![User directory](docs/screenshots/user-directory.png)

### Project details
![Project details](docs/screenshots/project-details.png)

### Task management
![Task management](docs/screenshots/task-management.png)

### My tasks
![My tasks](docs/screenshots/my-tasks.png)

</details>

## Roles and permissions

| Capability | Admin | Manager | Employee |
| --- | --- | --- | --- |
| Provision accounts and manage organization | Yes | Scoped reads | Scoped reads |
| Manage projects | Organization-wide | Authorized projects | Read authorized team projects |
| Create and assign tasks | Yes | Authorized projects | No |
| Update task execution status | Authorized lifecycle actions | Authorized lifecycle actions | Own assigned tasks |
| Approve submitted work | Authorized lifecycle actions | Authorized projects | No |
| Dashboard | Organization-wide | Authorized project scope | Personal task scope |

Authorization is enforced on the server, not solely by hiding frontend controls.

## Technology and architecture

React, Vite, React Router and CSS power the frontend. Node.js, Express, Mongoose and MongoDB power the backend. Zod validates requests; bcryptjs hashes passwords; JWT, HttpOnly cookies, Helmet, CORS and rate limiting support authentication and security. Tests use the existing backend test suite and Vitest-based frontend suite.

```mermaid
flowchart LR
    U[Browser / React] -->|REST API + session cookie| A[Express API]
    A --> M[Authentication and validation middleware]
    M --> C[Controllers]
    C --> S[Business services]
    S --> D[(MongoDB replica set)]
```

```text
WorkSphere/
├── docs/screenshots/
├── worksphere/
│   ├── client/
│   │   └── src/
│   │       ├── auth/
│   │       ├── components/
│   │       └── pages/
│   └── server/
│       ├── scripts/
│       │   └── seedDemo.js
│       ├── src/
│       │   ├── controllers/
│       │   ├── middleware/
│       │   ├── models/
│       │   ├── routes/
│       │   └── services/
│       └── test/
└── README.md
```

## Local setup

### 1. Prerequisites

Install Git, Node.js (22.x recommended; developed with 22.14.0), npm, MongoDB Community Server and mongosh. The application uses MongoDB transactions, so a replica set is required even for local development.

For a fresh local MongoDB installation, configure the MongoDB server with the following setting in its configuration file, then restart the MongoDB service. Keep the server bound to loopback for local development.

```yaml
replication:
  replSetName: rs0
```

From a terminal with `mongosh` on PATH, connect to the local server and initialize the replica set **only if it has not already been initialized**:

```javascript
// Run inside mongosh, not PowerShell.
rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })
```

Use `rs.status()` in mongosh to confirm the member becomes PRIMARY. Do not reinitialize an existing replica set or change a production database. See [MongoDB replica set documentation](https://www.mongodb.com/docs/manual/tutorial/deploy-replica-set/) for platform-specific setup.

### 2. Clone and install

Run from the parent directory where you want to clone the repository:

```powershell
git clone https://github.com/VaidehiAtram/WorkSphere.git
cd WorkSphere
npm --prefix worksphere/server ci
npm --prefix worksphere/client ci
```

### 3. Configure the backend

From the repository root:

```powershell
Copy-Item worksphere/server/.env.example worksphere/server/.env
```

Edit `worksphere/server/.env` locally. Use the example file as the authoritative configuration reference. A typical local configuration is:

```dotenv
MONGO_URI=mongodb://localhost:27017/worksphere?replicaSet=rs0
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
ADMIN_NAME=Demo Administrator
ADMIN_EMAIL=admin@example.test
ADMIN_PASSWORD=REPLACE_WITH_A_STRONG_PASSWORD
```

Generate a random JWT secret locally (from the repository root):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Replace the placeholders with your own values. Never commit `.env` or share the generated secret. The frontend and backend origins must match the configured local URLs; production frontend API configuration requires HTTPS.

### 4. Bootstrap the administrator and demo data

From the repository root:

```powershell
npm --prefix worksphere/server run bootstrap:admin
npm --prefix worksphere/server run seed:demo
```

Bootstrap creates the initial administrator only when one does not already exist. If an administrator already exists, use that account rather than trying to recreate it.

The seed is intended only for the local development `worksphere` database. It creates four departments, four teams, four managers, sixteen employees, eight projects and forty tasks (76 demo records), preserving existing data. Re-running it with the matching credentials file reuses the records instead of duplicating them.

The seed prints the private credentials CSV location. Open that file locally to obtain manager and employee login details. Do not commit or publish it. The CSV does not contain the existing administrator's credentials. On the original Windows development machine it was written under the user's local AppData WorkSphere directory. If credentials are missing or conflict with existing demo accounts, the seed is designed to abort rather than reset passwords.

### 5. Run the application

Open two terminals from the repository root.

**Backend:**

```powershell
npm --prefix worksphere/server run dev
```

**Frontend:**

```powershell
npm --prefix worksphere/client run dev
```

- Frontend: http://localhost:5173/
- Backend health: http://localhost:5000/api/v1/health

## Reviewer walkthrough

1. Sign in as the administrator. Inspect the organization dashboard, users, departments and teams. Create or select a department with an active manager and employee team.
2. Sign out and sign in as the corresponding manager using the private demo CSV. Create a project for the authorized team and assign a task to an eligible employee.
3. Sign in as that employee. Open My Tasks, start the assigned task and submit it for review (`To Do → In Progress → In Review`).
4. Sign in as the manager. Review the submitted task and approve it as `Done`.
5. Refresh the project details, task list or Kanban board and dashboard to confirm the status persists and progress updates.

Employees submit work for review; they do not approve their own tasks. This separation is intentional.

## API overview

All paths below are relative to `/api/v1`. Protected endpoints require an authenticated session and appropriate role/object permissions.

| Resource | Representative endpoints |
| --- | --- |
| Health | `GET /health` |
| Authentication | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Users | `GET /users`, `POST /users`, `GET /users/me`, `PATCH /users/:id/status` |
| Departments | `GET /departments`, `POST /departments`, `PATCH /departments/:id` |
| Teams | `GET /teams`, `POST /teams`, `PUT /teams/:id/manager`, `POST /teams/:id/members` |
| Projects | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id/status` |
| Tasks | `GET /tasks`, `GET /tasks/my`, `POST /tasks`, `PATCH /tasks/:id/assignment`, `PATCH /tasks/:id/status` |
| Dashboard | `GET /dashboard` |

Directory endpoints support relevant search, filtering and pagination. Archived records and role scopes are handled by backend business rules.

## Testing and verification

Run from the repository root:

```powershell
npm --prefix worksphere/server test
npm --prefix worksphere/client test
npm --prefix worksphere/client run lint
npm --prefix worksphere/client run build
```

Development verification recorded before final release:

| Check | Result |
| --- | --- |
| Backend tests (including seed tests) | 52 passed |
| Frontend tests (dashboard implementation) | 23 passed |
| Frontend lint | Successful exit; one existing warning |
| Frontend production build | Passed |
| First demo seed execution | 76 records created |
| Second demo seed execution | No new records |
| Seed relationship, sample login and dashboard checks | Passed |
| Manual browser smoke testing | Completed by developer |

## Code0 usage reflection

Code0 was used as an AI-assisted engineering workspace throughout development. Implementation plans were reviewed before approval, and results were checked through tests, Git inspection and browser workflows rather than accepting generated code without verification.

| Activity | Code0 contribution | Independent verification and outcome |
| --- | --- | --- |
| Authentication and authorization | Helped implement account provisioning, session handling, role protection and automated tests. | Configured local environment, bootstrapped the admin, tested login and reviewed changes before committing. |
| Express 5 request validation bug | Investigated a directory API failure caused by assigning to getter-only `req.query`; helped move parsed query data to `req.validatedQuery` and add HTTP regression coverage. | Observed the failing browser workflow, checked the backend error and manually confirmed directory loading and department creation after the repair. |
| MongoDB transaction conflict | Identified concurrent session-bound reference queries behind a project creation HTTP 500 (MongoDB error 117); helped serialize transaction queries and add a regression test. | Inspected the browser Network response and backend stack trace, reviewed the repair, then verified project creation, task assignment, employee review submission and manager approval in the browser. |

## Security and known limitations

- Local development is the verified deployment target; production hosting, distributed rate limiting and production database hardening are outside this submission.
- Login rate limiting is in-memory. A local restart resets its counter; this is not a distributed production security solution.
- JWT logout clears the session cookie; immediate revocation of an independently copied access token is not implemented.
- MongoDB transactions require a replica set. A standalone server is insufficient for transaction-dependent operations.
- Kanban uses status controls rather than drag-and-drop. Comments, attachments and notifications are outside the delivered scope.
- A directory search interaction may require applying filters explicitly. One existing React lint warning in `TaskDirectoryPage.jsx` remains.
- Automated and manual checks cover the demonstrated workflows; exhaustive concurrency, load and security testing has not been performed.
- Demo data and credentials are local. Reviewers must initialize their own database; the Git repository does not contain a database dump or private passwords.

## Author

Vaidehi Atram — Software Developer Intern assessment submission.
