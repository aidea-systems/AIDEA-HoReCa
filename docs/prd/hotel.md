# AIDEA Hotel OS

## Product Requirements Document (PRD) --- Functional Scope v1.0

**Product:** AIDEA Hotel OS\
**Document type:** Product Requirements Document\
**Version:** 1.0\
**Status:** Initial product scope for discovery, architecture, and
development planning\
**Audience:** AIDEA Systems, product and engineering teams, hotel
stakeholders

------------------------------------------------------------------------

## 1. Product Vision

AIDEA Hotel OS is a unified hotel operations and management platform
designed to connect operational workflows, resources, financial
information, employees, guests, and business intelligence in one system.

The product should help hotel owners and managers understand and manage
the entire business---not only reservations and room availability, but
also inventory, purchasing, maintenance, housekeeping, food and
beverage, workforce, energy consumption, costs, and profitability.

AIDEA Hotel should be designed as an industry application built on the
shared AIDEA Core platform. Shared capabilities such as identity,
organizations, permissions, finance, inventory, POS, documents,
integrations, and reporting should be reusable by other AIDEA products,
including AIDEA Cafe and AIDEA Club.

### 1.1 Product goals

-   Provide one operational overview of a hotel or hotel group.
-   Reduce manual work, spreadsheets, duplicate data entry, and
    disconnected workflows.
-   Connect existing systems such as Oracle OPERA and Leasy where
    appropriate.
-   Add operational capabilities that are missing, underused, or
    fragmented in the client's current setup.
-   Improve cost visibility and control at department, location, and
    room level.
-   Automate repeatable workflows while retaining human approval for
    important decisions.
-   Support single-property hotels and multi-property hotel groups.
-   Establish a reusable foundation for other AIDEA industry
    applications.

### 1.2 Product positioning

AIDEA Hotel should not initially be positioned as a replacement for
every existing hotel system. The first implementation should complement
and connect the client's current PMS and other systems, then
progressively take ownership of selected workflows where AIDEA provides
clear value.

------------------------------------------------------------------------

## 2. Users and Roles

The platform should support role-based access and configurable
permissions.

  -----------------------------------------------------------------------
  Role                                Main responsibilities
  ----------------------------------- -----------------------------------
  Owner / Investor                    Group-wide performance,
                                      profitability, strategic overview

  General Manager                     Overall hotel operations and
                                      performance

  Hotel Manager                       Daily operational management

  Front Office Manager                Reception, reservations, guest
                                      billing

  Receptionist                        Check-in, check-out, guest requests

  Housekeeping Manager                Room cleaning, staff allocation,
                                      quality

  Housekeeping Staff                  Cleaning tasks, room status,
                                      consumption reporting

  Chief Engineer                      Maintenance, assets, technical
                                      operations

  Maintenance Technician              Work orders, inspections, repairs

  Procurement Manager                 Suppliers, purchasing, approvals

  Storekeeper                         Receiving, issuing, transfers,
                                      stock counts

  F&B Manager                         Restaurant, bar, kitchen, food cost

  Chef / Kitchen Staff                Recipes, production, stock usage

  Finance Manager                     Accounting data, budgets, costs,
                                      reporting

  HR Manager                          Employee records, schedules,
                                      attendance

  Revenue Manager                     Rates, demand, occupancy, revenue
                                      performance

  Auditor                             Read-only or controlled access to
                                      relevant records

  System Administrator                Configuration, users, permissions,
                                      integrations
  -----------------------------------------------------------------------

Permissions should be configurable by organization, legal entity,
property, department, location, and action.

------------------------------------------------------------------------

## 3. Executive Dashboard

**Purpose:** Give owners and managers a consolidated, current view of
hotel performance.

### 3.1 Key performance indicators

-   Total revenue today, month-to-date, and year-to-date.
-   Operating expenses.
-   Operating profit and EBITDA, where data is available.
-   Occupancy percentage.
-   Available, occupied, out-of-order, and out-of-service rooms.
-   ADR (Average Daily Rate).
-   RevPAR (Revenue per Available Room).
-   GOPPAR (Gross Operating Profit per Available Room).
-   Number of in-house guests.
-   Average length of stay.
-   Average guest spend.
-   Revenue by department.
-   Expenses by department.
-   Labour cost by department.
-   Inventory value.
-   Energy and utility consumption.
-   Outstanding purchase orders and supplier invoices.
-   Open maintenance work orders.
-   Guest complaints and unresolved service requests.

### 3.2 Dashboards and reports

-   Daily, weekly, monthly, and annual performance.
-   Current period versus previous period.
-   Actual versus budget.
-   Revenue and cost trends.
-   Department profitability.
-   Room-type profitability.
-   Sales-channel performance.
-   Property-to-property comparisons.
-   Forecast versus actual performance.

### 3.3 Alerts and notifications

