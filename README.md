# 🚗 DriveEase

A car rental website for customers and companies in Lebanon. Customers book cars online, and admins manage every rental from one dashboard.

**🌐 Live website: https://driveease-lb.onrender.com**

> ⏳ The first visit can take about a minute, because the free server sleeps when nobody uses it.

## ✨ Features

**👤 Customers**

- 🔎 Search and filter cars by price, category, seats and more
- 📅 See the free dates and book one or several cars
- 🚚 Pick up the car at the office or get it delivered
- 🪪 Upload documents to get verified
- 💳 Pay by card (demo), cash on pickup or bank transfer
- 🔔 Get notifications about bookings, documents and payments
- ❤️ Save favorite cars
- ⭐ Rate and review a car after returning it
- 🤖 Ask the AI assistant for help choosing a car

**🏢 Companies**

- ✉️ Invite members by email and see who can drive
- 🚙 Book cars and choose a driver for each one

**🛠️ Admins**

- ✅ Approve bookings and check documents
- 🔑 Hand over cars after the payment, and mark them as returned
- 🔧 Manage cars, categories, features, deliveries and maintenance
- 📊 See reports, payments, invoices and activity logs

## 🧰 Built with

| Part | Tools |
| --- | --- |
| 🎨 Frontend | React, TypeScript, Vite, React Router, Anime.js |
| ⚙️ Backend | Node.js, Express, TypeScript, Zod |
| 🗄️ Database | PostgreSQL on Neon |
| 🔒 Security | Argon2 passwords, JWT logins in HttpOnly cookies, user roles, limits on login attempts |
| 🧪 Tests | Vitest, Supertest, Testing Library |
| ☁️ Hosting | Render |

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
│   ├── context         shared data, such as the logged-in user and favorites
│   ├── hooks           shared React logic
│   └── types           TypeScript types
└── backend             the API (Express)
    ├── scripts         create the admin,
