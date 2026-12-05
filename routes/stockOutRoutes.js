const express = require("express");
const router = express.Router();
const db = require("../config/db");

const ALLOWED_PAYMENT_METHODS = [
    "CASH",
    "MOBILE_MONEY",
    "CARD",
    "BANK_TRANSFER"
];

const toNumber = (value) => Number(value || 0);

const money = (value) =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const isPositiveInteger = (value) =>
    Number.isSafeInteger(Number(value)) && Number(value) > 0;

const validDate = (value) => {
    if (!value) return true;
    return !Number.isNaN(new Date(value).getTime());
};

const formatReceiptDate = (date = new Date()) =>
    new Date(date).toISOString().slice(0, 10).replace(/-/g, "");

const formatReceiptNo = (date, id) =>
    `INV-${formatReceiptDate(date)}-${String(id).padStart(6, "0")}`;

const normalisePaymentMethod = (value) =>
    String(value || "CASH").trim().toUpperCase();

const getItem = async (connection, itemId, lock = false) => {
    const [rows] = await connection.query(
        `SELECT item_id, item_code, item_name, cost_price, selling_price
         FROM items
         WHERE item_id = ? ${lock ? "FOR UPDATE" : ""}`,
        [itemId]
    );

    return rows[0] || null;
};

/*
 * Stock is calculated per item (total stock in minus total stock out).
 * When editing a sale, pass excludeStockOutId so the record being
 * edited is not counted against itself.
 */
const getAvailableStock = async (
    connection,
    itemId,
    excludeStockOutId = null
) => {
    const [rows] = await connection.query(
        `SELECT
            COALESCE(
                (
                    SELECT SUM(si.quantity)
                    FROM stock_in si
                    WHERE si.item_id = ?
                ), 0
            ) AS total_in,

            COALESCE(
                (
                    SELECT SUM(so.quantity)
                    FROM stock_out so
                    WHERE so.item_id = ?
                      AND (
                          ? IS NULL
                          OR so.stock_out_id <> ?
                      )
                ), 0
            ) AS total_out`,
        [
            itemId,
            itemId,
            excludeStockOutId,
            excludeStockOutId
        ]
    );

    const totalIn = toNumber(rows[0]?.total_in);
    const totalOut = toNumber(rows[0]?.total_out);

    return {
        total_in: totalIn,
        total_out: totalOut,
        balance: totalIn - totalOut
    };
};

const getStockOutRecord = async (connection, id) => {
    const [rows] = await connection.query(
        `SELECT
            so.stock_out_id,
            so.receipt_no,
            so.item_id,
            i.item_code,
            i.item_name,
            so.quantity,
            so.unit_cost,
            so.unit_price,
            so.quantity * so.unit_price AS sales_value,
            so.quantity * so.unit_cost AS cost_value,
            so.quantity * (so.unit_price - so.unit_cost) AS gross_profit,
            so.transaction_date,
            so.customer,
            so.payment_method
         FROM stock_out so
         LEFT JOIN items i ON i.item_id = so.item_id
         WHERE so.stock_out_id = ?`,
        [id]
    );

    return rows[0] || null;
};

const validateSaleInput = (body) => {
    const itemId = Number(body.item_id);
    const quantity = Number(body.quantity);

    if (
        !isPositiveInteger(itemId) ||
        !isPositiveInteger(quantity)
    ) {
        return {
            error: "Item and a positive whole-number quantity are required."
        };
    }

    if (!validDate(body.transaction_date)) {
        return { error: "Invalid transaction date." };
    }

    const paymentMethod = normalisePaymentMethod(body.payment_method);

    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
        return {
            error: `Invalid payment method. Allowed: ${ALLOWED_PAYMENT_METHODS.join(", ")}.`
        };
    }

    if (
        body.unit_price !== undefined &&
        body.unit_price !== null &&
        body.unit_price !== "" &&
        (!Number.isFinite(Number(body.unit_price)) ||
            Number(body.unit_price) < 0)
    ) {
        return { error: "Selling price must be a valid non-negative number." };
    }

    return {
        itemId,
        quantity,
        paymentMethod
    };
};

