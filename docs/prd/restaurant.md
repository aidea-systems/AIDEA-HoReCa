# AIDEA Restaurant

## Product Requirements Document (PRD)

**Version:** 1.0\
**Product type:** Restaurant Business Intelligence, CRM and Operations
Management Platform\
**Current scope:** POS-independent management platform\
**Status:** Functional and product specification

------------------------------------------------------------------------

# 1. Product Overview

AIDEA Restaurant is a centralized platform for restaurant owners,
operators and managers to understand and manage performance across one
or multiple locations. It consolidates sales data, customer information,
reservations, table utilization, menu performance, recipes, ingredient
consumption, inventory, procurement, workforce information, kitchen
operations, maintenance and management reporting.

The product is designed to work alongside existing POS, reservation,
accounting and specialist systems. It imports data from these systems
and turns it into management insight and operational workflows. It does
not replace transaction-processing systems in the current release.

Restaurant operations require capabilities beyond those of a cafe
platform: reservations, floor plans, table allocation, covers, table
turns, service periods, menu courses, kitchen stations, preparation
times, food waste, recipe yields, allergens, food safety, supplier
deliveries and coordination between front-of-house and back-of-house
teams.

AIDEA Restaurant is an industry application on the shared AIDEA
platform. It should reuse common identity, organization, location,
permission, integration, reporting, workflow, notification, document and
AI services.

## 1.1 Product Vision

Give restaurant owners and managers one reliable management view of
their business, from guest demand and table utilization to kitchen
performance, food cost, inventory, staff productivity and location
profitability.

## 1.2 Core Value Proposition

-   Consolidated view of all restaurants and locations.
-   Reliable sales, menu, guest and operational analytics.
-   Better control over food cost, recipes, purchasing, waste and stock.
-   Visibility into reservations, covers, table utilization and guest
    experience.
-   Better coordination between front-of-house and back-of-house teams.
-   Customer profiles, segmentation, loyalty and retention tools.
-   Workforce, maintenance and food-safety workflow visibility.
-   AI-assisted analysis, forecasting and operational recommendations.
-   One shared platform for restaurants, cafes, hotels and other
    business units.

## 1.3 Target Restaurant Concepts

-   Full-service restaurants.
-   Casual dining.
-   Fine dining.
-   Bistro and brasserie concepts.
-   Family restaurants.
-   Hotel restaurants.
-   Buffet restaurants.
-   Quick-service restaurants, for management and analytics functions.
-   Restaurant groups with multiple brands.
-   Seasonal and destination restaurants.

Modules should be configurable by restaurant concept. Not every location
needs every feature.

## 1.4 Primary User Roles

  -----------------------------------------------------------------------
  Role                                Main responsibilities
  ----------------------------------- -----------------------------------
  Owner / Group Owner                 Group-wide performance,
                                      profitability and strategic
                                      oversight

  Director / General Manager          Overall operations, targets and
                                      management reporting

  Area Manager                        Performance and operational control
                                      across locations

  Restaurant Manager                  Daily operations, service, staff
                                      and guest experience

  Floor Manager / Maître d'           Reservations, seating, table
                                      utilization and front-of-house
                                      coordination

  Executive Chef / Head Chef          Menu, recipes, kitchen performance,
                                      food cost and production

  Sous Chef / Kitchen Manager         Preparation, kitchen workflows,
                                      stock and food safety

  Inventory Manager                   Stock counts, transfers, waste and
                                      stock accuracy

  Procurement Manager                 Suppliers, purchasing, price
                                      comparisons and approvals

  Beverage Manager / Sommelier        Beverage catalogue, cellar stock
                                      and beverage performance

  Marketing / CRM Manager             Guest segments, campaigns, loyalty
                                      and retention

  Finance / Controller                Management costs, margins, budgets
                                      and reporting

  Shift Supervisor                    Shift execution, checklists,
                                      incidents and handovers

  Employee                            Assigned tasks, checklists and
                                      permitted operational information

  Accountant / External Advisor       Read-only access to permitted
                                      reports

  Platform Administrator              Organization setup, integrations,
                                      permissions and configuration
  -----------------------------------------------------------------------

Permissions must be configurable by organization, legal entity,
location, department and data category.

------------------------------------------------------------------------

# 2. Scope and Product Boundaries

## 2.1 Included in the Current Scope

1.  Business intelligence and analytics.
2.  Customer relationship management and retention.
3.  Restaurant operations management.
4.  Reservations and table-utilization intelligence.
5.  Menu, recipe and food-cost management.
6.  Inventory, procurement and supplier management.
7.  Kitchen performance and operational workflows.
8.  Workforce and maintenance management.
9.  Multi-location management and integrations.
10. Food-safety records and operational checklists.

## 2.2 Explicitly Excluded from the Current Scope

-   POS terminals and POS transaction entry.
-   Cash-register and cashier functionality.
-   Processing customer orders as fiscal transactions.
-   Fiscalization of receipts.
-   Issuing fiscal receipts.
-   Issuing invoices or credit notes.
-   Payment processing or card acquiring.
-   Cash drawer and payment-terminal control.
-   Tax calculation or submission as part of fiscal transaction
    processing.

These capabilities may be considered in a separately scoped future
phase. The architecture should not prevent future implementation, but
they must not expand the current delivery commitment.

## 2.3 Operational Workflows Versus POS Functions

AIDEA Restaurant may manage reservations, seating plans, table status
for operational coordination, guest waitlists, kitchen preparation
workflows and service checklists. These are not equivalent to processing
a sale.

The distinction is:

-   **Reservation and seating management:** booking, table allocation,
    arrival, seating and reservation status.
-   **Operational table status:** available, reserved, occupied,
    cleaning, blocked or out of service.
-   **Kitchen production visibility:** preparation tasks and timing,
    where sourced from an existing system or created as non-fiscal
    operational tasks.
-   **POS transaction processing:** order entry, bill calculation,
    payment, receipt issuance and fiscalization. This remains excluded.

If a future kitchen display or order-routing module requires live POS
order data, it should initially consume data from an existing POS
integration rather than becoming a new order-entry POS.

## 2.4 Relationship with Existing Systems

AIDEA should integrate with existing systems where supported:

-   POS systems.
-   Reservation and booking platforms.
-   Accounting and finance systems.
-   Workforce and scheduling systems.
-   Delivery platforms, where relevant.
-   Supplier catalogues and procurement systems.
-   Email and SMS providers.
-   Review and reputation platforms.
-   Kitchen display or order-management systems.

Imported data must retain source identifiers and synchronization
metadata. Imported records must not be silently altered.

------------------------------------------------------------------------

# 3. Product Structure and Navigation

## 3.1 Main Navigation

1.  Overview
2.  Analytics
3.  Reservations
4.  Floor & Tables
5.  Customers
6.  Marketing
7.  Menu
8.  Recipes & Food Cost
9.  Kitchen Operations
10. Inventory
11. Procurement
12. Suppliers
13. Employees
14. Food Safety
15. Maintenance
16. Locations
17. Reports
18. Integrations
19. Settings

Navigation items should be hidden or restricted based on permissions and
enabled modules.

## 3.2 Global Context Selector

Authorized users should be able to select:

-   Entire organization.
-   Legal entity.
-   Brand or restaurant concept.
-   Region or area.
-   One location.
-   Multiple selected locations.
-   Department or operational unit.

The selected context must remain visible throughout the application.
Consolidated reports must identify the locations and period included.

## 3.3 Global Search

Search across customers, reservations, products, ingredients, suppliers,
employees, locations, purchase orders, inventory items, recipes,
equipment, tasks, incidents and food-safety records. Search results must
respect access permissions.

------------------------------------------------------------------------

# 4. Executive Dashboard and Business Intelligence

The executive dashboard should summarize restaurant performance and
highlight exceptions requiring management attention.

## 4.1 Dashboard Filters

