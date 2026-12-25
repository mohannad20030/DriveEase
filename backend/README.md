# DriveEase backend

The API of DriveEase, a car rental website. It is built with Node.js, Express, TypeScript and PostgreSQL.

## Start the project

You need [Node.js](https://nodejs.org) 22 or newer, and a PostgreSQL database.

1. Install the packages:

   ```
   cd backend
   npm install
   ```

2. Copy `.env.example` to a new file named `.env`, and fill in the values below. Never push `.env` to GitHub.

3. Start the API:

   ```
   npm run dev
   ```

The API runs on http://localhost:3000. Open http://localhost:3000/health to check it.

### The values in `.env`

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | The link to the database. Ask the team for it privately. |
| `JWT_SECRET` | A long random text that protects the logins. |
| `CORS_ORIGIN`, `FRONTEND_URL` | The address of the website, `http://localhost:5173` on your computer. |
| `SMTP_...`, `MAIL_FROM` | The email account that sends the reset password emails. |
| `OPENROUTER_API_KEY` | The key of the AI assistant. |

Without the email and AI values, everything works except the reset password emails and the assistant.

## Create a new database

You only need this for an empty database. The team database is ready.

1. Run `src/db/schema.sql` in the database. It creates all the tables.
2. Add `ADMIN_PASSWORD=your-password` (8 characters or more) to `.env`, then create the admin and the example cars:

   ```
   npm run seed:admin
   npm run seed:cars
   ```

   The email of the admin is `admin@driveease.com`. Add `ADMIN_EMAIL` to `.env` to use another one.

## Change the database

1. Add a new file to `src/db/migrations` with the next number, for example `013_add_car_color.sql`.
2. Make the same change in `src/db/schema.sql`.
3. After the team agrees, run the new file once in the team database.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the API and restarts it after every change |
| `npm test` | Runs the tests that need no database |
| `npm run build` | Checks the types and creates the `dist` folder |
| `npm start` | Starts the built API |

### Tests with a real database

Files that end with `.db.test.ts` are skipped until you give them a test database. **These tests delete all the data**, so use an empty database on your own computer, with a name that ends with `_test`. Never use the team database.

Add these lines to `.env`, then run `npm test`:

```
TEST_DATABASE_URL=postgresql://postgres:your-password@localhost:5432/driveease_test
CONFIRM_DISPOSABLE_LOCAL_TEST_DATABASE=yes
```

## How the code is organized

Every feature has its own folder in `src`, such as `cars`, `bookings` and `payments`. A request goes through these files in order:

| File | Its job |
| --- | --- |
| `...Routes.ts` | Connects a URL to a function, and checks who may use it |
| `...Controller.ts` | Reads the request and sends the answer |
| `...Validation.ts` | Checks the values that the user sent |
| `...Service.ts` | Holds the rules, for example "pay before you get the car" |
| `...Repository.ts` | Talks to the database |

The shared code is in these folders:

- `middleware`: the login check, file uploads and errors
- `utils`: small helper functions
- `db`: the database connection, the tables and the migrations

## The life of a booking

1. The customer sends a request. The car is held for 24 hours.
2. The admin approves or rejects it.
3. The customer pays.
4. The admin hands over the car, and later marks it as returned.