// =====================================================
// CREATE STOCK OUT / SALE / RECEIPT
// POST /api/stock-out
// =====================================================
router.post("/", async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const input = validateSaleInput(req.body);

        if (input.error) {
            return res.status(400).json({ message: input.error });
        }

        const {
            itemId,
            quantity,
            paymentMethod
        } = input;

        const customer = String(req.body.customer || "").trim() || null;
        const transactionDate = req.body.transaction_date || new Date();

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        // Lock the item row to serialise sales for the same item.
        const item = await getItem(connection, itemId, true);

        if (!item) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({ message: "Item not found." });
        }

        const stock = await getAvailableStock(connection, itemId);

        if (stock.balance < quantity) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                message: `Insufficient stock. Available: ${stock.balance}; requested: ${quantity}.`,
                available_stock: stock.balance,
                requested_quantity: quantity
            });
        }

        const cost = toNumber(item.cost_price);

        const price =
            req.body.unit_price !== undefined &&
            req.body.unit_price !== null &&
            req.body.unit_price !== ""
                ? Number(req.body.unit_price)
                : toNumber(item.selling_price);

        if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(price) || price < 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                message: "The item's cost or selling price is invalid."
            });
        }

        const salesValue = money(quantity * price);
        const costValue = money(quantity * cost);
        const grossProfit = money(salesValue - costValue);

        const [result] = await connection.query(
            `INSERT INTO stock_out
            (
                item_id,
                quantity,
                transaction_date,
                customer,
                unit_price,
                unit_cost,
                payment_method
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                itemId,
                quantity,
                transactionDate,
                customer,
                price,
                cost,
                paymentMethod
            ]
        );

        const receiptNo = formatReceiptNo(
            transactionDate,
            result.insertId
        );

        await connection.query(
            `UPDATE stock_out
             SET receipt_no = ?
             WHERE stock_out_id = ?`,
            [receiptNo, result.insertId]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            message: "Sale recorded successfully.",
            stock_out_id: result.insertId,
            receipt_no: receiptNo,
            item_id: itemId,
            item_code: item.item_code,
            item_name: item.item_name,
            quantity,
            customer,
            transaction_date: transactionDate,
            payment_method: paymentMethod,
            unit_cost: cost,
            unit_price: price,
            sales_value: salesValue,
            cost_value: costValue,
            gross_profit: grossProfit,
            previous_balance: stock.balance,
            new_balance: stock.balance - quantity
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Create stock-out error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "A duplicate receipt number was detected. Please retry."
            });
        }

        return res.status(500).json({
            message: "Failed to record the sale."
        });
    } finally {
        if (connection) connection.release();
    }
});

// =====================================================
// GET ALL STOCK-OUT RECORDS
// GET /api/stock-out
// =====================================================
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                so.stock_out_id,
                so.receipt_no,
                so.item_id,
                i.item_code,
                i.item_name,
                so.quantity,
                so.unit_cost,
                so.unit_price,
                so.quantity * so.unit_price AS sales_value,
                so.quantity * so.unit_cost AS cost_value,
                so.quantity * (so.unit_price - so.unit_cost) AS gross_profit,
                so.transaction_date,
                so.customer,
                so.payment_method
             FROM stock_out so
             LEFT JOIN items i ON i.item_id = so.item_id
             ORDER BY so.transaction_date DESC, so.stock_out_id DESC`
        );

        return res.status(200).json(rows);
    } catch (error) {
        console.error("Get stock-out records error:", error);
        return res.status(500).json({
            message: "Failed to retrieve stock-out records."
        });
    }
});

// =====================================================
// GET ONE STOCK-OUT RECORD
// GET /api/stock-out/:id
// Also provides the saved receipt details.
// =====================================================
router.get("/:id", async (req, res) => {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
        return res.status(400).json({ message: "Invalid stock-out ID." });
    }

    try {
        const record = await getStockOutRecord(db, id);

        if (!record) {
            return res.status(404).json({
                message: "Stock-out record not found."
            });
        }

        return res.status(200).json(record);
    } catch (error) {
        console.error("Get stock-out record error:", error);
        return res.status(500).json({
            message: "Failed to retrieve stock-out record."
        });
    }
});

