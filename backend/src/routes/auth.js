const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate, jwtSecret } = require("../middleware/auth");

const router = express.Router();

function createToken(user) {
  return jwt.sign({ sub: user.id }, jwtSecret(), { expiresIn: "7d" });
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

router.post("/register", async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role = "user",
      adminRegistrationKey,
    } = req.body || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return res.status(400).json({
        message: "A name, valid email, and password of at least 8 characters are required.",
      });
    }
    if (!["user", "admin"].includes(role)) {
      return res.status(400).json({ message: "Role must be user or admin." });
    }

    const localPublicAdminRegistration =
      ["development", "test"].includes(process.env.NODE_ENV) &&
      process.env.ALLOW_PUBLIC_ADMIN_REGISTRATION === "true";
    if (role === "admin" && !localPublicAdminRegistration) {
      const configuredKey = process.env.ADMIN_REGISTRATION_KEY;
      const supplied = typeof adminRegistrationKey === "string" ? adminRegistrationKey : "";
      const expectedBytes = Buffer.from(configuredKey || "");
      const suppliedBytes = Buffer.from(supplied);
      const validKey =
        expectedBytes.length > 0 &&
        expectedBytes.length === suppliedBytes.length &&
        crypto.timingSafeEqual(expectedBytes, suppliedBytes);
      if (!validKey) {
        return res.status(403).json({ message: "A valid administrator registration key is required." });
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role,
    });

    return res.status(201).json({ user: publicUser(user), token: createToken(user) });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const user = await User.findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    return res.json({ user: publicUser(user), token: createToken(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", authenticate, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

module.exports = router;
