import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeApiError} from '../engine/api-errors.mjs';
for(const [message,status] of [['INVALID_LINEUP_SIZE',400],['INVALID_CAPTAIN_COUNT',400],['NOT_MEMBER',403],['MATCH_NOT_FOUND',404],['INSUFFICIENT_CREDITS',409],['CARD_ALREADY_USED',409],['CARD_OVERLAP',409],['LINEUP_LOCKED',409],['CLOCK_STALE',503]])test(message,()=>assert.deepEqual(normalizeApiError({message}),{status,code:message}));
for(const [code,status,expected] of [['23505',409,'CONFLICT'],['23503',400,'INVALID_INPUT'],['23514',400,'INVALID_INPUT'],['22P02',400,'INVALID_INPUT'],['42501',403,'FORBIDDEN'],['40001',503,'TEMPORARILY_UNAVAILABLE'],['40P01',503,'TEMPORARILY_UNAVAILABLE'],['57014',503,'TEMPORARILY_UNAVAILABLE']])test(code,()=>assert.deepEqual(normalizeApiError({code,message:'private table details',detail:'secret'}),{status,code:expected}));
for(const value of [null,undefined,'secret',new Error('secret connection string'),{message:'CARD_ALREADY_USED extra private data'},{code:'UNKNOWN',detail:'secret'}])test('unknown error redacted',()=>assert.deepEqual(normalizeApiError(value),{status:500,code:'INTERNAL_ERROR'}));
