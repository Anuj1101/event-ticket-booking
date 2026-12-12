const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../src/app");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();

  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await mongoose.connection.collection("users").deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe("User Registration", () => {
  test("registration assigns admin role only to ADMIN_EMAIL", async () => {
    const previousAdminEmail = process.env.ADMIN_EMAIL;
    process.env.ADMIN_EMAIL = "owner@example.com";

    const owner = await request(app).post("/api/auth/register").send({
      name: "Owner",
      email: "owner@example.com",
      password: "Password123",
    });
    const customer = await request(app).post("/api/auth/register").send({
      name: "Customer",
      email: "customer@example.com",
      password: "Password123",
    });

    expect(owner.statusCode).toBe(201);
    expect(owner.body.user.role).toBe("admin");
    expect(customer.body.user.role).toBe("user");

    process.env.ADMIN_EMAIL = previousAdminEmail;
  });
  test("should register a new user", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Anuj",
      email: "anuj@gmail.com",
      password: "Password123",
    });

    expect(response.statusCode).toBe(201);
    expect(response.body.user.email).toBe("anuj@gmail.com");
  });

  test("should reject duplicate email", async () => {
    const user = {
      name: "Anuj",
      email: "anuj@gmail.com",
      password: "Password123",
    };

    await request(app).post("/api/auth/register").send(user);

    const response = await request(app).post("/api/auth/register").send(user);

    expect(response.statusCode).toBe(409);
  });

  test("should reject missing name", async () => {
    const response = await request(app).post("/api/auth/register").send({
      email: "anuj@gmail.com",
      password: "Password123",
    });

    expect(response.statusCode).toBe(400);
  });

  test("should reject invalid email", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Anuj",
      email: "invalid-email",
      password: "Password123",
    });

    expect(response.statusCode).toBe(400);
  });

  test("should reject missing password", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Anuj",
      email: "anuj@gmail.com",
    });

    expect(response.statusCode).toBe(400);
  });

  test("should store hashed password and default user role", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Anuj",
      email: "anuj@gmail.com",
      password: "Password123",
    });

    const user = await mongoose.connection
      .collection("users")
      .findOne({ email: "anuj@gmail.com" });

    expect(user.password).not.toBe("Password123");
    expect(user.role).toBe("user");
  });
});
