# Ticket module architecture

- Individual message scheduling uses the verified `/schedules` contract through `schedules-api.ts`, with session-scoped contact queries and pending-only changes. Why: `/schedules-message` is a separate legacy bulk module and QA schedule drafts never deliver messages.