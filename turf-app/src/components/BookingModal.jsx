import { useEffect, useMemo, useState } from "react";
import Modal from "./Modal";
import { isSlotInPast, localDateString, slotToMinutes } from "../utils/time";

export default function BookingModal({ turf, bookings, onClose, onConfirm }) {
  const [slot, setSlot] = useState(null);
  const [date, setDate] = useState(() => localDateString());
  const [sport, setSport] = useState(turf.sports[0]);
  const [now, setNow] = useState(() => new Date());

  // Re-check the clock every 30s so a slot disappears if its start time passes
  // while the modal is open.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const today = localDateString(now);

  const bookedSlots = useMemo(() => {
    return new Set(
      (bookings || [])
        .filter((b) => b.turfId === turf.id && b.date === date && b.status !== "cancelled")
        .map((b) => b.slot)
    );
  }, [bookings, turf.id, date]);

  // Slots that haven't started yet (all of them for a future date), in time order.
  const upcomingSlots = useMemo(
    () =>
      turf.slots
        .filter((s) => !isSlotInPast(date, s, now))
        .sort((a, b) => slotToMinutes(a) - slotToMinutes(b)),
    [turf.slots, date, now]
  );

  // Clear the selection if it becomes unavailable (booked by someone else, or time passed).
  useEffect(() => {
    if (slot && (bookedSlots.has(slot) || !upcomingSlots.includes(slot))) {
      setSlot(null);
    }
  }, [bookedSlots, upcomingSlots, slot]);

  function handleConfirm() {
    if (!slot || bookedSlots.has(slot) || isSlotInPast(date, slot)) return;
    onConfirm({ turfId: turf.id, turfName: turf.name, date, slot, sport });
  }

  const allTaken = upcomingSlots.length > 0 && upcomingSlots.every((s) => bookedSlots.has(s));

  return (
    <Modal title={`Book ${turf.name}`} onClose={onClose}>
      <div className="text-muted text-sm">{turf.area}, Mumbai • ₹{turf.pricePerHour}/hr</div>

      {turf.sports.length > 1 && (
        <div className="field mt-16">
          <label htmlFor="sport">Sport</label>
          <select id="sport" value={sport} onChange={(e) => setSport(e.target.value)}>
            {turf.sports.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="field mt-16">
        <label htmlFor="date">Date</label>
        <input
          id="date"
          type="date"
          value={date}
          min={today}
          onChange={(e) => setDate(e.target.value || today)}
        />
      </div>

      <div className="field">
        <label>Available slots{date === today ? " (today, from now onwards)" : ""}</label>
        <div className="slot-grid">
          {upcomingSlots.map((s) => {
            const isBooked = bookedSlots.has(s);
            return (
              <button
                type="button"
                key={s}
                disabled={isBooked}
                title={isBooked ? "Already booked for this date" : undefined}
                className={"slot-btn" + (slot === s ? " selected" : "") + (isBooked ? " booked" : "")}
                onClick={() => !isBooked && setSlot(s)}
              >
                {s}
                {isBooked ? " (Booked)" : ""}
              </button>
            );
          })}
        </div>
        {upcomingSlots.length === 0 && (
          <p className="text-sm text-muted mt-8">
            No more slots left {date === today ? "today" : "on this date"} — pick another date.
          </p>
        )}
        {allTaken && (
          <p className="text-sm text-muted mt-8">All remaining slots are booked — try another date.</p>
        )}
      </div>

      <div className="modal-close-row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!slot} onClick={handleConfirm}>
          Confirm Booking
        </button>
      </div>
    </Modal>
  );
}
