const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// CREATE
router.post("/", async (req, res) => {
    try {
        const { type_name } = req.body;

        if (!type_name) {
            return res.status(400).json({
                message: "Type name is required"
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO item_types (type_name)
             VALUES (?)`,
            [type_name]
        );

        res.status(201).json({
            message: "Item type created successfully",
            id: result.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Item type already exists"
            });
        }

        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// READ ALL
router.get("/", async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT *
             FROM item_types
             ORDER BY id DESC`
        );

        res.json(rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// READ ONE
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await pool.execute(
            `SELECT *
             FROM item_types
             WHERE id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Item type not found"
            });
        }

        res.json(rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// UPDATE
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { type_name } = req.body;

        if (!type_name) {
            return res.status(400).json({
                message: "Type name is required"
            });
        }

        const [result] = await pool.execute(
            `UPDATE item_types
             SET type_name = ?
             WHERE id = ?`,
            [type_name, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Item type not found"
            });
        }

        res.json({
            message: "Item type updated successfully"
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Item type already exists"
            });
        }

        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// DELETE
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await pool.execute(
            `DELETE FROM item_types
             WHERE id = ?`,
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Item type not found"
            });
        }

        res.json({
            message: "Item type deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


module.exports = router;