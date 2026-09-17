# Meridian Entineering Works - Prototype

## Overview

Meridian Entineering Works - Prototype is an anonymised interactive portfolio project showing a coherent manufacturing workflow from customer order and material requirement through procurement, production, invoicing and dispatch. It demonstrates how business requirements can be translated into working application behaviour with visible state and traceability.

The prototype is derived from consulting experience, with all organisations, identifiers, transactions and commercial values fictionalised. It focuses on workflow clarity and hands-on technical execution; it is not a commercial ERP product or a complete manufacturing system.

## Why this prototype exists

Manufacturing implementations can become difficult when business processes, vendor interpretation and application behaviour drift apart. Requirements may exist in documents or conversations without forming one understandable operational path.

This prototype demonstrates how such workflows can be clarified and represented coherently in software. It connects the operational stages, identifies the state each action changes, and keeps source references visible as material moves from purchase and receipt into production and dispatch.

## What it demonstrates

- Customer order and material requirement
- Procurement through purchase orders
- Goods Receipt Note entry and receipt validation
- Registration of physical steel coils
- Purchase Order → GRN → coil traceability
- Replenishment through a processed source coil
- Production allocation, progress and completion
- Invoice generation with locked generated values
- Partial and final dispatch
- Workflow completion after the invoiced quantity is dispatched

## Workflow

Customer Order  
→ Material Requirement  
→ Purchase Order  
→ GRN  
→ Coil Registration  
→ Decoiling / Replenishment  
→ Production  
→ Invoice  
→ Dispatch

## Architecture / implementation

The application uses:

- React
- React Native
- React Native Web
- TypeScript
- Expo
- Expo Router

The interface is shared across web and native targets through React Native components. Expo Router supplies the application entry and routing structure. The demonstration state is intentionally held in memory, so resetting or reloading starts a fresh prototype journey.

Core invoice, dispatch and coil-processing transitions are separated into focused workflow functions. The UI calls those functions while presenting the resulting state through the existing order, material, production, invoice and dispatch screens.

## Design principles demonstrated

- Translating business processes into executable application flows
- Maintaining traceability across Purchase Order, GRN, coil and resulting material
- Keeping workflow state internally consistent across production, invoice and dispatch
- Validating quantities and operational prerequisites before state changes
- Separating focused workflow logic from presentation where useful
- Moving progressively from a business scenario to a testable interactive prototype

## Running locally

Requirements:

- A current Node.js installation
- npm

Install the locked dependencies:

```bash
npm ci
```

Start the web development server:

```bash
npm run web
```

Expo prints the local development URL after startup.

Run the TypeScript check:

```bash
npm run typecheck
```

## Deployment

GitHub Pages deployment is handled by `.github/workflows/deploy-pages.yml`. The workflow validates the project, exports the static web application, and deploys the generated `dist/` directory through the GitHub Pages environment.

Create the production export with:

```bash
npm run export:web
```

The export is configured for repository-relative hosting at `/meridian-erp-prototype/`. The prototype keeps its demonstration state in memory, so refreshing the page starts a fresh journey.

## Testing

Run the focused functional-integrity tests:

```bash
npm test
```

The tests cover generated-invoice immutability, dispatch eligibility, partial and final dispatch, one-time coil processing, purchase-path coil eligibility, source lineage, material-shortage arithmetic and invoice arithmetic. They are focused workflow tests rather than a comprehensive application test suite.

## Prototype scope

The current demonstration intentionally simplifies or excludes:

- Persistence and backend services
- Detailed coil consumption and theoretical yield
- Partial coil processing
- Scrap and variance accounting
- Quality control
- Inventory valuation
- Accounting integration
- Detailed shipment history
- Invoice amendments, cancellation and replacement
- Authentication and user permissions

The prototype uses a simplified assumption that one processed coil covers the current sheet shortage. Its purpose is to demonstrate coherent workflow, traceability, state changes and validation rather than manufacturing or accounting completeness.

## Anonymisation

All organisations, people, identifiers, transactions, quantities and commercial information in this public prototype are synthetic or fictionalised. No production client data is included.

## Portfolio context

This project demonstrates hands-on work across business workflow analysis, architecture, prototyping, implementation, validation and delivery problem-solving. It shows the path from an unclear operational scenario to a coherent, testable application flow without presenting the prototype as a commercial ERP product or a claim of client outcomes.
