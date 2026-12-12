const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../src/app");
const User = require("../src/models/User");
const Event = require("../src/models/Event");
const Booking = require("../src/models/Booking");

let mongoServer;
let userToken;
let adminToken;
let event;
let userId;

const futureDate = (days = 30) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({})]);

  const user = await User.create({
    name: "Patron",
    email: "patron@example.com",
    password: "hashed-password",
  });
  const admin = await User.create({
    name: "Admin",
    email: "admin@example.com",
    password: "hashed-password",
    role: "admin",
  });
  userId = user.id;
  const jwt = require("jsonwebtoken");
  const { jwtSecret } = require("../src/middleware/auth");
  userToken = jwt.sign({ sub: user.id }, jwtSecret());
  adminToken = jwt.sign({ sub: admin.id }, jwtSecret());
  event = await Event.create({
    code: "GATHER-01",
    name: "Rooftop Sessions",
    venue: "The Highline",
    category: "concert",
    date: futureDate(),
    price: 42,
    seatsAvailable: 5,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe("Event API", () => {
  test("authenticated identity endpoint exposes the administrator role", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.role).toBe("admin");
  });

  test("requires an admin to create events", async () => {
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send({});

    expect(response.statusCode).toBe(403);
  });

  test("creates events and rejects duplicate event codes", async () => {
    const newEvent = {
      code: "GATHER-02",
      name: "Sunday Market",
      venue: "City Hall",
      category: "festival",
      date: futureDate(),
      price: 10,
      seatsAvailable: 20,
    };

    const created = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(newEvent);
    const duplicate = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...newEvent, name: "Another event" });

    expect(created.statusCode).toBe(201);
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.body.message).toMatch(/already exists|unique/i);
  });

  test("updates events and rejects a code already used by another event", async () => {
    const otherEvent = await Event.create({
      code: "GATHER-02",
      name: "Sunday Market",
      venue: "City Hall",
      category: "festival",
      date: futureDate(),
      price: 10,
      seatsAvailable: 20,
    });

    const updated = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Rooftop Live" });
    const duplicateCode = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ code: otherEvent.code });

    expect(updated.statusCode).toBe(200);
    expect(updated.body.name).toBe("Rooftop Live");
    expect(duplicateCode.statusCode).toBe(409);
  });

  test("deletes an event and its bookings for administrators only", async () => {
    const booking = await Booking.create({
      user: userId,
      event: event._id,
      tickets: 1,
      totalPrice: event.price,
    });
    const forbidden = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    const deleted = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(forbidden.statusCode).toBe(403);
    expect(deleted.statusCode).toBe(204);
    expect(await Event.findById(event.id)).toBeNull();
    expect(await Booking.findById(booking.id)).toBeNull();
  });

  test("searches upcoming events by name, venue, category and price", async () => {
    const response = await request(app)
      .get("/api/events/search")
      .query({ name: "rooftop", venue: "highline", category: "concert", minPrice: 40, maxPrice: 50 });

    expect(response.statusCode).toBe(200);
    expect(response.body.map((item) => item.code)).toEqual(["GATHER-01"]);
  });

  test("books tickets at the current ticket price and decrements available seats", async () => {
    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });
    const updatedEvent = await Event.findById(event.id);

    expect(response.statusCode).toBe(201);
    expect(response.body.totalPrice).toBe(84);
    expect(response.body.status).toBe("confirmed");
    expect(updatedEvent.seatsAvailable).toBe(3);
  });

  test.each([0, -1, 1.5, "2"])("rejects invalid ticket count %p without changing inventory", async (tickets) => {
    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets });

    expect(response.statusCode).toBe(400);
    expect((await Event.findById(event.id)).seatsAvailable).toBe(5);
  });

  test("rejects requests exceeding capacity without changing inventory", async () => {
    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 6 });

    expect(response.statusCode).toBe(409);
    expect((await Event.findById(event.id)).seatsAvailable).toBe(5);
  });

  test("rejects bookings for events that have started", async () => {
    const pastEvent = await Event.create({
      code: "PAST-01",
      name: "Yesterday",
      venue: "Old Hall",
      category: "theatre",
      date: new Date(Date.now() - 60_000),
      price: 12,
      seatsAvailable: 4,
    });

    const response = await request(app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(response.statusCode).toBe(400);
    expect((await Event.findById(pastEvent.id)).seatsAvailable).toBe(4);
  });

  test("does not allow cancellation after an event starts", async () => {
    const bookingResponse = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });
    await Event.updateOne({ _id: event.id }, { $set: { date: new Date(Date.now() - 60_000) } });

    const response = await request(app)
      .post(`/api/bookings/${bookingResponse.body._id}/cancel`)
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.statusCode).toBe(400);
    expect((await Booking.findById(bookingResponse.body._id)).status).toBe("confirmed");
    expect((await Event.findById(event.id)).seatsAvailable).toBe(4);
  });

  test("returns only the authenticated user's bookings", async () => {
    await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].event.code).toBe("GATHER-01");
  });

  test("only the booking owner can cancel; cancellation restores inventory once", async () => {
    const bookingResponse = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });
    const bookingId = bookingResponse.body._id;
    const otherUser = await User.create({
      name: "Other",
      email: "other@example.com",
      password: "hashed-password",
    });
    const jwt = require("jsonwebtoken");
    const { jwtSecret } = require("../src/middleware/auth");
    const otherToken = jwt.sign({ sub: otherUser.id }, jwtSecret());

    const forbidden = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${otherToken}`);
    const cancelled = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${userToken}`);
    const repeated = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${userToken}`);

    expect(forbidden.statusCode).toBe(403);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.body.status).toBe("cancelled");
    expect(repeated.statusCode).toBe(409);
    expect((await Event.findById(event.id)).seatsAvailable).toBe(5);
  });

  test("administrators can add seats to an event", async () => {
    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 8 });

    expect(response.statusCode).toBe(200);
    expect(response.body.seatsAvailable).toBe(13);
  });
});
