require("dotenv").config();

const mongoose = require("mongoose");

const {
  sequelize,
  connectMongoDB,
  connectPostgreSQL,
} = require("./config/database");

// Registers the Task model with Sequelize
require("./models/Task");

async function testDatabases() {
  try {
    await connectMongoDB();
    await connectPostgreSQL();

    await sequelize.sync();

    console.log("Task table synchronized successfully.");
    console.log("Both databases are working.");
  } catch (error) {
    console.error("Database test failed:", error.message);
  } finally {
    await mongoose.disconnect();
    await sequelize.close();
  }
}

testDatabases();