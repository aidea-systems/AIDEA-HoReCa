# AIDEA Cafe

## Product Requirements Document (PRD)

**Version:** 1.0\
**Product type:** Cafe Business Intelligence, CRM and Operations
Management Platform\
**Status:** Product scope and functional requirements\
**Current delivery boundary:** POS-independent management platform. POS,
cash register, fiscalization, invoicing and payment processing are
explicitly out of scope for the current release.

------------------------------------------------------------------------

# 1. Product Overview

AIDEA Cafe is a centralized software platform for managing,
understanding and improving the performance of one or more cafes. It
provides owners, directors and operational managers with a consolidated
view of sales performance, customers, products, inventory, procurement,
employees, costs and day-to-day operations.

The current product is not intended to replace an existing POS or fiscal
cash-register solution. Instead, it connects to existing POS systems and
other data sources, consolidates operational information, and turns that
information into actionable reporting, workflows and management insight.

AIDEA Cafe should work as a standalone cafe application while sharing
the common AIDEA platform foundation with other industry applications
such as AIDEA Hotel.

## 1.1 Product Vision

Give cafe owners and managers one reliable place to understand how their
business is performing, identify operational problems, improve customer
retention, control costs and manage multiple locations.

## 1.2 Core Value Proposition

-   One consolidated view of every cafe and location.
-   Reliable sales, product, customer and operational analytics.
-   Better control over stock, recipes, waste and purchasing.
-   Customer profiles, segmentation and retention tools.
-   Workforce and operational performance visibility.
-   AI-assisted analysis, recommendations and natural-language
    reporting.
-   A shared platform that can later connect cafe operations with
    hotels, restaurants and other business units.

## 1.3 Target Customers

-   Independent cafes.
-   Cafe groups with multiple locations.
-   Coffee shops and specialty coffee businesses.
-   Bakery-cafes and dessert shops.
-   Hotel-operated cafes.
-   Hospitality groups operating cafes alongside restaurants, hotels or
    bars.
-   Franchise operators and multi-brand hospitality companies.

## 1.4 Primary User Roles

  -----------------------------------------------------------------------
  Role                                Main responsibilities
  ----------------------------------- -----------------------------------
  Owner / Group Owner                 Group-wide performance,
                                      profitability, strategic decisions
                                      and oversight

  Director / General Manager          Overall operations, targets,
                                      location comparisons and management
                                      reporting

  Area Manager                        Performance and operational control
                                      across assigned locations

  Cafe Manager                        Daily operations, staff, inventory,
                                      customer experience and local
                                      performance

  Shift Supervisor                    Shift execution, checklists,
                                      incidents and handovers

  Procurement Manager                 Suppliers, purchasing, price
                                      comparisons and stock availability

  Inventory Manager                   Stock counts, transfers, waste and
                                      stock accuracy

  Marketing / CRM Manager             Customer segments, campaigns,
                                      loyalty and retention

  Finance / Controller                Cost analysis, margins, management
                                      reports and reconciliations

  Employee                            Assigned tasks, checklists,
                                      schedules and limited operational
                                      information

  Accountant / External Advisor       Read-only access to permitted
                                      management and financial reports

  Platform Administrator              Organization setup, integrations,
                                      security and configuration
  -----------------------------------------------------------------------

Role permissions must be configurable and limited by organization, legal
entity, location and data category.

------------------------------------------------------------------------

# 2. Scope and Product Boundaries

## 2.1 Included in the Current Scope

The current release focuses on five connected capabilities:

1.  Business intelligence and analytics.
2.  Customer relationship management and retention.
3.  Operational management.
4.  Inventory, recipes, procurement and cost control.
5.  Multi-location management and integrations.

## 2.2 Explicitly Excluded from the Current Scope

The following capabilities must not be treated as current-release
features:

-   POS terminal and cash-register functionality.
-   Processing or recording a sale directly at a till.
-   Fiscalization of receipts.
-   Issuing fiscal receipts.
-   Issuing invoices or credit notes.
-   Payment processing or card acquiring.
-   Cash drawer and payment-terminal control.
-   Tax calculation or submission as part of fiscal transaction
    processing.

These functions may be introduced in later product phases. The
architecture should avoid blocking their future implementation, but they
must not expand the current delivery scope.

## 2.3 Relationship with Existing POS Systems

AIDEA Cafe should integrate with existing POS solutions to import
relevant operational data, subject to the capabilities and permissions
of each provider.

Potential imported data includes:

-   Receipts and transaction line items.
-   Product and category sales.
-   Discounts and promotions.
-   Payment method totals, where available.
-   Voids, refunds and corrections.
-   Sales timestamps and location identifiers.
-   Employee or cashier identifiers, where legally and technically
    available.
-   Table, order or channel information, where supported.

AIDEA must clearly distinguish imported source data from data created or
adjusted within AIDEA. Imported transactions should be traceable to
their source system and should not be silently modified.

------------------------------------------------------------------------

# 3. Product Structure and Navigation

The application should use a consistent navigation structure across
desktop and mobile.

## 3.1 Main Navigation

1.  Overview
2.  Analytics
3.  Customers
4.  Marketing
5.  Products & Menu
6.  Inventory
7.  Recipes & Costs
8.  Procurement
9.  Employees
10. Operations
11. Locations
12. Equipment
13. Reports
14. Integrations
15. Settings

Navigation items should be hidden or restricted based on user
permissions and enabled modules.

## 3.2 Global Context Selector

Users with access to multiple locations should be able to select:

-   Entire organization.
-   A legal entity.
-   A region or area.
-   One or more locations.
-   A custom location group.

The selected context must be visible throughout the application. Reports
and dashboards must make it clear whether values represent one location
or a consolidated group.

## 3.3 Global Search

Search should support relevant entities across the platform:

-   Customers.
-   Products.
-   Suppliers.
-   Employees.
-   Locations.
-   Purchase orders.
-   Inventory items.
-   Equipment.
-   Tasks and incidents.

Search results must respect access permissions.

------------------------------------------------------------------------

# 4. Executive Dashboard and Business Intelligence

The executive dashboard is the primary landing page for owners and
managers. It should provide an accurate summary of business performance
and highlight exceptions that require attention.

## 4.1 Dashboard Filters

-   Date range.
-   Comparison period.
-   Location or location group.
-   Legal entity.
-   Product category.
-   Sales channel, if imported.
-   Day of week.
-   Hour or time-of-day range.

Common date presets should include today, yesterday, this week, last
week, this month, last month, quarter and year to date.

## 4.2 Core KPIs

