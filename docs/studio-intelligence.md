# Studio Intelligence architecture

Studio Intelligence is a staff-only Firebase subsystem. It intentionally keeps UI, persistence, analytics, supplier adapters, and recommendations separate.

## Collections

- `inventoryItems`: normalized supply and merchandise stock records.
- `inventoryTransactions`: immutable audit events for additions, adjustments, and tattoo consumption.
- `tattooSessions`: one versioned, structured dataset per completed appointment.
- `studioEquipment`: machines and studio equipment with maintenance and warranty dates.
- `workflowExperiments`: A/B workflow hypotheses, tracked metrics, sample counts, and outcomes.
- `suppliers`: manual catalogs or configuration consumed by supplier adapters.
- `purchaseCartItems`: cross-supplier planning cart; checkout remains external/manual.

All records include timestamps and stable references rather than copied business logic. `schemaVersion` on tattoo sessions provides a migration boundary for future analysis.

## Completion transaction

`studioIntelligenceService.completeTattoo` uses a Firestore transaction to validate stock, deduct every selected supply, write the structured tattoo session, create an inventory audit transaction, and mark the appointment completed atomically. A failure leaves all records unchanged.

## Fluid estimates

Cap presets are stored internally in milliliters: tiny 0.15, small 0.30, medium 0.60, large 1.00, or a custom estimate. These are estimates—not claims of laboratory precision—and are retained with the cap label for later model calibration.

## Supplier adapters

`SupplierAdapter` is the business-facing contract. `ManualCatalogSupplier` is the initial implementation. An official Kingpin, World Wide, Painful Pleasures, Ultimate, or Amazon API can be added as another adapter without changing comparison or cart logic. Scraping and automated purchasing are deliberately excluded.

## AI readiness

The current recommendation engine is deterministic and explainable. It operates only on structured session and inventory records. A future AI service can consume the same normalized inputs and write versioned recommendations without altering completion or inventory business logic.
