import 'dotenv/config'
import { z } from 'zod'
const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z
      .string()
      .min(32)
      .refine((v) => !v.startsWith('replace-me')),
    PORT: z.coerce.number().int().min(0).max(65535).default(4310),
    HOST: z.string().default('127.0.0.1'),
    ALLOWED_ORIGINS: z
      .string()
      .default(
        'http://127.0.0.1:5173,http://localhost:5173,http://localhost:8081,http://127.0.0.1:8081,http://127.0.0.1:8082,http://localhost:8082',
      ),
    UPLOAD_DIR: z.string().default('./uploads'),
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    WEB_URL: z.union([z.string().url(), z.literal('')]).optional(),
    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().optional(),
    LINE_CHANNEL_TOKEN: z.string().optional(),
    LINE_CHANNEL_SECRET: z.string().optional(),
    LINE_ADD_URL: z.union([z.string().url(), z.literal('')]).optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    PUBLIC_API_URL: z.union([z.string().url(), z.literal('')]).optional(),
  })
  .parse(process.env)
export const production = process.env.NODE_ENV === 'production'
export const config = { ...env, origins: env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) }
if (production && !config.PUBLIC_API_URL?.startsWith('https://'))
  throw Error('Configure HTTPS PUBLIC_API_URL for production')