-   Gross sales imported from POS.
-   Net sales, where source data supports the calculation.
-   Number of transactions.
-   Average transaction value.
-   Items sold.
-   Sales by hour and day.
-   Sales by product and category.
-   Discounts and refunds.
-   Sales per labor hour, where workforce data is available.
-   Estimated gross margin, where recipe and cost data is sufficiently
    complete.
-   Inventory value.
-   Stock variance.
-   Waste value.
-   Labor cost and labor percentage, where available.
-   Customer frequency and repeat-customer rate, where customer
    identification is available.

Each KPI must include a definition, source, calculation timestamp and
data completeness indicator.

## 4.3 Dashboard Visualizations

-   Revenue trend over time.
-   Sales by location.
-   Sales by product category.
-   Top and bottom products.
-   Hourly sales heatmap.
-   Weekday performance comparison.
-   Average transaction value trend.
-   Estimated margin by category.
-   Waste and stock variance trend.
-   Labor cost compared with sales.
-   Customer acquisition and retention trend.

## 4.4 Alerts and Exceptions

The dashboard should highlight operational exceptions, for example:

-   Unusually low sales compared with a comparable period.
-   Sudden changes in average transaction value.
-   Unusually high discounts or refunds.
-   Products with declining sales.
-   Low stock or predicted stockouts.
-   Unusual waste levels.
-   Negative or unusually low estimated margins.
-   Missing POS imports.
-   Failed integrations.
-   Overdue purchase orders or tasks.

Thresholds should be configurable by organization and, where
appropriate, by location.

------------------------------------------------------------------------

# 5. Advanced Sales Analytics

AIDEA Cafe should transform imported transaction data into detailed
sales intelligence.

## 5.1 Sales Performance

-   Sales by day, week, month and custom period.
-   Sales by location.
-   Sales by product, category and product group.
-   Sales by hour and day of week.
-   Sales by employee or cashier, if available and permitted.
-   Sales by order channel, if provided by the POS.
-   Sales by table or service area, if provided by the POS.
-   Comparison between locations.
-   Comparison with previous periods.
-   Comparison with configurable targets.

## 5.2 Product Performance

For each product, show:

-   Quantity sold.
-   Sales value.
-   Share of total sales.
-   Average selling price.
-   Discounted quantity and value.
-   Estimated ingredient cost.
-   Estimated gross profit and margin.
-   Waste or spoilage association, where tracked.
-   Sales trend.
-   Performance by location.

## 5.3 Product Portfolio Analysis

Use sales volume and estimated contribution margin to classify products:

-   High volume / high margin.
-   High volume / low margin.
-   Low volume / high margin.
-   Low volume / low margin.

The platform should help managers identify products that may need
repricing, promotion, reformulation or removal. Recommendations must
disclose assumptions and data limitations.

## 5.4 Time-Based Analysis

-   Peak and off-peak hours.
-   Average sales by weekday.
-   Seasonal patterns.
-   Month-over-month and year-over-year comparisons.
-   Event and holiday comparisons, where relevant data is available.
-   Sales before and after a campaign.
-   Sales before and after a menu or price change.

## 5.5 Forecasting

Later iterations may include forecasting for:

-   Daily and hourly sales.
-   Product demand.
-   Required inventory.
-   Staffing demand.

Forecasts should display confidence ranges and should not be presented
as guaranteed outcomes.

------------------------------------------------------------------------

# 6. Customer Relationship Management (CRM)

The CRM module should help cafes understand customer behavior and build
long-term relationships. Customer identification depends on data
available from integrated systems and consented customer interactions.

## 6.1 Customer Profiles

A customer profile may contain:

-   Customer name.
-   Email address.
-   Phone number.
-   Preferred location.
-   Customer creation date.
-   Consent and communication preferences.
-   Visit and transaction history, where identifiable.
-   Total spend.
-   Average spend per visit.
-   Visit frequency.
-   Last visit.
-   Favorite products and categories.
-   Loyalty status.
-   Campaign interaction history.
-   Customer notes, with appropriate access controls.

Only data necessary for the defined business purpose should be
collected.

## 6.2 Customer Segmentation

Create dynamic and manual segments using criteria such as:

-   New customers.
-   Frequent customers.
-   High-value customers.
-   Inactive customers.
-   Customers at risk of churn.
-   Customers who visit during specific periods.
-   Customers who prefer selected products or categories.
-   Customers who respond to campaigns.
-   Customers by preferred location.
-   Loyalty tier or points balance.

Segments should update automatically when their criteria are met.

## 6.3 Customer Timeline

The customer timeline should consolidate relevant interactions:

-   Imported purchases, where customer identity is available.
-   Loyalty activity.
-   Campaign messages.
-   Rewards issued and redeemed.
-   Feedback and complaints.
-   Customer service notes.
-   Reservations or event participation, if those modules are enabled.

## 6.4 Customer Insights

-   Visit frequency.
-   Recency and monetary value.
-   Customer lifetime value estimates.
-   Retention and churn indicators.
-   Average spend.
-   Preferred products.
-   Location preferences.
-   Campaign engagement.

Customer lifetime value and churn indicators must be labeled as
estimates and include their calculation methodology.

------------------------------------------------------------------------

# 7. Loyalty and Retention

The loyalty module should support configurable programs without
requiring AIDEA to operate as a POS.

## 7.1 Loyalty Program Configuration

-   Points-based programs.
-   Visit-based rewards.
-   Tiered membership.
-   Birthday rewards.
-   Welcome rewards.
-   Time-limited promotions.
-   Location-specific rewards.
-   Product-specific rewards.

## 7.2 Loyalty Features

-   Customer points balance.
-   Reward catalogue.
-   Reward eligibility rules.
-   Reward issuance and redemption records.
-   Expiration rules.
-   Manual adjustments with audit trail.
-   Loyalty performance reports.
-   Customer-level loyalty history.

Where redemption requires a POS action, AIDEA should communicate with
the POS integration or provide an approved redemption reference. AIDEA
should not process a payment or fiscal receipt in the current scope.

## 7.3 Retention Workflows

-   Identify customers who have not returned within a configurable
    period.
-   Create win-back segments.
-   Send approved retention campaigns.
-   Measure return visits and attributed sales where source data
    supports attribution.

------------------------------------------------------------------------

# 8. Marketing and Campaign Management

The marketing module should allow authorized users to plan, execute and
measure customer campaigns.

## 8.1 Campaign Types

-   Welcome campaigns.
-   Birthday campaigns.
-   Win-back campaigns.
-   Loyalty campaigns.
-   New product announcements.
-   Seasonal campaigns.
-   Location-specific campaigns.
-   Event invitations.
-   Customer appreciation campaigns.

## 8.2 Campaign Channels

Potential channels include:

