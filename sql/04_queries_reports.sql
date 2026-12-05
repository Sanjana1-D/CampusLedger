-- ============================================================================
-- CampusLedger: Analytical Queries, JOINs, Aggregates & Reports (04_queries_reports.sql)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: MULTI-TABLE JOINS
-- ----------------------------------------------------------------------------

-- Q1: 4-Table INNER/LEFT JOIN showing overdue equipment with borrower & event details
SELECT
    ec.checkout_id,
    ei.asset_tag,
    ei.item_name,
    c.club_name,
    s.full_name AS borrower,
    s.email,
    COALESCE(e.event_title, 'Independent Checkout') AS linked_event,
    ec.due_date,
    (ec.qty_checked_out * ei.unit_value) AS asset_exposure
FROM equipment_checkouts ec
INNER JOIN equipment_inventory ei ON ec.equipment_id = ei.equipment_id
INNER JOIN clubs c                ON ei.club_id      = c.club_id
INNER JOIN students s             ON ec.student_id   = s.student_id
LEFT  JOIN events e               ON ec.event_id     = e.event_id
WHERE ec.returned_date IS NULL
ORDER BY ec.due_date ASC;

-- ----------------------------------------------------------------------------
-- SECTION B: AGGREGATE METRICS (COUNT, SUM, AVG, MIN, MAX)
-- ----------------------------------------------------------------------------

-- Q2: Campus-wide Club Financial & Academic Aggregates
SELECT
    COUNT(DISTINCT c.club_id)              AS total_clubs,
    SUM(c.annual_budget)                   AS combined_annual_budget,
    ROUND(AVG(c.annual_budget), 2)         AS avg_club_budget,
    MIN(c.membership_fee)                  AS min_membership_fee,
    MAX(c.membership_fee)                  AS max_membership_fee
FROM clubs c;

-- Q3: Equipment Inventory Valuation Aggregates by Category
SELECT
    ei.category,
    COUNT(*)                               AS asset_lines,
    SUM(ei.total_qty)                      AS total_units,
    SUM(ei.available_qty)                  AS available_units,
    SUM(ei.total_qty * ei.unit_value)      AS total_inventory_value,
    ROUND(AVG(ei.unit_value), 2)           AS avg_unit_value,
    MIN(ei.unit_value)                     AS min_unit_value,
    MAX(ei.unit_value)                     AS max_unit_value
FROM equipment_inventory ei
GROUP BY ei.category
ORDER BY total_inventory_value DESC;

-- ----------------------------------------------------------------------------
-- SECTION C: NESTED SUBQUERIES (Scalar, IN, EXISTS, Correlated)
-- ----------------------------------------------------------------------------

-- Q4: Scalar Subquery — Students whose GPA exceeds the campus average
SELECT
    s.student_code,
    s.full_name,
    s.major,
    s.gpa
FROM students s
WHERE s.gpa > (SELECT AVG(gpa) FROM students)
ORDER BY s.gpa DESC;

-- Q5: Correlated Subquery + EXISTS — Students with BOTH unpaid club fees AND unreturned equipment
SELECT
    s.student_code,
    s.full_name,
    s.email,
    s.enrollment_status
FROM students s
WHERE EXISTS (
    SELECT 1
    FROM club_memberships cm
    WHERE cm.student_id = s.student_id
      AND cm.fee_due > cm.fee_paid
      AND cm.payment_status IN ('pending', 'partial')
)
AND EXISTS (
    SELECT 1
    FROM equipment_checkouts ec
    WHERE ec.student_id = s.student_id
      AND ec.returned_date IS NULL
);

-- Q6: IN Subquery — Equipment items that have never been checked out
SELECT
    ei.asset_tag,
    ei.item_name,
    ei.category,
    ei.total_qty,
    ei.unit_value
FROM equipment_inventory ei
WHERE ei.equipment_id NOT IN (
    SELECT DISTINCT equipment_id FROM equipment_checkouts
);

-- ----------------------------------------------------------------------------
-- SECTION D: THE 3 EXECUTIVE REPORTS (Querying Views & Base Tables)
-- ----------------------------------------------------------------------------

-- Report 1: Club Fee & Budget Report
SELECT
    club_code,
    club_name,
    category,
    member_count,
    annual_budget,
    committed_event_budget,
    remaining_budget,
    total_fees_due,
    total_fees_collected,
    pending_fee_balance,
    CASE
        WHEN total_fees_due > 0
            THEN ROUND((total_fees_collected / total_fees_due) * 100, 1)
        ELSE 100.0
    END AS collection_rate_pct
FROM v_club_fee_budget_summary
ORDER BY pending_fee_balance DESC, club_name ASC;

-- Report 2: Equipment Checkout / Overdue Report
SELECT
    checkout_id,
    asset_tag,
    item_name,
    owning_club,
    borrower_name,
    borrower_email,
    event_context,
    qty_checked_out,
    exposure_value,
    checkout_date,
    due_date,
    returned_date,
    checkout_status,
    days_overdue
FROM v_equipment_overdue_ledger
ORDER BY
    CASE checkout_status
        WHEN 'overdue'     THEN 1
        WHEN 'checked_out' THEN 2
        WHEN 'lost'        THEN 3
        ELSE 4
    END,
    days_overdue DESC;

-- Report 3: Student Participation Report
SELECT
    student_code,
    full_name,
    major,
    grad_year,
    gpa,
    enrollment_status,
    clubs_joined,
    leadership_roles,
    events_registered,
    events_attended,
    unpaid_dues,
    active_unreturned_items
FROM v_student_participation_matrix
ORDER BY events_attended DESC, clubs_joined DESC, full_name ASC;
