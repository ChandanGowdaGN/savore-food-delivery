
const express = require("express");
const db = require("../config/database");
const authMiddleware = require("../middleware/authmiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const router = express.Router();

// ==========================================
// 1. GET ALL AVAILABLE FOOD ITEMS
// ==========================================

router.get("/", async (req, res) => {
    try {
        const [foods] = await db.query(
            "SELECT * FROM food_items WHERE available = 1"
        );

        res.json({
            success: true,
            foods: foods
        });

    } catch (error) {
        console.error("GET FOOD ERROR:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch food items"
        });
    }
});

// ==========================================
// 2. GET SINGLE FOOD ITEM
// ==========================================

router.get("/:id", async (req, res) => {
    try {
        const [foods] = await db.query(
            "SELECT * FROM food_items WHERE id = ? AND available = 1",
            [req.params.id]
        );

        if (foods.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Food item not found"
            });
        }

        res.json({
            success: true,
            food: foods[0]
        });

    } catch (error) {
        console.error("GET SINGLE FOOD ERROR:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch food item"
        });
    }
});

// ==========================================
// NORMALIZE FOOD DETAILS
// ==========================================

function prepareFood(body) {

    const {
        name,
        price,
        img = "",
        type = "veg",
        labels = "",
        rating = 0,
        restaurant = "Savore Kitchen",
        description = ""
    } = body;

    return {
        name: typeof name === "string" ? name.trim() : "",

        price: typeof price === "number" ||
               typeof price === "string"
               ? Number(price) : NaN,

        img: String(img || "").trim(),

        type: String(type || "veg").trim().toLowerCase(),

        labels: Array.isArray(labels)
            ? labels.join(", ")
            : String(labels || "").trim(),

        rating: typeof rating === "number" ||
                typeof rating === "string"
                ? Number(rating) : NaN,

        restaurant: String(
            restaurant || "Savore Kitchen"
        ).trim(),

        description: String(description || "").trim()
    };
}

// ==========================================
// VALIDATE FOOD DETAILS
// ==========================================

function validFood(food) {

    return (
        food.name.length > 0 &&
        food.name.length <= 150 &&
        Number.isFinite(food.price) &&
        food.price > 0 &&
        food.price <= 99999999.99 &&
        Number.isFinite(food.rating) &&
        food.rating >= 0 &&
        food.rating <= 5 &&
        ["veg", "non-veg"].includes(food.type)
    );
}

// ==========================================
// 3. ADD NEW FOOD ITEM - ADMIN ONLY
// ==========================================

router.post(
    "/",
    authMiddleware,
    adminMiddleware,
    async (req, res) => {

        try {

            const food = prepareFood(req.body || {});

            if (!validFood(food)) {
                return res.status(400).json({
                    success: false,
                    message: "Enter valid name, price, type and rating"
                });
            }

            const [result] = await db.query(
                `INSERT INTO food_items
                (
                    name,
                    price,
                    img,
                    type,
                    labels,
                    rating,
                    restaurant,
                    description,
                    available
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,

                [
                    food.name,
                    food.price,
                    food.img,
                    food.type,
                    food.labels,
                    food.rating,
                    food.restaurant,
                    food.description
                ]
            );

            console.log(
                "Food added successfully:",
                result.insertId
            );

            res.status(201).json({
                success: true,
                message: "Food item added successfully",
                foodId: result.insertId
            });

        } catch (error) {

            console.error("ADD FOOD ERROR:", {
                code: error.code,
                message: error.message,
                sqlMessage: error.sqlMessage
            });

            res.status(500).json({
                success: false,
                message: "Failed to add food item"
            });
        }
    }
);

// ==========================================
// 4. UPDATE FOOD ITEM - ADMIN ONLY
// ==========================================

router.put(
    "/:id",
    authMiddleware,
    adminMiddleware,
    async (req, res) => {

        try {

            const food = prepareFood(req.body || {});

            if (!validFood(food)) {
                return res.status(400).json({
                    success: false,
                    message: "Enter valid name, price, type and rating"
                });
            }

            const [result] = await db.query(
                `UPDATE food_items SET
                    name = ?,
                    price = ?,
                    img = ?,
                    type = ?,
                    labels = ?,
                    rating = ?,
                    restaurant = ?,
                    description = ?
                WHERE id = ? AND available = 1`,

                [
                    food.name,
                    food.price,
                    food.img,
                    food.type,
                    food.labels,
                    food.rating,
                    food.restaurant,
                    food.description,
                    req.params.id
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Food item not found"
                });
            }

            console.log(
                "Food updated successfully:",
                req.params.id
            );

            res.json({
                success: true,
                message: "Food item updated successfully"
            });

        } catch (error) {

            console.error("UPDATE FOOD ERROR:", {
                code: error.code,
                message: error.message,
                sqlMessage: error.sqlMessage
            });

            res.status(500).json({
                success: false,
                message: "Failed to update food item"
            });
        }
    }
);

// ==========================================
// 5. DELETE FOOD ITEM - ADMIN ONLY
// ==========================================

router.delete(
    "/:id",
    authMiddleware,
    adminMiddleware,
    async (req, res) => {

        try {

            const [result] = await db.query(
                `UPDATE food_items
                 SET available = 0
                 WHERE id = ? AND available = 1`,
                [req.params.id]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Food item not found"
                });
            }

            console.log(
                "Food removed successfully:",
                req.params.id
            );

            res.json({
                success: true,
                message: "Food item removed successfully"
            });

        } catch (error) {

            console.error("DELETE FOOD ERROR:", error.message);

            res.status(500).json({
                success: false,
                message: "Failed to remove food item"
            });
        }
    }
);

module.exports = router;