-   Email.
-   SMS through an external provider.
-   Push notifications through a future customer application.
-   Messaging integrations where supported and legally permitted.

Channel availability depends on provider integration and customer
consent.

## 8.3 Campaign Builder

-   Campaign name and objective.
-   Target customer segment.
-   Communication channel.
-   Message content.
-   Scheduled delivery.
-   Test send.
-   Approval workflow.
-   Campaign status.
-   Exclusion and suppression rules.
-   Campaign budget, where relevant.

## 8.4 Campaign Analytics

-   Audience size.
-   Messages sent.
-   Delivery rate.
-   Open rate, where supported.
-   Click-through rate, where supported.
-   Unsubscribe rate.
-   Redemption or response rate.
-   Attributed visits or sales, where measurable.
-   Campaign cost and estimated return.

The platform must distinguish observed results from modeled attribution.

------------------------------------------------------------------------

# 9. Product and Menu Intelligence

This module manages the operational product catalogue and provides
insight into menu performance. It is not a POS menu editor unless a
future integration explicitly supports controlled synchronization.

## 9.1 Product Catalogue

-   Product name and description.
-   SKU or external POS identifier.
-   Category and subcategory.
-   Product type.
-   Unit of measure.
-   Active/inactive status.
-   Locations where the product is available.
-   Current selling price imported from or synchronized with an external
    source.
-   Tax classification as informational imported metadata only, where
    required.
-   Product image.
-   Allergen information.
-   Dietary labels.
-   Recipe association.
-   Supplier and ingredient associations.

## 9.2 Menu Management

-   Menus by location.
-   Seasonal menus.
-   Time-based availability metadata.
-   Product availability status.
-   Menu categories.
-   Product descriptions.
-   Product change history.
-   Approval workflow for catalogue changes.

Any changes that need to appear in the POS must be synchronized through
a supported integration. AIDEA must not assume it can change an external
POS menu.

## 9.3 Menu Engineering

-   Sales volume.
-   Estimated contribution margin.
-   Product popularity.
-   Product profitability.
-   Category contribution.
-   Price and cost history.
-   Suggested product actions.

------------------------------------------------------------------------

# 10. Inventory and Warehouse Management

Inventory management is a central operational capability. It should
provide accurate stock visibility and help reduce waste, stockouts and
unnecessary purchasing.

## 10.1 Inventory Structure

-   Organization-level inventory configuration.
-   Location-specific stockrooms.
-   Multiple storage areas per location.
-   Stock item catalogue.
-   Units of measure.
-   Unit conversions.
-   Minimum and maximum stock levels.
-   Reorder points.
-   Preferred suppliers.
-   Batch and expiry tracking, where needed.
-   Inventory valuation method configuration.

## 10.2 Stock Movements

-   Goods received.
-   Consumption.
-   Waste and spoilage.
-   Stock transfers.
-   Stock corrections.
-   Returns to supplier.
-   Opening stock.
-   Closing stock.
-   Manual adjustments.

Every movement must record:

-   Item.
-   Quantity and unit.
-   Source and destination, where applicable.
-   Location.
-   Timestamp.
-   User.
-   Reason.
-   Reference document or transaction.
-   Audit history.

## 10.3 Stock Counts

-   Full stock count.
-   Cycle counting.
-   Category-based counting.
-   Mobile stock count.
-   Barcode scanning, if supported by device hardware.
-   Expected quantity.
-   Counted quantity.
-   Variance quantity and value.
-   Approval of material variances.
-   Recount workflow.
-   Stock-count history.

## 10.4 Stock Transfers

-   Transfer request.
-   Sending location.
-   Receiving location.
-   Items and quantities.
-   Dispatch confirmation.
-   Receipt confirmation.
-   Partial receipt.
-   Transfer discrepancy.
-   Transfer history.

## 10.5 Inventory Alerts

-   Below minimum stock.
-   Predicted stockout.
-   Expiring items.
-   Slow-moving stock.
-   Excess stock.
-   Unusual consumption.
-   Unexplained stock variance.
-   Items without recent stock counts.

## 10.6 Inventory Reporting

-   Current stock on hand.
-   Inventory valuation.
-   Stock movement history.
-   Stock variance.
-   Waste by item and location.
-   Days of stock on hand.
-   Stock turnover.
-   Slow-moving inventory.
-   Expiry loss.
-   Inventory accuracy.

------------------------------------------------------------------------

# 11. Recipes and Consumption Normatives

Recipes connect sales data with inventory consumption and estimated
product costs.

## 11.1 Recipe Management

Each recipe should support:

-   Recipe name.
-   Finished product association.
-   Ingredient list.
-   Ingredient quantities.
-   Units of measure.
-   Preparation instructions.
-   Yield.
-   Portion size.
-   Expected preparation loss.
-   Effective date.
-   Version history.
-   Applicable locations.

## 11.2 Ingredient Costing

-   Latest purchase cost.
-   Weighted average cost, where configured.
-   Recipe ingredient cost.
-   Total recipe cost.
-   Cost per portion.
-   Estimated gross margin.
-   Cost history.
-   Cost changes over time.

The calculation must identify the cost basis and the date of the
underlying purchase data.

## 11.3 Theoretical Consumption

When POS sales are imported and mapped to recipes, AIDEA can calculate
theoretical ingredient consumption:

`Theoretical consumption = quantity sold × ingredient quantity per recipe`

Theoretical consumption can be compared with actual stock movements and
stock counts.

## 11.4 Variance Analysis

-   Theoretical versus actual consumption.
-   Ingredient variance.
-   Location variance.
-   Product variance.
-   Waste-related variance.
-   Unexplained variance.
-   Variance value.

Potential explanations may include incorrect recipes, unrecorded waste,
portion inconsistency, stock-count errors or data-mapping problems. The
platform should not automatically assume theft or employee misconduct.

## 11.5 Recipe Governance

-   Recipe approval.
-   Version control.
-   Effective dates.
-   Location-specific variants.
-   Change audit log.
-   Restricted editing permissions.

------------------------------------------------------------------------

# 12. Procurement and Supplier Management

The procurement module should help businesses manage suppliers,
purchasing needs, order approvals and purchase history. It is an
operational purchasing workflow, not an invoicing or payment-processing
module.

## 12.1 Supplier Directory

-   Supplier name.
-   Contact persons.
-   Contact details.
-   Address and delivery locations.
-   Supplier categories.
-   Product catalogue.
-   Contract and commercial terms.
-   Lead times.
-   Minimum order values.
-   Delivery days.
-   Supplier status.
-   Internal notes.
-   Document attachments.

## 12.2 Purchase Requests

