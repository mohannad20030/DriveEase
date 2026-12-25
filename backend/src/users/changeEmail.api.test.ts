import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../auth/authRepository.js", () => ({
  findAuthUserById: vi.fn(),
  findPublicUserById: vi.fn(),
  createCustomerWithProfile: vi.fn(),
  createPasswordResetToken: vi.fn(),
  consumeResetTokenAndUpdatePassword: vi.fn(),
}));
vi.mock("../auth/credentialsRepository.js", () => ({
  findLoginCredentials: vi.fn(),
  findPasswordResetTarget: vi.fn(),
  saveCredentials: vi.fn(),
  updatePasswordHash: vi.fn(),
  findPasswordHashByUserId: vi.fn(),
  changePasswordHash: vi.fn(),
  changeEmail: vi.fn(),
}));

import { app } from "../app.js";
import * as authRepository from "../auth/authRepository.js";
import * as credentialsRepository from "../auth/credentialsRepository.js";
import { findTestUser, loginTokenFor, makeUser, TEST_CUSTOMER, TEST_JWT_SECRET } from "../auth/testUtils.js";
import { hashPassword } from "../utils/password.js";

const authRepo = vi.mocked(authRepository);
const credentials = vi.mocked(credentialsRepository);

const CURRENT_PASSWORD = "OldSecret1";
let currentPasswordHash: string;

function changeEmail(body: object) {
  return request(app)
    .patch("/api/users/me/email")
    .set("Authorization", `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
    .send(body);
}

beforeAll(async () => {
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  currentPasswordHash = await hashPassword(CURRENT_PASSWORD);
});

beforeEach(() => {
  vi.resetAllMocks();
  authRepo.findAuthUserById.mockImplementation(findTestUser);
  authRepo.findPublicUserById.mockResolvedValue(makeUser());
  credentials.findPasswordHashByUserId.mockResolvedValue(currentPasswordHash);
});

describe("PATCH /api/users/me/email", () => {
  it("changes the email, saves it in lowercase and clears the login cookie", async () => {
    const res = await changeEmail({ newEmail: " Sara.New@Example.com ", currentPassword: CURRENT_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Email changed. Please log in again." });
    expect(credentials.changeEmail).toHaveBeenCalledWith(TEST_CUSTOMER.id, "sara.new@example.com");
    expect(String(res.headers["set-cookie"])).toMatch(/^access_token=;/);
  });

  it("refuses a wrong password and keeps the user logged in", async () => {
    const res = await changeEmail({ newEmail: "new@example.com", currentPassword: "Wrong1234" });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({ currentPassword: "Your current password is incorrect." });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(credentials.changeEmail).not.toHaveBeenCalled();
  });

  it("refuses an email that another account uses (409)", async () => {
    credentials.changeEmail.mockRejectedValue(
      Object.assign(new Error("duplicate"), { code: "23505", constraint: "user_credentials_email_key" })
    );

    const res = await changeEmail({ newEmail: "taken@example.com", currentPassword: CURRENT_PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body.details).toEqual({ newEmail: "This email is already used by another account." });
  });

  it("refuses the email the user already has", async () => {
    const res = await changeEmail({ newEmail: "SARA@example.com", currentPassword: CURRENT_PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({ newEmail: "This is already your email." });
    expect(credentials.changeEmail).not.toHaveBeenCalled();
  });

  it("needs a login (401)", async () => {
    const res = await request(app)
      .patch("/api/users/me/email")
      .send({ newEmail: "new@example.com", currentPassword: CURRENT_PASSWORD });

    expect(res.status).toBe(401);
    expect(credentials.changeEmail).not.toHaveBeenCalled();
  });

  it.each([
    [{ currentPassword: CURRENT_PASSWORD }, "newEmail", "Email is required."],
    [{ newEmail: "not-an-email", currentPassword: CURRENT_PASSWORD }, "newEmail", "Enter a valid email address."],
    [{ newEmail: "new@example.com" }, "currentPassword", "Enter your current password."],
  ])("rejects %j with 400", async (body, field, message) => {
    const res = await changeEmail(body);

    expect(res.status).toBe(400);
    expect(res.body.details[field]).toBe(message);
  });
});