// =====================================================
// UPDATE STOCK OUT
// PUT /api/stock-out/:id
// Preserves the original unit cost.
// =====================================================
router.put("/:id", async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const id = Number(req.params.id);

        if (!isPositiveInteger(id)) {
            return res.status(400).json({ message: "Invalid stock-out ID." });
        }

        const input = validateSaleInput(req.body);

        if (input.error) {
            return res.status(400).json({ message: input.error });
        }

        const {
            itemId,
            quantity,
            paymentMethod
        } = input;

        const customer = String(req.body.customer || "").trim() || null;
        const transactionDate = req.body.transaction_date || new Date();

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [existingRows] = await connection.query(
            `SELECT *
             FROM stock_out
             WHERE stock_out_id = ?
             FOR UPDATE`,
            [id]
        );

        if (existingRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                message: "Stock-out record not found."
            });
        }

        const existing = existingRows[0];

        // Lock the requested item. This helps prevent concurrent sales
        // for the same item from overselling the available quantity.
        const item = await getItem(connection, itemId, true);

        if (!item) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({ message: "Item not found." });
        }

        // Exclude the current record so it isn't counted against itself.
        const stock = await getAvailableStock(
            connection,
            itemId,
            id
        );

        if (stock.balance < quantity) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                message: `Insufficient stock. Available: ${stock.balance}; requested: ${quantity}.`,
                available_stock: stock.balance,
                requested_quantity: quantity
            });
        }

        const cost =
            existing.unit_cost !== null &&
            existing.unit_cost !== undefined
                ? toNumber(existing.unit_cost)
                : toNumber(item.cost_price);

        const price =
            req.body.unit_price !== undefined &&
            req.body.unit_price !== null &&
            req.body.unit_price !== ""
                ? Number(req.body.unit_price)
                : toNumber(existing.unit_price);

        if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(price) || price < 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                message: "Cost and selling prices must be valid non-negative numbers."
            });
        }

        const salesValue = money(quantity * price);
        const costValue = money(quantity * cost);
        const grossProfit = money(salesValue - costValue);

        // Receipt number is preserved so the existing receipt remains traceable.
        await connection.query(
            `UPDATE stock_out
             SET
                item_id = ?,
                quantity = ?,
                transaction_date = ?,
                customer = ?,
                unit_price = ?,
                unit_cost = ?,
                payment_method = ?
             WHERE stock_out_id = ?`,
            [
                itemId,
                quantity,
                transactionDate,
                customer,
                price,
                cost,
                paymentMethod,
                id
            ]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            message: "Stock-out record updated successfully.",
            stock_out_id: id,
            receipt_no: existing.receipt_no,
            item_id: itemId,
            item_name: item.item_name,
            quantity,
            customer,
            transaction_date: transactionDate,
            payment_method: paymentMethod,
            unit_cost: cost,
            unit_price: price,
            sales_value: salesValue,
            cost_value: costValue,
            gross_profit: grossProfit
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Update stock-out error:", error);

        return res.status(500).json({
            message: "Failed to update the stock-out record."
        });
    } finally {
        if (connection) connection.release();
    }
});

// =====================================================
// DELETE STOCK OUT
// DELETE /api/stock-out/:id

router.delete("/:id", async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const id = Number(req.params.id);

        if (!isPositiveInteger(id)) {
            return res.status(400).json({ message: "Invalid stock-out ID." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [rows] = await connection.query(
            `SELECT stock_out_id
             FROM stock_out
             WHERE stock_out_id = ?
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                message: "Stock-out record not found."
            });
        }

        await connection.query(
            `DELETE FROM stock_out
             WHERE stock_out_id = ?`,
            [id]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            message: "Stock-out record deleted successfully."
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Delete stock-out error:", error);

        return res.status(500).json({
            message: "Failed to delete the stock-out record."
        });
    } finally {
        if (connection) connection.release();
    }
});

module.exports = router;