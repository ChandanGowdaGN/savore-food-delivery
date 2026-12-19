require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./config/database");

const userRoutes = require("./routes/userRoutes");
const adminRoutes = require("./routes/adminRoutes");
const foodRoutes = require("./routes/foodRoutes");
const orderRoutes = require("./routes/orderRoutes");

const app = express();

app.use(cors());
app.use(express.json());

// Backend test
app.get("/", (req, res) => {
    res.send("Savore Backend is Running!");
});

// Database connection test
app.get("/api/test-db", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.json({
            success: true,
            message: "MySQL Connected Successfully!"
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// API routes
app.use("/api/users", userRoutes);
app.use("/api/admins", adminRoutes);
app.use("/api/foods", foodRoutes);
app.use("/api/orders", orderRoutes);

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing");
}

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Savore server running on port ${PORT}`);
});