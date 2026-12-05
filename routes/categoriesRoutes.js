
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// CREATE category
router.post("/", async (req, res) => {
    try {
        const { category_name } = req.body;

        if (!category_name) {
            return res.status(400).json({
                message: "Category name is required"
            });
        }

        const [result] = await db.query(
            "INSERT INTO categories (category_name) VALUES (?)",
            [category_name]
        );

        res.status(201).json({
            message: "Category created successfully",
            category_id: result.insertId,
            category_name
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET all categories
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT category_id, category_name FROM categories ORDER BY category_id DESC"
        );

        res.status(200).json(rows);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


// GET category by ID
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await db.query(
            "SELECT category_id, category_name FROM categories WHERE category_id = ?",
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Category not found"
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


// UPDATE category
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { category_name } = req.body;

        if (!category_name) {
            return res.status(400).json({
                message: "Category name is required"
            });
        }

        const [result] = await db.query(
            "UPDATE categories SET category_name = ? WHERE category_id = ?",
            [category_name, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Category not found"
            });
        }

        res.status(200).json({
            message: "Category updated successfully"
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


// DELETE category
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await db.query(
            "DELETE FROM categories WHERE category_id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Category not found"
            });
        }

        res.status(200).json({
            message: "Category deleted successfully"
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Server error"
        });
    }
});


module.exports = router;

