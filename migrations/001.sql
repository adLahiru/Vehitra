create table vehicles(
 id uuid primary key, owner_id uuid not null references neon_auth."user"(id),
 name text not null, registration_number text not null, make text, model text, year int, vehicle_type text, fuel_type text,
 revision int not null default 1
);
create unique index registration on vehicles(owner_id,upper(regexp_replace(registration_number,'[[:space:]-]','','g')));
create table vehicle_members(
 id uuid primary key,vehicle_id uuid not null references vehicles on delete cascade,
 invited_email text not null,user_id uuid references neon_auth."user"(id),
 role text not null check(role in ('Editor','Viewer')),status text not null check(status in ('Pending','Accepted')),
 check((user_id is null)=(status='Pending')),unique(vehicle_id,user_id)
);
create unique index invitation on vehicle_members(vehicle_id,lower(trim(invited_email)));
create index member_lookup on vehicle_members(user_id);
create index pending_lookup on vehicle_members(invited_email) where user_id is null;
create table vehicle_documents(
 id uuid primary key, vehicle_id uuid not null references vehicles on delete cascade,
 type text not null, custom_name text, renewed_on date,expires_on date not null, reference_number text,cost numeric(12,2) check(cost>=0), notes text,superseded_at timestamptz,
 check(type <> 'Custom' or nullif(trim(custom_name),'') is not null)
);
create unique index current_document on vehicle_documents(vehicle_id,type,lower(trim(coalesce(custom_name,'')))) where superseded_at is null;
create index expiry on vehicle_documents(vehicle_id,expires_on) where superseded_at is null;
create table service_records(
 id uuid primary key, vehicle_id uuid not null references vehicles on delete cascade,service_date date not null,garage text,cost numeric(12,2) check(cost>=0),notes text,created_by uuid not null references neon_auth."user"(id),unique(vehicle_id,id)
);
create index history on service_records(vehicle_id,service_date desc);
create table service_items(id uuid primary key default gen_random_uuid(),service_id uuid not null references service_records on delete cascade,name text not null,notes text,position int not null);
create table odometer_readings(
 id uuid primary key,vehicle_id uuid not null references vehicles on delete cascade,reading_date date not null,odometer_km int not null check(odometer_km>=0),service_id uuid unique,recorded_by uuid not null references neon_auth."user"(id),
 foreign key(vehicle_id,service_id) references service_records(vehicle_id,id) on delete cascade
);
create index mileage on odometer_readings(vehicle_id,reading_date desc,odometer_km desc);
create table maintenance_schedules(
 id uuid primary key,vehicle_id uuid not null references vehicles on delete cascade,name text not null,due_date date,due_odometer_km int check(due_odometer_km>=0),last_service_id uuid,
 foreign key(vehicle_id,last_service_id) references service_records(vehicle_id,id) on delete cascade,
 check(due_date is not null or due_odometer_km is not null)
);
create unique index target on maintenance_schedules(vehicle_id,lower(trim(name)));
create index deadlines on maintenance_schedules(vehicle_id,due_date);
create table sync_receipts(id uuid primary key,actor uuid not null references neon_auth."user"(id));
create function stamp_vehicle_update() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
do $$declare t text;begin foreach t in array array['vehicles','vehicle_members','vehicle_documents','service_records','service_items','odometer_readings','maintenance_schedules','sync_receipts'] loop
execute format('alter table %I add created_at timestamptz not null default now(), add updated_at timestamptz not null default now()',t);
execute format('create trigger updated before update on %I for each row execute function stamp_vehicle_update()',t);
end loop;end$$;
