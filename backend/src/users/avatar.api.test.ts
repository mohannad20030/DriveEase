import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../auth/authRepository.js", () => ({
  findAuthUserById: vi.fn(),
  findPublicUserById: vi.fn(),
}));
vi.mock("./userRepository.js", () => ({
  updateUserMe: vi.fn(),
  saveAvatar: vi.fn(),
  findAvatarById: vi.fn(),
}));

import { app } from "../app.js";
import { findAuthUserById, findPublicUserById } from "../auth/authRepository.js";
import { findTestUser, loginTokenFor, makeUser, TEST_CUSTOMER, TEST_JWT_SECRET } from "../auth/testUtils.js";
import { findAvatarById, saveAvatar, updateUserMe } from "./userRepository.js";

process.env.JWT_SECRET = TEST_JWT_SECRET;

const AVATAR_ID = "3f2b8c1e-5d4a-4b6f-9c7d-1a2b3c4d5e6f";
const AVATAR_URL = `/api/users/avatars/${AVATAR_ID}`;
const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function uploadPhoto(photo: Buffer) {
  return request(app)
    .patch("/api/users/me")
    .set("Authorization", `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
    .attach("image", photo, { filename: "me.png", contentType: "image/png" });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(findAuthUserById).mockImplementation(findTestUser);
  vi.mocked(findPublicUserById).mockResolvedValue(makeUser({ profileImageUrl: AVATAR_URL }));
  vi.mocked(updateUserMe).mockResolvedValue(true);
});

describe("uploading a profile photo", () => {
  it("saves the photo in the database and returns its address", async () => {
    const res = await uploadPhoto(PNG_START);

    expect(res.status).toBe(200);
    expect(res.body.profileImageUrl).toBe(AVATAR_URL);
    expect(saveAvatar).toHaveBeenCalledWith(TEST_CUSTOMER.id, { image: PNG_START, mimeType: "image/png" });
  });

  it("refuses a file that only pretends to be a photo", async () => {
    const res = await uploadPhoto(Buffer.from("not a photo"));

    expect(res.status).toBe(400);
    expect(saveAvatar).not.toHaveBeenCalled();
  });

  it("refuses a photo bigger than 1 MB", async () => {
    const bigPhoto = Buffer.concat([PNG_START, Buffer.alloc(1024 * 1024)]);

    const res = await uploadPhoto(bigPhoto);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("The photo can be at most 1 MB.");
  });

  it("keeps the old photo when only the name changes", async () => {
    const res = await request(app)
      .patch("/api/users/me")
      .set("Authorization", `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
      .send({ fullName: "Sara H" });

    expect(res.status).toBe(200);
    expect(saveAvatar).not.toHaveBeenCalled();
  });
});

describe("opening a profile photo", () => {
  it("sends the photo itself", async () => {
    vi.mocked(findAvatarById).mockResolvedValue({ image: PNG_START, mimeType: "image/png" });

    const res = await request(app).get(AVATAR_URL);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(res.body).toEqual(PNG_START);
  });

  it("answers 404 for a photo that does not exist, and 400 for a wrong id", async () => {
    vi.mocked(findAvatarById).mockResolvedValue(null);

    expect((await request(app).get(AVATAR_URL)).status).toBe(404);
    expect((await request(app).get("/api/users/avatars/7")).status).toBe(400);
  });
});
