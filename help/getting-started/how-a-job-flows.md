---
title: How a job flows
summary: The whole path of one container, from the customer's request to payment.
keywords: job flow, status, pending, assigned, in transit, delivered, cancelled, workflow, process
order: 3
---
A **job** is one container moved from a pickup place to a drop-off place at a fixed price. Every job has a number like `J-2026-0042`.

## The steps
1. **Customer asks.** They give a container number, size (20ft or 40ft), pickup and drop-off.
2. **Create the job.** A dispatcher fills **New job**. The price comes from the rate card ([Route rates](help:customers-and-prices/route-rates)). Status: **Pending**.
3. **Assign a truck and driver.** Status: **Assigned**. You can also pick them while creating the job.
4. **Start trip.** The dispatcher, or the driver on their phone, presses **Start trip**. Status: **In Transit**. The truck shows as on a job.
5. **Mark delivered.** Press **Mark delivered** when the container is dropped. Status: **Delivered**. The truck is free again.
6. **Invoice.** Bill the customer for delivered jobs ([Create an invoice](help:money/create-an-invoice)).
7. **Payment.** Record what the customer pays ([Payments](help:money/payments)).

## Statuses
| Status | Meaning |
|---|---|
| **Pending** | Created, no truck or driver yet |
| **Assigned** | Truck and driver chosen, trip not started |
| **In Transit** | The truck is on the road |
| **Delivered** | Container dropped; ready to invoice |
| **Cancelled** | Stopped; it is not billed |

## Rules to know
- A truck or driver can be on only one trip in transit at a time. Deliver the first trip before starting the next.
- A truck in maintenance or inactive, or a driver who is not active, cannot be assigned.
- Only a trip in transit can be marked delivered.

## Related
- [Create a job](help:jobs/create-a-job)
- [The job page](help:jobs/the-job-page)
