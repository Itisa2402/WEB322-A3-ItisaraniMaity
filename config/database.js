require("dotenv").config();

const mongoose = require("mongoose");
const { Sequelize } = require("sequelize");

// PostgreSQL connection
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: "postgres",
  logging: false,

  dialectOptions:
    process.env.NODE_ENV === "production"
      ? {
          ssl: {
            require: true,
            rejectUnauthorized: false,
          },
        }
      : {},
});

// MongoDB connection
async function connectMongoDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection error:", error.message);
    throw error;
  }
}

// PostgreSQL connection test
async function connectPostgreSQL() {
  try {
    await sequelize.authenticate();
    console.log("PostgreSQL connected successfully");

    await sequelize.sync();
    console.log("PostgreSQL tables synchronized");
  } catch (error) {
    console.error("PostgreSQL connection error:", error.message);
    throw error;
  }
}

module.exports = {
  sequelize,
  connectMongoDB,
  connectPostgreSQL,
};