---
title: Live tracking
summary: See where your trucks are on a map and today's trips, once a GPS provider is connected.
keywords: live tracking, gps, map, tracker, truck location, trips today, trackers online, demo data
order: 5
access: /tracking
---
**Live Tracking** (Fleet & People) shows your trucks on a map. **Who can open it:** Owner, Manager and Dispatcher.

## What you see
- **Trackers online** and **Trips today** at the top.
- A list of trucks. Use **Search plate or driver** to filter. If none match it says "No trucks match."
- Pick a truck to see its position, its **Open job**, **Truck page** and **Call driver** links. If it is pulling a rented trailer, the panel shows "Trailer" and the plate.
- **Share on WhatsApp** opens WhatsApp with a ready message about that truck's current job: Horse (truck plate), Trailer, Driver, Licence no., Phone numbers and Capacity in tons. Choose who to send it to. Details that are not recorded are left out. Only people who can open Live tracking get this button.
- The pickup and drop-off places of today's job, if they have coordinates.

## Before real positions appear
- The message "No GPS provider is connected yet, so trucks have no location." means no tracker service is connected. Until then the page may show **Demo data**: "These positions are invented."
- Each truck needs its **GPS tracker ID** on the truck record, or the same plate number the provider uses ([Add a truck](help:fleet-and-people/add-a-truck)).
- Places need coordinates to show on the map ([Locations](help:customers-and-prices/locations)).

## Connecting Traccar (Owner or the person who manages the server)
Live Tracking works with **Traccar**, a tracker service that supports most low-cost GPS devices. On the server, set `TRACKING_PROVIDER` to `traccar`, `TRACKING_API_URL` to your Traccar address and `TRACKING_API_KEY` to an access token from Traccar (**Account > Token**). Then, for each truck, either copy the device's **Identifier** into the truck's **GPS tracker ID**, or name the device in Traccar exactly like the truck's plate number. Positions refresh about every 15 seconds. If Traccar is unreachable the page says "Could not get positions from the GPS provider. Trying again shortly." and trucks show no position until it recovers.

## Messages
- "Live updates stopped. Check your connection or sign in again."
- "No active or delivered job today."
- "Add a truck to start tracking."

## Related
- [The job page](help:jobs/the-job-page)
- [The truck page](help:fleet-and-people/the-truck-page)
