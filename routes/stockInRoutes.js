
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// CREATE stock in
router.post("/", async (req, res) => {
    console.log("\n========== CREATE STOCK IN ==========");

    try {
        const {
            item_id,
            quantity,
            transaction_date,
            supplier
        } = req.body;

        console.log("[STOCK IN] Request received:", {
            item_id,
            quantity,
            transaction_date,
            supplier
        });

        // 1. Validate required fields
        if (!item_id || !quantity) {
            console.warn("[STOCK IN] Validation failed: Item and quantity required");

            return res.status(400).json({
                message: "Item and quantity are required"
            });
        }

        // 2. Validate quantity
        if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
            console.warn("[STOCK IN] Invalid quantity:", quantity);

            return res.status(400).json({
                message: "Quantity must be greater than 0"
            });
        }

        // 3. Check if item exists
        console.log("[STOCK IN] Checking item:", item_id);

        const [itemCheck] = await db.query(
            "SELECT item_id FROM Items WHERE item_id = ?",
            [item_id]
        );

        if (itemCheck.length === 0) {
            console.warn("[STOCK IN] Item not found:", item_id);

            return res.status(404).json({
                message: "Item not found"
            });
        }

        // 4. Insert stock in record
        console.log("[STOCK IN] Inserting stock record...");

        const [result] = await db.query(
            `INSERT INTO stock_in
            (item_id, quantity, transaction_date, supplier)
            VALUES (?, ?, ?, ?)`,
            [
                item_id,
                quantity,
                transaction_date || new Date(),
                supplier || null
            ]
        );

        console.log("[STOCK IN] Record inserted successfully. ID:", result.insertId);

        // 5. Calculate new balance
        console.log("[STOCK IN] Calculating item balance...");

        const [balanceResult] = await db.query(
            `SELECT
                (
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_In
                         WHERE item_id = ?), 0
                    )
                    -
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_Out
                         WHERE item_id = ?), 0
                    )
                ) AS balance`,
            [item_id, item_id]
        );

        const newBalance = Number(balanceResult[0].balance);

        console.log("[STOCK IN] New balance:", newBalance);
        console.log("[STOCK IN] CREATE completed successfully");

        res.status(201).json({
            message: "Stock in recorded successfully",
            stock_in_id: result.insertId,
            new_balance: newBalance
        });

    } catch (error) {
        console.error("[STOCK IN] CREATE ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET all stock in records
router.get("/", async (req, res) => {
    console.log("\n========== GET ALL STOCK IN ==========");

    try {
        console.log("[STOCK IN] Fetching all records...");

        const [rows] = await db.query(
            `SELECT
                stock_in_id,
                item_id,
                quantity,
                transaction_date,
                supplier
             FROM stock_in
             ORDER BY transaction_date DESC`
        );

        console.log("[STOCK IN] Records retrieved:", rows.length);
        console.log("[STOCK IN] GET ALL completed successfully");

        res.status(200).json(rows);

    } catch (error) {
        console.error("[STOCK IN] GET ALL ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET stock in by ID
router.get("/:id", async (req, res) => {
    console.log("\n========== GET STOCK IN BY ID ==========");

    try {
        const { id } = req.params;

        console.log("[STOCK IN] Searching for record ID:", id);

        const [rows] = await db.query(
            `SELECT
                stock_in_id,
                item_id,
                quantity,
                transaction_date,
                supplier
             FROM stock_in
             WHERE stock_in_id = ?`,
            [id]
        );

        if (rows.length === 0) {
            console.warn("[STOCK IN] Record not found:", id);

            return res.status(404).json({
                message: "Stock in record not found"
            });
        }

        console.log("[STOCK IN] Record retrieved successfully:", id);

        res.status(200).json(rows[0]);

    } catch (error) {
        console.error("[STOCK IN] GET BY ID ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// UPDATE stock in
router.put("/:id", async (req, res) => {
    console.log("\n========== UPDATE STOCK IN ==========");

    try {
        const { id } = req.params;

        const {
            item_id,
            quantity,
            transaction_date,
            supplier
        } = req.body;

        console.log("[STOCK IN] Updating record:", id);
        console.log("[STOCK IN] Update data:", req.body);

        // 1. Validate required fields
        if (!item_id || !quantity) {
            console.warn("[STOCK IN] Validation failed: Item and quantity required");

            return res.status(400).json({
                message: "Item and quantity are required"
            });
        }

        // 2. Validate quantity
        if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
            console.warn("[STOCK IN] Invalid quantity:", quantity);

            return res.status(400).json({
                message: "Quantity must be greater than 0"
            });
        }

        // 3. Check if item exists
        console.log("[STOCK IN] Checking item:", item_id);

        const [itemCheck] = await db.query(
            "SELECT item_id FROM Items WHERE item_id = ?",
            [item_id]
        );

        if (itemCheck.length === 0) {
            console.warn("[STOCK IN] Item not found:", item_id);

            return res.status(404).json({
                message: "Item not found"
            });
        }

        // 4. Update stock in record
        console.log("[STOCK IN] Executing update...");

        const [result] = await db.query(
            `UPDATE stock_in
             SET
                item_id = ?,
                quantity = ?,
                transaction_date = ?,
                supplier = ?
             WHERE stock_in_id = ?`,
            [
                item_id,
                quantity,
                transaction_date || new Date(),
                supplier || null,
                id
            ]
        );

        if (result.affectedRows === 0) {
            console.warn("[STOCK IN] Record not found for update:", id);

            return res.status(404).json({
                message: "Stock in record not found"
            });
        }

        console.log("[STOCK IN] Record updated successfully:", id);

        // 5. Calculate new balance
        console.log("[STOCK IN] Calculating updated balance...");

        const [balanceResult] = await db.query(
            `SELECT
                (
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_In
                         WHERE item_id = ?), 0
                    )
                    -
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_Out
                         WHERE item_id = ?), 0
                    )
                ) AS balance`,
            [item_id, item_id]
        );

        const newBalance = Number(balanceResult[0].balance);

        console.log("[STOCK IN] Updated balance:", newBalance);
        console.log("[STOCK IN] UPDATE completed successfully");

        res.status(200).json({
            message: "Stock in updated successfully",
            new_balance: newBalance
        });

    } catch (error) {
        console.error("[STOCK IN] UPDATE ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// DELETE stock in (WITH SAFETY CHECK)
router.delete("/:id", async (req, res) => {
    console.log("\n========== DELETE STOCK IN ==========");

    try {
        const { id } = req.params;

        console.log("[STOCK IN] Delete request for ID:", id);

        // 1. Get stock in record
        console.log("[STOCK IN] Fetching record before deletion...");

        const [record] = await db.query(
            `SELECT item_id, quantity
             FROM stock_in
             WHERE stock_in_id = ?`,
            [id]
        );

        if (record.length === 0) {
            console.warn("[STOCK IN] Record not found:", id);

            return res.status(404).json({
                message: "Stock in record not found"
            });
        }

        const { item_id, quantity } = record[0];

        console.log("[STOCK IN] Record found:", {
            id,
            item_id,
            quantity
        });

        // 2. Calculate current balance
        console.log("[STOCK IN] Calculating current balance...");

        const [balanceResult] = await db.query(
            `SELECT
                (
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_In
                         WHERE item_id = ?), 0
                    )
                    -
                    COALESCE(
                        (SELECT SUM(quantity)
                         FROM Stock_Out
                         WHERE item_id = ?), 0
                    )
                ) AS balance`,
            [item_id, item_id]
        );

        const currentBalance = Number(balanceResult[0].balance);

        console.log("[STOCK IN] Current balance:", currentBalance);

        // 3. Prevent negative stock
        if ((currentBalance - Number(quantity)) < 0) {
            console.warn("[STOCK IN] Deletion rejected: Would cause negative stock");

            return res.status(400).json({
                message: `Cannot delete. This would cause negative stock. Current balance: ${currentBalance}, Quantity to remove: ${quantity}`
            });
        }

        // 4. Delete stock in record
        console.log("[STOCK IN] Deleting record...");

        await db.query(
            "DELETE FROM stock_in WHERE stock_in_id = ?",
            [id]
        );

        const newBalance = currentBalance - Number(quantity);

        console.log("[STOCK IN] Record deleted successfully:", id);
        console.log("[STOCK IN] New balance:", newBalance);
        console.log("[STOCK IN] DELETE completed successfully");

        // 5. Return updated balance
        res.status(200).json({
            message: "Stock in deleted successfully",
            new_balance: newBalance
        });

    } catch (error) {
        console.error("[STOCK IN] DELETE ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});

module.exports = router;
