-- ============================================================================
-- CampusLedger: Realistic Sample & Edge-Case Seed Data (02_seed.sql)
-- Includes: Normal records, pending/partial/waived fees, overdue & unreturned
-- equipment, damaged returns, cancelled events, and unutilized equipment.
-- ============================================================================

BEGIN;

INSERT INTO students (student_id, student_code, full_name, email, major, grad_year, gpa, enrollment_status) VALUES
(1,  'STU-1001', 'Elena Rostova',     'elena.rostova@college.edu',     'Mechanical Engineering', 2027, 3.88, 'active'),
(2,  'STU-1002', 'Marcus Vance',      'marcus.vance@college.edu',      'Computer Science',       2027, 3.74, 'active'),
(3,  'STU-1003', 'Priya Nair',        'priya.nair@college.edu',        'Film & Media Studies',   2028, 3.92, 'active'),
(4,  'STU-1004', 'Devon Brooks',      'devon.brooks@college.edu',      'Electrical Engineering', 2027, 3.41, 'active'),
(5,  'STU-1005', 'Hannah Lindqvist',  'hannah.lindqvist@college.edu',  'Environmental Science',  2028, 3.65, 'active'),
(6,  'STU-1006', 'Kenji Takahashi',   'kenji.takahashi@college.edu',   'Computer Science',       2029, 3.55, 'active'),
(7,  'STU-1007', 'Sofia Alvarez',     'sofia.alvarez@college.edu',     'Audio Engineering',      2028, 3.79, 'active'),
(8,  'STU-1008', 'Liam O''Connor',    'liam.oconnor@college.edu',      'Physics',                2027, 3.18, 'active'),
(9,  'STU-1009', 'Amina Diallo',      'amina.diallo@college.edu',      'Data Science',           2029, 3.95, 'active'),
(10, 'STU-1010', 'Noah Goldstein',    'noah.goldstein@college.edu',    'Architecture',           2027, 2.94, 'on_leave'),
(11, 'STU-1011', 'Chloe Beaumont',    'chloe.beaumont@college.edu',    'Journalism',             2028, 3.62, 'active'),
(12, 'STU-1012', 'Tariq Al-Mansoor',  'tariq.almansoor@college.edu',   'Robotics & Automation',  2027, 3.83, 'active');

INSERT INTO clubs (club_id, club_code, club_name, category, annual_budget, membership_fee, advisor_name, founded_year, status) VALUES
(1, 'CLB-ROB', 'Autonomous Robotics Society', 'engineering', 8500.00, 45.00, 'Dr. Arthur Pendelton', 2012, 'active'),
(2, 'CLB-FLM', 'Campus Cinema & Lens Guild',  'arts_media',  5200.00, 35.00, 'Prof. Maya Lin-Chou',  2015, 'active'),
(3, 'CLB-ACM', 'ACM Algorithms & Systems',    'computing',   4800.00, 25.00, 'Dr. Vikram Sethi',     2008, 'active'),
(4, 'CLB-ALP', 'Alpine Mountaineering Club',  'outdoors',    6100.00, 50.00, 'Coach Henrik Solberg', 2004, 'active'),
(5, 'CLB-SND', 'Acoustic & Sound Collective', 'arts_media',  3400.00, 30.00, 'Prof. Simone Baptiste',2019, 'probation');

