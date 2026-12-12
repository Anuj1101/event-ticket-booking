require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

async function createAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 8) {
    throw new Error(
      "Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 8 characters) before running npm run create-admin.",
    );
  }

  await mongoose.connect(
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/event-ticket-booking",
  );

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "admin";
    await existing.save();
    console.log(`Updated ${email} to administrator role.`);
  } else {
    await User.create({
      name: "Administrator",
      email,
      password: await bcrypt.hash(password, 10),
      role: "admin",
    });
    console.log(`Created administrator account ${email}.`);
  }
}

createAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