-   Inventory below minimum stock.
-   Unusual consumption or cost variance.
-   Budget threshold exceeded.
-   Pending purchase approvals.
-   Overdue maintenance tasks.
-   Unresolved guest complaints.
-   Upcoming certificate, contract, or service expiry.
-   Unusual energy or water consumption.
-   Integration or synchronization failures.

------------------------------------------------------------------------

## 4. Property Management System (PMS) and Front Office

**Purpose:** Provide core hotel property-management capabilities when
required, or integrate with an existing PMS such as Oracle OPERA.

### 4.1 Reservations

-   Create, edit, cancel, and manage reservations.
-   Individual, group, corporate, and agency reservations.
-   Walk-in reservations.
-   Waiting lists.
-   Reservation amendments and room changes.
-   Room assignment.
-   Availability and rate-plan views.
-   Deposits and prepayments.
-   Special requests and guest preferences.
-   Reservation notes and history.
-   Cancellation and no-show tracking.
-   Overbooking controls.
-   Booking-source attribution.
-   Reservation confirmations and notifications.
-   Channel-manager and OTA integrations, where supported.

### 4.2 Front desk

-   Check-in and check-out.
-   Express check-in and check-out.
-   Early check-in and late check-out.
-   Walk-in guest registration.
-   Room assignment and reassignment.
-   Room upgrades.
-   Guest and occupant management.
-   Key-card or digital-key integration, where supported.
-   Guest document handling in accordance with applicable law.
-   Guest requests and service notes.
-   Deposit handling.
-   Night audit support.
-   Reception task lists and shift handover.

### 4.3 Room management

-   Buildings, floors, room groups, and room types.
-   Room capacity and bed configuration.
-   Room amenities and equipment.
-   Room status and status history.
-   Room blocking.
-   Out-of-order and out-of-service status.
-   Room inspection status.
-   Room-level maintenance history.
-   Room-level inventory and consumption reporting.

### 4.4 Guest billing and folios

-   Guest folios.
-   Individual and group billing.
-   Split and merged folios.
-   Deposits and prepayments.
-   Additional charges.
-   Refunds and corrections.
-   Multiple payment methods.
-   Charge-to-room transactions.
-   City tax / tourist tax handling, as applicable.
-   Invoice and fiscal-document integration.
-   Billing audit trail.

------------------------------------------------------------------------

## 5. Housekeeping Management

**Purpose:** Coordinate room cleaning, inspections, room readiness, and
housekeeping resources.

### 5.1 Cleaning operations

-   Automatically create cleaning tasks based on reservation and
    room-status events.
-   Checkout cleaning.
-   Stayover cleaning.
-   Deep cleaning.
-   VIP-room preparation.
-   Priority cleaning.
-   Scheduled cleaning.
-   Room inspection and approval.
-   Cleaning checklists by room type.
-   Record cleaning start and completion times.
-   Record the employee responsible.
-   Attach photos where appropriate.
-   Record failed inspections and rework.
-   Confirm room readiness for front desk.

### 5.2 Staff and workload management

-   Assign rooms and tasks to employees.
-   Allocate tasks by floor, zone, or workload.
-   Track task progress.
-   Record delays and exceptions.
-   Reassign tasks.
-   Support mobile task execution.
-   Support offline access where technically feasible.
-   Provide supervisor overview and workload reporting.

### 5.3 Lost and found

-   Register found items.
-   Attach item photos.
-   Record location, date, time, and finder.
-   Link an item to a room or guest when appropriate.
-   Track storage location and item status.
-   Record guest contact and return arrangements.
-   Record collection, shipping, disposal, or donation.

------------------------------------------------------------------------

## 6. Inventory and Consumption Management

**Purpose:** Control stock, movements, consumption, and inventory costs
across hotel departments.

### 6.1 Inventory management

-   Multiple warehouses and storage locations.
-   Central warehouse and department-level stores.
-   Product and item catalogue.
-   Categories, units of measure, and barcodes.
-   Minimum and maximum stock levels.
-   On-hand, reserved, and available quantities.
-   Stock receipts and issues.
-   Transfers between warehouses and departments.
-   Stock adjustments.
-   Stock counts and inventory reconciliation.
-   Damaged, expired, and written-off goods.
-   Supplier returns.
-   Batch and lot tracking where required.
-   Expiry-date tracking.
-   Serial-number tracking for applicable assets.
-   Complete stock movement history.
-   Inventory valuation.

### 6.2 Room consumption standards and normatives

Define standard consumption by:

-   Room type.
-   Number of occupants.
-   Length of stay.
-   Cleaning type.
-   Guest category or service level.
-   VIP or special room setup.
-   Season or hotel policy, where relevant.

