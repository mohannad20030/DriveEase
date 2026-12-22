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
import { findTestUser, loginTokenFor, TEST_CUSTOMER, TEST_JWT_SECRET } from "../auth/testUtils.js";
import { hashPassword, verifyPassword } from "../utils/password.js";

const authRepo = vi.mocked(authRepository);
const credentials = vi.mocked(credentialsRepository);

const CURRENT_PASSWORD = "OldSecret1";
let currentPasswordHash: string;

function changePassword(body: object) {
  return request(app)
    .patch("/api/users/me/password")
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
  credentials.findPasswordHashByUserId.mockResolvedValue(currentPasswordHash);
});

describe("PATCH /api/users/me/password", () => {
  it("changes the password when the current one is right", async () => {
    const res = await changePassword({ currentPassword: CURRENT_PASSWORD, newPassword: "NewSecret2" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Password changed. Please log in again." });
    expect(String(res.headers["set-cookie"])).toMatch(/^access_token=;/);
    expect(credentials.findPasswordHashByUserId).toHaveBeenCalledWith(TEST_CUSTOMER.id);
    expect(credentials.changePasswordHash).toHaveBeenCalledTimes(1);
  });

  it("saves the new password as an argon2 hash, never as plain text", async () => {
    await changePassword({ currentPassword: CURRENT_PASSWORD, newPassword: "NewSecret2" });

    const [userId, savedHash] = credentials.changePasswordHash.mock.calls[0];
    expect(userId).toBe(TEST_CUSTOMER.id);
    expect(savedHash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(savedHash, "NewSecret2")).toBe(true);
  });

  it("refuses a wrong current password with 400, without logging the user out", async () => {
    const res = await changePassword({ currentPassword: "Wrong1234", newPassword: "NewSecret2" });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({ currentPassword: "Your current password is incorrect." });
    expect(credentials.changePasswordHash).not.toHaveBeenCalled();
  });

  it("needs a login (401)", async () => {
    const res = await request(app)
      .patch("/api/users/me/password")
      .send({ currentPassword: CURRENT_PASSWORD, newPassword: "NewSecret2" });

    expect(res.status).toBe(401);
    expect(credentials.changePasswordHash).not.toHaveBeenCalled();
  });

  it.each([
    [{ newPassword: "NewSecret2" }, "currentPassword", "Enter your current password."],
    [{ currentPassword: CURRENT_PASSWORD }, "newPassword", "Enter a new password."],
    [{ currentPassword: CURRENT_PASSWORD, newPassword: "short1" }, "newPassword", "Password must be at least 8 characters."],
    [{ currentPassword: CURRENT_PASSWORD, newPassword: CURRENT_PASSWORD }, "newPassword", "Choose a password that is different from your current one."],
  ])("rejects %j with 400", async (body, field, message) => {
    const res = await changePassword(body);

    expect(res.status).toBe(400);
    expect(res.body.details[field]).toBe(message);
    expect(credentials.changePasswordHash).not.toHaveBeenCalled();
  });
});
