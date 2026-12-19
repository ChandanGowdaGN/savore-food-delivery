
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/database");

const router = express.Router();

// Admin Registration
router.post("/register", async (req, res) => {
    try {
        const { name, email, password, adminKey } = req.body;

        if (
            !process.env.ADMIN_REGISTER_KEY ||
            adminKey !== process.env.ADMIN_REGISTER_KEY
        ) {
            return res.status(403).json({
                message: "Invalid admin registration key"
            });
        }

        if (!name || !email || typeof password !== "string") {
            return res.status(400).json({
                message: "Please fill all required fields"
            });
        }

        if (
            password.length < 8 ||
            Buffer.byteLength(password) > 72
        ) {
            return res.status(400).json({
                message: "Password must be at least 8 characters and at most 72 bytes"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        await db.query(
            "INSERT INTO admins (name, email, password) VALUES (?, ?, ?)",
            [name, email, hashedPassword]
        );

        res.status(201).json({
            success: true,
            message: "Admin registration successful"
        });

    } catch (error) {

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Admin email already registered"
            });
        }

        console.error(error.message);

        res.status(500).json({
            message: "Admin registration failed"
        });
    }
});

// Admin Login
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || typeof password !== "string") {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const [admins] = await db.query(
            "SELECT * FROM admins WHERE email = ?",
            [email]
        );

        if (admins.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const admin = admins[0];

        const validPassword = await bcrypt.compare(
            password,
            admin.password
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            { id: admin.id, role: "admin" },
            process.env.JWT_SECRET,
            { expiresIn: "24h" }
        );

        res.json({
            success: true,
            message: "Admin login successful",
            token,
            admin: {
                id: admin.id,
                name: admin.name,
                email: admin.email
            }
        });

    } catch (error) {

        console.error(error.message);

        res.status(500).json({
            message: "Admin login failed"
        });
    }
});

module.exports = router;