INSERT INTO club_memberships (membership_id, student_id, club_id, role, joined_date, fee_due, fee_paid, payment_status) VALUES
(1,  1,  1, 'president', '2025-09-02', 45.00, 45.00, 'paid'),
(2,  4,  1, 'treasurer', '2025-09-03', 45.00, 45.00, 'paid'),
(3,  12, 1, 'officer',   '2025-09-04', 45.00, 20.00, 'partial'),   -- Edge case: partial fee
(4,  8,  1, 'member',    '2026-09-08', 45.00, 0.00,  'pending'),   -- Edge case: unpaid pending fee
(5,  3,  2, 'president', '2025-09-01', 35.00, 35.00, 'paid'),
(6,  11, 2, 'officer',   '2026-09-05', 35.00, 35.00, 'paid'),
(7,  10, 2, 'member',    '2026-09-12', 35.00, 0.00,  'pending'),   -- Edge case: on_leave & pending fee
(8,  2,  3, 'president', '2025-09-01', 25.00, 25.00, 'paid'),
(9,  6,  3, 'member',    '2026-09-07', 25.00, 25.00, 'paid'),
(10, 9,  3, 'treasurer', '2026-09-02', 25.00, 25.00, 'paid'),
(11, 1,  3, 'member',    '2026-09-10', 25.00, 0.00,  'waived'),    -- Edge case: fee waived
(12, 5,  4, 'president', '2025-09-05', 50.00, 50.00, 'paid'),
(13, 8,  4, 'member',    '2026-09-09', 50.00, 25.00, 'partial'),   -- Edge case: partial fee
(14, 12, 4, 'member',    '2026-09-14', 50.00, 0.00,  'pending'),   -- Edge case: pending fee
(15, 7,  5, 'president', '2025-09-04', 30.00, 30.00, 'paid'),
(16, 3,  5, 'member',    '2026-09-15', 30.00, 15.00, 'partial'),   -- Edge case: partial fee
(17, 4,  5, 'member',    '2026-09-18', 30.00, 0.00,  'pending'),   -- Edge case: pending fee
(18, 9,  1, 'member',    '2026-09-20', 45.00, 45.00, 'paid');

INSERT INTO events (event_id, club_id, event_title, event_type, event_date, venue, max_capacity, allocated_budget, registration_fee, status) VALUES
(1, 1, 'Autonomous Rover Time Trials',     'competition', '2026-11-14', 'Engineering Quad',      60,  1800.00, 10.00, 'completed'),
(2, 1, 'PCB Design & Soldering Intensive', 'workshop',    '2026-12-12', 'Maker Lab 204',         28,   650.00,  0.00, 'scheduled'),
(3, 2, 'Autumn 16mm Short Film Showcase',  'showcase',    '2026-11-20', 'Founders Auditorium',  140,  1250.00,  5.00, 'completed'),
(4, 2, 'Night Cinematography Lighting Lab','workshop',    '2026-12-09', 'Blackbox Studio B',     20,   420.00,  0.00, 'scheduled'),
(5, 3, 'Campus Systems Hackathon 2026',    'hackathon',   '2026-11-07', 'CS Commons Hall',      100,  2100.00,  0.00, 'completed'),
(6, 4, 'Winter Ridge Ice-Axe Safety Clinic','seminar',    '2026-12-14', 'Fieldhouse Annex',      35,   540.00, 15.00, 'scheduled'),
(7, 5, 'Analog Synth Patching Workshop',   'workshop',    '2026-10-25', 'Recital Room 102',      25,   380.00,  5.00, 'cancelled'),
(8, 3, 'Distributed Consensus Seminar',    'seminar',     '2026-12-18', 'Gates Lecture 301',     50,   200.00,  0.00, 'scheduled');

INSERT INTO event_registrations (registration_id, event_id, student_id, attendance_status, fee_paid) VALUES
(1,  1, 1,  'attended',   10.00),
(2,  1, 4,  'attended',   10.00),
(3,  1, 12, 'attended',   10.00),
(4,  1, 8,  'no_show',     0.00),  -- Edge case: registered unpaid no-show
(5,  1, 9,  'attended',   10.00),
(6,  2, 1,  'registered',  0.00),
(7,  2, 4,  'registered',  0.00),
(8,  2, 12, 'registered',  0.00),
(9,  3, 3,  'attended',    5.00),
(10, 3, 11, 'attended',    5.00),
(11, 3, 7,  'attended',    5.00),
(12, 3, 10, 'cancelled',   0.00),
(13, 4, 3,  'registered',  0.00),
(14, 4, 11, 'registered',  0.00),
(15, 5, 2,  'attended',    0.00),
(16, 5, 6,  'attended',    0.00),
(17, 5, 9,  'attended',    0.00),
(18, 5, 1,  'attended',    0.00),
(19, 6, 5,  'registered', 15.00),
(20, 6, 8,  'registered',  0.00);  -- Edge case: pending event fee

