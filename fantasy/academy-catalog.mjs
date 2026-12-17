// Local expansion only. VERSION remains the rules/storage version, not the catalogue size.
import {QUESTIONS as BASE_QUESTIONS} from './academy-bank.mjs';
import {EXTRA_QUESTIONS} from './academy-bank-extra.mjs';
import {V8_QUESTIONS} from './academy-bank-v8.mjs';
export {VERSION,SOURCE,UPDATES,LEVELS} from './academy-bank.mjs';
export const LOCAL_CATALOG_VERSION='wr-xv-local-300-v1';
export const SESSION_SIZE=20;
export const QUESTIONS=Object.freeze([...BASE_QUESTIONS,...EXTRA_QUESTIONS,...V8_QUESTIONS]);
// Preserve existing daily/weekly schedules and scores; expansion applies to level and review sessions.
export const PERIODIC_QUESTIONS=BASE_QUESTIONS;