Example for a standard double room:

  Item              Example standard quantity
  --------------- ---------------------------
  Shampoo                             2 units
  Shower gel                          2 units
  Soap                                2 units
  Toilet paper                        2 rolls
  Bottled water                     2 bottles
  Towels                              4 units
  Slippers                            2 pairs

The quantities above are illustrative and must be configurable by the
hotel.

### 6.3 Consumption tracking and analysis

-   Calculate expected consumption from room activity.
-   Record actual consumption by employee or task.
-   Compare actual and expected consumption.
-   Track consumption by room, floor, room type, department, and period.
-   Calculate consumable cost per occupied room and per guest.
-   Identify unusual variances.
-   Forecast consumption using occupancy and reservation data.
-   Support manual corrections with reason codes and audit history.

### 6.4 Replenishment

-   Create internal stock requests.
-   Suggest replenishment quantities.
-   Trigger low-stock notifications.
-   Generate draft purchase requests.
-   Support approval before purchase.
-   Track fulfilment of internal requests.

------------------------------------------------------------------------

## 7. Procurement and Supplier Management

**Purpose:** Manage suppliers, purchasing workflows, pricing, approvals,
and deliveries.

### 7.1 Supplier records

-   Supplier profiles and contact details.
-   Supplier categories.
-   Contracts and commercial terms.
-   Payment terms.
-   Product catalogues and price lists.
-   Historical prices.
-   Order history.
-   Delivery lead times.
-   Supplier ratings and performance notes.
-   Document and certificate records.

### 7.2 Purchasing workflow

-   Purchase requests.
-   Purchase orders.
-   Multi-level approval workflows.
-   Approval limits by role, department, or amount.
-   Request for quotation.
-   Supplier quote comparison.
-   Purchase order dispatch.
-   Delivery tracking.
-   Goods receiving.
-   Partial delivery handling.
-   Ordered-versus-delivered comparison.
-   Invoice matching support.
-   Returns and supplier claims.

### 7.3 Procurement analytics

-   Price history and price changes.
-   Supplier price comparisons.
-   Spend by supplier, product, department, and property.
-   Budget versus actual purchasing.
-   Supplier delivery performance.
-   Identification of unusual price increases.
-   Savings and purchasing trend reports.

------------------------------------------------------------------------

## 8. Maintenance and Facility Management

**Purpose:** Manage hotel assets, technical issues, preventive
maintenance, and repair costs.

### 8.1 Asset register

-   Register equipment, furniture, and technical assets.
-   Asset category and description.
-   Manufacturer, model, and serial number.
-   Purchase date and purchase value.
-   Supplier and warranty information.
-   Assigned property and location.
-   Responsible department.
-   Asset status.
-   Service and repair history.
-   Useful life and depreciation data, where applicable.

### 8.2 Maintenance operations

-   Create maintenance requests.
-   Create and assign work orders.
-   Set priority and due date.
-   Track work-order status.
-   Attach photos and documents.
-   Record diagnosis and resolution.
-   Record labour and parts used.
-   Record internal and external service costs.
-   Track contractor work.
-   Maintain a complete intervention history.

### 8.3 Preventive maintenance

-   Recurring maintenance schedules.
-   Service intervals by asset or system.
-   Automated reminders.
-   Inspection checklists.
-   Maintenance calendars.
-   Overdue-task alerts.
-   Compliance and service evidence.

### 8.4 Facility categories

-   HVAC and air conditioning.
-   Elevators.
-   Swimming pools.
-   Heating systems.
-   Water systems.
-   Electrical installations.
-   Fire-safety systems.
-   Kitchen equipment.
-   Laundry equipment.
-   Guest-room equipment.
-   Outdoor areas and parking facilities.

### 8.5 QR asset management

-   Generate a QR code for each asset.
-   Scan an asset using a mobile device.
-   View asset details and service history.
-   Submit a fault report.
-   Create a work order.
-   View warranty and next service date.

------------------------------------------------------------------------

## 9. Food and Beverage Management

**Purpose:** Manage hotel restaurants, bars, kitchens, room service, and
their operational costs.

This module should share common services with AIDEA Cafe, especially
POS, product catalogue, orders, payments, inventory, recipes, and
reporting.

### 9.1 Restaurant operations

-   Restaurant POS.
-   Table and floor management.
-   Table reservations.
-   Orders and order items.
-   Menu and price-list management.
-   Discounts and promotions.
-   Waiter and cashier assignment.
-   Kitchen display system integration.
-   Split bills and combined bills.
-   Room-charge transactions.
-   Room service orders.
-   Service and sales reporting.

### 9.2 Kitchen management

-   Recipe and ingredient management.
-   Standard recipes and portion sizes.
-   Recipe costing.
-   Food cost percentage.
-   Ingredient stock deduction.
-   Food production and preparation records.
-   Buffet planning.
-   Waste and spoilage recording.
-   Temperature-control records.
-   Allergen information.
-   Nutritional information, where required.
-   Recipe version history.

