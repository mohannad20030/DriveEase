/**
 * SCRUM-40: tests for logging in, logging out, token expiry and role-based access,
 * without a database (the repository is replaced by fakes).
 */
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loginTokenFrom, makeUser, TEST_JWT_SECRET } from "./testUtils.js";

vi.mock("../activityLogs/activityLogRepository.js", () => ({ insertActivityLog: vi.fn() }));
vi.mock("./authRepository.js", () => ({
  findPublicUserById: vi.fn(),
  findAuthUserById: vi.fn(),
  createCustomerWithProfile: vi.fn(),
  createPasswordResetToken: vi.fn(),
  consumeResetTokenAndUpdatePassword: vi.fn(),
}));
vi.mock("./credentialsRepository.js", () => ({
  findLoginCredentials: vi.fn(),
  findPasswordResetTarget: vi.fn(),
  saveCredentials: vi.fn(),
  updatePasswordHash: vi.fn(),
}));
vi.mock("../utils/mailer.js", () => ({ sendPasswordResetEmail: vi.fn() }));

import { app } from "../app.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, requireActiveCustomer } from "../middleware/authorize.js";
import { errorHandler } from "../middleware/errorHandler.js";
import type { AccountStatus, PublicUser, SystemRole } from "../types/auth.js";
import { signAccessToken, verifyAccessToken } from "../utils/jwt.js";
import { hashPassword } from "../utils/password.js";
import * as repository from "./authRepository.js";
import * as credentialsRepository from "./credentialsRepository.js";

const repo = vi.mocked(repository);
const credentials = vi.mocked(credentialsRepository);
const PASSWORD = "Secret123";
let passwordHash: string;

/** Makes the fake database hold this user, with the password "Secret123". */
function storeUser(user: PublicUser) {
  credentials.findLoginCredentials.mockResolvedValue({ id: user.id, passwordHash, accountStatus: user.accountStatus });
  repo.findPublicUserById.mockImplementation(async (id) => (id === user.id ? user : null));
  repo.findAuthUserById.mockImplementation(async (id) =>
    id === user.id ? { id: user.id, role: user.role, accountStatus: user.accountStatus } : null
  );
}

const tokenFor = (id: number, role: SystemRole = "Customer") => signAccessToken({ sub: String(id), role });
const login = (body: object) => request(app).post("/api/auth/login").send(body);

/** A tiny app with admin-only and customer-only routes, to test the role guards. */
const guarded = express();
guarded.get("/admin-only", authenticate, authorize("Admin"), (_req, res) => {
  res.json({ ok: true });
});
guarded.get("/customers-only", authenticate, requireActiveCustomer, (_req, res) => {
  res.json({ ok: true });
});
guarded.get("/anyone-logged-in", authenticate, authorize("Admin", "Customer"), (req, res) => {
  res.json({ user: req.user });
});
guarded.use(errorHandler);

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", TEST_JWT_SECRET);
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("JWT_EXPIRES_IN", "1d");
  storeUser(makeUser());
});