-   Create purchase request.
-   Select location.
-   Add required items and quantities.
-   Set required delivery date.
-   Add notes and attachments.
-   Submit for approval.
-   Approve, reject or request changes.
-   Track request status.

## 12.3 Purchase Orders

-   Create purchase order from an approved request.
-   Select supplier.
-   Add items and quantities.
-   Record expected unit prices.
-   Set delivery location and date.
-   Submit to supplier.
-   Track order status.
-   Record partial deliveries.
-   Record received quantities.
-   Record discrepancies.
-   Close order.

Purchase orders are operational documents. They must not be represented
as tax invoices.

## 12.4 Supplier Price Management

-   Historical purchase prices.
-   Price comparison across suppliers.
-   Price changes.
-   Preferred supplier rules.
-   Alternative supplier suggestions.
-   Purchase volume analysis.
-   Supplier delivery performance.

## 12.5 Procurement Analytics

-   Purchases by supplier.
-   Purchases by category.
-   Purchases by location.
-   Price variance.
-   Order fulfillment rate.
-   Average delivery time.
-   Late deliveries.
-   Purchase request approval time.
-   Supplier concentration.

------------------------------------------------------------------------

# 13. Employee and Workforce Analytics

The workforce module should provide operational visibility and support
staff planning. It should not become a full payroll system in the
current scope.

## 13.1 Employee Directory

-   Employee profile.
-   Employee identifier.
-   Role and position.
-   Assigned location.
-   Employment status.
-   Skills and qualifications.
-   Contact information, subject to access restrictions.
-   Start and end dates.
-   Emergency contact, only if justified and appropriately protected.

## 13.2 Scheduling and Availability

-   Weekly schedules.
-   Shift assignments.
-   Availability.
-   Shift swaps and requests.
-   Absence records.
-   Schedule publication.
-   Schedule change history.
-   Location coverage.

If a dedicated scheduling or HR system already exists, AIDEA should
support integration rather than force duplicate data entry.

## 13.3 Time and Attendance Data

Where legally and technically available:

-   Planned hours.
-   Recorded hours.
-   Attendance exceptions.
-   Late arrival indicators.
-   Overtime indicators.
-   Shift completion.
-   Break records.

AIDEA should not infer attendance from sales transactions alone.

## 13.4 Workforce Analytics

-   Labor hours by location.
-   Labor cost, if imported or entered from an authorized source.
-   Sales per labor hour.
-   Labor cost as a percentage of sales.
-   Planned versus actual hours.
-   Staffing coverage by time period.
-   Overtime trends.
-   Absence trends.

Employee performance reporting must be transparent, proportionate and
access-controlled. Avoid simplistic individual rankings that ignore
role, shift, location and operating context.

------------------------------------------------------------------------

# 14. Financial Intelligence and Cost Management

This module provides management-level financial visibility using
imported, integrated or manually entered data. It is not an accounting,
invoicing, fiscalization or payment-processing system.

## 14.1 Management Revenue View

-   Sales totals imported from POS.
-   Revenue by location.
-   Revenue by product category.
-   Revenue by product.
-   Revenue by period.
-   Discounts and refunds, where available.
-   Revenue comparison against targets.

## 14.2 Cost Categories

-   Ingredient and stock costs.
-   Labor costs.
-   Rent and occupancy costs.
-   Utilities.
-   Maintenance.
-   Marketing.
-   Other operating expenses.

Costs may be imported from external accounting systems or entered as
management estimates. Their source and status must be clearly displayed.

## 14.3 Profitability Analysis

-   Estimated gross profit.
-   Estimated gross margin.
-   Contribution by product.
-   Contribution by category.
-   Location-level operating contribution, where sufficient data exists.
-   Cost trend analysis.
-   Budget versus actual management view.

Reports must clearly label estimates and must not imply that they are
statutory accounting statements.

## 14.4 Budgeting and Targets

-   Monthly sales targets.
-   Location targets.
-   Category targets.
-   Cost budgets.
-   Labor budgets.
-   Budget versus actual comparisons.
-   Forecast scenarios.
-   Target alerts.

------------------------------------------------------------------------

# 15. Multi-Location Management

Multi-location support is a foundational requirement, not an optional
add-on.

## 15.1 Location Structure

-   Organization.
-   Legal entity.
-   Region or area.
-   Brand.
-   Location.
-   Department or operational unit.
-   Stockroom or storage area.

A single organization may contain multiple legal entities and multiple
brands. Financial and legal boundaries must remain explicit.

## 15.2 Centralized Management

Authorized users should be able to:

-   View consolidated performance.
-   Compare locations.
-   Compare products across locations.
-   Compare stock and waste.
-   Review purchasing across the group.
-   Set shared standards.
-   Configure location-specific exceptions.
-   Assign regional managers.
-   Manage group-wide campaigns.

## 15.3 Location Benchmarking

-   Sales per location.
-   Sales per operating hour.
-   Average transaction value.
-   Product mix.
-   Estimated gross margin.
-   Waste rate.
-   Stock accuracy.
-   Labor productivity.
-   Customer retention.

Comparisons should account for differences in opening hours, size,
concept and available data where possible.

## 15.4 Shared and Local Configuration

Support both:

-   Group-wide defaults.
-   Location-specific overrides.

Examples include recipes, suppliers, stock thresholds, targets, opening
hours and campaign availability.

------------------------------------------------------------------------

# 16. Equipment and Maintenance

The maintenance module should help cafes manage equipment reliability
and reduce unplanned downtime.

## 16.1 Equipment Register

-   Equipment name.
-   Equipment category.
-   Manufacturer and model.
-   Serial number.
-   Location.
-   Installation date.
-   Warranty details.
-   Supplier or service provider.
-   Maintenance interval.
-   Manuals and documents.
-   Current status.

## 16.2 Maintenance Workflows

-   Maintenance request.
-   Fault report.
-   Priority and severity.
-   Assigned employee or provider.
-   Planned maintenance.
-   Work order.
-   Completion notes.
-   Parts used.
-   Downtime duration.
-   Cost estimate or recorded cost.
-   Supporting images and documents.

## 16.3 Maintenance Analytics

-   Open maintenance requests.
-   Overdue preventive maintenance.
-   Equipment downtime.
-   Repeat failures.
-   Maintenance cost by location.
-   Mean time to repair, where data supports it.

------------------------------------------------------------------------

# 17. Energy and Utilities

Energy monitoring can help operators understand and reduce operating
costs.

## 17.1 Utility Records

-   Electricity.
-   Water.
-   Gas.
-   Heating and cooling.
-   Waste collection.
-   Other recurring utilities.

Data may be entered manually or imported from providers and metering
systems.

## 17.2 Utility Analytics