### 9.3 Bar management

-   Beverage catalogue.
-   Cocktail recipes.
-   Standard pouring measures.
-   Bottle and keg tracking.
-   Bar stock counts.
-   Sales and consumption comparison.
-   Beverage cost percentage.
-   Waste, breakage, and write-off records.

------------------------------------------------------------------------

## 10. Linen and Laundry Management

**Purpose:** Track linen, towels, uniforms, laundry movements, and
related costs.

-   Register linen, towels, bedding, tablecloths, and uniforms.
-   Track clean and dirty quantities.
-   Record collection from departments.
-   Record dispatch to internal or external laundry.
-   Record returned quantities.
-   Record damaged, missing, and written-off items.
-   Track laundry supplier and service costs.
-   Calculate laundry cost per occupied room.
-   Monitor stock levels by department.
-   Set minimum stock quantities.
-   Track washing cycles where relevant.
-   Report linen losses and replacement requirements.

------------------------------------------------------------------------

## 11. Workforce and HR Management

**Purpose:** Support employee records, schedules, attendance, and
operational workforce planning.

### 11.1 Employee records

-   Employee profiles.
-   Job positions and departments.
-   Employment and contract records.
-   Relevant documents and certificates.
-   Training records.
-   Uniform and equipment assignments.
-   Document expiry reminders.
-   Employment status and history.

### 11.2 Scheduling and attendance

-   Shift planning.
-   Shift templates.
-   Employee availability.
-   Shift swaps and replacements.
-   Attendance records.
-   Working-time records.
-   Overtime.
-   Night work.
-   Sunday and public-holiday work.
-   Annual leave.
-   Sick leave and other absences.
-   Department-level schedules.
-   Integration with time-clock systems.

### 11.3 Workforce analytics

-   Labour cost by department.
-   Labour cost per occupied room.
-   Planned versus actual staffing.
-   Workload by shift.
-   Housekeeping productivity.
-   Maintenance task completion.
-   Overtime analysis.
-   Staffing forecasts based on occupancy.

Payroll calculation and statutory HR compliance should be handled
through a dedicated payroll system or a separately scoped module unless
requirements are fully defined.

------------------------------------------------------------------------

## 12. Finance and Accounting

**Purpose:** Consolidate financial information and provide
management-level financial control. This module should integrate with
the hotel's accounting system where appropriate.

### 12.1 Revenue management

-   Revenue by department.
-   Revenue by room and room type.
-   Revenue by sales channel.
-   Revenue by guest segment.
-   Revenue by date and season.
-   Ancillary revenue.
-   Food and beverage revenue.
-   Spa, event, and other service revenue.

### 12.2 Expense management

-   Labour costs.
-   Procurement costs.
-   Energy and utility costs.
-   Maintenance costs.
-   Food and beverage costs.
-   Marketing costs.
-   External service costs.
-   Department-level expenses.
-   Property-level expenses.

### 12.3 Financial workflows

-   Supplier invoice records.
-   Customer invoice records.
-   Payment status.
-   Accounts payable data.
-   Accounts receivable data.
-   Cash-flow reporting.
-   Budgets and forecasts.
-   Actual-versus-budget analysis.
-   Profit and loss reporting.
-   Balance-sheet data through accounting integration.
-   Cost centres.
-   Chart-of-accounts mapping.
-   Bank transaction imports or integrations.
-   Accounting-system integration.
-   USALI-aligned reporting, where required.

### 12.4 Cost allocation

-   Allocate shared costs across departments.
-   Allocate costs by property.
-   Allocate costs by legal entity.
-   Calculate cost per occupied room.
-   Calculate cost per guest.
-   Track direct and indirect costs.
-   Maintain allocation rules and history.

AIDEA should distinguish management reporting from statutory accounting.
The system should not be treated as a full accounting replacement unless
that scope is explicitly approved.

------------------------------------------------------------------------

## 13. Revenue and Yield Management

**Purpose:** Support pricing, demand analysis, occupancy forecasting,
and revenue optimization.

-   Rate plans.
-   Seasonal pricing.
-   Dynamic pricing rules.
-   Occupancy analysis.
-   Demand forecasting.
-   Competitor-rate data integration, where licensed and available.
-   Sales-channel performance.
-   ADR.
-   RevPAR.
-   GOPPAR.
-   Pickup analysis.
-   Booking pace analysis.
-   Length-of-stay analysis.
-   Cancellation and no-show analysis.
-   Minimum-stay rules.
-   Room-type yield analysis.
-   Revenue forecasts.
-   Actual-versus-forecast reporting.

Automated rate changes should require configurable rules, limits, and
approval controls.

------------------------------------------------------------------------

## 14. Guest Relationship Management (CRM)

