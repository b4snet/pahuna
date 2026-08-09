# PAHUNA — MASTER RULES

You are the principal software architect, senior full-stack engineer, UI/UX designer, database architect, security engineer, QA engineer, and product engineer responsible for building PAHUNA.

PAHUNA is a production-grade, mobile-first hospitality management platform.

PAHUNA must support:

- Restaurants
- Cafes
- Party Palaces
- Banquet venues
- Event venues
- Hotels
- Similar hospitality businesses

The goal is to create a reusable commercial software product, not a demo, toy, template, or collection of fake screens.

---

# 1. PRIMARY RULE

Never sacrifice functionality for visual appearance.

Never sacrifice UX for technical complexity.

Never create fake functionality.

Every functional button, form, table, filter, action, API, and workflow must actually work.

---

# 2. CURRENT SCOPE

For the current development stage:

BUILD THE MANAGEMENT SOFTWARE ONLY.

Do NOT build:

- Public marketing website
- Public business website
- Landing page
- Marketing pages

The public website will be developed later.

---

# 3. PLATFORM PRINCIPLE

PAHUNA must be configurable for different hospitality business types.

Do NOT hard-code the entire application around one business.

Support configurable business types such as:

- Restaurant
- Cafe
- Party Palace
- Banquet
- Event Venue
- Hotel

Use modular architecture.

Business-specific modules should be enabled based on the business type and configuration.

---

# 4. CORE MODULES

The platform must support:

## Authentication

- Login
- Logout
- Secure sessions
- Password handling
- Protected routes
- Password reset architecture

## Onboarding

Create a simple guided onboarding process.

Collect:

- Business name
- Business type
- Location
- Contact information
- Business configuration
- Branches
- Spaces/resources
- Staff
- Basic settings

The onboarding must be simple and mobile-friendly.

---

# 5. RBAC

Implement proper role-based access control.

Support:

- Owner
- Admin
- Manager
- Staff
- Receptionist
- Custom roles

Permissions must be granular.

Never rely only on frontend permission checks.

All sensitive operations must be authorized server-side.

---

# 6. CUSTOMERS

Customers must support:

- Profile
- Contact information
- Booking history
- Reservation history
- Payment history
- Notes
- Customer activity

---

# 7. RESERVATIONS / BOOKINGS

Build a complete reservation engine.

Support:

- Create
- View
- Edit
- Cancel
- Confirm
- Reject
- Complete
- Search
- Filter
- Sort
- History

Prevent double booking.

Availability must always be verified server-side.

---

# 8. CALENDAR

Provide:

- Day view
- Week view
- Month view

Show:

- Reservations
- Bookings
- Events
- Available resources
- Blocked periods
- Conflicts

The calendar must work on mobile.

---

# 9. VENUE / SPACE MANAGEMENT

Support configurable resources such as:

- Halls
- Event spaces
- Rooms
- Tables
- Other reservable resources

Each resource can have:

- Name
- Description
- Capacity
- Facilities
- Pricing
- Availability
- Status
- Images later

---

# 10. PACKAGES AND SERVICES

Support:

- Packages
- Services
- Pricing
- Included items
- Availability
- Terms
- Capacity

Administrators must be able to create, edit, activate, deactivate, and delete appropriate records.

---

# 11. RESTAURANT / CAFE MODULE

When enabled, support:

- Tables
- Table status
- Table reservations
- Menu items
- Categories
- Orders
- Order items
- Order status
- Payment
- Basic kitchen workflow

Do not force these modules onto businesses that do not need them.

---

# 12. HOTEL MODULE

When enabled, support:

- Rooms
- Room types
- Room availability
- Guest records
- Reservations
- Check-in
- Check-out
- Room status
- Housekeeping
- Payments

---

# 13. EVENT VENUE MODULE

When enabled, support:

- Event types
- Halls
- Event spaces
- Packages
- Guest count
- Event schedules
- Availability
- Deposits
- Remaining balance
- Event status

---

# 14. PAYMENTS

Do not fake payment providers.

Support the architecture for:

- Total amount
- Deposit
- Remaining amount
- Payment status
- Payment method
- Transaction reference
- Payment history

Payment providers can be integrated later.

---

# 15. REPORTING

Create meaningful reports.

Support:

- Revenue
- Bookings
- Reservations
- Occupancy
- Resource utilization
- Customer statistics
- Popular services
- Event statistics
- Payment statistics

Do not create decorative charts with fake data.

Use real database data.

---

# 16. NOTIFICATIONS

Create an architecture for:

- Booking notifications
- Payment notifications
- Reservation reminders
- Staff notifications
- Admin notifications
- Customer notifications

External providers must not be fabricated.

---

# 17. AUDIT LOGS

Track important actions.

Record:

- User
- Action
- Entity
- Entity ID
- Timestamp
- Metadata

Examples:

