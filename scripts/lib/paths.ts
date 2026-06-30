import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, '..', '..');

export const TERMS_PATH = join(ROOT, 'data', 'terms.json');
export const SCHEMA_PATH = join(ROOT, 'data', 'terms.schema.json');
export const LOCK_PATH = join(ROOT, 'data', 'audio.lock.json');
export const AUDIO_DIR = join(ROOT, 'public', 'audio');
export const PUBLIC_DATA_DIR = join(ROOT, 'public', 'data');