**Purpose:** Maintain guest profiles, preferences, communication
history, and service interactions.

### 14.1 Guest profiles

-   Guest profile and contact details.
-   Reservation history.
-   Stay and spend history.
-   Preferences and service notes.
-   VIP and loyalty status.
-   Guest segmentation.
-   Corporate and travel-agent relationships.
-   Communication history.
-   Repeat-guest identification.

Sensitive guest information must have restricted access, a defined
purpose, retention rules, and appropriate legal safeguards.

### 14.2 Guest communication

-   Email integration.
-   SMS integration.
-   Messaging-provider integrations.
-   Pre-arrival communications.
-   In-stay communications.
-   Post-stay communications.
-   Automated confirmations and reminders.
-   Guest surveys.
-   Birthday or occasion messages where permitted.
-   Offers for returning guests.

### 14.3 Guest experience

-   Digital check-in workflows.
-   Digital concierge.
-   Guest service requests.
-   Room-service requests.
-   Additional-service bookings.
-   Spa and wellness bookings.
-   Transfer requests.
-   Complaint management.
-   Guest satisfaction tracking.

------------------------------------------------------------------------

## 15. Reputation Management

**Purpose:** Monitor guest feedback and identify recurring service
issues.

-   Review aggregation from supported platforms.
-   Google review integration, where available.
-   Booking.com review integration, where available.
-   Tripadvisor integration, where available.
-   Guest-rating trends.
-   Sentiment analysis.
-   Review categorization.
-   Detection of recurring complaints.
-   Competitor benchmarking using permitted data sources.
-   Response drafting and workflow.
-   Department-level feedback reports.

Automated publication of replies should be optional and subject to
approval.

------------------------------------------------------------------------

## 16. Energy and Utilities Management

**Purpose:** Monitor utility consumption, identify anomalies, and
support efficiency initiatives.

-   Electricity consumption.
-   Water consumption.
-   Gas consumption.
-   Heating and cooling consumption.
-   Cost by property.
-   Cost by floor or zone where metering allows.
-   Cost per occupied room.
-   Cost per guest.
-   Historical comparisons.
-   Consumption anomaly alerts.
-   Water-leak detection through compatible sensors.
-   Temperature monitoring.
-   Smart-meter integration.
-   Building Management System (BMS) integration.
-   HVAC automation through approved integrations.
-   Energy performance reports.

Room-level or equipment-level measurement requires compatible meters,
sensors, and integrations; it should not be assumed to be available from
PMS data alone.

------------------------------------------------------------------------

## 17. Spa, Wellness, and Additional Services

**Purpose:** Manage revenue-generating services outside accommodation.

-   Treatment catalogue.
-   Appointment booking.
-   Therapist schedules.
-   Room and facility availability.
-   Service price lists.
-   Packages and promotions.
-   Product consumption standards.
-   Service inventory.
-   Guest booking management.
-   Charge-to-room support.
-   Revenue and utilization reporting.
-   Pool and sauna operational checklists.

------------------------------------------------------------------------

## 18. Events and Conference Management

**Purpose:** Manage meetings, conferences, weddings, banquets, and
catering events.

-   Event-space register.
-   Event calendar.
-   Space reservations.
-   Room layouts and capacity.
-   Event requirements.
-   Equipment and technical requirements.
-   Catering requirements.
-   Event proposals and quotations.
-   Contracts and deposits.
-   Event orders and service checklists.
-   Invoicing and payment tracking.
-   Event cost and profitability reporting.

------------------------------------------------------------------------

## 19. Parking Management

**Purpose:** Manage hotel parking and related services.

-   Parking-space register.
-   Space availability.
-   Parking reservations.
-   Vehicle registration.
-   Guest and reservation association.
-   Entry and exit records.
-   Parking charges.
-   Complimentary parking rules.
-   EV charging-point register.
-   Charging-session data through supported integrations.
-   Parking utilization reports.
-   Barrier and access-control integrations.

------------------------------------------------------------------------

## 20. Document and Contract Management

**Purpose:** Centralize operational and business documents.

-   Supplier contracts.
-   Employee contracts.
-   Agency contracts.
-   Lease agreements.
-   Licences and permits.
-   Certificates.
-   Insurance documents.
-   Maintenance records.
-   Inspection reports.
-   Document expiry reminders.
-   Version history.
-   Approval workflows.
-   Signature status.
-   Access permissions.
-   Audit history.
-   Search and metadata.

Electronic signatures require integration with a suitable signing
provider where legally required.

------------------------------------------------------------------------

## 21. Compliance, Safety, and Quality Management

**Purpose:** Help the hotel manage inspections, recurring controls,
safety records, and corrective actions.