-   Consumption by location.
-   Cost by period.
-   Cost per operating day.
-   Cost per sales unit or revenue unit.
-   Comparison between locations.
-   Unusual consumption alerts.
-   Historical trends.

Any automated anomaly detection should explain the baseline and relevant
assumptions.

------------------------------------------------------------------------

# 18. Customer Experience and Reputation

This module consolidates feedback and reputation information to help
managers improve service quality.

## 18.1 Feedback Collection

-   Customer feedback records.
-   Complaint records.
-   Compliment records.
-   Service issue categories.
-   Location association.
-   Date and time.
-   Resolution status.
-   Responsible manager.
-   Internal notes.

## 18.2 Reputation Integrations

Where supported by provider APIs:

-   Review monitoring.
-   Review links.
-   Rating trends.
-   Review volume.
-   Location comparison.
-   Response workflow.
-   Review response status.

AIDEA should not scrape services in ways that violate their terms or
bypass access restrictions.

## 18.3 Service Quality Analytics

-   Complaint categories.
-   Resolution time.
-   Recurring issues.
-   Feedback trends.
-   Location comparison.
-   Campaign or operational changes correlated with feedback.

------------------------------------------------------------------------

# 19. Reservations and Customer Engagement

This module may support lightweight reservations and customer engagement
workflows where relevant to the cafe concept.

## 19.1 Reservation Records

-   Customer details.
-   Date and time.
-   Party size.
-   Location.
-   Seating preference.
-   Special requests.
-   Reservation status.
-   Assigned employee.
-   Notes.

## 19.2 Events and Groups

-   Event or group booking.
-   Expected attendance.
-   Contact person.
-   Date and time.
-   Location.
-   Operational notes.
-   Follow-up status.

## 19.3 Scope Boundary

Reservations and event records do not include payment processing,
deposit collection or fiscal transaction issuance in the current scope.
Those functions may be handled by external systems.

------------------------------------------------------------------------

# 20. AI Cafe Assistant

The AI assistant should help owners and managers understand their
business using authorized AIDEA data.

## 20.1 Natural-Language Questions

Examples:

-   Which location performed best last month?
-   What were our top-selling products this week?
-   Which products have declining sales?
-   Which ingredients have the highest stock variance?
-   Which products have the lowest estimated margin?
-   What should we reorder for the next few days?
-   Which customers have not visited recently?
-   How did the latest campaign perform?
-   Which equipment maintenance tasks are overdue?

## 20.2 AI Capabilities

-   Natural-language business questions.
-   Automated report summaries.
-   Trend explanations.
-   Anomaly detection.
-   Demand and stock forecasting.
-   Suggested reorder quantities.
-   Product portfolio recommendations.
-   Customer segment suggestions.
-   Campaign draft generation.
-   Operational task summaries.

## 20.3 Trust and Explainability

AI outputs must:

-   Use only data the user is authorized to access.
-   Identify the reporting period.
-   Show relevant source metrics.
-   Disclose missing or incomplete data.
-   Distinguish facts from estimates and recommendations.
-   Avoid fabricating numbers.
-   Allow users to open the underlying report or records.
-   Require confirmation before creating consequential operational
    changes.

## 20.4 AI Actions

Potential future actions include:

-   Drafting a purchase request.
-   Creating an operational task.
-   Preparing a campaign.
-   Generating a management report.
-   Suggesting stock transfers.

Actions that change records must be permission-checked, logged and
confirmed by an authorized user.

------------------------------------------------------------------------

# 21. Integrations and Data Management

Integrations are essential because AIDEA Cafe does not replace the POS
in the current release.

## 21.1 POS Integrations

The integration layer should support provider-specific connectors where
APIs or approved data exports are available.

Potential data entities:

-   Locations.
-   Products.
-   Categories.
-   Transactions.
-   Transaction lines.
-   Discounts.
-   Refunds and voids.
-   Employees or cashiers.
-   Payment summaries.
-   Tables or channels, if supported.

## 21.2 Accounting and Finance Integrations

Potential integration data:

-   Expense categories.
-   Supplier records.
-   Purchase invoices as external references or imported metadata.
-   Cost records.
-   Payment status as read-only external information.
-   Management account summaries.

AIDEA Cafe must not issue invoices or execute payments in the current
scope.

## 21.3 Other Integrations

-   Email providers.
-   SMS providers.
-   Marketing platforms.
-   Customer review platforms.
-   Workforce systems.
-   Accounting systems.
-   Supplier catalogues.
-   Barcode scanners and mobile device cameras.
-   Energy monitoring systems.
-   Business intelligence exports.

## 21.4 Import Methods

-   REST APIs.
-   Webhooks.
-   Scheduled synchronization.
-   CSV import.
-   XLSX import.
-   Secure file transfer, where supported.
-   Manual data entry for limited reference data.

## 21.5 Data Quality and Reconciliation

The platform must provide:

-   Import status.
-   Last successful synchronization.
-   Imported record counts.
-   Rejected record counts.
-   Error details.
-   Duplicate detection.
-   Retry capability.
-   Source identifiers.
-   Reconciliation reports.
-   Data freshness indicators.

Imported source records should be immutable where practical. Corrections
should be represented through traceable adjustments or re-imports.

------------------------------------------------------------------------

# 22. Administration, Security and Audit

## 22.1 Organization Administration

-   Organization profile.
-   Legal entities.
-   Brands.
-   Locations.
-   Departments.
-   Business settings.
-   Time zone.
-   Currency.
-   Language.
-   Units of measure.
-   Fiscal and reporting calendars as configuration metadata only.

## 22.2 User and Access Management

-   Invite users.
-   Suspend or deactivate users.
-   Assign roles.
-   Configure permissions.
-   Restrict access by location.
-   Restrict access by legal entity.
-   Configure report access.
-   Support read-only access.
-   Review active sessions where supported.

## 22.3 Audit Trail

Record important events, including:

-   User login and security events.
-   Permission changes.
-   Product and recipe changes.
-   Inventory adjustments.
-   Stock-count approvals.
-   Purchase request and order approvals.
-   Customer data changes.
-   Campaign publication.
-   Integration configuration changes.
-   Data exports.

Audit records should include actor, action, entity, timestamp and
relevant before/after values where appropriate.

## 22.4 Privacy and Data Protection

The product should be designed to support applicable data protection
requirements, including GDPR.

Requirements include:

-   Purpose limitation.
-   Data minimization.
-   Consent and communication preference records.
-   Access controls.
-   Retention policies.
-   Data export and deletion workflows where legally applicable.
-   Data processing records.
-   Protection of customer and employee information.
-   Appropriate processor and subprocessor controls.

Legal compliance must be validated for each deployment and data flow.