-   Date range and comparison period.
-   Brand and restaurant concept.
-   Legal entity.
-   Location or location group.
-   Service period: breakfast, lunch, dinner or custom.
-   Day of week.
-   Sales channel, where imported.
-   Product category and menu item.
-   Reservation source, where available.

## 4.2 Core KPIs

### Commercial performance

-   Gross and net sales imported from POS, where available.
-   Number of transactions.
-   Number of covers.
-   Average spend per cover.
-   Average transaction value.
-   Sales per available seat hour.
-   Sales by service period.
-   Sales by product and category.
-   Discounts, voids and refunds, where provided.
-   Revenue mix by food and beverage.

### Guest and reservation performance

-   Number of reservations.
-   Reserved covers.
-   Actual covers, where available.
-   Reservation cancellation rate.
-   No-show rate.
-   Walk-in share.
-   Average party size.
-   Table turn time, where measurable.
-   Seat utilization.
-   Average spend by reservation source, where data supports it.

### Operational performance

-   Food cost percentage, based on defined data.
-   Estimated gross margin.
-   Waste value and waste rate.
-   Inventory variance.
-   Stockout incidents.
-   Average preparation time, where data exists.
-   Kitchen workload and throughput, where data exists.
-   Labor hours and labor cost.
-   Sales per labor hour.
-   Overdue tasks and maintenance.

Every KPI must include a definition, source, calculation timestamp and
data completeness indicator.

## 4.3 Dashboard Visualizations

-   Sales and covers trend.
-   Sales by location and service period.
-   Food versus beverage sales mix.
-   Sales by menu category.
-   Top and bottom menu items.
-   Covers by hour and weekday.
-   Reservation source distribution.
-   Reservation cancellation and no-show trend.
-   Table utilization heatmap.
-   Average spend per cover.
-   Food cost and estimated margin trend.
-   Waste and stock variance trend.
-   Labor cost compared with sales.
-   Kitchen preparation-time distribution, if available.

## 4.4 Alerts and Exceptions

-   Sales or covers materially below comparable periods.
-   Unusually high discounts, voids or refunds.
-   Rising food cost.
-   Products with declining sales or margin.
-   High waste or stock variance.
-   Predicted ingredient stockouts.
-   High reservation no-show rate.
-   Overbooked or underutilized service periods.
-   Unusually long preparation times.
-   Overdue food-safety checks.
-   Failed data imports or integrations.
-   Overdue maintenance and operational tasks.

Thresholds should be configurable by organization and location.

------------------------------------------------------------------------

# 5. Restaurant Sales and Service Analytics

AIDEA should analyze imported transaction and service data without
processing transactions itself.

## 5.1 Sales Performance

-   Sales by day, week, month and custom period.
-   Sales by location.
-   Sales by service period.
-   Sales by menu category and item.
-   Sales by food, beverage, wine and other configurable groups.
-   Sales by hour and day of week.
-   Sales by employee or server, if imported and legally appropriate.
-   Sales by table or area, if available.
-   Sales by channel, such as dine-in, takeaway or delivery, if
    available.
-   Discounts, refunds and voids, where source data supports them.
-   Comparison against previous periods and targets.

## 5.2 Covers and Spend Analysis

-   Covers by day and service.
-   Average spend per cover.
-   Average party size.
-   Covers per available seat.
-   Sales per available seat hour.
-   Sales per occupied table hour.
-   Food and beverage spend mix.
-   Spend by party size.
-   Spend by reservation source, where available.
-   Walk-in versus reserved guest performance.

## 5.3 Service Period Analysis

Configure breakfast, brunch, lunch, afternoon service, dinner,
late-night service and special-event service. Each period may have its
own opening hours, targets, menu availability and reporting rules.

## 5.4 Product Performance

For each item, show quantity sold, sales value, share of category sales,
average selling price, discounts, ingredient cost, estimated
contribution margin, food cost percentage, sales trend and performance
by location and service period.

## 5.5 Forecasting

Later iterations may forecast covers, reservation demand, walk-in
demand, menu-item demand, ingredient requirements, staffing requirements
and kitchen workload. Forecasts must show confidence ranges, source data
and assumptions.

------------------------------------------------------------------------

# 6. Reservations and Guest Booking Management

Reservations are a core restaurant-specific capability. AIDEA should
provide a structured reservation workflow or integrate with an existing
booking platform.

## 6.1 Reservation Records

Each reservation may include:

-   Reservation reference.
-   Guest name.
-   Phone and email.
-   Date and time.
-   Party size.
-   Preferred location.
-   Preferred area or table.
-   Occasion.
-   Dietary requirements and special requests.
-   Accessibility requirements, where volunteered and relevant.
-   Reservation source.
-   Assigned employee.
-   Status.
-   Guest communication history.
-   Internal notes.

Sensitive or health-related guest information should not be collected
unless strictly necessary and must be appropriately protected.

## 6.2 Reservation Statuses

-   New.
-   Pending confirmation.
-   Confirmed.
-   Reminder sent.
-   Arrived.
-   Seated.
-   Completed.
-   Cancelled by guest.
-   Cancelled by restaurant.
-   No-show.
-   Waitlisted.

Status transitions must be timestamped and auditable.

## 6.3 Reservation Calendar

-   Day, week and service-period views.
-   Location, party-size, source and table filters.
-   Drag-and-drop rescheduling, subject to permissions.
-   Conflict and capacity warnings.
-   Staff assignment.

## 6.4 Booking Rules

Configurable booking horizon, party-size limits, reservation duration,
turnover buffer, seating capacity, reservation intervals, service
periods, booking cut-off times, special-event rules, large-group
restrictions and location-specific rules.

Deposit requirements may be stored as external-system metadata only.
AIDEA must not collect or process deposits in the current scope.

## 6.5 Guest Communication

-   Booking confirmation.
-   Reminder.
-   Change notification.
-   Cancellation confirmation.
-   Waitlist availability notification.
-   Post-visit feedback request.

Email and SMS delivery should use external providers and recorded
communication preferences.

## 6.6 Waitlist

-   Guest name and contact details.
-   Party size.
-   Preferred time range.
-   Seating preferences.
-   Queue position.
-   Estimated wait, if configured.
-   Notification when a suitable table is available.
-   Accepted or declined offer.
-   Waitlist conversion reporting.

## 6.7 Reservation Analytics

Reservations by day and service, reserved covers, actual covers, no-show
rate, cancellation rate, average party size, booking lead time,
reservation source performance, waitlist conversion and
reservation-to-visit conversion.

------------------------------------------------------------------------

# 7. Floor Plan and Table Management

This module supports front-of-house coordination. It is not a POS
order-entry or payment interface.

## 7.1 Floor Plan Configuration

-   Multiple floors.
-   Indoor and outdoor areas.
-   Dining rooms.
-   Terraces.
-   Private rooms.
-   Bar seating.
-   Table shapes and capacities.
-   Combined tables.
-   Accessible seating labels.
-   Blocked areas.
-   Service stations.

An authorized user should be able to configure a visual floor plan.

## 7.2 Table Records

Each table should have an identifier, location and area, seating
capacity, shape and position, combination rules, availability status,
current reservation association, assigned server or section and
operational notes.

## 7.3 Operational Table Status

-   Available.
-   Reserved.
-   Arrived / awaiting seating.
-   Seated.
-   Occupied.
-   Awaiting reset.
-   Cleaning.
-   Blocked.
-   Out of service.

Status changes must record user and timestamp.

## 7.4 Seating Management

-   Assign a reservation to a table.
-   Assign walk-in guests to available tables.
-   Combine or split tables.
-   Move a party between tables.
-   Record arrival and seating time.
-   Record table release.
-   Record reset completion.
-   Warn about capacity conflicts.
-   Support section and server assignment.

## 7.5 Table Utilization Analytics

-   Occupancy by time.
-   Seat utilization.
-   Table turn time.
-   Average dining duration.
-   Unused capacity.
-   Revenue per table hour, where POS data is mapped.
-   Performance by area.
-   Table utilization by service period.