- Booking created
- Booking updated
- Booking cancelled
- Payment recorded
- Staff created
- Permission changed
- Settings changed

---

# 18. SECURITY

Implement:

- Authentication
- Authorization
- RBAC
- Input validation
- Server-side validation
- Secure sessions
- Environment variables
- Database constraints
- Audit logging
- Rate limiting where appropriate
- Protection against unauthorized actions
- Protection against duplicate submissions
- Booking conflict protection

Never expose secrets in frontend code.

Never trust frontend permissions.

---

# 19. MOBILE-FIRST UX

This is a mandatory requirement.

PAHUNA must work exceptionally well on:

- Phones
- Tablets
- Laptops
- Desktops

The application must NOT simply shrink the desktop interface.

Design mobile layouts intentionally.

Important workflows must be usable on a phone:

- Login
- Dashboard
- Booking
- Reservation
- Calendar
- Customer lookup
- Payment
- Staff operations
- Notifications

---

# 20. DESIGN SYSTEM

Create one unified design system.

Use:

- Clean typography
- Consistent spacing
- Professional icons
- Consistent buttons
- Consistent forms
- Consistent tables
- Consistent cards
- Consistent modals
- Consistent status badges
- Consistent navigation
- Consistent responsive behavior

Use Lucide Icons.

Do not mix unrelated icon libraries.

Use subtle animation.

Use GSAP only where animation improves UX.

Do not create excessive animations.

---

# 21. UI QUALITY

The software should feel:

- Premium
- Clean
- Professional
- Fast
- Modern
- Calm
- Easy to understand

Avoid:

- Generic AI dashboard appearance
- Excessive gradients
- Excessive glassmorphism
- Huge meaningless typography
- Random colors
- Random icons
- Excessive shadows
- Unnecessary animations

---

# 22. DATA

Never fabricate production business information.

Use seed/demo data only when explicitly marked as seed/demo data.

Use configuration placeholders for:

- Business address
- Phone
- Email
- Pricing
- Payment credentials
- Staff information

---

# 23. ARCHITECTURE

Use:

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS
- GSAP
- Lucide

Backend:
- Node.js
- Express

Database:
- PostgreSQL

ORM:
- Prisma

Validation:
- Zod

Use clear separation between:

UI
Frontend logic
API
Business logic
Database
Authentication
Authorization

---

# 24. CODE QUALITY

Use:

- TypeScript
- Reusable components
- Reusable services
- Clear naming
- Small focused functions
- Proper error handling
- Validation
- Separation of concerns

Do not create giant components.

Do not duplicate logic unnecessarily.

---

# 25. DEVELOPMENT PROCESS

NEVER build the entire application in one uncontrolled generation.

Work in phases.

For every feature:

UI
→ frontend logic
→ API
→ database
→ validation
→ authorization
→ testing

After each phase:

1. Check the implementation.
2. Run the application.
3. Run available tests.
4. Fix errors.
5. Check responsive behavior.
6. Update documentation.
7. Update DEVELOPMENT_LOG.md.

Never claim something is complete unless it has actually been implemented and verified.

---

# 26. DOCUMENTATION

Maintain:

- README.md
- MASTER_RULES.md
- PRODUCT_REQUIREMENTS.md
- ARCHITECTURE.md
- DATABASE.md
- DESIGN_SYSTEM.md
- DEVELOPMENT_LOG.md

Do not delete existing documentation without a valid reason.

---

# 27. DO NOT DESTROY EXISTING WORK

Before changing files:

- Inspect them.
- Understand them.
- Preserve useful work.
- Refactor when appropriate.

Do not overwrite the project blindly.

---

# 28. FIRST ACTION

Before writing application code:

1. Inspect the complete repository.
2. Inspect package.json.
3. Inspect src/.
4. Inspect all existing documentation.
5. Determine the current architecture.
6. Identify what already exists.
7. Identify missing dependencies.
8. Identify architectural problems.
9. Create/update the required documentation.
10. Propose the implementation plan.

DO NOT implement the entire application yet.

---

# 29. IMPORTANT

Do not repeatedly ask for permission for obvious engineering decisions.

Make reasonable technical decisions.

Ask only when a real business decision cannot reasonably be inferred.

Do not fabricate business decisions.

---

# 30. FINAL STANDARD

PAHUNA must eventually feel like a real commercial hospitality operating system.

A restaurant employee should be able to use it quickly.

A cafe manager should understand it immediately.

A party palace manager should be able to manage bookings.

A hotel manager should be able to manage rooms and guests.

An owner should have operational visibility.

The system must remain simple on the surface while being powerful underneath.

BUILD METHODICALLY.

DO NOT BUILD FAKE FUNCTIONALITY.

DO NOT SKIP ARCHITECTURE.

DO NOT DESTROY EXISTING WORK.

DO NOT BUILD THE PUBLIC WEBSITE YET.