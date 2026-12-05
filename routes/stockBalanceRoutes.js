const express = require("express");
const router = express.Router();
const db = require("../config/db");


// =====================================================
// GET STOCK BALANCE FOR ALL ITEMS
// WITH FINANCIAL VALUES
// =====================================================
router.get("/", async (req, res) => {
    try {

        const [rows] = await db.query(`
            SELECT
                i.item_id,
                i.item_code,
                i.item_name,
                c.category_name,

                /* STOCK QUANTITIES */
                COALESCE(si.total_in, 0) AS total_in,

                COALESCE(so.total_out, 0) AS total_out,

                (
                    COALESCE(si.total_in, 0)
                    -
                    COALESCE(so.total_out, 0)
                ) AS balance,

                /* ITEM PRICES */
                COALESCE(i.cost_price, 0) AS cost_price,

                COALESCE(i.selling_price, 0) AS selling_price,

                i.low_stock_threshold,

                /* INVENTORY COST VALUE */
                (
                    (
                        COALESCE(si.total_in, 0)
                        -
                        COALESCE(so.total_out, 0)
                    )
                    *
                    COALESCE(i.cost_price, 0)
                ) AS inventory_cost_value,

                /* CURRENT INVENTORY SALES VALUE */
                (
                    (
                        COALESCE(si.total_in, 0)
                        -
                        COALESCE(so.total_out, 0)
                    )
                    *
                    COALESCE(i.selling_price, 0)
                ) AS inventory_sales_value,

                /* POTENTIAL PROFIT */
                (
                    (
                        COALESCE(si.total_in, 0)
                        -
                        COALESCE(so.total_out, 0)
                    )
                    *
                    (
                        COALESCE(i.selling_price, 0)
                        -
                        COALESCE(i.cost_price, 0)
                    )
                ) AS potential_profit,

                /* STOCK STATUS */
                CASE

                    WHEN (
                        COALESCE(si.total_in, 0)
                        -
                        COALESCE(so.total_out, 0)
                    ) <= 0

                        THEN 'Out of Stock'

                    WHEN (
                        COALESCE(si.total_in, 0)
                        -
                        COALESCE(so.total_out, 0)
                    ) <= i.low_stock_threshold

                        THEN 'Low Stock'

                    ELSE 'In Stock'

                END AS status

            FROM items i

            LEFT JOIN categories c
                ON i.category_id = c.category_id

            /* TOTAL STOCK IN */
            LEFT JOIN (
                SELECT
                    item_id,
                    SUM(quantity) AS total_in
                FROM stock_in
                GROUP BY item_id
            ) si
                ON i.item_id = si.item_id

            /* TOTAL STOCK OUT */
            LEFT JOIN (
                SELECT
                    item_id,
                    SUM(quantity) AS total_out
                FROM stock_out
                GROUP BY item_id
            ) so
                ON i.item_id = so.item_id

            ORDER BY balance ASC
        `);

        res.status(200).json(rows);

    } catch (error) {

        console.error(
            "Stock balance error:",
            error
        );

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET STOCK DASHBOARD SUMMARY
// IMPORTANT: THIS MUST COME BEFORE /:id
// WITH FINANCIAL SUMMARY
// =====================================================
router.get("/summary", async (req, res) => {

    try {

        const [rows] = await db.query(`
            SELECT

                /* =====================================
                   TOTAL ITEMS
                ===================================== */
                (
                    SELECT COUNT(*)
                    FROM items
                ) AS total_items,


                /* =====================================
                   TOTAL CATEGORIES
                ===================================== */
                (
                    SELECT COUNT(*)
                    FROM categories
                ) AS categories,


                /* =====================================
                   TOTAL STORES
                ===================================== */
                (
                    SELECT COUNT(*)
                    FROM stores
                ) AS stores,


                /* =====================================
                   TOTAL STOCK IN
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(quantity),
                        0
                    )
                    FROM stock_in
                ) AS total_stock_in,


                /* =====================================
                   TOTAL STOCK OUT
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(quantity),
                        0
                    )
                    FROM stock_out
                ) AS total_stock_out,


                /* =====================================
                   CURRENT STOCK BALANCE
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(balance_data.balance),
                        0
                    )

                    FROM (

                        SELECT
                            i.item_id,

                            COALESCE(
                                si.total_in,
                                0
                            )
                            -
                            COALESCE(
                                so.total_out,
                                0
                            ) AS balance

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balance_data

                ) AS current_balance,


                /* =====================================
                   LOW STOCK
                ===================================== */
                (
                    SELECT COUNT(*)

                    FROM (

                        SELECT
                            i.item_id,

                            COALESCE(
                                si.total_in,
                                0
                            )
                            -
                            COALESCE(
                                so.total_out,
                                0
                            ) AS balance,

                            i.low_stock_threshold

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balances

                    WHERE balance > 0
                    AND balance <= low_stock_threshold

                ) AS low_stock,


                /* =====================================
                   OUT OF STOCK
                ===================================== */
                (
                    SELECT COUNT(*)

                    FROM (

                        SELECT
                            i.item_id,

                            COALESCE(
                                si.total_in,
                                0
                            )
                            -
                            COALESCE(
                                so.total_out,
                                0
                            ) AS balance

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balances

                    WHERE balance <= 0

                ) AS out_of_stock,


                /* =====================================
                   TOTAL INVENTORY COST VALUE
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            balance_data.balance
                            *
                            balance_data.cost_price
                        ),
                        0
                    )

                    FROM (

                        SELECT
                            i.item_id,

                            (
                                COALESCE(
                                    si.total_in,
                                    0
                                )
                                -
                                COALESCE(
                                    so.total_out,
                                    0
                                )
                            ) AS balance,

                            COALESCE(
                                i.cost_price,
                                0
                            ) AS cost_price

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balance_data

                ) AS inventory_cost_value,


                /* =====================================
                   TOTAL CURRENT SALES VALUE
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            balance_data.balance
                            *
                            balance_data.selling_price
                        ),
                        0
                    )

                    FROM (

                        SELECT
                            i.item_id,

                            (
                                COALESCE(
                                    si.total_in,
                                    0
                                )
                                -
                                COALESCE(
                                    so.total_out,
                                    0
                                )
                            ) AS balance,

                            COALESCE(
                                i.selling_price,
                                0
                            ) AS selling_price

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balance_data

                ) AS inventory_sales_value,


                /* =====================================
                   TOTAL POTENTIAL PROFIT
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            balance_data.balance
                            *
                            (
                                balance_data.selling_price
                                -
                                balance_data.cost_price
                            )
                        ),
                        0
                    )

                    FROM (

                        SELECT
                            i.item_id,

                            (
                                COALESCE(
                                    si.total_in,
                                    0
                                )
                                -
                                COALESCE(
                                    so.total_out,
                                    0
                                )
                            ) AS balance,

                            COALESCE(
                                i.cost_price,
                                0
                            ) AS cost_price,

                            COALESCE(
                                i.selling_price,
                                0
                            ) AS selling_price

                        FROM items i

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_in
                            FROM stock_in
                            GROUP BY item_id
                        ) si
                            ON i.item_id = si.item_id

                        LEFT JOIN (
                            SELECT
                                item_id,
                                SUM(quantity) AS total_out
                            FROM stock_out
                            GROUP BY item_id
                        ) so
                            ON i.item_id = so.item_id

                    ) AS balance_data

                ) AS potential_profit,


                /* =====================================
                   TOTAL SALES REVENUE
                   FROM STOCK OUT
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            quantity * unit_price
                        ),
                        0
                    )
                    FROM stock_out
                ) AS total_sales_value,


                /* =====================================
                   TOTAL COST OF STOCK SOLD
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            quantity * unit_cost
                        ),
                        0
                    )
                    FROM stock_out
                ) AS total_cost_value,


                /* =====================================
                   TOTAL GROSS PROFIT
                ===================================== */
                (
                    SELECT COALESCE(
                        SUM(
                            quantity *
                            (
                                unit_price -
                                unit_cost
                            )
                        ),
                        0
                    )
                    FROM stock_out
                ) AS total_gross_profit

        `);

        res.status(200).json(rows[0]);

    } catch (error) {

        console.error(
            "Stock summary error:",
            error
        );

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET STOCK BALANCE FOR ONE ITEM
// WITH FINANCIAL VALUES
// IMPORTANT: THIS MUST COME AFTER /summary
// =====================================================
router.get("/:id", async (req, res) => {

    try {

        const { id } = req.params;

        const [rows] = await db.query(`
            SELECT

                i.item_id,
                i.item_code,
                i.item_name,

                c.category_name,

                /* STOCK */
                COALESCE(
                    si.total_in,
                    0
                ) AS total_in,

                COALESCE(
                    so.total_out,
                    0
                ) AS total_out,

                (
                    COALESCE(
                        si.total_in,
                        0
                    )
                    -
                    COALESCE(
                        so.total_out,
                        0
                    )
                ) AS balance,


                /* PRICES */
                COALESCE(
                    i.cost_price,
                    0
                ) AS cost_price,

                COALESCE(
                    i.selling_price,
                    0
                ) AS selling_price,


                /* INVENTORY COST */
                (
                    (
                        COALESCE(
                            si.total_in,
                            0
                        )
                        -
                        COALESCE(
                            so.total_out,
                            0
                        )
                    )
                    *
                    COALESCE(
                        i.cost_price,
                        0
                    )
                ) AS inventory_cost_value,


                /* INVENTORY SALES VALUE */
                (
                    (
                        COALESCE(
                            si.total_in,
                            0
                        )
                        -
                        COALESCE(
                            so.total_out,
                            0
                        )
                    )
                    *
                    COALESCE(
                        i.selling_price,
                        0
                    )
                ) AS inventory_sales_value,


                /* POTENTIAL PROFIT */
                (
                    (
                        COALESCE(
                            si.total_in,
                            0
                        )
                        -
                        COALESCE(
                            so.total_out,
                            0
                        )
                    )
                    *
                    (
                        COALESCE(
                            i.selling_price,
                            0
                        )
                        -
                        COALESCE(
                            i.cost_price,
                            0
                        )
                    )
                ) AS potential_profit,


                i.low_stock_threshold,


                /* STATUS */
                CASE

                    WHEN (
                        COALESCE(
                            si.total_in,
                            0
                        )
                        -
                        COALESCE(
                            so.total_out,
                            0
                        )
                    ) <= 0

                        THEN 'Out of Stock'


                    WHEN (
                        COALESCE(
                            si.total_in,
                            0
                        )
                        -
                        COALESCE(
                            so.total_out,
                            0
                        )
                    ) <= i.low_stock_threshold

                        THEN 'Low Stock'


                    ELSE 'In Stock'

                END AS status


            FROM items i


            /* CATEGORY */
            LEFT JOIN categories c
                ON i.category_id =
                   c.category_id


            /* STOCK IN */
            LEFT JOIN (
                SELECT
                    item_id,
                    SUM(quantity) AS total_in
                FROM stock_in
                GROUP BY item_id
            ) si

                ON i.item_id =
                   si.item_id


            /* STOCK OUT */
            LEFT JOIN (
                SELECT
                    item_id,
                    SUM(quantity) AS total_out
                FROM stock_out
                GROUP BY item_id
            ) so

                ON i.item_id =
                   so.item_id


            WHERE i.item_id = ?

        `, [id]);


        if (rows.length === 0) {

            return res.status(404).json({
                message: "Item not found"
            });

        }


        res.status(200).json(
            rows[0]
        );

    } catch (error) {

        console.error(
            "Stock balance error:",
            error
        );

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// EXPORT ROUTER
// =====================================================
module.exports = router;