import { z } from "zod";

/**
 * Normalizes a Pakistani CNIC input (13 digits with or without dashes) into `XXXXX-XXXXXXX-X`.
 * Returns null if the input does not contain exactly 13 digits.
 */
export function normalizeCnic(input: string): { formatted: string; digits: string } | null {
  const trimmed = input.trim();
  // Only allow digits and hyphens in raw CNIC input
  if (!/^[0-9-]+$/.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/-/g, "");
  if (!/^\d{13}$/.test(digits)) {
    return null;
  }
  // If hyphens are present, ensure either no hyphens or valid 5-7-1 format
  if (trimmed.includes("-") && !/^\d{5}-\d{7}-\d{1}$/.test(trimmed)) {
    return null;
  }
  const formatted = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
  return { formatted, digits };
}

export const cnicSchema = z
  .string()
  .trim()
  .min(13, "CNIC must be 13 digits (e.g., 12345-1234567-1)")
  .max(15, "CNIC cannot exceed 15 characters")
  .refine((val) => normalizeCnic(val) !== null, {
    message: "Invalid Pakistani CNIC format. Expected 12345-1234567-1 or 13 digits.",
  });

export const passwordPolicySchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password cannot exceed 128 characters")
  .regex(/[A-Za-z]/, "Password must include at least one letter")
  .regex(/[0-9]/, "Password must include at least one number");

export const loginSchema = z.object({
  username: z.string().trim().min(2, "Username is required").max(80),
  password: z.string().min(1, "Password is required").max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const dbConfigSchema = z.object({
  host: z.string().trim().min(1, "Database host is required").max(255),
  port: z.coerce.number().int().min(1).max(65535),
  database: z
    .string()
    .trim()
    .min(1, "Database name is required")
    .max(64)
    .regex(/^[a-zA-Z0-9_]+$/, "Database name may only contain letters, numbers, and underscores"),
  user: z.string().trim().min(1, "Database username is required").max(100),
  password: z.string().max(255).optional(),
  keepExistingPassword: z.boolean().optional().default(false),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username may only contain letters, numbers, dots, underscores, and hyphens"),
  password: passwordPolicySchema,
  email: z.string().trim().email("Valid email address is required").max(120),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  roleId: z.coerce.number().int().positive("Role is required"),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  username: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().trim().email().max(120),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  roleId: z.coerce.number().int().positive(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export const categorySchema = z.object({
  categoryName: z.string().trim().min(2, "Category name is required").max(120),
  feeAmount: z.coerce
    .number()
    .positive("Fee amount must be greater than 0")
    .max(10000000, "Fee amount is too large"),
  description: z.string().trim().max(500).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const feeEntryRowSchema = z.object({
  licenceCategoryId: z.coerce.number().int().positive("Select a licence category"),
  challanNumber: z
    .string()
    .trim()
    .min(2, "Challan number is required")
    .max(60)
    .regex(/^[a-zA-Z0-9/_-]+$/, "Challan number contains invalid characters"),
  paymentMethod: z.enum(["Online", "Bank"]),
});

export const createFeeSubmissionSchema = z.object({
  cnic: cnicSchema,
  applicantName: z.string().trim().min(2, "Applicant name is required").max(120),
  allowDuplicateCategories: z.boolean().optional().default(false),
  transactionDate: z.string().trim().optional(),
  submissionId: z.string().trim().min(8).max(80).optional(),
  rows: z
    .array(feeEntryRowSchema)
    .min(1, "At least one licence fee row is required")
    .max(50, "Maximum 50 rows allowed per submission"),
});

export const updateTransactionSchema = z.object({
  licenceCategoryId: z.coerce.number().int().positive(),
  challanNumber: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-zA-Z0-9/_-]+$/),
  paymentMethod: z.enum(["Online", "Bank"]),
  transactionDate: z.string().trim().optional(),
  reason: z.string().trim().min(5, "Audit reason (at least 5 characters) is required").max(500),
});

export const voidTransactionSchema = z.object({
  reason: z.string().trim().min(5, "Cancellation reason (at least 5 characters) is required").max(500),
});

/**
 * Extracts a Google Drive folder ID from a Drive folder URL or raw folder ID.
 * Supports:
 * - https://drive.google.com/drive/folders/<ID>
 * - https://drive.google.com/drive/u/0/folders/<ID>?usp=sharing
 * - https://drive.google.com/open?id=<ID>
 * - Raw folder ID string
 */
export function extractGoogleDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{10,120}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    if (!url.hostname.endsWith("google.com")) {
      return null;
    }

    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
    if (folderMatch?.[1]) {
      return folderMatch[1];
    }

    const idParam = url.searchParams.get("id");
    if (idParam && /^[a-zA-Z0-9_-]{10,120}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    return null;
  }

  return null;
}

export const googleDriveConfigSchema = z.object({
  folderUrlOrId: z
    .string()
    .trim()
    .min(10, "Google Drive folder link or Folder ID is required")
    .max(500)
    .refine((val) => extractGoogleDriveFolderId(val) !== null, {
      message: "Enter a valid Google Drive folder URL (e.g., https://drive.google.com/drive/folders/...) or Folder ID.",
    }),
  clientId: z.string().trim().min(10, "Google OAuth Client ID is required").max(255),
  clientSecret: z.string().trim().max(255).optional(),
  keepExistingClientSecret: z.boolean().optional().default(false),
  dailyEnabled: z.boolean().default(false),
  dailyTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Daily backup time must be HH:MM (24-hour format)"),
  retentionCount: z.coerce.number().int().min(0).max(365).default(30),
  mysqldumpPath: z.string().trim().max(500).optional().nullable(),
});