## 7.6 Integration Boundary

If an existing POS owns live table and order states, AIDEA should define
the authoritative source for each field. Avoid competing edits and
synchronization loops. AIDEA must not calculate bills or accept payment
in the current release.

------------------------------------------------------------------------

# 8. Customer Relationship Management (CRM)

CRM should help restaurants understand guests, preferences and visit
patterns while respecting privacy and data availability.

## 8.1 Guest Profiles

A guest profile may contain name, email and phone, preferred location,
profile creation date, consent and communication preferences, visit and
transaction history where identifiable, total spend, average spend per
visit, visit frequency, last visit, preferred menu categories or items,
voluntarily supplied dietary preferences, loyalty status, campaign
interactions, reservation history and service notes.

Collect only information needed for defined purposes. Dietary and
allergy information requires particular care because it may reveal
sensitive health-related information.

## 8.2 Guest Segmentation

Dynamic and manual segments may include:

-   First-time guests.
-   Frequent guests.
-   High-value guests.
-   Inactive guests.
-   Guests at risk of churn.
-   Guests who prefer specific cuisines or menu categories.
-   Guests who visit for lunch or dinner.
-   Guests who book large parties.
-   Guests who attend events.
-   Guests who respond to campaigns.
-   Guests by preferred location.
-   Loyalty tiers.

## 8.3 Guest Timeline

Consolidate reservations, visits and imported purchases where identity
is available, loyalty activity, campaign messages, rewards, feedback and
complaints, event participation and customer-service notes.

## 8.4 Guest Insights

-   Visit frequency and recency.
-   Monetary value.
-   Estimated lifetime value.
-   Repeat-visit rate.
-   Churn indicators.
-   Average spend.
-   Preferred service periods.
-   Location preferences.
-   Campaign engagement.

Estimates must be labeled and their methodology disclosed.

------------------------------------------------------------------------

# 9. Loyalty and Guest Retention

## 9.1 Loyalty Program Types

-   Points-based programs.
-   Visit-based rewards.
-   Tiered membership.
-   Birthday rewards.
-   Welcome rewards.
-   Set-menu or experience rewards.
-   Event access.
-   Location-specific rewards.
-   Product or category-specific rewards.

## 9.2 Loyalty Features

-   Customer points balance.
-   Reward catalogue.
-   Eligibility rules.
-   Reward issuance and redemption records.
-   Expiration rules.
-   Manual adjustments with audit trail.
-   Loyalty history.
-   Program performance reports.

If redemption needs a POS action, AIDEA should communicate with the
external POS or issue a redemption reference. It must not process a
payment or fiscal receipt in the current scope.

## 9.3 Retention Workflows

Identify inactive guests, build win-back segments, send approved
retention campaigns, measure return visits and compare retention by
location and customer segment.

------------------------------------------------------------------------

# 10. Marketing and Campaign Management

## 10.1 Campaign Types

-   New menu launch.
-   Seasonal menu.
-   Special tasting menu.
-   Birthday campaign.
-   Guest win-back.
-   Loyalty campaign.
-   Holiday campaign.
-   Private dining promotion.
-   Event invitation.
-   Wine dinner or tasting.
-   Guest appreciation campaign.

## 10.2 Campaign Channels

Email, SMS through an external provider, push notifications through a
future guest application and messaging integrations where supported and
legally permitted.

## 10.3 Campaign Builder

-   Campaign name and objective.
-   Target segment.
-   Channel.
-   Message content.
-   Scheduled delivery.
-   Test send.
-   Approval workflow.
-   Exclusion and suppression rules.
-   Campaign budget.
-   Location and brand selection.
-   Campaign status.

## 10.4 Campaign Analytics

Audience size, messages sent, delivery rate, open rate where supported,
click-through rate where supported, unsubscribe rate, reservation
conversion, visit conversion, attributed sales where measurable,
campaign cost and estimated return.

Observed metrics must be distinguished from modeled attribution.

------------------------------------------------------------------------

# 11. Menu and Product Management

Restaurant menus require more detailed structure than a simple product
list.

## 11.1 Menu Structure

-   Menu.
-   Menu section.
-   Category.
-   Menu item.
-   Variant or size.
-   Modifier group metadata.
-   Add-on metadata.
-   Course.
-   Service period.
-   Seasonal availability.
-   Location availability.
-   Language-specific descriptions.

The current module manages menu information and analysis. POS
synchronization must use an approved connector. AIDEA is not the
transaction menu or order-entry terminal in this release.

## 11.2 Menu Item Details

-   Name and description.
-   SKU or external POS identifier.
-   Category and course.
-   Selling price imported from or synchronized with an external source.
-   Ingredient and recipe association.
-   Portion size.
-   Allergen declarations.
-   Dietary labels.
-   Origin information, where relevant.
-   Image.
-   Active/inactive status.
-   Locations and service periods.
-   Menu history.

## 11.3 Menu Variants and Modifiers

Support reference data for size variants, side choices, preparation
options, add-ons, ingredient exclusions, substitutions and set-menu
components.

The current release may store and analyze modifier data imported from
POS. It should not become a live order-modification interface unless
separately scoped.

## 11.4 Menu Versioning

Draft menu, approval, effective date, expiry date, location-specific
variation, change history and archived versions.

## 11.5 Menu Engineering

Classify items using sales volume and contribution margin:

-   High popularity / high contribution.
-   High popularity / low contribution.
-   Low popularity / high contribution.
-   Low popularity / low contribution.

Provide evidence-based suggestions for price review, promotion,
placement, recipe adjustment or removal. Recommendations must disclose
assumptions.

------------------------------------------------------------------------

# 12. Recipes, Ingredient Costing and Food Cost

This is a critical restaurant capability.

## 12.1 Recipe Management

Each recipe should support recipe name, menu item association, category,
ingredient list, quantities, units, preparation instructions,
preparation and cooking time, yield, portion size, batch size, expected
preparation loss, cooking yield, plating components, effective date,
version history and applicable locations.

## 12.2 Sub-Recipes and Preparations

Support nested preparations such as stocks, broths, sauces, dressings,
marinades, doughs, pastry bases and batch preparations. A recipe may
consume another sub-recipe. Cost calculations must roll up ingredient
quantities and costs without double-counting.

## 12.3 Ingredient Costing

-   Latest purchase cost.
-   Weighted average cost, where configured.
-   Supplier-specific cost.
-   Recipe ingredient cost.
-   Cost per batch.
-   Cost per portion.
-   Estimated gross contribution.
-   Food cost percentage.
-   Cost history.
-   Effective dates.

Calculations must identify the cost basis and source date.

## 12.4 Yield and Loss Management

Track raw quantity, trim loss, preparation loss, cooking loss, finished
yield, portion yield and usable quantity. Yield assumptions should be
measurable and editable by authorized kitchen managers.

## 12.5 Theoretical Consumption

When POS sales are imported and mapped to recipes:

`Theoretical ingredient consumption = quantity sold × ingredient quantity per recipe`

Calculations should account for recipe version and effective date at the
time of sale. Imported modifiers should be mapped to ingredient
adjustments where reliable.

## 12.6 Actual Versus Theoretical Consumption

Compare expected ingredient consumption with stock movements and stock
counts. Analyze variance by ingredient, menu item, location, service
period, recipe version and time period.

Potential explanations include recipe errors, portion inconsistency,
unrecorded waste, staff meals, complimentary items, stock-count errors
or incomplete POS mapping. Do not automatically infer theft or
misconduct.

## 12.7 Recipe Governance

Recipe approval, version control, effective dates, location-specific
variants, restricted editing and change audit log.

------------------------------------------------------------------------

# 13. Inventory and Warehouse Management

## 13.1 Inventory Structure

