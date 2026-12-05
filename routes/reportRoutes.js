
const express = require("express");
const router = express.Router();
const db = require("../config/db");

// =====================================================
// SHARED STOCK BALANCE QUERY
// Grouped by item only (NO STORE)
// =====================================================

const STOCK_BALANCE_QUERY = `
    SELECT
        i.item_id,
        i.item_code,
        i.item_name,
        i.category_id,
        c.category_name,

        COALESCE(si.total_in, 0) AS total_in,
        COALESCE(so.total_out, 0) AS total_out,

        (
            COALESCE(si.total_in, 0) -
            COALESCE(so.total_out, 0)
        ) AS balance,

        i.low_stock_threshold,
        i.selling_price,

        (
            (
                COALESCE(si.total_in, 0) -
                COALESCE(so.total_out, 0)
            ) * i.selling_price
        ) AS inventory_sales_value

    FROM items i

    LEFT JOIN categories c
        ON i.category_id = c.category_id

    LEFT JOIN (
        SELECT
            item_id,
            SUM(quantity) AS total_in
        FROM stock_in
        GROUP BY item_id
    ) si
        ON si.item_id = i.item_id

    LEFT JOIN (
        SELECT
            item_id,
            SUM(quantity) AS total_out
        FROM stock_out
        GROUP BY item_id
    ) so
        ON so.item_id = i.item_id
`;

// =====================================================
// STOCK FILTER HELPER
// Supports item_id only
// =====================================================

function addStockFilters(query, params, req) {
    const { item_id } = req.query;

    if (item_id) {
        query += " AND stock.item_id = ?";
        params.push(item_id);
    }

    return query;
}

// =====================================================
// STOCK SUMMARY REPORT
// GET /api/reports/stock-summary
// Supports: item_id
// =====================================================

router.get("/stock-summary", async (req, res) => {
    try {
        let query = `
            SELECT
                stock.*,
                CASE
                    WHEN stock.balance <= 0
                        THEN 'Out of Stock'

                    WHEN stock.balance <= stock.low_stock_threshold
                        THEN 'Low Stock'

                    ELSE 'In Stock'
                END AS status

            FROM (
                ${STOCK_BALANCE_QUERY}
            ) AS stock

            WHERE 1 = 1
        `;

        const params = [];

        query = addStockFilters(query, params, req);

        query += " ORDER BY stock.item_name ASC";

        const [rows] = await db.query(query, params);

        res.status(200).json(rows);

    } catch (error) {
        console.error("Stock summary report error:", error);

        res.status(500).json({
            message: "Failed to load stock summary report",
            error: error.message
        });
    }
});


// =====================================================
// STOCK IN REPORT
// GET /api/reports/stock-in
// Supports: start_date, end_date, item_id
// =====================================================

router.get("/stock-in", async (req, res) => {
    try {
        const {
            start_date,
            end_date,
            item_id
        } = req.query;

        let query = `
            SELECT
                si.stock_in_id,
                si.item_id,

                i.item_code,
                i.item_name,
                i.category_id,
                c.category_name,

                si.quantity,
                si.transaction_date,
                si.supplier

            FROM stock_in si

            LEFT JOIN items i
                ON si.item_id = i.item_id

            LEFT JOIN categories c
                ON i.category_id = c.category_id

            WHERE 1 = 1
        `;

        const params = [];

        if (start_date) {
            query += " AND DATE(si.transaction_date) >= ?";
            params.push(start_date);
        }

        if (end_date) {
            query += " AND DATE(si.transaction_date) <= ?";
            params.push(end_date);
        }

        if (item_id) {
            query += " AND si.item_id = ?";
            params.push(item_id);
        }

        query += " ORDER BY si.transaction_date DESC";

        const [rows] = await db.query(query, params);

        res.status(200).json(rows);

    } catch (error) {
        console.error("Stock in report error:", error);

        res.status(500).json({
            message: "Failed to load stock-in report",
            error: error.message,
            code: error.code,
            sqlMessage: error.sqlMessage
        });
    }
});


// =====================================================
// STOCK OUT REPORT
// GET /api/reports/stock-out
// Supports: start_date, end_date, item_id
// =====================================================

router.get("/stock-out", async (req, res) => {
    try {
        const {
            start_date,
            end_date,
            item_id
        } = req.query;

        let query = `
            SELECT
                so.stock_out_id,
                so.receipt_no,
                so.item_id,

                i.item_code,
                i.item_name,
                i.category_id,
                c.category_name,

                so.quantity,
                so.transaction_date,
                so.customer,
                so.unit_price,
                so.payment_method,

                (
                    so.quantity * so.unit_price
                ) AS sales_value

            FROM stock_out so

            LEFT JOIN items i
                ON so.item_id = i.item_id

            LEFT JOIN categories c
                ON i.category_id = c.category_id

            WHERE 1 = 1
        `;

        const params = [];

        if (start_date) {
            query += " AND DATE(so.transaction_date) >= ?";
            params.push(start_date);
        }

        if (end_date) {
            query += " AND DATE(so.transaction_date) <= ?";
            params.push(end_date);
        }

        if (item_id) {
            query += " AND so.item_id = ?";
            params.push(item_id);
        }

        query += " ORDER BY so.transaction_date DESC";

        const [rows] = await db.query(query, params);

        res.status(200).json(rows);

    } catch (error) {
        console.error("Stock out report error:", error);

        res.status(500).json({
            message: "Failed to load stock-out report",
            error: error.message
        });
    }
});


// =====================================================
// LOW STOCK REPORT
// GET /api/reports/low-stock
// Supports: item_id
// =====================================================

router.get("/low-stock", async (req, res) => {
    try {
        let query = `
            SELECT stock.*

            FROM (
                ${STOCK_BALANCE_QUERY}
            ) AS stock

            WHERE stock.balance > 0
              AND stock.balance <= stock.low_stock_threshold
        `;

        const params = [];

        query = addStockFilters(query, params, req);

        query += " ORDER BY stock.balance ASC, stock.item_name ASC";

        const [rows] = await db.query(query, params);

        res.status(200).json(rows);

    } catch (error) {
        console.error("Low stock report error:", error);

        res.status(500).json({
            message: "Failed to load low-stock report",
            error: error.message
        });
    }
});


// =====================================================
// OUT OF STOCK REPORT
// GET /api/reports/out-of-stock
// Supports: item_id
// =====================================================

router.get("/out-of-stock", async (req, res) => {
    try {
        let query = `
            SELECT stock.*

            FROM (
                ${STOCK_BALANCE_QUERY}
            ) AS stock

            WHERE stock.balance <= 0
        `;

        const params = [];

        query = addStockFilters(query, params, req);

        query += " ORDER BY stock.item_name ASC";

        const [rows] = await db.query(query, params);

        res.status(200).json(rows);

    } catch (error) {
        console.error("Out-of-stock report error:", error);

        res.status(500).json({
            message: "Failed to load out-of-stock report",
            error: error.message
        });
    }
});

module.exports = router;
