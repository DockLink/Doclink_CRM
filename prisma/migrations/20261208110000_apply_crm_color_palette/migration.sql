UPDATE "pipeline_stages"
SET "color" = CASE "name"
  WHEN 'New Lead' THEN '#94A3B8'
  WHEN 'No Answer' THEN '#FB923C'
  WHEN 'Try Again' THEN '#F97316'
  WHEN 'Conversation' THEN '#38BDF8'
  WHEN 'Proposal Sent' THEN '#6366F1'
  WHEN 'Meeting Booked' THEN '#F59E0B'
  WHEN 'Closed Won' THEN '#16A34A'
  WHEN 'Closed Lost' THEN '#57534E'
  WHEN 'Dead Lead' THEN '#DC2626'
END
WHERE "name" IN (
  'New Lead',
  'No Answer',
  'Try Again',
  'Conversation',
  'Proposal Sent',
  'Meeting Booked',
  'Closed Won',
  'Closed Lost',
  'Dead Lead'
);
