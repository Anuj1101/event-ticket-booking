const express = require("express");
const Booking = require("../models/Booking");
const Event = require("../models/Event");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

router.get("/me", async (req, res, next) => {
  try {
    return res.json(
      await Booking.find({ user: req.user._id })
        .populate("event")
        .sort({ createdAt: -1 }),
    );
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/cancel", async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).populate("event");
    if (!booking) return res.status(404).json({ message: "Booking not found." });
    if (booking.user.toString() !== req.user.id) {
      return res.status(403).json({ message: "You can only cancel your own bookings." });
    }
    if (booking.status === "cancelled") {
      return res.status(409).json({ message: "This booking has already been cancelled." });
    }
    if (!booking.event || booking.event.date <= new Date()) {
      return res.status(400).json({ message: "Bookings cannot be cancelled after an event starts." });
    }

    const cancelled = await Booking.findOneAndUpdate(
      { _id: booking._id, user: req.user._id, status: "confirmed" },
      { $set: { status: "cancelled" } },
      { new: true },
    );
    if (!cancelled) return res.status(409).json({ message: "This booking has already been cancelled." });

    await Event.updateOne({ _id: booking.event._id }, { $inc: { seatsAvailable: booking.tickets } });
    return res.json(cancelled);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