-   Organization-level inventory.
-   Location stockrooms.
-   Kitchen storage areas.
-   Dry storage.
-   Refrigerated storage.
-   Freezer storage.
-   Bar and beverage storage.
-   Wine cellar.
-   Multiple stock locations.
-   Units of measure and conversions.
-   Minimum and maximum stock.
-   Reorder points.
-   Batch and expiry tracking.
-   Preferred suppliers.

## 13.2 Stock Movements

Goods received, ingredient consumption, preparation or production
output, waste and spoilage, staff meal consumption, complimentary or
promotional consumption, stock transfers, stock corrections, supplier
returns, opening and closing stock.

Every movement must include item, quantity, unit, location, timestamp,
user, reason and source reference.

## 13.3 Stock Counts

-   Full stock count.
-   Cycle count.
-   Category count.
-   Storage-area count.
-   Mobile stock count.
-   Barcode scanning, if supported.
-   Expected quantity.
-   Counted quantity.
-   Variance quantity and value.
-   Approval for material variances.
-   Recount workflow.
-   Count history.

## 13.4 Stock Transfers

Transfer request, sending and receiving locations, items and quantities,
dispatch confirmation, receipt confirmation, partial receipt,
discrepancy and transfer history.

## 13.5 Inventory Alerts

Below-minimum stock, predicted stockout, expiring ingredients,
slow-moving stock, excess stock, unusual consumption, unexplained
variance, missing stock count and supplier delivery shortage.

## 13.6 Inventory Reporting

Stock on hand, inventory valuation, stock movement, stock variance,
waste by item and location, days of stock on hand, stock turnover,
expiry loss, inventory accuracy and ingredient cost trend.

------------------------------------------------------------------------

# 14. Food Waste and Production Management

Waste should be a dedicated capability rather than a generic stock
adjustment.

## 14.1 Waste Categories

-   Spoilage.
-   Expired stock.
-   Preparation and trimming waste.
-   Cooking loss.
-   Overproduction.
-   Returned food.
-   Incorrect preparation.
-   Damaged goods.
-   Storage failure.
-   Other configurable reasons.

## 14.2 Waste Records

Record ingredient or prepared item, quantity and unit, estimated cost,
location and storage area, date and time, reason, responsible role or
team where appropriate, supporting note or image and approval for
high-value waste.

## 14.3 Production Planning

Potential capabilities:

-   Prep lists.
-   Batch preparation plans.
-   Expected demand.
-   Required ingredient quantities.
-   Production quantity.
-   Actual yield.
-   Production completion.
-   Leftover quantity.
-   Waste quantity.

Production planning should use forecasts and manager-approved plans. It
must not silently create or modify POS orders.

## 14.4 Waste Analytics

Waste value by category, waste percentage, waste by ingredient, menu
item and location, waste by service period, waste trend, overproduction
analysis and potential savings estimates.

------------------------------------------------------------------------

# 15. Procurement and Supplier Management

## 15.1 Supplier Directory

Supplier name, contacts, delivery locations, categories, product
catalogue, commercial terms, lead times, minimum order values, delivery
days, order cut-off times, supplier status, contracts and internal
notes.

## 15.2 Purchase Requests

Create a request, select location and stockroom, add ingredients and
quantities, set delivery date, add notes and attachments, submit for
approval, approve/reject/request changes and track status.

## 15.3 Purchase Orders

Create from an approved request, select supplier, add items and
quantities, record expected unit prices, set delivery location and date,
submit to supplier, track status, record partial delivery and
discrepancies, and close the order.

Purchase orders are operational documents and must not be presented as
tax invoices.

## 15.4 Goods Receiving

-   Match delivery against purchase order.
-   Record actual quantities.
-   Record substitutions.
-   Record damaged or missing items.
-   Capture batch and expiry data.
-   Capture temperature checks where required.
-   Attach delivery documentation.
-   Create stock movements.
-   Flag supplier discrepancies.

## 15.5 Supplier Price Management

Historical purchase prices, price comparisons, price changes, preferred
supplier rules, alternative supplier suggestions, purchase volume
analysis, delivery performance and quality history.

## 15.6 Procurement Analytics

Purchases by supplier, ingredient category and location, price variance,
order fulfillment, average delivery time, late deliveries, approval
time, supplier concentration and estimated price inflation.

------------------------------------------------------------------------

# 16. Kitchen Operations and Production Visibility

This module supports kitchen management and performance measurement. It
does not replace a kitchen display system or POS order-routing engine in
the current release.

## 16.1 Kitchen Structure

-   Kitchen stations.
-   Prep areas.
-   Hot kitchen.
-   Cold kitchen.
-   Pastry.
-   Grill.
-   Pass.
-   Beverage or bar station.
-   Station responsibilities.
-   Staff assignments.

## 16.2 Preparation Tasks

Prep list creation, batch preparation, ingredient preparation, mise en
place checklist, station opening and closing checklists, cleaning tasks,
equipment readiness and prep completion status.

## 16.3 Kitchen Timing Analytics

Where source data is available:

-   Order received timestamp.
-   Preparation start.
-   Preparation completed.
-   Ready-to-serve timestamp.
-   Average preparation time.
-   Time by station.
-   Time by menu item.
-   Peak workload.
-   Delayed preparation rate.

If timing data is not available from an integrated system, AIDEA must
not fabricate it. Manual operational timestamps may be captured for
specific workflows.

## 16.4 Kitchen Performance

Prep plan completion, station workload, preparation-time trends,
production waste, recipe adherence checks, stock availability for
planned production and kitchen incidents.

## 16.5 Future KDS Integration

A future KDS may display live orders received from POS, route items to
stations and track preparation status. It must be separately scoped and
must not be confused with the current management platform.

------------------------------------------------------------------------

# 17. Front-of-House Operations

## 17.1 Opening and Closing Checklists

-   Dining room readiness.
-   Table setup.
-   Terrace setup.
-   Restroom inspection.
-   Reservation review.
-   Menu and availability review.
-   External POS connectivity readiness check.
-   Cleaning.
-   Equipment checks.
-   Closing handover.

AIDEA records operational completion but does not manage cash drawers or
fiscal transactions.

## 17.2 Service Checklists

Pre-service briefing, section assignment, table readiness, guest
waitlist review, special-event preparation, allergen communication
process, guest complaint handover and end-of-service review.

## 17.3 Shift Handover

Outgoing shift summary, open issues, equipment problems, stock
shortages, guest incidents, reservations and special requests, tasks for
incoming shift and acknowledgement by the next supervisor.

## 17.4 Guest Incidents

Incident category, location and service period, description, severity,
assigned manager, resolution, follow-up, attachments and audit history.

------------------------------------------------------------------------

# 18. Food Safety, Allergens and Compliance Workflows

Food safety is a critical operational domain. AIDEA can support records
and checklists, but the customer remains responsible for legally
compliant procedures and professional food-safety controls.

## 18.1 Allergen Management

-   Allergen reference catalogue.
-   Ingredient allergen attributes.
-   Recipe-level allergen roll-up.
-   Menu-item allergen declarations.
-   Allergen change alerts.
-   Recipe version history.
-   Location-specific menu differences.
-   Review and approval workflow.

Allergen information must be maintained and validated by authorized
personnel. AI must never be treated as the authoritative source for
allergen safety.

## 18.2 Temperature Logs

Where applicable, record refrigeration, freezer, cooking or holding
temperatures, equipment identifier, timestamp, responsible employee,
acceptable range, out-of-range alert, corrective action and
verification.

## 18.3 Cleaning and Sanitation

Cleaning schedules, area and equipment assignment, frequency,
responsible role, completion record, verification, corrective action and
evidence attachments.

## 18.4 Food Safety Checklists

Opening checks, delivery checks, storage checks, temperature checks,
cleaning checks, closing checks, pest-control visit records and
corrective-action tracking.

## 18.5 Traceability Support

Where source data is available, track supplier, delivery reference,
ingredient batch, expiry date, storage location, recipe usage, location
transfer and disposal record.

AIDEA supports traceability records but must not claim regulatory
certification or replace required professional procedures.