------------------------------------------------------------------------

# 23. Notifications and Workflow Engine

A shared notification and workflow capability should serve all AIDEA
modules.

## 23.1 Notification Channels

-   In-app notifications.
-   Email.
-   Push notifications in a future mobile application.
-   SMS through an external provider, where enabled.

## 23.2 Notification Events

-   Low stock.
-   Stockout risk.
-   Expiring inventory.
-   High stock variance.
-   Purchase approval required.
-   Purchase order overdue.
-   Maintenance overdue.
-   Customer complaint received.
-   Campaign completed.
-   Integration failure.
-   Unusual business metric.
-   Assigned task due.

## 23.3 Workflow Capabilities

-   Trigger conditions.
-   Approval steps.
-   Assigned roles or users.
-   Due dates.
-   Escalation rules.
-   Status tracking.
-   Comments and attachments.
-   Audit history.

Users should be able to configure notification preferences without
disabling critical security or compliance notifications.

------------------------------------------------------------------------

# 24. Mobile Experience

The platform should be responsive and usable on phones and tablets,
especially for cafe managers and employees working on-site.

## 24.1 Mobile Priorities

-   Executive KPI overview.
-   Location performance.
-   Stock lookup.
-   Stock counting.
-   Goods receiving.
-   Stock transfer confirmation.
-   Task lists.
-   Maintenance requests.
-   Operational checklists.
-   Customer lookup for authorized users.
-   Notifications and approvals.
-   Photo attachments.

## 24.2 Mobile UX Requirements

-   Fast loading on typical mobile networks.
-   Large touch targets.
-   Minimal data entry.
-   Barcode scanning where supported.
-   Camera access only when needed and permitted.
-   Clear offline or synchronization status.
-   Responsive layouts for different screen sizes.

A dedicated native application may be considered later. The initial
implementation may use a responsive web application or progressive web
application, depending on technical and operational requirements.

------------------------------------------------------------------------

# 25. Reporting and Data Export

## 25.1 Standard Reports

-   Daily sales report.
-   Weekly and monthly performance report.
-   Location comparison.
-   Product performance.
-   Menu engineering.
-   Inventory valuation.
-   Stock movement.
-   Stock variance.
-   Waste report.
-   Recipe cost report.
-   Theoretical consumption report.
-   Supplier performance.
-   Procurement report.
-   Workforce productivity.
-   Customer retention.
-   Campaign performance.
-   Maintenance report.
-   Utility consumption report.

## 25.2 Report Features

-   Date and location filters.
-   Saved report views.
-   Scheduled report delivery.
-   PDF export.
-   CSV export.
-   XLSX export.
-   Role-based report access.
-   Report generation timestamp.
-   Metric definitions and source notes.

Exports must respect the same permissions as the application.

------------------------------------------------------------------------

# 26. Shared AIDEA Platform Architecture

AIDEA Cafe should be implemented as an industry application on top of
shared AIDEA platform services. It should not become a separate,
isolated product with duplicated identity, permissions, data or
integration infrastructure.

## 26.1 Platform Hierarchy

Recommended conceptual hierarchy:

`AIDEA Platform → Organization → Legal Entity → Brand / Business Unit → Location → Department / Stockroom`

Not every organization will use every level. The data model should allow
optional levels while preserving clear ownership and access boundaries.

## 26.2 Shared Core Capabilities

The following capabilities should be reusable across AIDEA Hotel, AIDEA
Cafe and future industry applications:

-   Authentication and identity.
-   Organizations and legal entities.
-   Users, roles and permissions.
-   Locations and organizational structure.
-   Product and service catalogue foundations.
-   Inventory primitives.
-   Suppliers and procurement foundations.
-   Employees and workforce references.
-   Documents and attachments.
-   Notifications.
-   Tasks and workflow engine.
-   Reporting and analytics infrastructure.
-   Integrations framework.
-   Audit logging.
-   AI assistant and permission-aware data access.
-   Subscription and module entitlement management.

## 26.3 Cafe-Specific Capabilities

Cafe-specific functionality should be implemented as domain modules:

-   Cafe sales analytics.
-   Cafe product and menu intelligence.
-   Cafe recipes and consumption norms.
-   Cafe inventory workflows.
-   Cafe customer CRM and loyalty.
-   Cafe campaign management.
-   Cafe-specific operational checklists.
-   Cafe-specific KPIs and dashboards.

## 26.4 Multi-Tenant Principles

-   Every tenant-owned record must have a clear organization scope.
-   Legal entity and location boundaries must be explicit where
    relevant.
-   Users must only access permitted organizations and locations.
-   Queries and background jobs must enforce tenant boundaries.
-   Exports and AI responses must enforce the same access rules.
-   Cross-organization access must never be assumed.
-   Audit logs must preserve the identity and scope of actions.

## 26.5 Architectural Direction

A modular monolith is a reasonable starting point for the product, with
clearly separated domain modules and shared services. This reduces early
operational complexity while preserving the option to extract services
later if scale or team structure requires it.

Possible logical modules:

-   Identity and Access.
-   Organization Management.
-   Locations.
-   Sales Data Ingestion.
-   Analytics.
-   CRM.
-   Marketing.
-   Product Catalogue.
-   Inventory.
-   Recipes and Costing.
-   Procurement.
-   Workforce.
-   Maintenance.
-   Utilities.
-   Notifications and Workflows.
-   Integrations.
-   AI.
-   Reporting.

The final technology and deployment architecture should be validated
against team capabilities, expected scale, integration requirements and
security needs.

------------------------------------------------------------------------

# 27. Data Model --- Core Entities

The following is a conceptual entity inventory, not a final database
schema.

## 27.1 Organization and Access

-   Organization
-   LegalEntity
-   Brand
-   BusinessUnit
-   Location
-   Department
-   Stockroom
-   User
-   Role
-   Permission
-   UserLocationAccess
-   UserLegalEntityAccess

## 27.2 Sales and Analytics

-   POSConnection
-   POSLocationMapping
-   POSProductMapping
-   ImportedTransaction
-   ImportedTransactionLine
-   ImportedDiscount
-   ImportedRefund
-   SalesMetric
-   SalesTarget
-   Dashboard
-   SavedReport
-   DataImportJob
-   DataQualityIssue

## 27.3 Product and Inventory

-   Product
-   ProductCategory
-   ProductLocation
-   InventoryItem
-   UnitOfMeasure
-   UnitConversion
-   StockBalance
-   StockMovement
-   StockCount
-   StockCountLine
-   StockTransfer
-   StockTransferLine
-   WasteRecord
-   Batch
-   SupplierItem

## 27.4 Recipes and Procurement

