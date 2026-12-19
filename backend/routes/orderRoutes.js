const express = require("express");
const db = require("../config/database");
const authMiddleware = require("../middleware/authmiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const router = express.Router();

// Customer access restriction
const customerOnly = (req, res, next) => {
    if (!["user", "customer"].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: "Access denied. Customers only."
        });
    }

    next();
};

// 1. Place a new order
router.post("/", authMiddleware, customerOnly, async (req, res) => {

    let connection;

    try {
        const userId = req.user.id;

        const {
            items,
            paymentMethod,
            deliveryAddress
        } = req.body;

        if (
            !Array.isArray(items) ||
            items.length === 0 ||
            items.length > 100 ||
            typeof deliveryAddress !== "string" ||
            !deliveryAddress.trim() ||
            typeof paymentMethod !== "string" ||
            !paymentMethod.trim() ||
            paymentMethod.length > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid order details"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        const [users] = await connection.query(
            "SELECT id, name, phone FROM users WHERE id = ?",
            [userId]
        );

        if (users.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const user = users[0];

        let totalPaise = 0;
        const orderItems = [];

        for (const item of items) {

            const foodId = Number(item?.food_id ?? item?.id);
            const quantity = Number(item?.quantity ?? item?.qty);

            if (
                !Number.isInteger(foodId) ||
                foodId <= 0 ||
                !Number.isInteger(quantity) ||
                quantity <= 0 ||
                quantity > 100
            ) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Invalid food ID or quantity"
                });
            }

            const [foods] = await connection.query(
                `SELECT id, name, price
                 FROM food_items
                 WHERE id = ? AND available = 1
                 FOR UPDATE`,
                [foodId]
            );

            if (foods.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Food item unavailable"
                });
            }

            const food = foods[0];

            const pricePaise = Math.round(Number(food.price) * 100);

            totalPaise += pricePaise * quantity;

            orderItems.push({
                food_id: food.id,
                name: food.name,
                quantity: quantity,
                price: food.price
            });
        }

        if (totalPaise < 0 || totalPaise > 9999999999) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Invalid order total"
            });
        }

        const total = (totalPaise / 100).toFixed(2);

        const [result] = await connection.query(
            `INSERT INTO orders
            (
                user_id,
                user_name,
                user_phone,
                total,
                payment_method,
                delivery_address,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                user.name,
                user.phone,
                total,
                paymentMethod,
                deliveryAddress,
                "pending"
            ]
        );

        const orderId = result.insertId;

        for (const item of orderItems) {

            await connection.query(
                `INSERT INTO order_items
                (order_id, food_id, name, quantity, price)
                VALUES (?, ?, ?, ?, ?)`,
                [
                    orderId,
                    item.food_id,
                    item.name,
                    item.quantity,
                    item.price
                ]
            );
        }

        await connection.commit();

        res.status(201).json({
            success: true,
            message: "Order placed successfully",
            orderId: orderId,
            total: Number(total),
            status: "pending"
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Failed to place order"
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
});

// 2. Get customer order history
router.get("/my", authMiddleware, customerOnly, async (req, res) => {

    try {
        const [orders] = await db.query(
            `SELECT * FROM orders
             WHERE user_id = ?
             ORDER BY placed_at DESC`,
            [req.user.id]
        );

        for (const order of orders) {

            const [items] = await db.query(
                "SELECT * FROM order_items WHERE order_id = ?",
                [order.id]
            );

            order.items = items;
        }

        res.json({
            success: true,
            orders: orders
        });

    } catch (error) {

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch orders"
        });
    }
});

// 3. Admin gets all orders
router.get("/all", authMiddleware, adminMiddleware, async (req, res) => {

    try {
        const [orders] = await db.query(
            "SELECT * FROM orders ORDER BY placed_at DESC"
        );

        for (const order of orders) {

            const [items] = await db.query(
                "SELECT * FROM order_items WHERE order_id = ?",
                [order.id]
            );

            order.items = items;
        }

        res.json({
            success: true,
            orders: orders
        });

    } catch (error) {

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch orders"
        });
    }
});

// 4. Get a single order
router.get("/:id", authMiddleware, async (req, res) => {

    try {
        let query;
        let values;

        if (req.user.role === "admin") {

            query = "SELECT * FROM orders WHERE id = ?";
            values = [req.params.id];

        } else if (["user", "customer"].includes(req.user.role)) {

            query = "SELECT * FROM orders WHERE id = ? AND user_id = ?";
            values = [req.params.id, req.user.id];

        } else {

            return res.status(403).json({
                success: false,
                message: "Access denied"
            });
        }

        const [orders] = await db.query(query, values);

        if (orders.length === 0) {

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const [items] = await db.query(
            "SELECT * FROM order_items WHERE order_id = ?",
            [req.params.id]
        );

        const order = orders[0];

        order.items = items;

        res.json({
            success: true,
            order: order
        });

    } catch (error) {

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch order"
        });
    }
});

// 5. Admin updates order status
router.put("/:id/status", authMiddleware, adminMiddleware, async (req, res) => {

    try {
        const { status } = req.body;

        const transitions = {
            pending: ["confirmed", "cancelled"],
            confirmed: ["preparing", "cancelled"],
            preparing: ["out_for_delivery", "cancelled"],
            out_for_delivery: ["delivered"],
            delivered: [],
            cancelled: []
        };

        const [orders] = await db.query(
            "SELECT status FROM orders WHERE id = ?",
            [req.params.id]
        );

        if (orders.length === 0) {

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const currentStatus = orders[0].status;

        if (
            !Object.hasOwn(transitions, currentStatus) ||
            !transitions[currentStatus].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status transition"
            });
        }

        const [result] = await db.query(
            `UPDATE orders
             SET status = ?
             WHERE id = ? AND status = ?`,
            [status, req.params.id, currentStatus]
        );

        if (result.affectedRows === 0) {
            return res.status(409).json({
                success: false,
                message: "Order status has changed. Try again."
            });
        }

        res.json({
            success: true,
            message: "Order status updated successfully"
        });

    } catch (error) {

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: "Failed to update order status"
        });
    }
});

module.exports = router;