------------------------------------------------------------------------

# 19. Beverage, Wine and Cellar Management

Restaurants with substantial beverage programs need additional inventory
and profitability capabilities.

## 19.1 Beverage Catalogue

Wine, spirits, beer, non-alcoholic beverages, coffee and tea, cocktails,
by-the-glass and bottle formats, vintage and producer metadata, country
and region, supplier and storage location.

## 19.2 Wine Cellar

-   Bottle and case stock.
-   Vintage.
-   Producer.
-   Region.
-   Grape variety.
-   Purchase cost.
-   Selling price imported from POS.
-   Storage location.
-   Stock movement.
-   Stock count.
-   Bottle and glass sales mapping.

## 19.3 Beverage Recipes and Costing

Cocktail recipes, pour sizes, garnishes, ingredient costs, yield, cost
per serving, estimated margin and theoretical consumption.

## 19.4 Beverage Analytics

Sales by beverage category, wine by glass versus bottle, beverage
contribution, inventory value, cellar movement, slow-moving bottles,
beverage waste and estimated margin by product.

------------------------------------------------------------------------

# 20. Workforce and Employee Management

The workforce module should provide operational visibility without
becoming a full payroll system.

## 20.1 Employee Directory

Employee profile, identifier, role and position, assigned location,
department or station, skills and qualifications, employment status,
restricted contact information, start and end dates and training records
where appropriate.

## 20.2 Scheduling and Availability

Weekly schedules, shift assignments, availability, shift swaps and
requests, absence records, schedule publication and changes, location
coverage and role/station coverage.

## 20.3 Time and Attendance Data

Where legally and technically available, planned hours, recorded hours,
attendance exceptions, overtime indicators, break records, shift
completion and labor allocation by department.

AIDEA must not infer actual attendance from sales records alone.

## 20.4 Workforce Analytics

Labor hours by location, labor cost where imported or entered from an
authorized source, sales per labor hour, labor cost percentage, planned
versus actual hours, staffing coverage by service period, overtime
trends, absence trends and labor mix by front-of-house and kitchen.

Employee analytics must be proportionate, transparent and
access-controlled.

------------------------------------------------------------------------

# 21. Financial Intelligence and Cost Management

This module supports management reporting based on imported or manually
entered data. It is not an accounting, invoicing, fiscalization or
payment-processing system.

## 21.1 Revenue View

Sales totals imported from POS, revenue by location, food versus
beverage revenue, revenue by menu category and service period, discounts
and refunds where available, and revenue versus targets.

## 21.2 Cost Categories

Food and ingredient costs, beverage costs, labor, rent and occupancy,
utilities, maintenance, marketing, delivery platform commissions where
imported and other operating expenses.

Costs may be imported from accounting systems or entered as management
estimates. The source and reliability of each figure must be visible.

## 21.3 Profitability Analysis

Estimated gross profit, food cost percentage, beverage cost percentage,
contribution by menu item and category, location-level operating
contribution where data is sufficient, cost trends and budget versus
actual.

Reports must be labeled as management reports and must not imply that
they are statutory financial statements.

## 21.4 Budgeting and Targets

Monthly sales targets, covers targets, average spend per cover targets,
food cost targets, beverage cost targets, labor budgets, location
budgets, budget versus actual, forecast scenarios and deviation alerts.

------------------------------------------------------------------------

# 22. Multi-Location and Multi-Concept Management

## 22.1 Organization Structure

Support organization, legal entity, brand, restaurant concept, region or
area, location, department, kitchen or service station and stockroom.

One organization may operate multiple restaurant brands, concepts and
legal entities.

## 22.2 Centralized Management

Authorized users can view consolidated performance, compare locations
and concepts, compare menu performance, review food cost and waste,
review reservations and covers, consolidate purchasing, set group
standards, configure local exceptions, assign area managers and manage
group-wide campaigns.

## 22.3 Location Benchmarking

Sales and covers, average spend per cover, sales per available seat
hour, food and beverage mix, food cost, estimated gross margin, waste,
stock accuracy, labor productivity, reservation conversion, guest
retention and service performance.

Comparisons should account for capacity, opening hours, concept and data
completeness.

## 22.4 Shared and Local Configuration

Support group-wide defaults and local overrides for menus, recipes,
ingredient costs, suppliers, stock thresholds, reservations, seating
layouts, service periods, targets, checklists and food-safety
procedures.

------------------------------------------------------------------------

# 23. Equipment and Maintenance

## 23.1 Equipment Register

Equipment name and category, manufacturer and model, serial number,
location and department, installation date, warranty, supplier or
service provider, maintenance interval, manuals and documents, and
status.

Examples include ovens, grills, refrigerators, freezers, dishwashers,
coffee machines, extraction systems and HVAC equipment.

## 23.2 Maintenance Workflows

Maintenance request, fault report, priority and severity, assigned
employee or provider, preventive maintenance, work order, completion
notes, parts used, downtime, cost estimate or recorded cost and
attachments.

## 23.3 Maintenance Analytics

Open requests, overdue maintenance, equipment downtime, repeat failures,
maintenance cost by location and mean time to repair where data supports
it.

------------------------------------------------------------------------

# 24. Energy and Utilities

## 24.1 Utility Records

Electricity, water, gas, heating and cooling, waste collection and other
recurring utilities. Data may be entered manually or imported from
providers and metering systems.

## 24.2 Analytics

Consumption by location, cost by period, cost per operating day, cost
per cover where available, cost relative to revenue, location
comparison, unusual consumption alerts and historical trends.

------------------------------------------------------------------------

# 25. Guest Experience and Reputation

## 25.1 Feedback Management

Feedback record, complaint or compliment, category, location and service
period, date and time, reservation or visit reference where available,
resolution status, responsible manager, internal notes and follow-up.

## 25.2 Review Integrations

Where provider APIs permit, support review monitoring, review links,
rating trends, review volume, location comparison, response workflow and
response status.

Do not scrape platforms in violation of their terms or bypass access
restrictions.

## 25.3 Guest Experience Analytics

Complaint categories, resolution time, recurring issues, review trends,
feedback by service period, location comparison and correlation with
operational changes.

------------------------------------------------------------------------

# 26. Events, Private Dining and Group Bookings

Many restaurants support private dining, group events and special
experiences.

## 26.1 Event Records

Event name and type, customer or organization, contact person, date and
time, location and room, expected attendance, event status, assigned
manager, operational notes and attachments.

## 26.2 Event Planning

Event checklist, seating plan reference, menu or package selection,
dietary and allergen information, staff requirements, equipment
requirements, supplier requirements, setup and teardown tasks and
post-event feedback.

## 26.3 Group and Private Dining Analytics

Event count, covers by event, event source, estimated revenue imported
from source systems, event profitability estimates, repeat booking rate
and event preparation completion.

Deposits, invoicing and payment collection remain external to AIDEA in
the current scope.

------------------------------------------------------------------------

# 27. AI Restaurant Assistant

The AI assistant should help authorized users understand restaurant
performance and prepare operational decisions using AIDEA data.

## 27.1 Natural-Language Questions

-   Which restaurant had the highest sales per cover last month?
-   Which service period has the most unused capacity?
-   What are our most profitable menu items?
-   Which dishes have a rising food cost?
-   Which ingredients are likely to run out this weekend?
-   Which supplier has increased prices the most?
-   What is our no-show rate by reservation source?
-   Which locations have the highest food waste?
-   Which recipes have incomplete costing?
-   Which food-safety checks are overdue?
-   How did the new menu perform?
-   Which guests have not returned recently?

## 27.2 AI Capabilities

Natural-language business questions, automated report summaries, trend
and variance explanations, anomaly detection, covers and demand
forecasting, ingredient demand forecasting, suggested replenishment,
menu engineering recommendations, reservation demand insights, customer
segment suggestions, campaign draft generation, shift summaries and
supplier price analysis.

## 27.3 Trust and Explainability

