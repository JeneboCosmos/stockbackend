require('dotenv').config();

const express = require('express');
const cors = require('cors');

const db = require('./config/db');

const itemTypeRoutes = require('./routes/itemTypeRoutes');
const itemRoutes = require('./routes/itemRoutes');
const categoryRoutes = require('./routes/categoriesRoutes');
const stockOutRoutes = require("./routes/stockOutRoutes");
const stockInRoutes = require("./routes/stockInRoutes");
const storeRoutes = require("./routes/storeRoutes");
const stockBalanceRoutes = require("./routes/stockBalanceRoutes");
const loginRoutes = require("./routes/loginRoutes");
const reportRoutes = require("./routes/reportRoutes");









const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/item-types", itemTypeRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/stock-out", stockOutRoutes);
app.use("/api/stock-in", stockInRoutes);
app.use("/api/stores", storeRoutes);
app.use("/api/stock-balance", stockBalanceRoutes);

app.use("/api/reports", reportRoutes);
app.use("/api/users", loginRoutes);

const PORT = process.env.PORT 

const startServer = async () => {
  try {
    const connection = await db.getConnection();

    console.log(' Connected to MySQL database');

    connection.release();

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('MySQL connection failed:', err.message);
    process.exit(1);
  }
};

startServer();