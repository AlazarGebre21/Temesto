import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255).toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
  name: z.string().trim().min(1, "Name is required").max(100),
  timezone: z.string().trim().min(1).max(64).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255).toLowerCase(),
  password: z.string().min(1, "Password is required").max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
});

export const updateSettingsSchema = z.object({
  dailyFocusGoalMin: z.number().int().min(10).max(720).optional(),
  pomoFocusMin: z.number().int().min(5).max(180).optional(),
  pomoShortBreakMin: z.number().int().min(1).max(60).optional(),
  pomoLongBreakMin: z.number().int().min(5).max(90).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

export const publicUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  dailyFocusGoalMin: z.number().int().positive(),
  pomoFocusMin: z.number().int().positive(),
  pomoShortBreakMin: z.number().int().positive(),
  pomoLongBreakMin: z.number().int().positive(),
  timezone: z.string(),
  storageUsedBytes: z.number().int().nonnegative(),
  hasPassword: z.boolean(),
  googleLinked: z.boolean(),
  createdAt: z.string(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
