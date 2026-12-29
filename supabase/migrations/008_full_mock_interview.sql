-- Full Mock Interview: a one-time ₹599 pass for one long, senior-level interview with a detailed report.
alter table interview.passes drop constraint if exists passes_pass_key_check;
alter table interview.passes add constraint passes_pass_key_check
  check (pass_key in ('day_pass', 'week_pass', 'pro_interview'));
