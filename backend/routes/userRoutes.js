
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/database");
const authMiddleware = require("../middleware/authmiddleware");

const router = express.Router();

const customerOnly = (req, res, next) => {
    if (!["user", "customer"].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: "Access denied. Customers only."
        });
    }

    next();
};

router.get("/me", authMiddleware, customerOnly, async (req, res) => {
    try {
        const [users] = await db.query(
            "SELECT id, name, email, phone, address FROM users WHERE id = ?",
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        res.json({ success: true, user: users[0] });
    } catch (error) {
        console.error("GET PROFILE ERROR:", error.message);
        res.status(500).json({
            success: false,
            message: "Failed to fetch profile"
        });
    }
});

router.put("/me", authMiddleware, customerOnly, async (req, res) => {
    try {
        const { name, password } = req.body || {};
        const normalizedName = typeof name === "string" ? name.trim() : "";

        if (!normalizedName || normalizedName.length > 150) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid name"
            });
        }

        if (password !== undefined &&
            (typeof password !== "string" ||
             password.length < 8 ||
             Buffer.byteLength(password) > 72)) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters and at most 72 bytes"
            });
        }

        if (password) {
            const hashedPassword = await bcrypt.hash(password, 12);
            await db.query(
                "UPDATE users SET name = ?, password = ? WHERE id = ?",
                [normalizedName, hashedPassword, req.user.id]
            );
        } else {
            await db.query(
                "UPDATE users SET name = ? WHERE id = ?",
                [normalizedName, req.user.id]
            );
        }

        const [users] = await db.query(
            "SELECT id, name, email, phone, address FROM users WHERE id = ?",
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        res.json({
            success: true,
            message: "Profile updated successfully",
            user: users[0]
        });
    } catch (error) {
        console.error("UPDATE PROFILE ERROR:", error.message);
        res.status(500).json({
            success: false,
            message: "Failed to update profile"
        });
    }
});

// Customer Registration
router.post("/register", async (req, res) => {
    try {
        const { name, email, phone, password } = req.body;

        if (!name || !phone || typeof password !== "string") {
            return res.status(400).json({
                message: "Please fill all required fields"
            });
        }

        if (password.length < 8 || Buffer.byteLength(password) > 72) {
            return res.status(400).json({
                message: "Password must be at least 8 characters and at most 72 bytes"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        await db.query(
            "INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)",
            [name, email || null, phone, hashedPassword]
        );

        res.status(201).json({
            success: true,
            message: "Registration successful"
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Phone number or email already registered"
            });
        }

        console.error(error.message);

        res.status(500).json({
            message: "Registration failed"
        });
    }
});

// Customer Login
router.post("/login", async (req, res) => {
    try {
        const { phone, password } = req.body;

        if (!phone || typeof password !== "string") {
            return res.status(400).json({
                message: "Phone and password are required"
            });
        }

        const [users] = await db.query(
            "SELECT * FROM users WHERE phone = ?",
            [phone]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid phone number or password"
            });
        }

        const user = users[0];

        const validPassword = await bcrypt.compare(
            password,
            user.password
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid phone number or password"
            });
        }

        const token = jwt.sign(
            { id: user.id, role: "user" },
            process.env.JWT_SECRET,
            { expiresIn: "24h" }
        );

        res.json({
            success: true,
            message: "Login successful",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone
            }
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Login failed"
        });
    }
});

module.exports = router;
