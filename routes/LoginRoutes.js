const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const router = express.Router();
const db = require("../config/db");


// =====================================================
// CREATE USER
// =====================================================
router.post("/register", async (req, res) => {

    console.log("\n=================================");
    console.log("POST /users/register");
    console.log("Request body:", {
        ...req.body,
        password: req.body.password ? "***HIDDEN***" : undefined
    });
    console.log("=================================");

    try {
        const {
            full_name,
            email,
            phone,
            password,
            role,
            status
        } = req.body;

        console.log("Registering user:", {
            full_name,
            email,
            phone,
            role,
            status
        });

        // Validate required fields
        if (!full_name || !email || !password) {
            console.log("REGISTER FAILED: Missing required fields");

            return res.status(400).json({
                message: "Full name, email and password are required"
            });
        }

        const userRole = role || "STAFF";
        const userStatus = status || "ACTIVE";

        console.log("Using role:", userRole);
        console.log("Using status:", userStatus);

        // Validate role
        if (!["ADMIN", "STAFF"].includes(userRole)) {
            console.log("REGISTER FAILED: Invalid role:", userRole);

            return res.status(400).json({
                message: "Invalid role"
            });
        }

        // Validate status
        if (!["ACTIVE", "INACTIVE"].includes(userStatus)) {
            console.log("REGISTER FAILED: Invalid status:", userStatus);

            return res.status(400).json({
                message: "Invalid status"
            });
        }

        // Check email
        console.log("Checking if email already exists:", email);

        const [existingUser] = await db.query(
            "SELECT id FROM users WHERE email = ?",
            [email]
        );

        console.log("Existing user result:", existingUser);

        if (existingUser.length > 0) {
            console.log("REGISTER FAILED: Email already exists");

            return res.status(409).json({
                message: "Email already exists"
            });
        }

        // Hash password
        console.log("Hashing password...");

        const passwordHash = await bcrypt.hash(password, 10);

        console.log("Password hashed successfully");

        // Insert user
        console.log("Inserting user into database...");

        const [result] = await db.query(
            `INSERT INTO users
            (
                full_name,
                email,
                phone,
                password_hash,
                role,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                full_name,
                email,
                phone || null,
                passwordHash,
                userRole,
                userStatus
            ]
        );

        console.log("USER CREATED SUCCESSFULLY");
        console.log("New user ID:", result.insertId);

        res.status(201).json({
            message: "User created successfully",
            id: result.insertId
        });

    } catch (error) {

        console.error("\n========== REGISTER ERROR ==========");
        console.error("Message:", error.message);
        console.error("Code:", error.code);
        console.error("SQL State:", error.sqlState);
        console.error("Stack:", error.stack);
        console.error("====================================\n");

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// USER LOGIN
// =====================================================
router.post("/login", async (req, res) => {

    console.log("\n=================================");
    console.log("POST /users/login");
    console.log("Login email:", req.body.email);
    console.log("=================================");

    try {

        const { email, password } = req.body;

        if (!email || !password) {

            console.log("LOGIN FAILED: Missing email or password");

            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        console.log("Searching for user:", email);

        const [rows] = await db.query(
            `SELECT
                id,
                full_name,
                email,
                phone,
                password_hash,
                role,
                status
             FROM users
             WHERE email = ?`,
            [email]
        );

        console.log("Database returned:", rows.length, "user(s)");

        if (rows.length === 0) {

            console.log("LOGIN FAILED: User not found");

            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const user = rows[0];

        console.log("User found:", {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role,
            status: user.status
        });

        // Check status
        if (user.status !== "ACTIVE") {

            console.log(
                "LOGIN FAILED: User account is",
                user.status
            );

            return res.status(403).json({
                message: "Your account is inactive"
            });
        }

        // Compare password
        console.log("Checking password...");

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        console.log("Password match:", passwordMatch);

        if (!passwordMatch) {

            console.log("LOGIN FAILED: Incorrect password");

            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        // JWT
        console.log("Creating JWT token...");

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        console.log("JWT token created successfully");
        console.log("LOGIN SUCCESS:", email);

        res.status(200).json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                status: user.status
            }
        });

    } catch (error) {

        console.error("\n============ LOGIN ERROR ============");
        console.error("Message:", error.message);
        console.error("Code:", error.code);
        console.error("Stack:", error.stack);
        console.error("=====================================\n");

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET ALL USERS
// =====================================================
router.get("/", async (req, res) => {

    console.log("\n=================================");
    console.log("GET /users");
    console.log("Fetching all users...");
    console.log("=================================");

    try {

        const [rows] = await db.query(
            `SELECT
                id,
                full_name,
                email,
                phone,
                role,
                status,
                created_at,
                updated_at
             FROM users
             ORDER BY id DESC`
        );

        console.log("Users found:", rows.length);

        res.status(200).json(rows);

    } catch (error) {

        console.error("GET USERS ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// GET USER BY ID
// =====================================================
router.get("/:id", async (req, res) => {

    const { id } = req.params;

    console.log("\n=================================");
    console.log("GET /users/" + id);
    console.log("=================================");

    try {

        console.log("Searching for user ID:", id);

        const [rows] = await db.query(
            `SELECT
                id,
                full_name,
                email,
                phone,
                role,
                status,
                created_at,
                updated_at
             FROM users
             WHERE id = ?`,
            [id]
        );

        console.log("Result count:", rows.length);

        if (rows.length === 0) {

            console.log("USER NOT FOUND:", id);

            return res.status(404).json({
                message: "User not found"
            });
        }

        console.log("User found:", rows[0]);

        res.status(200).json(rows[0]);

    } catch (error) {

        console.error("GET USER ERROR:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// UPDATE USER
// =====================================================
router.put("/:id", async (req, res) => {

    const { id } = req.params;

    console.log("\n=================================");
    console.log("PUT /users/" + id);
    console.log("Request body:", {
        ...req.body,
        password: req.body.password ? "***HIDDEN***" : undefined
    });
    console.log("=================================");

    try {

        const {
            full_name,
            email,
            phone,
            role,
            status,
            password
        } = req.body;

        console.log("Updating user:", id);

        if (!full_name || !email) {

            console.log("UPDATE FAILED: Missing name or email");

            return res.status(400).json({
                message: "Full name and email are required"
            });
        }

        if (role && !["ADMIN", "STAFF"].includes(role)) {

            console.log("UPDATE FAILED: Invalid role:", role);

            return res.status(400).json({
                message: "Invalid role"
            });
        }

        if (status && !["ACTIVE", "INACTIVE"].includes(status)) {

            console.log("UPDATE FAILED: Invalid status:", status);

            return res.status(400).json({
                message: "Invalid status"
            });
        }

        console.log("Checking email:", email);

        const [existingUser] = await db.query(
            `SELECT id
             FROM users
             WHERE email = ?
             AND id != ?`,
            [email, id]
        );

        console.log(
            "Other users with same email:",
            existingUser.length
        );

        if (existingUser.length > 0) {

            console.log("UPDATE FAILED: Email already exists");

            return res.status(409).json({
                message: "Email already exists"
            });
        }

        let result;

        if (password) {

            console.log("Password provided. Updating password too.");

            const passwordHash = await bcrypt.hash(password, 10);

            [result] = await db.query(
                `UPDATE users
                 SET
                    full_name = ?,
                    email = ?,
                    phone = ?,
                    password_hash = ?,
                    role = ?,
                    status = ?
                 WHERE id = ?`,
                [
                    full_name,
                    email,
                    phone || null,
                    passwordHash,
                    role || "STAFF",
                    status || "ACTIVE",
                    id
                ]
            );

        } else {

            console.log("No password provided. Keeping existing password.");

            [result] = await db.query(
                `UPDATE users
                 SET
                    full_name = ?,
                    email = ?,
                    phone = ?,
                    role = ?,
                    status = ?
                 WHERE id = ?`,
                [
                    full_name,
                    email,
                    phone || null,
                    role || "STAFF",
                    status || "ACTIVE",
                    id
                ]
            );
        }

        console.log("Update affected rows:", result.affectedRows);

        if (result.affectedRows === 0) {

            console.log("UPDATE FAILED: User not found:", id);

            return res.status(404).json({
                message: "User not found"
            });
        }

        console.log("USER UPDATED SUCCESSFULLY:", id);

        res.status(200).json({
            message: "User updated successfully"
        });

    } catch (error) {

        console.error("\n========== UPDATE ERROR ==========");
        console.error("Message:", error.message);
        console.error("Code:", error.code);
        console.error("Stack:", error.stack);
        console.error("==================================\n");

        res.status(500).json({
            message: "Server error"
        });
    }
});


// =====================================================
// DELETE USER
// =====================================================
router.delete("/:id", async (req, res) => {

    const { id } = req.params;

    console.log("\n=================================");
    console.log("DELETE /users/" + id);
    console.log("=================================");

    try {

        console.log("Deleting user ID:", id);

        const [result] = await db.query(
            "DELETE FROM users WHERE id = ?",
            [id]
        );

        console.log("Deleted rows:", result.affectedRows);

        if (result.affectedRows === 0) {

            console.log("DELETE FAILED: User not found:", id);

            return res.status(404).json({
                message: "User not found"
            });
        }

        console.log("USER DELETED SUCCESSFULLY:", id);

        res.status(200).json({
            message: "User deleted successfully"
        });

    } catch (error) {

        console.error("\n========== DELETE ERROR ==========");
        console.error("Message:", error.message);
        console.error("Code:", error.code);
        console.error("Stack:", error.stack);
        console.error("==================================\n");

        res.status(500).json({
            message: "Server error"
        });
    }
});


module.exports = router;