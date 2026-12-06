"use client";

import type { VehicleName } from "@/lib/site";

export const PICK_VEHICLE_EVENT = "advenza:pick-vehicle";

/** "Reserve this vehicle" link: scrolls to the booking form and preselects the vehicle there. */
export default function ReserveLink({ vehicle }: { vehicle: VehicleName }) {
  return (
    <a
      href="#booking"
      className="reserve"
      onClick={() => window.dispatchEvent(new CustomEvent(PICK_VEHICLE_EVENT, { detail: vehicle }))}
    >
      Reserve this vehicle
    </a>
  );
}
