const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../src/app");

let mongoServer;
const originalAdminRegistrationKey = process.env.ADMIN_REGISTRATION_KEY;
const originalAdminEmail = process.env.ADMIN_EMAIL;
const originalNodeEnv = process.env.NODE_ENV;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();

  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await mongoose.connection.collection("users").deleteMany({});
  if (originalAdminRegistrationKey === undefined) {
    delete process.env.ADMIN_REGISTRATION_KEY;
  } else {
    process.env.ADMIN_REGISTRATION_KEY = originalAdminRegistrationKey;
  }
  if (originalAdminEmail === undefined) {
    delete process.env.ADMIN_EMAIL;
  } else {
    process.env.ADMIN_EMAIL = originalAdminEmail;
  }
  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe("User Registration", () => {
  test("allows key-free admin registration in development", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.ADMIN_REGISTRATION_KEY;

    const response = await request(app).post("/api/auth/register").send({
      name: "Local Admin",
      email: "local-admin@example.com",
      password: "Password123",
      role: "admin",
    });

    expect(response.statusCode).toBe(201);
    expect(response.body.user.role).toBe("admin");
  });

  test("never allows key-free admin registration in production", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.ADMIN_REGISTRATION_KEY;

    const response = await request(app).post("/api/auth/register").send({
      name: "Unprotected Admin",
      email: "unprotected@example.com",
      password: "Password123",
      role: "admin",
    });

    expect(response.statusCode).toBe(403);
    expect(await mongoose.connection.collection("users").findOne({ email: "unprotected@example.com" })).toBeNull();
  });

  test("rejects admin registration when the registration key is missing or incorrect", async () => {
    process.env.NODE_ENV = "production";
    process.env.ADMIN_REGISTRATION_KEY = "trusted-admin-invite";

    const response = await request(app).post("/api/auth/register").send({
      name: "Untrusted Admin",
      email: "untrusted@example.com",
      password: "Password123",
      role: "admin",
      adminRegistrationKey: "wrong-key",
    });

    expect(response.statusCode).toBe(403);
    expect(await mongoose.connection.collection("users").findOne({ email: "untrusted@example.com" })).toBeNull();
  });

  test("creates an administrator only when an admin role and valid registration key are supplied", async () => {
    process.env.NODE_ENV = "production";
    process.env.ADMIN_REGISTRATION_KEY = "trusted-admin-invite";

    const response = await request(app).post("/api/auth/register").send({
      name: "Site Admin",
      email: "admin@example.com",
      password: "Password123",
      role: "admin",
      adminRegistrationKey: "trusted-admin-invite",
    });

    expect(response.statusCode).toBe(201);
    expect(response.body.user.role).toBe("admin");
  });

  test("does not grant admin access when a regular registration includes a key", async () => {
    process.env.NODE_ENV = "production";
    process.env.ADMIN_REGISTRATION_KEY = "trusted-admin-invite";
    process.env.ADMIN_EMAIL = "regular@example.com";

    const response = await request(app).post("/api/auth/register").send({
      name: "Regular User",
      email: "regular@example.com",
      password: "Password123",
      adminRegistrationKey: "trusted-admin-invite",
    });

    expect(response.statusCode).toBe(201);
    expect(response.body.user.role).toBe("user");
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

  test("logs in with valid credentials and returns a token", async () => {
    const user = {
      name: "Anuj",
      email: "anuj@gmail.com",
      password: "Password123",
    };
    await request(app).post("/api/auth/register").send(user);

    const response = await request(app).post("/api/auth/login").send({
      email: user.email,
      password: user.password,
    });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(user.email);
    expect(response.body.token).toEqual(expect.any(String));
  });

  test("rejects incorrect login credentials", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: "missing@example.com",
      password: "WrongPassword",
    });

    expect(response.statusCode).toBe(401);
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