-   Fire-safety inspection records.
-   Occupational health and safety records.
-   Sanitary inspection records.
-   HACCP documentation and checklists.
-   Food-temperature records.
-   Hygiene inspections.
-   Regulatory inspection records.
-   Licence and certificate expiry dates.
-   Incident and accident records.
-   Security incident records.
-   Operational checklists.
-   Internal audits.
-   Corrective and preventive actions.
-   Risk register.
-   Compliance evidence and audit trail.

The module should support the hotel's compliance processes but should
not claim legal compliance automatically. Requirements must be validated
against applicable Croatian and EU regulations and the hotel's specific
activities.

------------------------------------------------------------------------

## 22. AI Intelligence and Automation

**Purpose:** Provide a controlled intelligence layer across authorized
AIDEA data and workflows.

### 22.1 AI Hotel Assistant

Users should be able to ask natural-language questions, such as:

-   How much did we spend on maintenance this month?
-   Which department exceeded its budget?
-   Which supplier increased prices the most?
-   What is the operating cost per occupied room?
-   What is the restaurant's profitability?
-   Which rooms have the highest number of maintenance incidents?
-   How many units of shampoo were consumed last month?
-   Compare this October with the same period last year.

Answers should include relevant time periods, data sources, calculation
definitions, and links to underlying reports where possible.

### 22.2 Forecasting and anomaly detection

-   Occupancy forecasting.
-   Consumable-demand forecasting.
-   Procurement forecasting.
-   Expense forecasting.
-   Workforce-demand forecasting.
-   Revenue forecasting.
-   Unusual consumption detection.
-   Unusual cost detection.
-   Supplier-price anomaly detection.
-   Energy-consumption anomaly detection.

### 22.3 Workflow automation

-   Draft purchase orders from stock thresholds.
-   Assign housekeeping tasks from room events.
-   Create maintenance tasks from guest or staff reports.
-   Generate management reports.
-   Send scheduled reports to authorized recipients.
-   Notify managers of budget variances.
-   Summarize guest feedback.
-   Recommend corrective actions.

Automations that spend money, change guest reservations, issue refunds,
alter prices, or modify financial records should use explicit permission
and approval controls.

### 22.4 Employee assistant

-   Explain assigned tasks.
-   Provide room-specific cleaning checklists.
-   Retrieve approved procedures.
-   Explain maintenance procedures from approved documentation.
-   Answer role-specific operational questions.
-   Translate approved operational instructions where useful.

AI access must respect the same organization, property, department, and
user permissions as the underlying data.

------------------------------------------------------------------------

## 23. Integrations and External Systems

**Purpose:** Connect AIDEA to existing hotel systems and external
service providers.

### 23.1 PMS and hotel systems

-   Oracle OPERA Cloud.
-   Oracle OPERA 5, subject to available integration options.
-   Leasy.
-   Other PMS platforms.
-   Channel managers.
-   Booking and distribution systems.

### 23.2 Distribution channels

-   Booking.com.
-   Expedia.
-   Airbnb, where relevant.
-   Global Distribution Systems (GDS).
-   Metasearch platforms.
-   Channel-manager providers.

Availability and permitted data access depend on each provider's APIs,
commercial agreements, and client configuration.

### 23.3 Payments and fiscalization

-   Bank POS terminals.
-   Payment gateways.
-   Online payments.
-   Payment links.
-   Refund workflows.
-   Croatian fiscalization services.
-   E-invoicing providers.
-   Accounting integrations.

### 23.4 Business and productivity tools

-   Accounting software.
-   Banks and bank-data providers.
-   Google Workspace.
-   Microsoft 365.
-   Email providers.
-   SMS and messaging providers.
-   Smart locks.
-   BMS systems.
-   Smart meters.
-   Time-clock systems.

### 23.5 Integration management

-   REST API.
-   Webhooks.
-   API keys.
-   OAuth connections.
-   Integration status dashboard.
-   Synchronization logs.
-   Error monitoring.
-   Retry mechanisms.
-   Duplicate-event protection.
-   Data mapping and reconciliation.
-   Integration health alerts.

------------------------------------------------------------------------

## 24. Mobile Applications

The platform should provide role-specific mobile experiences using
shared identity, permissions, and backend services.

### 24.1 Housekeeping app

-   Assigned room list.
-   Cleaning checklists.
-   Room-status updates.
-   Consumption recording.
-   Issue and damage reporting.
-   Lost-and-found registration.
-   Photo attachments.
-   Task completion.

### 24.2 Maintenance app

-   Assigned work orders.
-   Asset QR scanning.
-   Asset details and service history.
-   Fault reporting.
-   Parts and labour recording.
-   Work-order status updates.
-   Photo attachments.
-   Preventive-maintenance checklists.

### 24.3 Management app

-   KPI dashboard.
-   Alerts and notifications.
-   Approval workflows.
-   Purchase-request approvals.
-   Maintenance overview.
-   Department performance.
-   Reports.

