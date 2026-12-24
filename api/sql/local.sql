PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, identity_provider TEXT NOT NULL, provider_subject TEXT NOT NULL, display_name TEXT NOT NULL,
  created_at TEXT NOT NULL, UNIQUE(identity_provider,provider_subject)
);
CREATE TABLE IF NOT EXISTS persons (
  id TEXT PRIMARY KEY, user_id TEXT NULL REFERENCES users(id), display_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_persons_user ON persons(user_id) WHERE user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, destination TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
  CHECK (start_date <= end_date)
);
CREATE TABLE IF NOT EXISTS trip_participants (
  id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id), person_id TEXT NOT NULL REFERENCES persons(id),
  role TEXT NOT NULL CHECK (role IN ('admin','participant')), arrival_date TEXT NULL, departure_date TEXT NULL,
  created_at TEXT NOT NULL, UNIQUE(trip_id,person_id), CHECK (arrival_date IS NULL OR departure_date IS NULL OR arrival_date <= departure_date)
);
CREATE INDEX IF NOT EXISTS ix_tp_trip ON trip_participants(trip_id);
CREATE TABLE IF NOT EXISTS flights (
  id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id), direction TEXT NOT NULL CHECK (direction IN ('outbound','return','other')),
  flight_number TEXT NOT NULL, airline TEXT NULL, from_airport TEXT NOT NULL, to_airport TEXT NOT NULL,
  departure_time_utc TEXT NOT NULL, arrival_time_utc TEXT NOT NULL, segment_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS flight_passengers (
  flight_id TEXT NOT NULL REFERENCES flights(id), participant_id TEXT NOT NULL REFERENCES trip_participants(id),
  PRIMARY KEY (flight_id, participant_id)
);
CREATE TABLE IF NOT EXISTS accommodations (
  id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id), name TEXT NOT NULL, location TEXT NULL
);
CREATE TABLE IF NOT EXISTS accommodation_stays (
  id TEXT PRIMARY KEY, accommodation_id TEXT NOT NULL REFERENCES accommodations(id), participant_id TEXT NOT NULL REFERENCES trip_participants(id),
  check_in TEXT NOT NULL, check_out TEXT NOT NULL, CHECK(check_in < check_out)
);
