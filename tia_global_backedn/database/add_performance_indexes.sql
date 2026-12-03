-- ==============================================================================
-- TIA GLOBAL DATABASE PERFORMANCE INDEXES
-- Non-destructive indexes to boost query execution speed under heavy concurrency
-- ==============================================================================

-- 1. Student Invoices & Payments Indexes
CREATE INDEX IF NOT EXISTS idx_student_invoice_student_status ON student_invoice (student_id, invoice_status);
CREATE INDEX IF NOT EXISTS idx_student_invoice_parent_status ON student_invoice (parent_id, invoice_status);
CREATE INDEX IF NOT EXISTS idx_student_invoice_due_date ON student_invoice (due_date);
CREATE INDEX IF NOT EXISTS idx_student_invoice_created_at ON student_invoice (created_at);

-- 2. Parent-Student Relationship Indexes
CREATE INDEX IF NOT EXISTS idx_parent_students_parent ON parent_students (parent_id);
CREATE INDEX IF NOT EXISTS idx_parent_students_student ON parent_students (student_id);

-- 3. Assignment Submissions Indexes
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_student_asg ON assignment_submissions (student_id, assignment_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_status ON assignment_submissions (status);

-- 4. Chat Messages & Conversations Indexes
CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created ON chat_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_sender ON chat_messages (sender_id);

-- 5. Support Tickets Indexes
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_status ON support_tickets (user_id, status);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages (ticket_id);