-   Recipe
-   RecipeVersion
-   RecipeIngredient
-   IngredientCost
-   Supplier
-   SupplierContact
-   PurchaseRequest
-   PurchaseRequestLine
-   PurchaseOrder
-   PurchaseOrderLine
-   GoodsReceipt
-   GoodsReceiptLine

## 27.5 CRM and Marketing

-   Customer
-   CustomerConsent
-   CustomerSegment
-   CustomerSegmentRule
-   CustomerInteraction
-   LoyaltyProgram
-   LoyaltyAccount
-   LoyaltyTransaction
-   Reward
-   Campaign
-   CampaignAudience
-   CampaignMessage
-   CampaignEvent

## 27.6 Workforce and Operations

-   Employee
-   EmployeeLocation
-   Shift
-   Availability
-   AttendanceRecord
-   OperationalTask
-   Checklist
-   ChecklistRun
-   Incident
-   MaintenanceAsset
-   MaintenanceRequest
-   MaintenanceWorkOrder

## 27.7 Platform Services

-   Notification
-   Workflow
-   Approval
-   Attachment
-   AuditEvent
-   Integration
-   IntegrationRun
-   ExternalEntityMapping
-   AIConversation
-   AIAction
-   ReportExport

Entity definitions, relationships, indexes, retention and ownership
rules must be established during technical design.

------------------------------------------------------------------------

# 28. Non-Functional Requirements

## 28.1 Performance

-   Common dashboard views should load quickly under normal operating
    conditions.
-   Large reports should use pagination, aggregation or background
    generation as appropriate.
-   Heavy imports should not block normal application usage.
-   Long-running workflows should expose status and failure details.
-   Performance targets should be defined and tested against realistic
    data volumes.

## 28.2 Availability and Reliability

-   Production monitoring.
-   Error tracking.
-   Background job retry policies.
-   Integration failure alerts.
-   Database backup and recovery procedures.
-   Documented recovery objectives.
-   Safe handling of duplicate webhook or import events.

## 28.3 Scalability

The platform should support growth in:

-   Organizations.
-   Locations.
-   Users.
-   Imported transactions.
-   Inventory movements.
-   Customer records.
-   Reports.
-   Integrations.

Scale should be validated with realistic load tests rather than assumed
from architecture diagrams.

## 28.4 Security

-   Secure authentication.
-   Strong authorization checks.
-   Tenant isolation.
-   Encryption in transit.
-   Appropriate encryption at rest.
-   Secure secret storage.
-   Rate limiting.
-   Input validation.
-   Protection against common web application vulnerabilities.
-   Audit logging.
-   Regular dependency and security reviews.

## 28.5 Data Integrity

-   Idempotent import processing.
-   Referential integrity.
-   Explicit units of measure.
-   Consistent currency handling.
-   Time zone-aware timestamps.
-   Traceable adjustments.
-   Transactional handling of critical stock movements.
-   Reconciliation tools for external data.

## 28.6 Usability

-   Consistent design system.
-   Clear metric definitions.
-   Responsive interface.
-   Accessible color contrast and keyboard navigation.
-   Clear empty, loading and error states.
-   Contextual help for complex workflows.

------------------------------------------------------------------------

# 29. Recommended Development Roadmap

The roadmap below is a proposed sequence. Final prioritization should
follow customer discovery, available integrations and delivery capacity.

## Phase 1 --- Platform Foundation and Data Connectivity

-   Organization and legal entity structure.
-   Locations and user access.
-   Authentication and role-based permissions.
-   Shared application shell and navigation.
-   POS integration framework.
-   Initial POS connector.
-   Product and category import.
-   Transaction and transaction-line import.
-   Import monitoring and error handling.
-   Basic sales dashboard.

**Outcome:** A cafe group can connect its existing POS data and view
consolidated sales performance.

## Phase 2 --- Business Intelligence

-   Advanced sales analytics.
-   Product performance.
-   Time-based analysis.
-   Location comparison.
-   Configurable targets.
-   Standard management reports.
-   Data quality indicators.
-   Scheduled report delivery.

**Outcome:** Managers can understand performance across locations and
identify trends.

## Phase 3 --- Inventory and Recipes

-   Inventory catalogue.
-   Stockrooms and stock balances.
-   Stock movements.
-   Stock counts.
-   Waste tracking.
-   Stock transfers.
-   Recipe management.
-   Ingredient costing.
-   Theoretical consumption.
-   Variance reporting.

**Outcome:** The business can compare expected ingredient consumption
with actual stock movements and improve stock control.

## Phase 4 --- Procurement and Cost Management

-   Supplier directory.
-   Purchase requests.
-   Approval workflows.
-   Purchase orders.
-   Goods receiving.
-   Supplier price history.
-   Management cost categories.
-   Estimated margin and cost reports.

**Outcome:** Purchasing and operational cost visibility are centralized.

## Phase 5 --- CRM and Loyalty

-   Customer profiles.
-   Customer identification integrations.
-   Segmentation.
-   Customer activity timeline.
-   Loyalty program configuration.
-   Retention workflows.
-   Customer analytics.

**Outcome:** The business can understand and improve customer retention.

## Phase 6 --- Marketing and Customer Experience

-   Campaign builder.
-   Email and SMS integrations.
-   Campaign analytics.
-   Feedback management.
-   Review monitoring integrations.
-   Reservations and event records, if validated by customer need.

**Outcome:** Marketing activity and customer feedback become measurable
workflows.

## Phase 7 --- Workforce and Operations

-   Employee directory.
-   Schedule integration or basic scheduling.
-   Workforce analytics.
-   Operational checklists.
-   Tasks and incidents.
-   Equipment register.
-   Maintenance workflows.
-   Utility tracking.

**Outcome:** Managers gain broader operational control beyond sales and
inventory.

## Phase 8 --- AI and Advanced Optimization

-   Natural-language analytics.
-   Automated business summaries.
-   Anomaly detection.
-   Demand forecasting.
-   Suggested replenishment.
-   Product and menu recommendations.
-   AI-assisted operational workflows.

**Outcome:** AIDEA becomes an intelligent management assistant, with
explainable and permission-aware recommendations.

## Future Product Phase --- POS and Transaction Processing

This is a separate future scope and must not be included in the current
delivery commitment. Potential future capabilities may include:

-   POS terminal.
-   Cash register.
-   Fiscalization.
-   Fiscal receipts.
-   Invoicing.
-   Payment processing.
-   Payment-terminal integrations.
-   Cash drawer management.
-   QR ordering.
-   Kitchen display system.
-   Delivery integrations.

Any future implementation will require a separate technical, legal,
fiscal and operational specification.

------------------------------------------------------------------------

# 30. Success Metrics

