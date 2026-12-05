-- ============================================================================
-- CampusLedger: Reusable Analytical SQL Views (03_views.sql)
-- ============================================================================

-- View 1: Club Fee & Budget Summary
CREATE OR REPLACE VIEW v_club_fee_budget_summary AS
SELECT
    c.club_id,
    c.club_code,
    c.club_name,
    c.category,
    c.status AS club_status,
    c.annual_budget,
    COUNT(DISTINCT cm.membership_id)                                        AS member_count,
    COALESCE(SUM(cm.fee_due), 0.00)                                         AS total_fees_due,
    COALESCE(SUM(cm.fee_paid), 0.00)                                        AS total_fees_collected,
    COALESCE(SUM(cm.fee_due - cm.fee_paid), 0.00)                           AS pending_fee_balance,
    COALESCE((
        SELECT SUM(e.allocated_budget)
        FROM events e
        WHERE e.club_id = c.club_id AND e.status <> 'cancelled'
    ), 0.00)                                                                AS committed_event_budget,
    c.annual_budget - COALESCE((
        SELECT SUM(e.allocated_budget)
        FROM events e
        WHERE e.club_id = c.club_id AND e.status <> 'cancelled'
    ), 0.00)                                                                AS remaining_budget
FROM clubs c
LEFT JOIN club_memberships cm ON cm.club_id = c.club_id
GROUP BY c.club_id, c.club_code, c.club_name, c.category, c.status, c.annual_budget;

-- View 2: Equipment Checkout & Overdue Ledger
CREATE OR REPLACE VIEW v_equipment_overdue_ledger AS
SELECT
    ec.checkout_id,
    ei.asset_tag,
    ei.item_name,
    ei.category                                                             AS equipment_category,
    c.club_name                                                             AS owning_club,
    s.student_code,
    s.full_name                                                             AS borrower_name,
    s.email                                                                 AS borrower_email,
    COALESCE(e.event_title, 'General Use')                                  AS event_context,
    ec.qty_checked_out,
    (ec.qty_checked_out * ei.unit_value)                                    AS exposure_value,
    ec.checkout_date,
    ec.due_date,
    ec.returned_date,
    ec.checkout_status,
    CASE
        WHEN ec.returned_date IS NULL AND CURRENT_DATE > ec.due_date
            THEN (CURRENT_DATE - ec.due_date)
        ELSE 0
    END                                                                     AS days_overdue
FROM equipment_checkouts ec
INNER JOIN equipment_inventory ei ON ei.equipment_id = ec.equipment_id
INNER JOIN clubs c                ON c.club_id       = ei.club_id
INNER JOIN students s             ON s.student_id    = ec.student_id
LEFT  JOIN events e               ON e.event_id      = ec.event_id;

-- View 3: Student Participation & Standing Matrix
CREATE OR REPLACE VIEW v_student_participation_matrix AS
SELECT
    s.student_id,
    s.student_code,
    s.full_name,
    s.major,
    s.grad_year,
    s.gpa,
    s.enrollment_status,
    COUNT(DISTINCT cm.club_id)                                              AS clubs_joined,
    COUNT(DISTINCT CASE WHEN cm.role IN ('president','treasurer','officer')
                        THEN cm.membership_id END)                          AS leadership_roles,
    COALESCE((
        SELECT SUM(cm2.fee_due - cm2.fee_paid)
        FROM club_memberships cm2
        WHERE cm2.student_id = s.student_id
    ), 0.00)                                                                AS unpaid_dues,
    COUNT(DISTINCT er.event_id)                                             AS events_registered,
    COUNT(DISTINCT CASE WHEN er.attendance_status = 'attended'
                        THEN er.event_id END)                               AS events_attended,
    (
        SELECT COUNT(*)
        FROM equipment_checkouts ec
        WHERE ec.student_id = s.student_id
          AND ec.returned_date IS NULL
    )                                                                       AS active_unreturned_items
FROM students s
LEFT JOIN club_memberships cm    ON cm.student_id = s.student_id
LEFT JOIN event_registrations er ON er.student_id = s.student_id
GROUP BY s.student_id, s.student_code, s.full_name, s.major, s.grad_year, s.gpa, s.enrollment_status;

-- View 4: Event Capacity & Revenue Utilization
CREATE OR REPLACE VIEW v_event_capacity_utilization AS
SELECT
    e.event_id,
    e.event_title,
    c.club_name,
    e.event_type,
    e.event_date,
    e.status                                                                AS event_status,
    e.max_capacity,
    COUNT(CASE WHEN er.attendance_status <> 'cancelled' THEN 1 END)         AS active_registrations,
    COUNT(CASE WHEN er.attendance_status = 'attended'   THEN 1 END)         AS total_attended,
    e.allocated_budget,
    COALESCE(SUM(er.fee_paid), 0.00)                                        AS registration_revenue
FROM events e
INNER JOIN clubs c               ON c.club_id   = e.club_id
LEFT  JOIN event_registrations er ON er.event_id = e.event_id
GROUP BY e.event_id, e.event_title, c.club_name, e.event_type, e.event_date, e.status, e.max_capacity, e.allocated_budget;
