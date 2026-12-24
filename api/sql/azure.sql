-- Erstinitialisierung auf einer LEEREN Azure SQL Database. Ausführen mit administrativem SQL-Login.
CREATE TABLE dbo.users (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, identity_provider NVARCHAR(80) NOT NULL, provider_subject NVARCHAR(255) NOT NULL,
 display_name NVARCHAR(180) NOT NULL, created_at NVARCHAR(30) NOT NULL,
 CONSTRAINT UQ_users_identity UNIQUE(identity_provider,provider_subject)
);
CREATE TABLE dbo.persons (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, user_id NVARCHAR(36) NULL REFERENCES dbo.users(id),
 display_name NVARCHAR(180) NOT NULL, created_at NVARCHAR(30) NOT NULL
);
CREATE UNIQUE INDEX UQ_persons_user ON dbo.persons(user_id) WHERE user_id IS NOT NULL;
CREATE TABLE dbo.trips (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, title NVARCHAR(150) NOT NULL, destination NVARCHAR(150) NOT NULL,
 start_date NVARCHAR(10) NOT NULL, end_date NVARCHAR(10) NOT NULL, description NVARCHAR(1200) NOT NULL DEFAULT '',
 created_by NVARCHAR(36) NOT NULL REFERENCES dbo.users(id), created_at NVARCHAR(30) NOT NULL,
 CONSTRAINT CK_trips_dates CHECK(start_date <= end_date)
);
CREATE TABLE dbo.trip_participants (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, trip_id NVARCHAR(36) NOT NULL REFERENCES dbo.trips(id),
 person_id NVARCHAR(36) NOT NULL REFERENCES dbo.persons(id), role NVARCHAR(20) NOT NULL,
 arrival_date NVARCHAR(10) NULL, departure_date NVARCHAR(10) NULL, created_at NVARCHAR(30) NOT NULL,
 CONSTRAINT CK_tp_role CHECK(role IN ('admin','participant')),
 CONSTRAINT CK_tp_dates CHECK(arrival_date IS NULL OR departure_date IS NULL OR arrival_date <= departure_date),
 CONSTRAINT UQ_trip_person UNIQUE(trip_id,person_id)
);
CREATE INDEX IX_tp_trip ON dbo.trip_participants(trip_id);
CREATE TABLE dbo.flights (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, trip_id NVARCHAR(36) NOT NULL REFERENCES dbo.trips(id),
 direction NVARCHAR(20) NOT NULL CHECK(direction IN ('outbound','return','other')),
 flight_number NVARCHAR(25) NOT NULL, airline NVARCHAR(120) NULL, from_airport NVARCHAR(10) NOT NULL,
 to_airport NVARCHAR(10) NOT NULL, departure_time_utc NVARCHAR(30) NOT NULL, arrival_time_utc NVARCHAR(30) NOT NULL,
 segment_order INT NOT NULL DEFAULT 0
);
CREATE TABLE dbo.flight_passengers (
 flight_id NVARCHAR(36) NOT NULL REFERENCES dbo.flights(id), participant_id NVARCHAR(36) NOT NULL REFERENCES dbo.trip_participants(id),
 CONSTRAINT PK_flight_passengers PRIMARY KEY(flight_id,participant_id)
);
CREATE TABLE dbo.accommodations (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, trip_id NVARCHAR(36) NOT NULL REFERENCES dbo.trips(id),
 name NVARCHAR(180) NOT NULL, location NVARCHAR(180) NULL
);
CREATE TABLE dbo.accommodation_stays (
 id NVARCHAR(36) NOT NULL PRIMARY KEY, accommodation_id NVARCHAR(36) NOT NULL REFERENCES dbo.accommodations(id),
 participant_id NVARCHAR(36) NOT NULL REFERENCES dbo.trip_participants(id), check_in NVARCHAR(10) NOT NULL, check_out NVARCHAR(10) NOT NULL,
 CONSTRAINT CK_stay_dates CHECK(check_in < check_out)
);