AI outputs must use only authorized data, identify reporting period,
show source metrics, disclose incomplete data, distinguish facts from
estimates, avoid fabricated numbers, link to underlying reports and
require confirmation before consequential changes.

AI must not independently determine whether food is safe, whether an
allergen is present or whether a regulatory requirement has been
satisfied.

## 27.4 AI Actions

Potential future actions include drafting purchase requests, creating
prep tasks, preparing menu reports, drafting guest campaigns, creating
maintenance requests, summarizing reservation demand and generating
shift briefings.

Actions that change records must be permission-checked, confirmed and
audited.

------------------------------------------------------------------------

# 28. Integrations and Data Management

## 28.1 POS Integrations

Potential imported entities:

-   Locations.
-   Products and categories.
-   Transactions and transaction lines.
-   Discounts.
-   Refunds and voids.
-   Employees or servers, where permitted.
-   Tables and service areas, where available.
-   Order channels.
-   Covers, where supported.
-   Modifiers and menu variants.
-   Preparation timestamps, where supported.

Each connector must document provider-specific field availability and
limitations.

## 28.2 Reservation Integrations

Potential data includes reservations, guest details, party size, booking
source, status changes, arrival and seating events, cancellation and
no-show events and table assignments.

AIDEA must define the authoritative source for each field to avoid
conflicting updates.

## 28.3 Accounting and Finance Integrations

Potential imported data includes expense categories, supplier
references, cost records, purchase invoice metadata, payment status as
read-only external information and management account summaries.

AIDEA must not issue invoices or execute payments in the current scope.

## 28.4 Other Integrations

Workforce and scheduling systems, delivery platforms, email and SMS,
marketing platforms, review platforms, supplier catalogues, accounting
systems, kitchen display systems, energy monitoring, barcode scanners
and document storage.

## 28.5 Import Methods

REST APIs, webhooks, scheduled synchronization, CSV import, XLSX import,
secure file transfer where supported and manual entry for limited
reference data.

## 28.6 Data Quality and Reconciliation

-   Import status.
-   Last successful synchronization.
-   Imported and rejected record counts.
-   Error details.
-   Duplicate detection.
-   Retry capability.
-   Source identifiers.
-   Reconciliation reports.
-   Data freshness indicators.
-   Mapping completeness.

Imported source records should be immutable where practical. Corrections
must be traceable.

------------------------------------------------------------------------

# 29. Notifications and Workflow Engine

## 29.1 Notification Channels

In-app notifications, email, push notifications in a future mobile
application and SMS through an external provider.

## 29.2 Notification Events

New reservation, reservation cancellation, waitlist offer, table
conflict, low stock, predicted stockout, expiring ingredient, high food
waste, stock variance, purchase approval, late supplier delivery,
food-safety check overdue, temperature out of range, maintenance
overdue, guest complaint, campaign completed, integration failure and
unusual KPI.

## 29.3 Workflow Capabilities

Trigger conditions, approval steps, assigned roles or users, due dates,
escalation, status tracking, comments and attachments and audit history.

Critical operational alerts should have configurable escalation rules.

------------------------------------------------------------------------

# 30. Mobile Experience

The platform should be responsive and usable on phones and tablets,
especially by managers, floor supervisors and kitchen managers.

## 30.1 Mobile Priorities

-   Executive KPI overview.
-   Reservation calendar.
-   Guest arrival and seating updates.
-   Floor-plan overview.
-   Stock lookup and stock count.
-   Goods receiving.
-   Waste recording.
-   Temperature logs.
-   Cleaning and opening checklists.
-   Task lists.
-   Maintenance requests.
-   Purchase approvals.
-   Notifications.
-   Photo attachments.

## 30.2 Mobile UX Requirements

Fast loading on typical mobile networks, large touch targets, minimal
data entry, barcode scanning where supported, camera access only when
needed and permitted, clear synchronization status, offline-safe capture
for selected checklists if supported and responsive layouts.

A responsive web application or progressive web application may be the
initial delivery approach. A native application can be considered later.

------------------------------------------------------------------------

# 31. Reporting and Data Export

## 31.1 Standard Reports

### Commercial

-   Daily sales.
-   Weekly and monthly performance.
-   Sales by service period.
-   Covers and average spend.
-   Food and beverage mix.
-   Location comparison.
-   Menu-item performance.
-   Menu engineering.

### Reservations and floor

-   Reservations by day and service.
-   Covers reserved versus actual.
-   No-show and cancellation report.
-   Booking source report.
-   Waitlist conversion.
-   Table utilization.
-   Table turn time.

### Kitchen and food cost

-   Recipe cost.
-   Food cost percentage.
-   Ingredient cost history.
-   Theoretical consumption.
-   Actual versus theoretical usage.
-   Waste report.
-   Production and prep report.
-   Allergen and recipe completeness report.

### Inventory and procurement

-   Inventory valuation.
-   Stock movement.
-   Stock variance.
-   Expiry and waste.
-   Supplier performance.
-   Purchase history.
-   Price comparison.
-   Goods-receiving discrepancy.

### Workforce and operations

-   Workforce hours.
-   Sales per labor hour.
-   Labor cost.
-   Checklist completion.
-   Food-safety records.
-   Maintenance and downtime.
-   Utility consumption.

### CRM and marketing

-   Guest retention.
-   Customer segments.
-   Loyalty performance.
-   Campaign performance.
-   Guest feedback and review trends.

## 31.2 Report Features

Date and location filters, saved report views, scheduled report
delivery, PDF/CSV/XLSX export, role-based access, generation timestamp,
metric definitions and source notes.

Exports must respect application permissions.

------------------------------------------------------------------------

# 32. Shared AIDEA Platform Architecture

AIDEA Restaurant should be an industry application on top of shared
AIDEA platform services, not an isolated product.

## 32.1 Platform Hierarchy

`AIDEA Platform → Organization → Legal Entity → Brand / Concept → Location → Department / Station / Stockroom`

Not every organization needs every level. The model should support
optional levels while preserving ownership and access boundaries.

## 32.2 Shared Core Capabilities

Authentication and identity, organizations and legal entities, users and
permissions, locations and organizational structure, product catalogue
foundations, inventory primitives, suppliers and procurement
foundations, employee references, documents, notifications, tasks and
workflows, reporting, integrations, audit logging, permission-aware AI
and subscription/module entitlements.

## 32.3 Restaurant-Specific Capabilities

Restaurant sales and covers analytics, reservations and waitlists, floor
plans and table utilization, restaurant menu management, recipes and
yields, food costing, food production and waste, kitchen workflows, food
safety and allergen records, beverage and cellar management and
restaurant-specific KPIs.

## 32.4 Multi-Tenant Principles

-   Every tenant-owned record must have an organization scope.
-   Legal entity and location boundaries must be explicit.
-   Users only access permitted organizations and locations.
-   Queries and background jobs enforce tenant boundaries.
-   Exports and AI responses enforce the same access rules.
-   Cross-organization access is never assumed.
-   Audit logs preserve actor and scope.

## 32.5 Architectural Direction

A modular monolith is a reasonable starting point, with clear domain
boundaries and shared services. This reduces early operational
complexity while preserving the option to extract services later.

Possible logical modules:

-   Identity and Access.
-   Organization Management.
-   Locations.
-   Sales Data Ingestion.
-   Analytics.
-   Reservations.
-   Floor and Tables.
-   CRM.
-   Marketing.
-   Menu Catalogue.
-   Recipes and Costing.
-   Inventory.
-   Waste and Production.
-   Procurement.
-   Kitchen Operations.
-   Food Safety.
-   Workforce.
-   Maintenance.
-   Utilities.
-   Notifications and Workflows.
-   Integrations.
-   AI.
-   Reporting.

Final architecture should be validated against team capabilities,
expected scale, integration requirements and security needs.

------------------------------------------------------------------------

# 33. Conceptual Data Model

