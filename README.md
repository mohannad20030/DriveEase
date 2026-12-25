# 🚗 DriveEase

A car rental website for customers and companies in Lebanon. Customers book cars online, and admins manage every rental from one dashboard.

## ✨ Features

**👤 Customers**

- 🔎 Search and filter cars by price, category, seats and more
- 📅 See the free dates and book one or several cars
- 🪪 Upload documents to get verified
- 💳 Pay by card (demo), cash on pickup or bank transfer
- 🔔 Get notifications about bookings, documents and payments
- 🤖 Ask the AI assistant for help choosing a car

**🏢 Companies**

- 👥 Accept members and see who can drive
- 🚙 Book cars and choose the drivers

**🛠️ Admins**

- ✅ Approve bookings and check documents
- 🔑 Hand over cars after the payment, and mark them as returned
- 🔧 Manage cars, categories, features and maintenance
- 📊 See reports, payments, invoices and activity logs

## 🧰 Built with

| Part | Tools |
| --- | --- |
| 🎨 Frontend | React, TypeScript, Vite, React Router |
| ⚙️ Backend | Node.js, Express, TypeScript, Zod |
| 🗄️ Database | PostgreSQL on Neon |
| 🔒 Security | Argon2 passwords, JWT logins, user roles, limits on login attempts |
| 🧪 Tests | Vitest, Supertest, Testing Library |

## 🚀 Start the project

You need [Node.js](https://nodejs.org) 22 or newer.

### 1️⃣ Download it

```
git clone https://github.com/mohannad20030/DriveEase.git
cd DriveEase
```

### 2️⃣ Start the backend

Copy `backend/.env.example` to `backend/.env` and fill in the values. The [backend README](backend/README.md) explains each one.

```
cd backend
npm install
npm run dev
```

### 3️⃣ Start the frontend

Copy `.env.example` to `.env`, then open a second terminal in the main folder:

```
npm install
npm run dev
```

🎉 Open http://localhost:5173 in your browser.

> ⚠️ Never push a `.env` file to GitHub. It holds passwords and keys.

## 📁 Folders

```
DriveEase
├── src                 the website (React)
│   ├── api             calls to the backend
│   ├── components      reusable parts, such as buttons and tables
│   ├── pages           public, customer and admin pages
│   ├── hooks           shared React logic
│   └── types           TypeScript types
└── backend             the API (Express)
    ├── scripts         create the admin, the example cars and the tables
    └── src             one folder for each feature
```

## 🔄 How a rental works

1. 📝 The customer sends a request, and the car is held for 24 hours.
2. ✅ The admin approves or rejects it.
3. 💳 The customer pays.
4. 🔑 The admin hands over the car.
5. 🏁 The car comes back, and the booking is completed.

## 🧪 Run the tests

```
npm test
cd backend
npm test
```

## 🌿 How we work

- `main` is the stable version, and `dev` is where we join our work.
- Every change gets its own branch and a pull request to `dev`.
- We plan and follow our tasks in Jira.
