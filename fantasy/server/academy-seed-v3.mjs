// Deterministic staging seed generator; stdout SQL, no DB connection or mutation.
import {QUESTIONS,LEVELS,SOURCE} from '../academy-catalog.mjs';
export const ACCOUNT_VERSION='wr-xv-account-500-v1';
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const sqlId=q=>'aca20261-1217-4001-8000-'+String((q.level-1)*100+Number(q.id.split('-')[1])).padStart(12,'0');
export function accountSeed(){
 if(QUESTIONS.length!==500||LEVELS.length!==5||new Set(QUESTIONS.map(q=>q.id)).size!==500||new Set(QUESTIONS.map(sqlId)).size!==500)throw Error('Invalid account catalogue');
 for(let level=1;level<=5;level++)if(QUESTIONS.filter(q=>q.level===level).length!==100)throw Error('Invalid level size');
 const mods=LEVELS.map((title,i)=>'('+[ACCOUNT_VERSION+'-l'+(i+1),title,ACCOUNT_VERSION,SOURCE].map(quote).join(',')+',false)').join(',\n');
 const rows=QUESTIONS.map(q=>{if(!/^WR[1-5]-\d{2,3}$/.test(q.id)||Number(q.id[2])!==q.level||!Number.isInteger(q.correct)||q.correct<0||q.correct>3||q.options.length!==4||new Set(q.options).size!==4||!q.question||!q.explanation||!q.source)throw Error('Invalid question '+q.id);return '('+quote(sqlId(q))+'::uuid,'+quote(ACCOUNT_VERSION+'-l'+q.level)+','+quote(q.question)+','+quote(JSON.stringify(q.options))+'::jsonb,'+q.correct+','+quote(q.explanation)+','+quote(q.source)+')'}).join(',\n');
 return `-- Candidate only. Run on disposable staging; no catalogue activation.
BEGIN;
SET LOCAL standard_conforming_strings=on;
CREATE TEMP TABLE expected_modules ON COMMIT DROP AS SELECT id,title,rules_version,source_url,active FROM public.academy_modules WITH NO DATA;
CREATE TEMP TABLE expected_questions ON COMMIT DROP AS SELECT id,module_id,prompt,options,correct_index,explanation,source_url FROM public.academy_questions WITH NO DATA;
INSERT INTO expected_modules VALUES
${mods};
INSERT INTO expected_questions VALUES
${rows};
-- Serialise seed operations and prevent concurrent activation during the comparison.
LOCK TABLE public.academy_modules,public.academy_questions IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO public.academy_modules(id,title,rules_version,source_url,active) SELECT * FROM expected_modules WHERE true ON CONFLICT(id) DO NOTHING;
INSERT INTO public.academy_questions(id,module_id,prompt,options,correct_index,explanation,source_url) SELECT * FROM expected_questions WHERE true ON CONFLICT(id) DO NOTHING;
DO $verify$
BEGIN
 IF EXISTS(SELECT * FROM expected_modules EXCEPT SELECT id,title,rules_version,source_url,active FROM public.academy_modules)
 OR EXISTS(SELECT * FROM expected_questions EXCEPT SELECT id,module_id,prompt,options,correct_index,explanation,source_url FROM public.academy_questions)
 OR (SELECT count(*) FROM public.academy_modules WHERE rules_version='${ACCOUNT_VERSION}')<>5
 OR (SELECT count(*) FROM public.academy_questions q JOIN public.academy_modules m ON m.id=q.module_id WHERE m.rules_version='${ACCOUNT_VERSION}')<>500
 THEN RAISE EXCEPTION 'academy_seed_mismatch'; END IF;
END $verify$;
COMMIT;
`;
}
