-- ============================================================================
-- CampusLedger: College Club, Event & Equipment Inventory System
-- PostgreSQL 16+ Normalized 3NF Schema (01_schema.sql)
-- ============================================================================

BEGIN;

-- 1. STUDENTS
CREATE TABLE students (
    student_id        SERIAL PRIMARY KEY,
    student_code      VARCHAR(16)  NOT NULL UNIQUE,
    full_name         VARCHAR(120) NOT NULL,
    email             VARCHAR(160) NOT NULL UNIQUE,
    major             VARCHAR(100) NOT NULL,
    grad_year         INTEGER      NOT NULL
        CONSTRAINT chk_students_grad_year CHECK (grad_year BETWEEN 2024 AND 2034),
    gpa               NUMERIC(3,2) NOT NULL DEFAULT 3.00
        CONSTRAINT chk_students_gpa CHECK (gpa >= 0.00 AND gpa <= 4.00),
    enrollment_status VARCHAR(20)  NOT NULL DEFAULT 'active'
        CONSTRAINT chk_students_status CHECK (enrollment_status IN ('active', 'on_leave', 'graduated')),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. CLUBS
CREATE TABLE clubs (
    club_id         SERIAL PRIMARY KEY,
    club_code       VARCHAR(16)  NOT NULL UNIQUE,
    club_name       VARCHAR(120) NOT NULL UNIQUE,
    category        VARCHAR(40)  NOT NULL
        CONSTRAINT chk_clubs_category CHECK (category IN ('engineering', 'arts_media', 'computing', 'outdoors', 'academic', 'athletics')),
    annual_budget   NUMERIC(10,2) NOT NULL DEFAULT 0.00
        CONSTRAINT chk_clubs_budget CHECK (annual_budget >= 0.00),
    membership_fee  NUMERIC(8,2)  NOT NULL DEFAULT 0.00
        CONSTRAINT chk_clubs_fee CHECK (membership_fee >= 0.00),
    advisor_name    VARCHAR(120) NOT NULL,
    founded_year    INTEGER      NOT NULL
        CONSTRAINT chk_clubs_founded CHECK (founded_year BETWEEN 1900 AND 2030),
    status          VARCHAR(20)  NOT NULL DEFAULT 'active'
        CONSTRAINT chk_clubs_status CHECK (status IN ('active', 'inactive', 'probation'))
);

-- 3. CLUB_MEMBERSHIPS (Junction table: 3NF resolution of M:N Student <-> Club)
CREATE TABLE club_memberships (
    membership_id   SERIAL PRIMARY KEY,
    student_id      INTEGER      NOT NULL
        REFERENCES students(student_id) ON DELETE CASCADE,
    club_id         INTEGER      NOT NULL
        REFERENCES clubs(club_id) ON DELETE CASCADE,
    role            VARCHAR(20)  NOT NULL DEFAULT 'member'
        CONSTRAINT chk_memberships_role CHECK (role IN ('president', 'treasurer', 'officer', 'member')),
    joined_date     DATE         NOT NULL DEFAULT CURRENT_DATE,
    fee_due         NUMERIC(8,2) NOT NULL DEFAULT 0.00
        CONSTRAINT chk_memberships_fee_due CHECK (fee_due >= 0.00),
    fee_paid        NUMERIC(8,2) NOT NULL DEFAULT 0.00
        CONSTRAINT chk_memberships_fee_paid CHECK (fee_paid >= 0.00),
    payment_status  VARCHAR(20)  NOT NULL DEFAULT 'pending'
        CONSTRAINT chk_memberships_payment_status CHECK (payment_status IN ('paid', 'partial', 'pending', 'waived')),
    CONSTRAINT uq_student_club UNIQUE (student_id, club_id),
    CONSTRAINT chk_memberships_paid_lte_due CHECK (fee_paid <= fee_due)
);

-- 4. EVENTS
CREATE TABLE events (
    event_id          SERIAL PRIMARY KEY,
    club_id           INTEGER      NOT NULL
        REFERENCES clubs(club_id) ON DELETE CASCADE,
    event_title       VARCHAR(160) NOT NULL,
    event_type        VARCHAR(30)  NOT NULL
        CONSTRAINT chk_events_type CHECK (event_type IN ('workshop', 'competition', 'showcase', 'meeting', 'hackathon', 'seminar')),
    event_date        DATE         NOT NULL,
    venue             VARCHAR(120) NOT NULL,
    max_capacity      INTEGER      NOT NULL
        CONSTRAINT chk_events_capacity CHECK (max_capacity > 0),
    allocated_budget  NUMERIC(10,2) NOT NULL DEFAULT 0.00
        CONSTRAINT chk_events_budget CHECK (allocated_budget >= 0.00),
    registration_fee  NUMERIC(8,2)  NOT NULL DEFAULT 0.00
        CONSTRAINT chk_events_reg_fee CHECK (registration_fee >= 0.00),
    status            VARCHAR(20)  NOT NULL DEFAULT 'scheduled'
        CONSTRAINT chk_events_status CHECK (status IN ('scheduled', 'completed', 'cancelled')),
    CONSTRAINT uq_club_event_date UNIQUE (club_id, event_title, event_date)
);

-- 5. EVENT_REGISTRATIONS (Junction table: 3NF resolution of M:N Event <-> Student)
CREATE TABLE event_registrations (
    registration_id   SERIAL PRIMARY KEY,
    event_id          INTEGER      NOT NULL
        REFERENCES events(event_id) ON DELETE CASCADE,
    student_id        INTEGER      NOT NULL
        REFERENCES students(student_id) ON DELETE CASCADE,
    registered_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    attendance_status VARCHAR(20)  NOT NULL DEFAULT 'registered'
        CONSTRAINT chk_reg_attendance CHECK (attendance_status IN ('registered', 'attended', 'no_show', 'cancelled')),
    fee_paid          NUMERIC(8,2) NOT NULL DEFAULT 0.00
        CONSTRAINT chk_reg_fee_paid CHECK (fee_paid >= 0.00),
    CONSTRAINT uq_event_student UNIQUE (event_id, student_id)
);

-- 6. EQUIPMENT_INVENTORY
CREATE TABLE equipment_inventory (
    equipment_id      SERIAL PRIMARY KEY,
    asset_tag         VARCHAR(24)  NOT NULL UNIQUE,
    club_id           INTEGER      NOT NULL
        REFERENCES clubs(club_id) ON DELETE RESTRICT,
    item_name         VARCHAR(140) NOT NULL,
    category          VARCHAR(30)  NOT NULL
        CONSTRAINT chk_equip_category CHECK (category IN ('audio_visual', 'robotics', 'computing', 'sports', 'laboratory', 'optics')),
    unit_value        NUMERIC(10,2) NOT NULL
        CONSTRAINT chk_equip_value CHECK (unit_value >= 0.00),
    total_qty         INTEGER      NOT NULL
        CONSTRAINT chk_equip_total_qty CHECK (total_qty >= 0),
    available_qty     INTEGER      NOT NULL
        CONSTRAINT chk_equip_avail_qty CHECK (available_qty >= 0 AND available_qty <= total_qty),
    condition_status  VARCHAR(20)  NOT NULL DEFAULT 'good'
        CONSTRAINT chk_equip_condition CHECK (condition_status IN ('excellent', 'good', 'fair', 'maintenance'))
);

-- 7. EQUIPMENT_CHECKOUTS
CREATE TABLE equipment_checkouts (
    checkout_id       SERIAL PRIMARY KEY,
    equipment_id      INTEGER     NOT NULL
        REFERENCES equipment_inventory(equipment_id) ON DELETE RESTRICT,
    student_id        INTEGER     NOT NULL
        REFERENCES students(student_id) ON DELETE RESTRICT,
    event_id          INTEGER     NULL
        REFERENCES events(event_id) ON DELETE SET NULL,
    qty_checked_out   INTEGER     NOT NULL DEFAULT 1
        CONSTRAINT chk_checkout_qty CHECK (qty_checked_out > 0),
    checkout_date     DATE        NOT NULL DEFAULT CURRENT_DATE,
    due_date          DATE        NOT NULL,
    returned_date     DATE        NULL,
    return_condition  VARCHAR(20) NULL
        CONSTRAINT chk_checkout_return_cond CHECK (return_condition IS NULL OR return_condition IN ('excellent', 'good', 'fair', 'damaged')),
    checkout_status   VARCHAR(20) NOT NULL DEFAULT 'checked_out'
        CONSTRAINT chk_checkout_status CHECK (checkout_status IN ('checked_out', 'returned', 'overdue', 'lost')),
    CONSTRAINT chk_checkout_due_after_out CHECK (due_date >= checkout_date),
    CONSTRAINT chk_checkout_return_after_out CHECK (returned_date IS NULL OR returned_date >= checkout_date)
);

-- Supporting Foreign-Key & Reporting Indexes
CREATE INDEX idx_memberships_club      ON club_memberships(club_id);
CREATE INDEX idx_memberships_payment   ON club_memberships(payment_status);
CREATE INDEX idx_events_club_date      ON events(club_id, event_date);
CREATE INDEX idx_registrations_student ON event_registrations(student_id);
CREATE INDEX idx_equipment_club        ON equipment_inventory(club_id);
CREATE INDEX idx_checkouts_status_due  ON equipment_checkouts(checkout_status, due_date);

COMMIT;