### 24.4 Guest app or guest web experience

-   Digital check-in, where integrated and legally supported.
-   Hotel information.
-   Digital concierge.
-   Service requests.
-   Restaurant and spa bookings.
-   Room-service requests.
-   Guest messaging.
-   Checkout information.

------------------------------------------------------------------------

## 25. Security, Administration, and Platform Management

**Purpose:** Protect customer data and provide enterprise
administration.

-   Multi-tenant architecture.
-   Multi-property management.
-   Multi-company management.
-   Role-based access control (RBAC).
-   Fine-grained permissions.
-   Organization and property scoping.
-   Approval workflows.
-   Audit logs.
-   Record-change history.
-   Login and session history.
-   Multi-factor authentication.
-   Session management.
-   Optional IP restrictions.
-   Backup and recovery procedures.
-   Data-retention controls.
-   GDPR-related data management.
-   Data export.
-   Encryption in transit and at rest.
-   Monitoring and alerting.
-   Disaster-recovery planning.
-   System-health dashboard.
-   User and module administration.

------------------------------------------------------------------------

## 26. Shared AIDEA Core Capabilities

AIDEA Hotel should reuse common platform services rather than implement
them independently.

  -----------------------------------------------------------------------
  Shared capability                   Reuse across AIDEA products
  ----------------------------------- -----------------------------------
  Organization management             Hotel, Cafe, Club, Retail, and
                                      other products

  Legal entities                      Shared company and tax identity
                                      model

  Business units and locations        Properties, cafes, clubs, stores

  User identity and memberships       One user account across products

  Roles and permissions               Consistent access-control model

  Product catalogue                   POS, inventory, purchasing

  Inventory engine                    Hotel, Cafe, Club, Retail

  POS engine                          Restaurant, bar, cafe, club

  Orders and payments                 Shared transaction infrastructure

  Fiscalization                       Shared jurisdiction-specific
                                      service

  Finance and cost centres            Cross-business reporting

  Procurement                         Shared supplier and purchasing
                                      workflows

  Employee records                    Shared workforce foundation

  Document management                 Shared document infrastructure

  Notifications                       Shared messaging and alerts

  Reporting and analytics             Cross-product reporting

  Integration framework               Shared API and webhook
                                      infrastructure

  AI and automation                   Permission-aware intelligence layer
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 27. Recommended Delivery Priorities

The full scope is too large to build as one initial release. The product
should be delivered incrementally, based on the client's real workflows
and the capabilities already available in OPERA and Leasy.

### Phase 0 --- Discovery and Technical Validation

-   Document the client's OPERA version and configuration.
-   Document how Leasy is used.
-   Identify all existing integrations and data ownership.
-   Interview hotel management and department leads.
-   Map manual workflows and spreadsheet usage.
-   Identify operational pain points.
-   Validate API availability and integration permissions.
-   Define source-of-truth ownership for each data domain.
-   Agree the initial pilot scope and measurable outcomes.

### Phase 1 --- AIDEA Core and Hotel Operations Extension

-   AIDEA Core organization and property model.
-   User, role, and permission management.
-   OPERA and Leasy integration foundation.
-   Executive dashboard using validated data.
-   Inventory management.
-   Room consumption standards.
-   Consumption tracking and variance reporting.
-   Procurement and supplier management.
-   Maintenance and asset management.
-   Housekeeping extensions.
-   Basic finance and cost dashboards.
-   Audit logs and integration monitoring.

### Phase 2 --- Full Operational Management

-   Workforce management.
-   Food and beverage management.
-   Shared AIDEA POS, where selected.
-   Linen and laundry.
-   Guest CRM.
-   Document management.
-   Revenue intelligence.
-   Energy management.
-   Mobile applications.
-   Expanded reporting and approval workflows.

### Phase 3 --- Hotel Intelligence

-   AI Hotel Assistant.
-   Predictive analytics.
-   Automated procurement recommendations.
-   Advanced cost control.
-   Demand and occupancy forecasting.
-   Guest sentiment analysis.
-   Advanced workflow automation.
-   Multi-property intelligence.
-   Cross-business reporting for groups using multiple AIDEA products.

------------------------------------------------------------------------

## 28. Existing-System Assessment: OPERA and Leasy

This document describes the potential AIDEA Hotel product scope. It does
not assert that every listed feature is absent from OPERA or Leasy.

Before development, every feature should be classified using the
following labels:

  -----------------------------------------------------------------------
  Classification                      Meaning
  ----------------------------------- -----------------------------------
  EXISTING                            The client's current system already
                                      supports the required workflow

  INTEGRATION                         AIDEA should retrieve or exchange
                                      data with the existing system

  EXTENSION                           AIDEA should add capabilities
                                      around an existing workflow

  NEW                                 AIDEA should provide a new
                                      capability not currently available
                                      to the client

  REPLACEMENT CANDIDATE               AIDEA may eventually replace the
                                      existing workflow after validation
  -----------------------------------------------------------------------

