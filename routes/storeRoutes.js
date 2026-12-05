
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// CREATE store
router.post("/", async (req, res) => {
    try {
        const { name, item_type } = req.body;

        if (!name || !item_type) {
            return res.status(400).json({
                message: "Store name and item type are required"
            });
        }

        const [result] = await db.query(
            `INSERT INTO stores (name, item_type)
             VALUES (?, ?)`,
            [name, item_type]
        );

        res.status(201).json({
            message: "Store created successfully",
            store_id: result.insertId
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET all stores
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                store_id,
                name,
                item_type
             FROM stores
             ORDER BY store_id DESC`
        );

        res.status(200).json(rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET store by ID
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await db.query(
            `SELECT
                store_id,
                name,
                item_type
             FROM stores
             WHERE store_id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Store not found"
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


// UPDATE store
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { name, item_type } = req.body;

        if (!name || !item_type) {
            return res.status(400).json({
                message: "Store name and item type are required"
            });
        }

        const [result] = await db.query(
            `UPDATE stores
             SET name = ?, item_type = ?
             WHERE store_id = ?`,
            [name, item_type, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Store not found"
            });
        }

        res.status(200).json({
            message: "Store updated successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// DELETE store
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await db.query(
            `DELETE FROM stores
             WHERE store_id = ?`,
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Store not found"
            });
        }

        res.status(200).json({
            message: "Store deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


module.exports = router;

