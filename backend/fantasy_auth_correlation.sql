begin;
alter table fantasy.sessions add column login_attempt_id uuid;
alter table fantasy.sessions add constraint sessions_login_attempt_unique unique(login_attempt_id);
commit;
