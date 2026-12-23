/**
 * Local file storage — drop-in replacement for S3.
 * Saves resumes to /uploads/resumes/ on disk.
 * Perfect for local dev and college projects.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { logger } from './logger';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'resumes');
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

// Ensure upload directory exists on startup
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  logger.info('Created upload directory', { path: UPLOAD_DIR });
}

export function validateResumeFile(buffer: Buffer, mimeType: string): void {
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new Error(`Invalid file type: ${mimeType}. Only PDF and DOCX are allowed.`);
  }
  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(`File too large: ${buffer.length} bytes. Maximum is 10MB.`);
  }
}

/**
 * Save a resume file to local disk and return a file key (relative path).
 * Same interface as the S3 version — just swap the implementation.
 */
export async function uploadResume(
  file: Buffer,
  filename: string,
  mimeType: string
): Promise<string> {
  validateResumeFile(file, mimeType);

  const hash = crypto.createHash('sha256').update(file).digest('hex').slice(0, 8);
  const ext = mimeType === 'application/pdf' ? 'pdf' : 'docx';
  const fileKey = `resumes/${Date.now()}-${hash}.${ext}`;
  const fullPath = path.join(UPLOAD_DIR, path.basename(fileKey));

  fs.writeFileSync(fullPath, file);
  logger.info('Resume saved locally', { key: fileKey, size: file.length, originalName: filename });

  return fileKey;
}

/**
 * Return a local HTTP URL for downloading the resume.
 * The API serves the /uploads folder as static files.
 */
export async function getPresignedDownloadUrl(key: string): Promise<string> {
  // Returns a local API URL — served by the static file handler in server.ts
  const filename = path.basename(key);
  return `/uploads/resumes/${filename}`;
}

/**
 * Read a resume file from disk (used by the resume worker).
 */
export function readResumeFile(key: string): Buffer {
  const filename = path.basename(key);
  const fullPath = path.join(UPLOAD_DIR, filename);

  if (!fs.existsSync(fullPath)) {
    throw new Error(`Resume file not found: ${key}`);
  }

  return fs.readFileSync(fullPath);
}