This is an entity inventory for discovery and technical design, not a
final database schema.

## 33.1 Organization and Access

Organization, LegalEntity, Brand, RestaurantConcept, Location,
Department, KitchenStation, DiningArea, Stockroom, User, Role,
Permission, UserLocationAccess and UserLegalEntityAccess.

## 33.2 Sales and Analytics

POSConnection, POSLocationMapping, POSProductMapping,
ImportedTransaction, ImportedTransactionLine, ImportedDiscount,
ImportedRefund, ImportedCoverRecord, SalesMetric, SalesTarget,
Dashboard, SavedReport, DataImportJob and DataQualityIssue.

## 33.3 Reservations and Floor

Reservation, ReservationGuest, ReservationStatusEvent,
ReservationSource, WaitlistEntry, FloorPlan, DiningArea, Table,
TableCombination, TableStatusEvent, SeatingAssignment and ServicePeriod.

## 33.4 CRM and Marketing

Guest, GuestConsent, GuestSegment, GuestSegmentRule, GuestInteraction,
LoyaltyProgram, LoyaltyAccount, LoyaltyTransaction, Reward, Campaign,
CampaignAudience, CampaignMessage, CampaignEvent, GuestFeedback and
ReviewReference.

## 33.5 Menu, Recipes and Costing

Menu, MenuSection, MenuItem, MenuItemVariant, MenuModifierGroup,
MenuAvailability, Recipe, RecipeVersion, RecipeIngredient, SubRecipe,
Ingredient, IngredientCost, Allergen, RecipeAllergen and YieldRecord.

## 33.6 Inventory and Procurement

InventoryItem, UnitOfMeasure, UnitConversion, StockBalance,
StockMovement, StockCount, StockCountLine, StockTransfer,
StockTransferLine, WasteRecord, Batch, Supplier, SupplierContact,
SupplierItem, PurchaseRequest, PurchaseRequestLine, PurchaseOrder,
PurchaseOrderLine, GoodsReceipt and GoodsReceiptLine.

## 33.7 Kitchen and Food Safety

KitchenStation, PrepTask, ProductionBatch, ProductionOutput,
TemperatureLog, CleaningSchedule, CleaningRecord, FoodSafetyCheck,
CorrectiveAction and TraceabilityRecord.

## 33.8 Workforce and Operations

Employee, EmployeeLocation, Shift, Availability, AttendanceRecord,
OperationalTask, Checklist, ChecklistRun, Incident, MaintenanceAsset,
MaintenanceRequest, MaintenanceWorkOrder and UtilityReading.

## 33.9 Platform Services

Notification, Workflow, Approval, Attachment, AuditEvent, Integration,
IntegrationRun, ExternalEntityMapping, AIConversation, AIAction and
ReportExport.

Entity definitions, relationships, indexes, retention and ownership
rules must be established during technical design.

------------------------------------------------------------------------

# 34. Non-Functional Requirements

## 34.1 Performance

Common dashboard and reservation views should load quickly under normal
conditions. Large reports should use pagination, aggregation or
background generation. Imports must not block normal application usage.
Long-running workflows must expose status and failure details.
Performance targets must be tested against realistic data volumes.

## 34.2 Availability and Reliability

Production monitoring, error tracking, background job retry policies,
integration failure alerts, database backup and recovery, documented
recovery objectives and safe handling of duplicate webhooks and imports.

## 34.3 Scalability

Support growth in organizations, legal entities, locations, users,
imported transactions, reservations, guest records, stock movements,
recipe complexity, reports and integrations. Validate with realistic
load tests.

## 34.4 Security

Secure authentication, strong authorization, tenant isolation,
encryption in transit, appropriate encryption at rest, secure secret
storage, rate limiting, input validation, protection against common web
vulnerabilities, audit logging and regular dependency/security reviews.

## 34.5 Data Integrity

Idempotent import processing, referential integrity, explicit units of
measure, consistent currency handling, time-zone-aware timestamps,
traceable adjustments, transactional stock movements, recipe versioning
and clear source-of-truth rules for integrated entities.

## 34.6 Usability

Consistent design system, clear metric definitions, responsive
interface, accessible contrast and keyboard navigation, clear
empty/loading/error states, contextual help and fast mobile workflows
for staff during service.

------------------------------------------------------------------------

# 35. Recommended Development Roadmap

The roadmap is a proposed sequence. Final prioritization should follow
pilot-customer discovery, available integrations and delivery capacity.

## Phase 1 --- Platform Foundation and Data Connectivity

-   Organization, legal entity and location structure.
-   User roles and permissions.
-   Shared application shell.
-   POS integration framework.
-   Initial POS connector.
-   Product and category mapping.
-   Transaction and transaction-line import.
-   Import monitoring and reconciliation.
-   Basic executive dashboard.

**Outcome:** Restaurant management can view consolidated sales data from
its existing POS.

## Phase 2 --- Restaurant BI and Service Analytics

-   Sales and covers analytics.
-   Service-period analysis.
-   Food and beverage mix.
-   Menu performance.
-   Location comparison.
-   Targets and standard reports.
-   Data quality indicators.

**Outcome:** Managers understand commercial performance by location,
service and menu item.

## Phase 3 --- Reservations and Floor Management

-   Reservation records.
-   Reservation calendar.
-   Booking rules.
-   Waitlist.
-   Floor-plan configuration.
-   Table status and seating.
-   Reservation analytics.
-   Guest communication integration.

**Outcome:** Front-of-house teams gain visibility into guest demand and
table utilization without replacing POS transaction handling.

## Phase 4 --- Recipes, Food Cost and Inventory

-   Ingredient catalogue.
-   Recipe and sub-recipe management.
-   Yield and portion costing.
-   Allergen roll-up.
-   Inventory and stockrooms.
-   Stock counts and movements.
-   Waste tracking.
-   Theoretical consumption.
-   Variance reporting.

**Outcome:** The restaurant can manage food cost and understand
ingredient usage.

## Phase 5 --- Procurement and Supplier Management

-   Supplier directory.
-   Purchase requests.
-   Approval workflows.
-   Purchase orders.
-   Goods receiving.
-   Supplier price history.
-   Procurement analytics.

**Outcome:** Purchasing and supplier performance become measurable and
controlled.

## Phase 6 --- Kitchen and Food Safety Operations

-   Kitchen stations.
-   Prep lists and tasks.
-   Production records.
-   Temperature logs.
-   Cleaning schedules.
-   Food-safety checks.
-   Corrective actions.
-   Traceability support.
-   Kitchen performance analytics.

**Outcome:** Kitchen operations and key food-safety records are managed
consistently.

## Phase 7 --- CRM, Loyalty and Marketing

-   Guest profiles.
-   Customer identification integrations.
-   Segmentation.
-   Loyalty.
-   Campaign builder.
-   Email and SMS integrations.
-   Guest feedback.
-   Review monitoring.
-   Retention analytics.

**Outcome:** The restaurant can improve guest relationships and repeat
visits.

## Phase 8 --- Workforce, Maintenance and Cost Management

-   Employee directory.
-   Scheduling integration or basic scheduling.
-   Workforce analytics.
-   Operational checklists.
-   Maintenance register and workflows.
-   Utility tracking.
-   Management cost categories.
-   Budget versus actual reports.

**Outcome:** Managers gain wider operational and cost control.

## Phase 9 --- AI and Advanced Optimization

-   Natural-language analytics.
-   Automated management summaries.
-   Anomaly detection.
-   Covers and demand forecasting.
-   Ingredient demand forecasting.
-   Suggested replenishment.
-   Menu engineering recommendations.
-   Reservation and staffing insights.
-   AI-assisted workflows.

**Outcome:** AIDEA becomes an explainable, permission-aware management
assistant.

## Future Product Phase --- POS and Transaction Processing

This is a separate scope requiring its own product, technical, legal and
fiscal specification. Potential capabilities:

