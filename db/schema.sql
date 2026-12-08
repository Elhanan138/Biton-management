-- הפורטל הארגוני — סכמת מסד נתונים (Postgres / Neon)
-- הרצה חוזרת בטוחה (idempotent)

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  org_name text not null default 'הפורטל הארגוני',
  primary_h int not null default 150,
  primary_s int not null default 88,
  primary_l int not null default 28,
  logo_mime text,
  logo_data text,
  logo_updated_at timestamptz,
  ot1_rate numeric(4,2) not null default 1.25,
  ot2_rate numeric(4,2) not null default 1.50,
  ot1_hours numeric(4,2) not null default 2
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists users (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  full_name text not null,
  role text not null default 'employee' check (role in ('admin','employee')),
  job_title text,
  phone text,
  country text,
  birthday date,
  start_date date,
  hourly_rate numeric(10,2) not null default 0,
  daily_hours numeric(4,2) not null default 8.6,
  shift_start time,
  shift_end time,
  work_days int[] not null default '{0,1,2,3,4}',
  active boolean not null default true,
  session_version int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists shifts (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  clock_in timestamptz not null,
  clock_out timestamptz,
  note text,
  created_by int references users(id),
  updated_at timestamptz not null default now(),
  check (clock_out is null or clock_out > clock_in)
);
create unique index if not exists shifts_one_open on shifts(user_id) where clock_out is null;
create index if not exists shifts_user_in on shifts(user_id, clock_in);

create table if not exists correction_requests (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  shift_id int references shifts(id) on delete set null,
  req_clock_in timestamptz not null,
  req_clock_out timestamptz not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by int references users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  check (req_clock_out > req_clock_in)
);

create table if not exists audit_log (
  id bigserial primary key,
  actor_id int references users(id),
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_created on audit_log(created_at desc);

create table if not exists topics (
  id serial primary key,
  name text not null unique,
  sort int not null default 0
);

create table if not exists tasks (
  id serial primary key,
  title text not null,
  description text,
  topic_id int references topics(id) on delete set null,
  assignee_id int references users(id) on delete set null,
  due_date date,
  status text not null default 'not_started' check (status in ('not_started','in_progress','stuck','done')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  created_by int references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists task_watchers (
  task_id int not null references tasks(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  primary key (task_id, user_id)
);

create table if not exists task_comments (
  id serial primary key,
  task_id int not null references tasks(id) on delete cascade,
  user_id int references users(id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists task_attachments (
  id serial primary key,
  task_id int not null references tasks(id) on delete cascade,
  name text not null,
  mime text not null,
  size int not null,
  data text not null,
  uploaded_by int references users(id),
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id serial primary key,
  category text not null default 'כללי',
  title text not null,
  name text not null,
  mime text not null,
  size int not null,
  data text not null,
  uploaded_by int references users(id),
  created_at timestamptz not null default now()
);

create table if not exists payslips (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  name text not null,
  mime text not null,
  size int not null,
  data text not null,
  uploaded_by int references users(id),
  created_at timestamptz not null default now(),
  unique (user_id, period)
);

create table if not exists events (
  id serial primary key,
  title text not null,
  event_date date not null,
  description text,
  created_by int references users(id),
  created_at timestamptz not null default now()
);

create table if not exists onboarding_items (
  id serial primary key,
  title text not null,
  description text,
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists onboarding_progress (
  user_id int not null references users(id) on delete cascade,
  item_id int not null references onboarding_items(id) on delete cascade,
  done_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists notifications (
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notif_user on notifications(user_id, created_at desc);

-- שדרוג משימות: 4 סטטוסים, עדיפות דחופה, צ'קליסט, צבע רשימה (בטוח להרצה חוזרת)
alter table topics add column if not exists color text not null default 'neutral';
alter table tasks add column if not exists checklist jsonb not null default '[]';
alter table tasks add column if not exists completed_at timestamptz;
alter table tasks drop constraint if exists tasks_status_check;
update tasks set status = 'not_started' where status = 'todo';
alter table tasks alter column status set default 'not_started';
alter table tasks add constraint tasks_status_check check (status in ('not_started','in_progress','stuck','done'));
alter table tasks drop constraint if exists tasks_priority_check;
alter table tasks add constraint tasks_priority_check check (priority in ('low','medium','high','urgent'));

-- היררכיה ארגונית
alter table users add column if not exists manager_id int references users(id) on delete set null;
alter table users add column if not exists department text;

-- עריכת תגובות + תזכורות למשימות
alter table task_comments add column if not exists edited_at timestamptz;
create table if not exists task_reminders (
  id serial primary key,
  task_id int not null references tasks(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  remind_at timestamptz not null,
  note text,
  email boolean not null default true,
  sent_at timestamptz,
  created_by int references users(id),
  created_at timestamptz not null default now()
);
create index if not exists reminders_due on task_reminders(remind_at) where sent_at is null;

-- פורטל: עדכונים (לצד אירועים), הצמדה, ופריסת ווידג'טים אישית
alter table events add column if not exists kind text not null default 'event';
alter table events add column if not exists pinned boolean not null default false;
alter table users add column if not exists portal_layout jsonb;

-- נעילת חודש שכר
create table if not exists month_locks (month text primary key, locked_by int references users(id) on delete set null, locked_at timestamptz not null default now());

-- שיתוף רשימות משימות (כמו ב-Blossom)
alter table topics add column if not exists owner_id int references users(id) on delete set null;
alter table topics drop constraint if exists topics_name_key;
create table if not exists topic_members (
  topic_id int not null references topics(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  added_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (topic_id, user_id)
);

-- הרשאת מנהל מוצר (התחזות) — מוגדרת ישירות במסד בלבד
alter table users add column if not exists is_superadmin boolean not null default false;

-- פריטי פיתוח (מנהל מוצר) — בהשראת מרכז התמיכה של Blossom, ללא SLA
create table if not exists dev_items (
  id serial primary key,
  title text not null,
  description text,
  kind text not null default 'bug' check (kind in ('bug','improvement','feature','other')),
  status text not null default 'new' check (status in ('new','review','in_progress','done','frozen')),
  priority text not null default 'medium' check (priority in ('low','medium','high','blocker')),
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  resolution text
);
create table if not exists dev_item_comments (
  id serial primary key,
  item_id int not null references dev_items(id) on delete cascade,
  user_id int references users(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists dev_item_files (
  id serial primary key,
  item_id int not null references dev_items(id) on delete cascade,
  name text not null, mime text not null, size int not null, data text not null,
  uploaded_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- קישורי הזמנה להרשמה (לעולם לא מעניקים הרשאת מנהל מוצר)
create table if not exists invites (
  token text primary key,
  role text not null default 'employee' check (role in ('admin','employee')),
  max_uses int not null default 1,
  uses int not null default 0,
  expires_at timestamptz not null,
  revoked boolean not null default false,
  note text,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- דוחות שמורים (BI)
create table if not exists saved_reports (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  name text not null,
  query text not null,
  created_at timestamptz not null default now()
);

create table if not exists notif_settings (key text primary key, enabled boolean not null default true, email boolean, title text, body text, updated_at timestamptz not null default now());
create table if not exists custom_notifs (id serial primary key, trigger text not null, name text not null, enabled boolean not null default true, email boolean not null default false, title text not null, body text not null default '', recipients text[] not null default '{}', param numeric, last_run date, created_by int references users(id) on delete set null, created_at timestamptz not null default now());
alter table payslips add column if not exists net numeric;