INSERT INTO equipment_inventory (equipment_id, asset_tag, club_id, item_name, category, unit_value, total_qty, available_qty, condition_status) VALUES
(1,  'AST-ROB-01', 1, 'LiDAR 360 Sensor Kit',        'robotics',     680.00, 4, 2, 'good'),
(2,  'AST-ROB-02', 1, 'Rigol 4-Ch Oscilloscope',     'laboratory',   920.00, 3, 2, 'excellent'),
(3,  'AST-ROB-03', 1, 'Brushless Motor Gimbal Rig',  'robotics',     340.00, 5, 5, 'good'),
(4,  'AST-FLM-01', 2, 'Sony FX3 Cinema Body',        'optics',      3890.00, 2, 1, 'excellent'),
(5,  'AST-FLM-02', 2, 'Aputure 300d LED Panel',      'audio_visual', 740.00, 4, 2, 'good'),
(6,  'AST-ACM-01', 3, 'NVIDIA Jetson Orin Dev Kit',  'computing',    590.00, 6, 4, 'excellent'),
(7,  'AST-ALP-01', 4, 'Black Diamond Alpine Tent',   'sports',       460.00, 6, 4, 'good'),
(8,  'AST-ALP-02', 4, 'Garmin inReach Satellite',    'sports',       399.00, 4, 3, 'fair'),
(9,  'AST-SND-01', 5, 'Zoom F8n Field Recorder',     'audio_visual', 999.00, 2, 1, 'fair'),
(10, 'AST-SND-02', 5, 'Shure SM7B Studio Mic Kit',   'audio_visual', 429.00, 3, 2, 'maintenance'); -- Edge case: unit in maintenance

INSERT INTO equipment_checkouts (checkout_id, equipment_id, student_id, event_id, qty_checked_out, checkout_date, due_date, returned_date, return_condition, checkout_status) VALUES
(1,  1,  1,  1,    1, '2026-11-10', '2026-11-16', '2026-11-15', 'good',      'returned'),
(2,  1,  12, 1,    1, '2026-11-11', '2026-11-18', NULL,         NULL,        'overdue'),     -- Edge case: unreturned & overdue (17d past due)
(3,  1,  4,  2,    1, '2026-12-01', '2026-12-14', NULL,         NULL,        'checked_out'), -- Active checkout
(4,  2,  8,  1,    1, '2026-11-12', '2026-11-22', NULL,         NULL,        'overdue'),     -- Edge case: unreturned & overdue (13d past due)
(5,  4,  3,  3,    1, '2026-11-18', '2026-11-24', '2026-11-23', 'excellent', 'returned'),
(6,  4,  11, 4,    1, '2026-12-03', '2026-12-11', NULL,         NULL,        'checked_out'),
(7,  5,  10, 3,    2, '2026-11-18', '2026-11-25', NULL,         NULL,        'overdue'),     -- Edge case: 2 units unreturned by on_leave student
(8,  6,  2,  5,    2, '2026-11-04', '2026-11-10', '2026-11-09', 'excellent', 'returned'),
(9,  6,  9,  8,    2, '2026-12-02', '2026-12-20', NULL,         NULL,        'checked_out'),
(10, 7,  8,  NULL, 2, '2026-11-01', '2026-11-12', NULL,         NULL,        'overdue'),     -- Edge case: unreturned & overdue outdoor gear
(11, 8,  5,  6,    1, '2026-12-04', '2026-12-16', NULL,         NULL,        'checked_out'),
(12, 9,  7,  NULL, 1, '2026-10-20', '2026-10-30', NULL,         NULL,        'overdue'),     -- Edge case: severely overdue field recorder
(13, 10, 4,  NULL, 1, '2026-11-05', '2026-11-12', '2026-11-14', 'damaged',   'returned');    -- Edge case: returned late & damaged

-- Sync sequences in PostgreSQL after explicit ID seed
SELECT setval('students_student_id_seq',             COALESCE((SELECT MAX(student_id) FROM students), 1));
SELECT setval('clubs_club_id_seq',                   COALESCE((SELECT MAX(club_id) FROM clubs), 1));
SELECT setval('club_memberships_membership_id_seq',  COALESCE((SELECT MAX(membership_id) FROM club_memberships), 1));
SELECT setval('events_event_id_seq',                 COALESCE((SELECT MAX(event_id) FROM events), 1));
SELECT setval('event_registrations_registration_id_seq', COALESCE((SELECT MAX(registration_id) FROM event_registrations), 1));
SELECT setval('equipment_inventory_equipment_id_seq',COALESCE((SELECT MAX(equipment_id) FROM equipment_inventory), 1));
SELECT setval('equipment_checkouts_checkout_id_seq', COALESCE((SELECT MAX(checkout_id) FROM equipment_checkouts), 1));

COMMIT;