-   POS terminal and order entry.
-   Cash register.
-   Fiscalization.
-   Fiscal receipts.
-   Invoicing.
-   Payment processing.
-   Payment-terminal integrations.
-   Cash drawer management.
-   QR ordering.
-   Kitchen display system and live order routing.
-   Delivery order processing.

Do not include these capabilities in current release estimates or
acceptance criteria.

------------------------------------------------------------------------

# 36. Success Metrics

## 36.1 Adoption

Active organizations, active restaurant locations, weekly and monthly
active users, dashboard usage, reservation workflow usage, stock-count
completion, checklist completion and percentage of locations connected
to data sources.

## 36.2 Data Quality

Import success rate, import latency, product mapping completeness,
transaction reconciliation rate, reservation synchronization
completeness, duplicate import rate, data freshness, recipe completeness
and stock-count completion rate.

## 36.3 Commercial Impact

Improvement in average spend per cover, sales per available seat hour,
menu contribution, food cost percentage, reservation conversion, no-show
rate where interventions are measured and repeat-visit rate.

## 36.4 Operational Impact

Reduction in food waste, unexplained stock variance and stockouts;
improvement in inventory accuracy and prep-plan completion; reduction in
procurement lead time, overdue food-safety checks and equipment
downtime; improvement in sales per labor hour.

Targets should be set with pilot customers after a baseline measurement
period.

------------------------------------------------------------------------

# 37. Key Product Risks and Mitigations

  -----------------------------------------------------------------------
  Risk                    Potential impact        Mitigation
  ----------------------- ----------------------- -----------------------
  POS integration         Incomplete sales or     Validate APIs and
  limitations             service data            exports before
                                                  committing to features

  Reservation system      Double bookings or      Define authoritative
  conflicts               incorrect table state   source and
                                                  synchronization rules

  Inconsistent menu       Incorrect menu          External ID mapping and
  mapping                 analytics and recipe    review tools
                          costing                 

  Incomplete recipes      Incorrect food-cost and Recipe completeness
                          consumption reports     indicators and approval

  Inaccurate yields       Misleading ingredient   Track yield assumptions
                          cost                    and validate with
                                                  kitchen teams

  Poor stock counts       False variance signals  Guided counts, recounts
                                                  and adjustment audit
                                                  trails

  Missing customer        Limited CRM usefulness  Support anonymous
  identity                                        visits and consented
                                                  identification

  Allergen data errors    Guest safety risk       Authorized human
                                                  validation and
                                                  controlled change
                                                  process

  Excessive initial scope Delayed release         Deliver in phases and
                                                  validate with pilot
                                                  users

  Multi-concept           Incorrect reporting and Model brand, concept,
  complexity              configuration           legal entity and
                                                  location explicitly

  AI-generated errors     Poor operational        Ground responses in
                          decisions               data, expose
                                                  calculations and
                                                  require confirmation

  Privacy and legal       Compliance and          Data minimization,
  obligations             reputational risk       access controls,
                                                  retention and legal
                                                  review
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 38. Discovery Questions Before Implementation

## 38.1 Business Structure

1.  How many restaurants and concepts are operated?
2.  How many legal entities own or operate them?
3.  Are there multiple brands?
4.  Are kitchens shared or location-specific?
5.  Are stockrooms centralized?
6.  Which users require group-wide access?

## 38.2 POS and Data Sources

1.  Which POS system is used at each location?
2.  Which version and hosting model are in use?
3.  Is an API available?
4.  Are webhooks available?
5.  Can transaction-level data be exported?
6.  Are covers, tables, servers, modifiers and service periods
    available?
7.  Are preparation timestamps available?
8.  How much historical data can be imported?
9.  Are there provider fees or licensing restrictions?

## 38.3 Reservations and Floor Operations

1.  Which reservation system is currently used?
2.  Is the reservation system the source of truth for table assignments?
3.  How many dining areas and tables exist?
4.  Are tables combined frequently?
5.  How are walk-ins managed?
6.  Are deposits or prepayments managed by another provider?
7.  How are no-shows and cancellations currently recorded?
8.  Do managers need a digital floor plan?

## 38.4 Menu, Recipes and Food Cost

1.  Are recipes documented?
2.  Are recipes standardized across locations?
3.  Are sub-recipes and batch preparations used?
4.  Are ingredient quantities measured consistently?
5.  How are yields and preparation losses calculated?
6.  How often are ingredient prices updated?
7.  Are allergens documented at ingredient and recipe level?
8.  Are menus different by service period or location?

## 38.5 Inventory and Procurement

1.  Is inventory managed in software or spreadsheets?
2.  How many stockrooms exist?
3.  Are batch and expiry records required?
4.  How frequently are stock counts performed?
5.  How is waste recorded?
6.  How are purchase orders approved?
7.  Are supplier catalogues available electronically?
8.  Are deliveries checked for temperature and quality?

## 38.6 Kitchen and Food Safety

1.  Are kitchen stations clearly defined?
2.  Is there an existing KDS?
3.  Which preparation times can be measured?
4.  Which temperature checks are mandatory in the operating procedure?
5.  How are cleaning tasks documented?
6.  How are corrective actions assigned and verified?
7.  What traceability information is currently retained?

## 38.7 CRM and Guest Experience

1.  How are guests identified?
2.  Is there an existing loyalty program?
3.  Which communication channels are used?
4.  Where are consent records stored?
5.  Which review platforms matter?
6.  How are complaints and service recovery handled?

## 38.8 Management Reporting

1.  Which reports are reviewed daily?
2.  Which KPIs are reviewed weekly and monthly?
3.  How is food cost calculated?
4.  How are labor costs allocated?
5.  Which system is authoritative for each cost category?
6.  Which management decisions should AIDEA improve first?

------------------------------------------------------------------------

# 39. MVP Recommendation

The first usable release should focus on a small set of high-value
capabilities and reliable data.

Recommended MVP:

1.  Organization, legal entity and location management.
2.  User roles and permissions.
3.  One validated POS data integration.
4.  Product, category and location mapping.
5.  Transaction and transaction-line import.
6.  Executive dashboard.
7.  Sales analytics by location, service period, category and item.
8.  Data import monitoring and reconciliation.
9.  Reservation integration or a lightweight reservation register,
    depending on customer need.
10. Basic menu and recipe catalogue.
11. Basic ingredient costing, if recipe data is reliable.
12. Inventory catalogue and stock counts, if operational processes are
    understood.

Advanced CRM, loyalty, marketing automation, full procurement, detailed
kitchen workflows, food-safety automation and AI should follow after the
data foundation and pilot workflows are validated.

## 39.1 MVP Acceptance Principles

-   Imported sales data is traceable to its source.
-   Duplicate imports do not create duplicate transactions.
-   Users only see data within their permitted scope.
-   Dashboard totals reconcile with agreed POS source reports.
-   Product and menu mappings are visible and manageable.
-   Reservation data has a clearly defined source of truth.
-   Missing or delayed data is clearly indicated.
-   Recipe cost reports disclose assumptions and effective dates.
-   Allergen information requires authorized validation.
-   Reports disclose calculation rules.
-   The application is usable on desktop and mobile.
-   No current-release workflow issues fiscal receipts, invoices or
    payments.

------------------------------------------------------------------------

# 40. Final Product Definition

AIDEA Restaurant is a restaurant business intelligence, CRM and
operations management platform. It connects to existing POS, reservation
and business systems, consolidates operational data and helps owners and
managers improve commercial performance, guest experience, food cost,
inventory, kitchen operations and multi-location control.

The current release focuses on understanding and managing the restaurant
business rather than processing customer transactions. POS terminals,
cashier functions, fiscalization, invoicing and payment processing are
explicitly reserved for a separately scoped future phase.

AIDEA Restaurant should share identity, organization management,
permissions, integrations, reporting, workflows, notifications, audit
and AI foundations with the wider AIDEA platform. This enables operators
to manage restaurants, cafes, hotels and other business units in one
coherent ecosystem.
