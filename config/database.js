require("dotenv").config();

const mongoose = require("mongoose");
const { Sequelize } = require("sequelize");
const pg = require("pg");

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is missing.");
}

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is missing.");
}

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: "postgres",

  // Explicitly load pg so Vercel includes it in the function bundle.
  dialectModule: pg,

  logging: false,

  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false,
    },
  },

  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

async function connectMongoDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }
}

async function connectPostgreSQL() {
  try {
    await sequelize.authenticate();
    console.log("PostgreSQL connected successfully");
  } catch (error) {
    console.error("PostgreSQL connection failed:", error.message);
    throw error;
  }
}

module.exports = {
  sequelize,
  connectMongoDB,
  connectPostgreSQL,
};