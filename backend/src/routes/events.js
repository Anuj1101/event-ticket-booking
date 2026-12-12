const express = require("express");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const { authenticate, requireAdmin } = require("../middleware/auth");

const router = express.Router();
const eventFields = [
  "code",
  "name",
  "venue",
  "category",
  "date",
  "price",
  "seatsAvailable",
  "description",
  "imageUrl",
];

function eventInput(body, partial = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = {};
  for (const field of eventFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) input[field] = body[field];
  }
  if (!partial && eventFields.slice(0, 7).some((field) => input[field] === undefined)) {
    return null;
  }
  return input;
}

function validDate(value) {
  return value !== undefined && !Number.isNaN(new Date(value).getTime());
}

function validateInput(input, partial = false) {
  if (
    (!partial || input.code !== undefined) &&
    (typeof input.code !== "string" || !input.code.trim())
  ) return "A unique event code is required.";
  if ((!partial || input.name !== undefined) && (typeof input.name !== "string" || !input.name.trim())) {
    return "An event name is required.";
  }
  if ((!partial || input.venue !== undefined) && (typeof input.venue !== "string" || !input.venue.trim())) {
    return "A venue is required.";
  }
  if (
    (!partial || input.category !== undefined) &&
    !["concert", "conference", "sports", "theatre", "festival", "other"].includes(input.category)
  ) return "Choose a valid event category.";
  if ((!partial || input.date !== undefined) && !validDate(input.date)) {
    return "A valid event date and time are required.";
  }
  if (
    (!partial || input.price !== undefined) &&
    (!Number.isFinite(input.price) || input.price < 0)
  ) return "Ticket price must be a non-negative number.";
  if (
    (!partial || input.seatsAvailable !== undefined) &&
    (!Number.isInteger(input.seatsAvailable) || input.seatsAvailable < 0)
  ) return "Available seats must be a non-negative whole number.";
  return null;
}

router.get("/search", async (req, res, next) => {
  try {
    const { q, name, venue, category, from, to, minPrice, maxPrice } = req.query;
    const filter = { date: { $gt: new Date() } };
    if (q) {
      const expression = String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: expression, $options: "i" } },
        { venue: { $regex: expression, $options: "i" } },
      ];
    }
    if (name) filter.name = { $regex: String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    if (venue) filter.venue = { $regex: String(venue).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    if (category) filter.category = category;
    if (from || to) {
      if ((from && !validDate(from)) || (to && !validDate(to))) {
        return res.status(400).json({ message: "Date filters must be valid dates." });
      }
      if (from && to && new Date(from) > new Date(to)) {
        return res.status(400).json({ message: "The start date must not be after the end date." });
      }
      if (from) filter.date.$gte = new Date(from);
      if (to) {
        const endDate = new Date(to);
        if (String(to).length === 10) endDate.setUTCHours(23, 59, 59, 999);
        filter.date.$lte = endDate;
      }
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      const minimum = minPrice === undefined ? 0 : Number(minPrice);
      const maximum = maxPrice === undefined ? Infinity : Number(maxPrice);
      if (
        !Number.isFinite(minimum) ||
        minimum < 0 ||
        (maxPrice !== undefined && (!Number.isFinite(maximum) || maximum < minimum))
      ) {
        return res.status(400).json({ message: "Enter a valid price range." });
      }
      filter.price = { $gte: minimum };
      if (Number.isFinite(maximum)) filter.price.$lte = maximum;
    }

    return res.json(await Event.find(filter).sort({ date: 1 }));
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    return res.json(await Event.find({ date: { $gt: new Date() } }).sort({ date: 1 }));
  } catch (error) {
    return next(error);
  }
});

router.post("/", authenticate, requireAdmin, async (req, res, next) => {
  try {
    const input = eventInput(req.body);
    if (!input) return res.status(400).json({ message: "All required event fields must be provided." });
    const validationError = validateInput(input);
    if (validationError) return res.status(400).json({ message: validationError });

    return res.status(201).json(await Event.create(input));
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", authenticate, requireAdmin, async (req, res, next) => {
  try {
    const input = eventInput(req.body, true);
    if (!input) return res.status(400).json({ message: "An event object is required." });
    const validationError = validateInput(input, true);
    if (validationError) return res.status(400).json({ message: validationError });

    const event = await Event.findByIdAndUpdate(req.params.id, input, {
      new: true,
      runValidators: true,
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    return res.json(event);
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", authenticate, requireAdmin, async (req, res, next) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found." });
    await Booking.deleteMany({ event: event._id });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/book", authenticate, async (req, res, next) => {
  try {
    const tickets = req.body?.tickets;
    if (!Number.isInteger(tickets) || tickets < 1) {
      return res.status(400).json({ message: "Ticket count must be a whole number of at least 1." });
    }

    const event = await Event.findOneAndUpdate(
      { _id: req.params.id, date: { $gt: new Date() }, seatsAvailable: { $gte: tickets } },
      { $inc: { seatsAvailable: -tickets } },
      { new: true },
    );
    if (!event) {
      const existingEvent = await Event.findById(req.params.id);
      if (!existingEvent) return res.status(404).json({ message: "Event not found." });
      if (existingEvent.date <= new Date()) {
        return res.status(400).json({ message: "This event has already started." });
      }
      return res.status(409).json({ message: "Not enough seats are available." });
    }

    try {
      const booking = await Booking.create({
        user: req.user._id,
        event: event._id,
        tickets,
        totalPrice: event.price * tickets,
      });
      await booking.populate("event");
      return res.status(201).json(booking);
    } catch (error) {
      await Event.updateOne({ _id: event._id }, { $inc: { seatsAvailable: tickets } });
      return next(error);
    }
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/add-seats", authenticate, requireAdmin, async (req, res, next) => {
  try {
    const seats = req.body?.seats;
    if (!Number.isInteger(seats) || seats < 1) {
      return res.status(400).json({ message: "Seats must be a whole number of at least 1." });
    }
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { $inc: { seatsAvailable: seats } },
      { new: true, runValidators: true },
    );
    if (!event) return res.status(404).json({ message: "Event not found." });
    return res.json(event);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
