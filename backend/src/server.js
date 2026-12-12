require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");

const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/event-ticket-booking";

mongoose
  .connect(mongoUri)
  .then(() => {
    app.listen(port, () => {
      console.log(`Event booking API listening on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Unable to connect to MongoDB:", error);
    process.exitCode = 1;
  });
