import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptSecret, encryptSecret, hashToken } from "../src/lib/crypto";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "../src/lib/rate-limit";
import {
  createFeeSubmissionSchema,
  extractGoogleDriveFolderId,
  googleDriveConfigSchema,
  normalizeCnic,
  passwordPolicySchema,
} from "../src/lib/validation";

describe("Pakistani CNIC validation and normalization", () => {
  it("normalizes formatted 12345-1234567-1 CNIC", () => {
    const res = normalizeCnic("12345-1234567-1");
    assert.deepEqual(res, { formatted: "12345-1234567-1", digits: "1234512345671" });
  });

  it("normalizes raw 13-digit CNIC into hyphenated format", () => {
    const res = normalizeCnic("3520212345671");
    assert.deepEqual(res, { formatted: "35202-1234567-1", digits: "3520212345671" });
  });

  it("rejects invalid CNIC lengths and malformed hyphens", () => {
    assert.equal(normalizeCnic("12345-123456-1"), null);
    assert.equal(normalizeCnic("1234-12345678-1"), null);
    assert.equal(normalizeCnic("12345-1234567-A"), null);
  });
});

describe("AES-256-GCM encryption and token hashing", () => {
  it("encrypts and decrypts database credentials round-trip", () => {
    const original = "SuperSecretMySql#2026";
    const encrypted = encryptSecret(original);
    assert.equal(encrypted.includes(original), false);
    assert.equal(encrypted.split(".").length, 3);
    assert.equal(decryptSecret(encrypted), original);
  });

  it("hashes tokens deterministically with SHA-256", () => {
    const h1 = hashToken("abc123");
    const h2 = hashToken("abc123");
    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
  });
});

describe("Password policy and fee submission validation", () => {
  it("enforces strong password rules", () => {
    assert.equal(passwordPolicySchema.safeParse("short1").success, false);
    assert.equal(passwordPolicySchema.safeParse("onlyletters").success, false);
    assert.equal(passwordPolicySchema.safeParse("12345678").success, false);
    assert.equal(passwordPolicySchema.safeParse("ValidPass123").success, true);
  });

  it("validates multi-row fee submissions including shared/duplicate challan numbers", () => {
    const valid = createFeeSubmissionSchema.safeParse({
      cnic: "12345-1234567-1",
      applicantName: "Muhammad Ali",
      rows: [
        { licenceCategoryId: 1, challanNumber: "CH001", paymentMethod: "Online" },
        { licenceCategoryId: 2, challanNumber: "CH001", paymentMethod: "Online" },
      ],
    });
    assert.equal(valid.success, true);
  });
});

describe("Login rate limiter", () => {
  it("locks after 8 failed attempts and resets cleanly", () => {
    const key = "test:127.0.0.1:user";
    clearLoginRateLimit(key);
    for (let i = 0; i < 7; i++) {
      assert.equal(recordFailedLoginAttempt(key).locked, false);
    }
    assert.equal(recordFailedLoginAttempt(key).locked, true);
    assert.equal(checkLoginRateLimit(key).allowed, false);
    clearLoginRateLimit(key);
    assert.equal(checkLoginRateLimit(key).allowed, true);
  });
});

describe("Google Drive folder link parsing and backup config", () => {
  it("extracts folder ID from standard Drive folder URLs and raw IDs", () => {
    assert.equal(
      extractGoogleDriveFolderId(
        "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing"
      ),
      "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    assert.equal(
      extractGoogleDriveFolderId(
        "https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz"
      ),
      "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    assert.equal(
      extractGoogleDriveFolderId("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz"),
      "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    assert.equal(
      extractGoogleDriveFolderId("1AbCdEfGhIjKlMnOpQrStUvWxYz"),
      "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    assert.equal(extractGoogleDriveFolderId("https://example.com/folders/1234567890"), null);
  });

  it("validates Google Drive backup configuration payload", () => {
    const res = googleDriveConfigSchema.safeParse({
      folderUrlOrId: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz",
      clientId: "1234567890-abcdefg.apps.googleusercontent.com",
      clientSecret: "GOCSPX-secret-value",
      dailyEnabled: true,
      dailyTime: "02:30",
      retentionCount: 30,
    });
    assert.equal(res.success, true);
  });
});
