export interface PresetSqlQuery {
  id: string;
  category: 'join' | 'aggregate' | 'subquery' | 'view' | 'report';
  title: string;
  description: string;
  sql: string;
}

export const PRESET_SQL_QUERIES: PresetSqlQuery[] = [
  {
    id: 'join-overdue-gear',
    category: 'join',
    title: '4-Table JOIN: Unreturned Equipment & Borrower Ledger',
    description: 'Joins equipment_checkouts, equipment_inventory, clubs, students, and events (LEFT JOIN) for all unreturned gear.',
    sql: `SELECT
    ec.checkout_id,
    ei.asset_tag,
    ei.item_name,
    c.club_name,
    s.full_name AS borrower,
    s.email,
    COALESCE(e.event_title, 'Independent Checkout') AS linked_event,
    ec.due_date,
    ec.checkout_status,
    (ec.qty_checked_out * ei.unit_value) AS asset_exposure
FROM equipment_checkouts ec
INNER JOIN equipment_inventory ei ON ec.equipment_id = ei.equipment_id
INNER JOIN clubs c ON ei.club_id = c.club_id
INNER JOIN students s ON ec.student_id = s.student_id
LEFT JOIN events e ON ec.event_id = e.event_id
WHERE ec.returned_date IS NULL
ORDER BY ec.due_date ASC`,
  },
  {
    id: 'agg-club-budgets',
    category: 'aggregate',
    title: 'Aggregate Metrics: Campus Club Financial Summary',
    description: 'Computes COUNT, SUM, AVG, MIN, and MAX across all clubs.',
    sql: `SELECT
    COUNT(c.club_id) AS total_clubs,
    SUM(c.annual_budget) AS combined_annual_budget,
    ROUND(AVG(c.annual_budget), 2) AS avg_club_budget,
    MIN(c.membership_fee) AS min_membership_fee,
    MAX(c.membership_fee) AS max_membership_fee
FROM clubs c`,
  },
  {
    id: 'agg-equip-category',
    category: 'aggregate',
    title: 'Aggregate Metrics: Equipment Valuation by Category',
    description: 'Groups equipment inventory by category with COUNT, SUM, AVG, MIN, and MAX unit values.',
    sql: `SELECT
    ei.category,
    COUNT(*) AS asset_lines,
    SUM(ei.total_qty) AS total_units,
    SUM(ei.available_qty) AS available_units,
    SUM(ei.total_qty * ei.unit_value) AS total_inventory_value,
    ROUND(AVG(ei.unit_value), 2) AS avg_unit_value,
    MIN(ei.unit_value) AS min_unit_value,
    MAX(ei.unit_value) AS max_unit_value
FROM equipment_inventory ei
GROUP BY ei.category
ORDER BY total_inventory_value DESC`,
  },
  {
    id: 'subquery-above-avg-gpa',
    category: 'subquery',
    title: 'Scalar Subquery: Students Above Campus Average GPA',
    description: 'Uses a scalar subquery in the WHERE clause to filter students exceeding the mean GPA.',
    sql: `SELECT
    s.student_code,
    s.full_name,
    s.major,
    s.grad_year,
    s.gpa
FROM students s
WHERE s.gpa > (SELECT AVG(gpa) FROM students)
ORDER BY s.gpa DESC`,
  },
  {
    id: 'subquery-risk-students',
    category: 'subquery',
    title: 'Correlated EXISTS Subquery: Unpaid Fees & Unreturned Gear',
    description: 'Identifies students who simultaneously have unpaid club fees AND unreturned equipment checkouts.',
    sql: `SELECT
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
)`,
  },
  {
    id: 'subquery-idle-equipment',
    category: 'subquery',
    title: 'NOT IN Subquery: Unutilized Equipment Assets',
    description: 'Finds equipment inventory items that have zero checkout history.',
    sql: `SELECT
    ei.asset_tag,
    ei.item_name,
    ei.category,
    ei.total_qty,
    ei.unit_value
FROM equipment_inventory ei
WHERE ei.equipment_id NOT IN (
    SELECT equipment_id FROM equipment_checkouts
)`,
  },
  {
    id: 'view-club-fees',
    category: 'view',
    title: 'SQL View: v_club_fee_budget_summary',
    description: 'Queries the Club Fee & Budget SQL View directly.',
    sql: `SELECT
    club_code,
    club_name,
    member_count,
    annual_budget,
    committed_event_budget,
    remaining_budget,
    total_fees_due,
    total_fees_collected,
    pending_fee_balance,
    collection_rate_pct
FROM v_club_fee_budget_summary
ORDER BY pending_fee_balance DESC`,
  },
  {
    id: 'view-equipment-overdue',
    category: 'view',
    title: 'SQL View: v_equipment_overdue_ledger',
    description: 'Queries the Equipment Checkout & Overdue SQL View.',
    sql: `SELECT
    checkout_id,
    asset_tag,
    item_name,
    borrower_name,
    checkout_status,
    due_date,
    days_overdue,
    exposure_value
FROM v_equipment_overdue_ledger
ORDER BY days_overdue DESC, due_date ASC`,
  },
  {
    id: 'view-student-participation',
    category: 'view',
    title: 'SQL View: v_student_participation_matrix',
    description: 'Queries the Student Participation SQL View across clubs, events, dues, and gear.',
    sql: `SELECT
    student_code,
    full_name,
    major,
    gpa,
    clubs_joined,
    leadership_roles,
    events_attended,
    unpaid_dues,
    active_unreturned_items
FROM v_student_participation_matrix
ORDER BY events_attended DESC, clubs_joined DESC`,
  },
  {
    id: 'view-event-utilization',
    category: 'view',
    title: 'SQL View: v_event_capacity_utilization',
    description: 'Queries event capacity fill rates and registration fee revenue.',
    sql: `SELECT
    event_id,
    event_title,
    club_name,
    event_date,
    event_status,
    max_capacity,
    active_registrations,
    total_attended,
    registration_revenue
FROM v_event_capacity_utilization
ORDER BY event_date DESC`,
  },
];

export const SQL_SCRIPT_FILES = [
  {
    filename: '01_schema.sql',
    title: '3NF Normalized Table Definitions & Constraints',
    summary: 'Creates 7 normalized tables with SERIAL primary keys, foreign keys (CASCADE/RESTRICT/SET NULL), NOT NULL, UNIQUE, CHECK, DEFAULT constraints, and reporting indexes.',
  },
  {
    filename: '02_seed.sql',
    title: 'Sample & Edge-Case Seed Data',
    summary: 'Populates 12 students, 5 clubs, 18 memberships, 8 events, 20 registrations, 10 equipment lines, and 13 checkouts including pending fees, waived fees, overdue gear, and damaged returns.',
  },
  {
    filename: '03_views.sql',
    title: 'Analytical SQL Views',
    summary: 'Defines 4 reusable views: v_club_fee_budget_summary, v_equipment_overdue_ledger, v_student_participation_matrix, and v_event_capacity_utilization.',
  },
  {
    filename: '04_queries_reports.sql',
    title: 'Multi-Table JOINs, Aggregates, Subqueries & Reports',
    summary: 'Contains multi-table JOINs, COUNT/SUM/AVG/MIN/MAX aggregations, scalar/EXISTS/NOT IN subqueries, and the 3 executive report queries.',
  },
];