Product success should be measured by adoption, operational impact and
data reliability.

## 30.1 Adoption

-   Number of active organizations.
-   Number of active locations.
-   Weekly and monthly active users.
-   Dashboard usage.
-   Report usage.
-   Operational workflow completion rate.
-   Percentage of locations connected to a data source.

## 30.2 Data Quality

-   Import success rate.
-   Import latency.
-   Percentage of mapped products.
-   Percentage of transactions successfully reconciled.
-   Duplicate import rate.
-   Data freshness.
-   Percentage of products with complete recipes.
-   Inventory count completion rate.

## 30.3 Operational Impact

-   Reduction in unexplained stock variance.
-   Reduction in recorded waste.
-   Reduction in stockouts.
-   Improvement in inventory accuracy.
-   Reduction in procurement lead time.
-   Reduction in overdue maintenance.
-   Improvement in sales per labor hour, where measurable.

## 30.4 Commercial Impact

-   Improvement in estimated gross margin.
-   Improvement in average transaction value.
-   Improvement in customer repeat-visit rate.
-   Improvement in campaign conversion.
-   Improvement in location-level performance against targets.

Targets should be set with pilot customers after a baseline measurement
period.

------------------------------------------------------------------------

# 31. Key Product Risks and Mitigations

  -----------------------------------------------------------------------
  Risk                    Potential impact        Mitigation
  ----------------------- ----------------------- -----------------------
  POS integration         Incomplete or delayed   Validate APIs and
  limitations             analytics               exports before
                                                  committing to features;
                                                  build
                                                  connector-specific
                                                  capability matrices

  Inconsistent product    Incorrect product and   External ID mapping,
  mapping                 recipe reporting        review tools and
                                                  mapping completeness
                                                  indicators

  Poor source data        Misleading dashboards   Data quality warnings,
  quality                                         reconciliation and
                                                  transparent metric
                                                  definitions

  Incomplete recipes      Incorrect theoretical   Recipe completeness
                          consumption and margins indicators and
                                                  controlled recipe
                                                  approval

  Inaccurate stock counts False variance signals  Guided stock counts,
                                                  recounts and adjustment
                                                  audit trails

  Customer identity gaps  Limited CRM usefulness  Support multiple
                                                  identification methods
                                                  and clearly label
                                                  anonymous sales

  Excessive initial scope Delayed release         Deliver in phases and
                                                  validate each module
                                                  with pilot users

  Multi-location          Incorrect access or     Establish organization,
  complexity              consolidated reporting  legal entity and
                                                  location boundaries
                                                  early

  AI-generated errors     Poor management         Ground responses in
                          decisions               source data, expose
                                                  calculations and
                                                  require confirmation
                                                  for actions

  Legal and privacy       Compliance and          Data minimization,
  obligations             reputational risk       access controls,
                                                  retention policies and
                                                  legal review
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 32. Discovery Questions Before Implementation

The following questions should be answered with the pilot customer
before finalizing detailed workflows.

## 32.1 Business Structure

1.  How many locations are currently operating?
2.  How many legal entities own or operate those locations?
3.  Are multiple brands managed by the same organization?
4.  Are stockrooms centralized or location-specific?
5.  Which users need group-wide access?

## 32.2 POS and Data Sources

1.  Which POS system is used at each location?
2.  Which version and hosting model are in use?
3.  Is an API available?
4.  Are webhooks available?
5.  Can transaction-level data be exported?
6.  Which fields are available for products, customers, employees and
    payment summaries?
7.  How frequently can data be synchronized?
8.  Are historical records available?
9.  Are there provider fees or licensing restrictions for integrations?

## 32.3 Inventory and Recipes

1.  Is inventory currently managed in software or spreadsheets?
2.  Which units of measure are used?
3.  Are recipes documented?
4.  Are recipes standardized across locations?
5.  How is waste recorded?
6.  How often are stock counts performed?
7.  Are supplier prices updated centrally?
8.  Is batch or expiry tracking required?

## 32.4 CRM and Marketing

1.  How are customers identified today?
2.  Is there an existing loyalty program?
3.  Which customer communication channels are used?
4.  Where are consent records stored?
5.  Which campaigns are currently run?
6.  What customer segments are most valuable?

## 32.5 Workforce and Operations

1.  Which system manages employees and shifts?
2.  Are actual working hours available?
3.  Which operational checklists are currently used?
4.  How are incidents and maintenance requests recorded?
5.  Which recurring operational tasks should be standardized?

## 32.6 Management Reporting

1.  Which reports does the owner review daily?
2.  Which reports are needed weekly and monthly?
3.  Which KPIs are currently used?
4.  How are costs and margins calculated?
5.  Which data sources are considered authoritative?
6.  Which management decisions should AIDEA help improve first?

------------------------------------------------------------------------

# 33. MVP Recommendation

The first usable release should avoid trying to replace every existing
hospitality tool. It should solve a clear management problem with
reliable data.

Recommended MVP:

1.  Organization, legal entity and location management.
2.  User roles and permissions.
3.  One validated POS data integration.
4.  Product and category mapping.
5.  Transaction and transaction-line import.
6.  Executive dashboard.
7.  Sales analytics by location, product, category, day and hour.
8.  Data import monitoring and reconciliation.
9.  Basic inventory catalogue and stock counts, if source processes are
    understood.
10. A small set of high-value management reports.

CRM, loyalty, marketing automation, advanced procurement, workforce
analytics and AI should follow once the data foundation is reliable and
pilot users validate the workflows.

## MVP Acceptance Principles

-   Imported sales data can be traced to its source.
-   Duplicate imports do not create duplicate transactions.
-   Users only see data within their permitted scope.
-   Dashboard totals reconcile with the agreed POS source reports.
-   Product mappings are visible and manageable.
-   Missing or delayed data is clearly indicated.
-   Reports disclose their calculation rules.
-   The application remains usable on desktop and mobile.
-   No current-release workflow issues fiscal receipts, invoices or
    payments.

------------------------------------------------------------------------

# 34. Final Product Definition

AIDEA Cafe is a business intelligence, CRM and operations management
platform for cafes and cafe groups. It connects to existing POS and
business systems, consolidates operational data and helps owners and
managers make better decisions.

The current release focuses on understanding and managing the business
rather than processing transactions. POS, cash-register functionality,
fiscalization, invoicing and payment processing are explicitly reserved
for a separately scoped future phase.

AIDEA Cafe should share identity, organization management, permissions,
integrations, reporting, workflow, notifications, audit and AI
foundations with the wider AIDEA platform. This creates a consistent
foundation for businesses operating multiple cafes, hotels, restaurants
and other business units within one ecosystem.