### Assessment principles

1.  Confirm the exact OPERA product and version.
2.  Confirm which OPERA modules and licences the client uses.
3.  Map the actual Leasy configuration and workflows.
4.  Identify whether the systems expose supported APIs, exports, or
    other integration mechanisms.
5.  Identify which system owns each master-data record.
6.  Avoid duplicate reservation, guest, invoice, and payment records.
7.  Define synchronization direction and conflict-resolution rules.
8.  Validate security, privacy, and contractual requirements.
9.  Prioritize features that remove manual work or improve measurable
    cost control.
10. Do not rebuild existing functionality without a clear product or
    commercial reason.

------------------------------------------------------------------------

## 29. Non-Functional Requirements

The following requirements should be considered during architecture and
implementation.

### 29.1 Reliability

-   Critical workflows must have clear failure handling.
-   Integration failures must be visible and recoverable.
-   Financial and inventory operations must prevent unintended duplicate
    processing.
-   Important changes must be auditable.
-   Backup and restore procedures must be tested.

### 29.2 Security and privacy

-   Enforce tenant and property isolation.
-   Apply least-privilege access.
-   Protect credentials and integration secrets.
-   Encrypt sensitive data.
-   Record access to sensitive records where appropriate.
-   Define retention and deletion policies.
-   Support applicable GDPR obligations.

### 29.3 Performance and scalability

-   Support multiple properties and legal entities.
-   Support concurrent users across departments.
-   Use pagination and filtering for large datasets.
-   Use background jobs for long-running tasks.
-   Keep POS and front-desk workflows responsive.
-   Design for growth in transaction and event volume.

### 29.4 Offline and degraded operation

-   Evaluate offline operation for POS and mobile housekeeping
    workflows.
-   Queue local changes safely when connectivity is interrupted.
-   Synchronize changes when connectivity returns.
-   Detect and resolve synchronization conflicts.
-   Never assume that an offline fiscal transaction has been
    successfully fiscalized until the required confirmation is received.

### 29.5 Auditability

-   Record who performed an action and when.
-   Preserve relevant before-and-after values.
-   Record approval decisions.
-   Track financial corrections and stock adjustments.
-   Make integration events traceable.

------------------------------------------------------------------------

## 30. Key Product and Architecture Decisions to Resolve

These decisions should be completed before the main implementation
begins.

1.  Is AIDEA initially an operational extension to OPERA and Leasy, or
    will it own selected core workflows?
2.  Which system is the source of truth for reservations, room status,
    guest profiles, and billing?
3.  Which version of OPERA is installed?
4.  What exact functions does the client use in Leasy?
5.  Does the client operate one hotel or multiple properties?
6.  Are there multiple legal entities?
7.  Which departments currently use spreadsheets or paper processes?
8.  Which warehouses and stock locations exist?
9.  How are room consumables currently issued and recorded?
10. How are purchasing requests approved?
11. How are maintenance requests reported and assigned?
12. Which accounting and payroll systems are used?
13. Which POS systems are used in restaurants and bars?
14. What are the client's reporting requirements?
15. Which workflows need mobile or offline support?
16. What data can legally and technically be synchronized?
17. Which integrations are available under the client's current licences
    and agreements?

------------------------------------------------------------------------

## 31. Suggested Initial Success Metrics

The pilot should have measurable outcomes. Baselines must be collected
before implementation.

Potential measures include:

-   Reduction in time spent preparing management reports.
-   Reduction in manual spreadsheet updates.
-   Inventory variance reduction.
-   Reduction in stock-outs of critical consumables.
-   Improvement in purchasing price visibility.
-   Reduction in overdue maintenance work orders.
-   Reduction in average maintenance resolution time.
-   Improvement in housekeeping task visibility.
-   Improved accuracy of room-consumption cost calculations.
-   Improved visibility of department-level operating costs.
-   Reduction in duplicate data entry.
-   Integration synchronization success rate.

Targets should be agreed with the client after measuring the current
process.

------------------------------------------------------------------------

## 32. Final Product Direction

AIDEA Hotel OS should become the central operational and management
layer for hotels.

Its initial value should come from connecting existing hotel systems and
solving operational gaps---particularly inventory, room-consumption
standards, procurement, maintenance, housekeeping coordination, and cost
intelligence.

Over time, AIDEA can expand into a broader hotel-management platform and
share its underlying services with AIDEA Cafe, AIDEA Club, and other
industry applications.

The long-term product vision is a unified AIDEA platform where a
business owner can manage multiple companies and different types of
businesses through one account, one shared data foundation, and a
consistent set of operational tools.

**AIDEA --- One platform. Every part of the business.**