describe("POST /api/auth/login", () => {
  it("logs in with the right email and password: 200, a login cookie and the user", async () => {
    const res = await login({ email: "sara@example.com", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(makeUser());
    expect(verifyAccessToken(loginTokenFrom(res))).toMatchObject({ sub: "7", role: "Customer" });
  });

  it("puts the user's role in the token, so an admin goes to the admin dashboard", async () => {
    storeUser(makeUser({ id: 1, role: "Admin", customerType: null }));

    const res = await login({ email: "admin@driveease.com", password: PASSWORD });

    expect(res.body.user.role).toBe("Admin");
    expect(verifyAccessToken(loginTokenFrom(res))).toMatchObject({ sub: "1", role: "Admin" });
  });

  it("finds the account whatever capitals or spaces the email has", async () => {
    await login({ email: "  SARA@Example.com ", password: PASSWORD });

    expect(credentials.findLoginCredentials).toHaveBeenCalledWith("sara@example.com");
  });

  it("never sends the password hash back", async () => {
    const res = await login({ email: "sara@example.com", password: PASSWORD });

    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(res.body)).not.toContain("argon2");
  });

  it("sets an httpOnly cookie that lasts as long as the token", async () => {
    const res = await login({ email: "sara@example.com", password: PASSWORD });

    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toContain("access_token=");
    expect(res.body).not.toHaveProperty("token");
    expect(cookie).toMatch(/HttpOnly/i);
    const maxAge = Number(/Max-Age=(\d+)/i.exec(cookie)?.[1]);
    expect(maxAge).toBeGreaterThan(24 * 60 * 60 - 60);
    expect(maxAge).toBeLessThanOrEqual(24 * 60 * 60);
  });

  it("refuses a wrong password with 401 and a vague message", async () => {
    const res = await login({ email: "sara@example.com", password: "Wrong1234" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Incorrect email or password." });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("reads the profile only after the password was right", async () => {
    await login({ email: "sara@example.com", password: "Wrong1234" });
    expect(repo.findPublicUserById).not.toHaveBeenCalled();

    await login({ email: "sara@example.com", password: PASSWORD });
    expect(repo.findPublicUserById).toHaveBeenCalledWith(7);
  });

  it("gives an unknown email the same answer as a wrong password", async () => {
    credentials.findLoginCredentials.mockResolvedValue(null);

    const res = await login({ email: "nobody@example.com", password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Incorrect email or password." });
  });

  it.each<AccountStatus>(["Suspended", "Deactivated"])("refuses a %s account with 403", async (status) => {
    storeUser(makeUser({ accountStatus: status }));

    const res = await login({ email: "sara@example.com", password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe(`This account is ${status.toLowerCase()}. Contact support.`);
    expect(res.body).not.toHaveProperty("token");
  });

  it("doesn't reveal a suspended account to someone with the wrong password", async () => {
    storeUser(makeUser({ accountStatus: "Suspended" }));

    const res = await login({ email: "sara@example.com", password: "Wrong1234" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Incorrect email or password." });
  });

  it("lets a Pending account log in, so it can upload its documents", async () => {
    storeUser(makeUser({ accountStatus: "Pending" }));

    expect((await login({ email: "sara@example.com", password: PASSWORD })).status).toBe(200);
  });

  it.each([
    [{ password: PASSWORD }, "email", "Email is required."],
    [{ email: "nope", password: PASSWORD }, "email", "Enter a valid email address."],
    [{ email: "sara@example.com" }, "password", "Password is required."],
    [{ email: "sara@example.com", password: "" }, "password", "Password is required."],
  ])("rejects %j with 400", async (body, field, message) => {
    const res = await login(body);

    expect(res.status).toBe(400);
    expect(res.body.details[field]).toBe(message);
    expect(credentials.findLoginCredentials).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/logout", () => {
  it("clears the login cookie", async () => {
    const res = await request(app).post("/api/auth/logout");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Logged out successfully." });
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/^access_token=;/);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it("works even when nobody is logged in", async () => {
    expect((await request(app).post("/api/auth/logout")).status).toBe(200);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the logged-in user from a Bearer token", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenFor(7)}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(makeUser());
  });

  it("returns the logged-in user from the cookie", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", `access_token=${tokenFor(7)}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(7);
  });

  it("logs in, then uses the cookie (the whole flow)", async () => {
    const loggedIn = await login({ email: "sara@example.com", password: PASSWORD });

    const res = await request(app).get("/api/auth/me").set("Cookie", `access_token=${loginTokenFrom(loggedIn)}`);

    expect(res.body.email).toBe("sara@example.com");
  });

  it("answers 401 without a token", async () => {
    const res = await request(app).get("/api/auth/me");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Please log in to continue." });
  });
});

describe("tokens", () => {
  const me = (token: string) => request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
  const expired = "Your session has expired. Please log in again.";

  it("refuses an expired token (401)", async () => {
    const token = jwt.sign({ sub: "7", role: "Customer" }, TEST_JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: -10,
    });

    const res = await me(token);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: expired });
  });

  it("uses JWT_EXPIRES_IN for how long tokens last", async () => {
    vi.stubEnv("JWT_EXPIRES_IN", "2h");
    const { iat, exp } = verifyAccessToken(tokenFor(7));

    expect(exp! - iat!).toBe(2 * 60 * 60);
  });

  it("accepts a token until it expires, then refuses it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.stubEnv("JWT_EXPIRES_IN", "15m");
      const token = tokenFor(7);

      vi.advanceTimersByTime(14 * 60 * 1000);
      expect((await me(token)).status).toBe(200);

      vi.advanceTimersByTime(2 * 60 * 1000);
      expect((await me(token)).status).toBe(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses a token signed with another secret", async () => {
    const forged = jwt.sign({ sub: "7", role: "Admin" }, "someone-elses-secret", { algorithm: "HS256" });

    expect((await me(forged)).status).toBe(401);
  });

  it("refuses a token whose contents were changed", async () => {
    const [header, , signature] = tokenFor(7).split(".");
    const changed = Buffer.from(JSON.stringify({ sub: "1", role: "Admin" })).toString("base64url");

    expect((await me(`${header}.${changed}.${signature}`)).status).toBe(401);
  });

  it("refuses an unsigned token (alg none)", async () => {
    const unsigned = jwt.sign({ sub: "7", role: "Admin" }, "", { algorithm: "none" });

    expect((await me(unsigned)).status).toBe(401);
  });

  it.each(["", "not.a.token", "abc"])("refuses the nonsense token %j", async (token) => {
    expect((await me(token)).status).toBe(401);
  });

  it("refuses a token whose account was deleted", async () => {
    expect((await me(tokenFor(999))).status).toBe(401);
  });

  it.each<AccountStatus>(["Suspended", "Deactivated"])(
    "stops a token working once its account is %s",
    async (status) => {
      storeUser(makeUser({ accountStatus: status }));

      const res = await me(tokenFor(7));

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "This account can no longer be used. Contact support." });
    }
  );

  it("refuses every token when JWT_SECRET is missing, instead of signing with no secret", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("JWT_SECRET", undefined);
    vi.stubEnv("JWT_ACCESS_SECRET", undefined);
    try {
      expect(() => tokenFor(7)).toThrow("JWT_SECRET must be set");
      expect((await login({ email: "sara@example.com", password: PASSWORD })).status).toBe(500);
    } finally {
      vi.stubEnv("JWT_SECRET", TEST_JWT_SECRET);
    }
  });
});

describe("role-based access", () => {
  const get = (path: string, token?: string) => {
    const req = request(guarded).get(path);
    return token ? req.set("Authorization", `Bearer ${token}`) : req;
  };

  it("lets an admin into an admin-only route", async () => {
    storeUser(makeUser({ id: 1, role: "Admin", customerType: null }));

    expect((await get("/admin-only", tokenFor(1, "Admin"))).status).toBe(200);
  });

  it("keeps a customer out of an admin-only route (403)", async () => {
    const res = await get("/admin-only", tokenFor(7));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "You don't have permission to do this." });
  });

  it("asks for a login before checking the role (401, not 403)", async () => {
    expect((await get("/admin-only")).status).toBe(401);
  });

  it("trusts the role in the database, not the one written in the token", async () => {
    // The token claims Admin, but the account is a customer.
    expect((await get("/admin-only", tokenFor(7, "Admin"))).status).toBe(403);
  });

  it("applies a role change at once, without logging in again", async () => {
    const oldCustomerToken = tokenFor(7);
    storeUser(makeUser({ role: "Admin" }));

    expect((await get("/admin-only", oldCustomerToken)).status).toBe(200);
  });

  it("lets an active customer into a customers-only route", async () => {
    expect((await get("/customers-only", tokenFor(7))).status).toBe(200);
  });

  it("keeps an admin out of a customers-only route (403)", async () => {
    storeUser(makeUser({ id: 1, role: "Admin", customerType: null }));

    const res = await get("/customers-only", tokenFor(1, "Admin"));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Only customers can do this." });
  });

  it("keeps a Pending customer out of a customers-only route (403)", async () => {
    storeUser(makeUser({ accountStatus: "Pending" }));

    const res = await get("/customers-only", tokenFor(7));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Your account must be active to do this." });
  });

  it("puts the logged-in user on the request for the next handler", async () => {
    const res = await get("/anyone-logged-in", tokenFor(7));

    expect(res.body.user).toEqual({ id: 7, role: "Customer", accountStatus: "Active" });
  });
});
