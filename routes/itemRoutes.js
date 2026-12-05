const express = require("express");
const router = express.Router();
const db = require("../config/db");


// =====================================================
// CREATE ITEM
// =====================================================
router.post("/", async (req, res) => {
    try {
        const {
            item_code,
            item_name,
            category_id,
            unit,
            cost_price,
            selling_price,
            low_stock_threshold
        } = req.body;

        if (!item_code || !item_name) {
            return res.status(400).json({
                message: "Item code and item name are required"
            });
        }

        const [result] = await db.query(
            `INSERT INTO items
            (
                item_code,
                item_name,
                category_id,
                unit,
                cost_price,
                selling_price,
                low_stock_threshold
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                item_code,
                item_name,
                category_id || null,
                unit || "Pcs",
                cost_price ?? 0,
                selling_price ?? 0,
                low_stock_threshold ?? 10
            ]
        );

        res.status(201).json({
            message: "Item created successfully",
            item_id: result.insertId
        });

    } catch (error) {
        console.error(error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Item code already exists"
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                message: "Invalid category_id"
            });
        }

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET ALL ITEMS
// =====================================================
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                i.item_id,
                i.item_code,
                i.item_name,
                i.category_id,
                c.category_name,
                i.unit,
                i.cost_price,
                i.selling_price,
                i.low_stock_threshold
             FROM items i
             LEFT JOIN categories c
                ON i.category_id = c.category_id
             ORDER BY i.item_id DESC`
        );

        res.status(200).json(rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET ITEM BY ID
// =====================================================
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await db.query(
            `SELECT
                i.item_id,
                i.item_code,
                i.item_name,
                i.category_id,
                c.category_name,
                i.unit,
                i.cost_price,
                i.selling_price,
                i.low_stock_threshold
             FROM items i
             LEFT JOIN categories c
                ON i.category_id = c.category_id
             WHERE i.item_id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Item not found"
            });
        }

        res.status(200).json(rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// UPDATE ITEM
// =====================================================
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const {
            item_code,
            item_name,
            category_id,
            unit,
            cost_price,
            selling_price,
            low_stock_threshold
        } = req.body;

        if (!item_code || !item_name) {
            return res.status(400).json({
                message: "Item code and item name are required"
            });
        }

        const [result] = await db.query(
            `UPDATE items
             SET
                item_code = ?,
                item_name = ?,
                category_id = ?,
                unit = ?,
                cost_price = ?,
                selling_price = ?,
                low_stock_threshold = ?
             WHERE item_id = ?`,
            [
                item_code,
                item_name,
                category_id || null,
                unit || "Pcs",
                cost_price ?? 0,
                selling_price ?? 0,
                low_stock_threshold ?? 10,
                id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Item not found"
            });
        }

        res.status(200).json({
            message: "Item updated successfully"
        });

    } catch (error) {
        console.error(error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Item code already exists"
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                message: "Invalid category_id"
            });
        }

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// DELETE ITEM
// =====================================================
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await db.query(
            `DELETE FROM items
             WHERE item_id = ?`,
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Item not found"
            });
        }

        res.status(200).json({
            message: "Item deleted successfully"
        });

    } catch (error) {
        console.error(error);

        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                message: "Cannot delete this item because it is being used in stock records"
            });
        }

        res.status(500).json({
            message: "Server error"
        });
    }
});


module.exports = router;